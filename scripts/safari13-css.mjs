/**
 * Safari 13.1 fallback transform (Dustin 2026-12-16): rewrites SHIPPED CSS
 * (dist/client) so the 2020 engine renders the site well, with zero change
 * for modern browsers. Every fallback is inert where the modern feature
 * exists: same-value longhands/aliases/duplicate declarations placed BEFORE
 * the original (the original wins the cascade), or margin rules gated behind
 * `@supports not (inset: 0)` (modern engines support `inset`, so they skip
 * the whole block; Safari <= 14.0 applies it).
 *
 * Why post-build instead of a PostCSS pipeline plugin: the transform needs
 * a global view (token var() resolution across assets, gap-override rules
 * whose display:flex lives in another asset) and must cover Tailwind output
 * (admin.css), which only exists after the build. It also runs after
 * minification, so no minifier can merge the fallback declarations away.
 *
 * Idempotent: generated blocks carry a marker comment; a re-run removes the
 * old blocks before regenerating.
 *
 * Transforms:
 *  1. `inset` / `inset-inline` / `inset-block` -> physical longhands first,
 *     original kept (Safari 13 drops the shorthand, keeps the longhands).
 *  2. `margin-inline` / `padding-inline` / `margin-block` / `padding-block`
 *     -> physical longhands first, original kept (same support story; the
 *     site is LTR-only so left/right mapping is exact).
 *  3. `gap` / `row-gap` / `column-gap` -> `grid-gap` / `grid-row-gap` /
 *     `grid-column-gap` alias first (same property, same value; covers
 *     engines that only honor the legacy grid names).
 *  4. `color-mix()` / `oklch()` / `oklab()` / space-or-slash `rgb()`/`hsl()`
 *     -> a computed comma-syntax `rgb()`/`rgba()`/hex duplicate declaration
 *     first (Safari 13 drops the modern line, keeps the fallback).
 *  5. Flex `gap` -> `> * + *` margin rules under
 *     `@supports not (inset: 0)`. NOTE: `@supports not (gap: 1px)` would NOT
 *     work — Safari 13 parses `gap` for grid, so the query is true there.
 *     `inset` (Safari 14.1+) is the closest feature gate to flex gap
 *     (Safari 14.1+): engines matching the gate lack flex gap. (iOS 14.1-14.4
 *     has `inset` but no flex gap, so it keeps today's collapsed spacing —
 *     no worse, and outside the 13.1.2 target.)
 *  6. `position: sticky` -> `position: -webkit-sticky` first;
 *     `backdrop-filter` -> `-webkit-backdrop-filter` first.
 *
 * Usage: `node scripts/safari13-css.mjs` (wired into `npm run build:app`
 * after `vike build`). Pure `transformCss` is exported for unit tests.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';
import fg from 'fast-glob';

export const SUPPORTS_GATE = 'not (inset: 0)';
const MARKER = 'safari13-fallbacks';

/* ------------------------------------------------------------------ */
/* Small parsing helpers                                               */
/* ------------------------------------------------------------------ */

/** Split on a separator char, ignoring separators nested in parens. */
export function splitTopLevel(input, sep) {
  const parts = [];
  let depth = 0;
  let current = '';
  for (const char of input) {
    if (char === '(') depth += 1;
    if (char === ')') depth = Math.max(0, depth - 1);
    if (char === sep && depth === 0) {
      parts.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  parts.push(current);
  return parts.map((part) => part.trim()).filter((part) => part.length > 0);
}

/** Split a selector list on top-level commas (parens-aware for :has()). */
export function splitSelectors(selector) {
  return splitTopLevel(selector, ',');
}

/** Split whitespace-separated values, ignoring whitespace inside parens. */
export function splitSpaces(input) {
  const parts = [];
  let depth = 0;
  let current = '';
  for (const char of input) {
    if (char === '(') depth += 1;
    if (char === ')') depth = Math.max(0, depth - 1);
    if ((char === ' ' || char === '\t' || char === '\n') && depth === 0) {
      if (current.length > 0) {
        parts.push(current);
        current = '';
      }
    } else {
      current += char;
    }
  }
  if (current.length > 0) parts.push(current);
  return parts;
}

/* ------------------------------------------------------------------ */
/* Color math (all fallbacks emit comma-syntax rgb()/hex)               */
/* ------------------------------------------------------------------ */

/** Curated named colors (only names the transform may need to resolve). */
const NAMED_COLORS = {
  transparent: [0, 0, 0, 0],
  black: [0, 0, 0, 1],
  white: [255, 255, 255, 1],
  red: [255, 0, 0, 1],
  green: [0, 128, 0, 1],
  blue: [0, 0, 255, 1],
  yellow: [255, 255, 0, 1],
  gray: [128, 128, 128, 1],
  grey: [128, 128, 128, 1],
};

function clamp255(value) {
  return Math.min(255, Math.max(0, Math.round(value)));
}

/** Hue (0-360) to rgb helper for hsl(). Returns [r, g, b] 0-255. */
function hslToRgb(h, s, l) {
  const hue = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [clamp255((r + m) * 255), clamp255((g + m) * 255), clamp255((b + m) * 255)];
}

/** Oklab (L 0-1, a, b) to sRGB 0-255. Used for oklab()/oklch() fallbacks. */
function oklabToRgb(l, a, b) {
  const lms0 = l + 0.3963377774 * a + 0.2158037573 * b;
  const lms1 = l - 0.1055613458 * a - 0.0638541728 * b;
  const lms2 = l - 0.0894841775 * a - 1.291485548 * b;
  const l3 = lms0 ** 3;
  const m3 = lms1 ** 3;
  const s3 = lms2 ** 3;
  const rLin = 4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3;
  const gLin = -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3;
  const bLin = -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3;
  const gamma = (c) => {
    const v = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
    return clamp255(v * 255);
  };
  return [gamma(rLin), gamma(gLin), gamma(bLin)];
}

function parseNumberOrPercent(token, scale) {
  if (token.endsWith('%')) return (Number(token.slice(0, -1)) / 100) * scale;
  return Number(token);
}

function parseAlpha(token) {
  if (token === undefined) return 1;
  const value = token.endsWith('%') ? Number(token.slice(0, -1)) / 100 : Number(token);
  return Math.min(1, Math.max(0, value));
}

/**
 * Parse `rgb()` / `rgba()` / `hsl()` / `hsla()` inner text (comma or
 * space/slash syntax) into [r, g, b, a]. Returns null when unparseable.
 */
function parseRgbOrHsl(fn, inner) {
  let parts;
  let alpha = 1;
  if (inner.includes(',')) {
    parts = splitTopLevel(inner, ',');
    if (parts.length === 4) alpha = parseAlpha(parts.pop());
    else if (parts.length !== 3) return null;
  } else {
    const [beforeSlash, afterSlash] = inner.split('/');
    if (afterSlash !== undefined && beforeSlash === undefined) return null;
    alpha = parseAlpha(afterSlash === undefined ? undefined : afterSlash.trim());
    parts = splitSpaces(beforeSlash);
    if (parts.length !== 3) return null;
  }
  if (fn === 'hsl' || fn === 'hsla') {
    const h = Number(parts[0]);
    const s = parseNumberOrPercent(parts[1], 1);
    const l = parseNumberOrPercent(parts[2], 1);
    if ([h, s, l].some((n) => Number.isNaN(n))) return null;
    return [...hslToRgb(h, s, l), alpha];
  }
  const nums = parts.map((p) => parseNumberOrPercent(p, 255));
  if (nums.some((n) => Number.isNaN(n))) return null;
  return [clamp255(nums[0]), clamp255(nums[1]), clamp255(nums[2]), alpha];
}

function parseHexColor(text) {
  const hex = text.slice(1);
  if (!/^[0-9a-fA-F]+$/.test(hex)) return null;
  const expand = (h) => Number.parseInt(h.length === 1 ? h + h : h, 16);
  if (hex.length === 3) return [expand(hex[0]), expand(hex[1]), expand(hex[2]), 1];
  if (hex.length === 4) return [expand(hex[0]), expand(hex[1]), expand(hex[2]), expand(hex[3]) / 255];
  if (hex.length === 6)
    return [expand(hex.slice(0, 2)), expand(hex.slice(2, 4)), expand(hex.slice(4, 6)), 1];
  if (hex.length === 8)
    return [expand(hex.slice(0, 2)), expand(hex.slice(2, 4)), expand(hex.slice(4, 6)), expand(hex.slice(6, 8)) / 255];
  return null;
}

/** Parse `oklch(L C H [/ A])` / `oklab(L a b [/ A])` into [r, g, b, a]. */
function parseOklab(fn, inner) {
  const [beforeSlash, afterSlash] = inner.split('/');
  const alpha = parseAlpha(afterSlash === undefined ? undefined : afterSlash.trim());
  const parts = splitSpaces(beforeSlash);
  if (parts.length !== 3) return null;
  if (fn === 'oklch') {
    const l = parseNumberOrPercent(parts[0], 1);
    const c = parseNumberOrPercent(parts[1], 1);
    const h = Number(parts[2]);
    if ([l, c, h].some((n) => Number.isNaN(n))) return null;
    const rad = (h * Math.PI) / 180;
    return [...oklabToRgb(l, c * Math.cos(rad), c * Math.sin(rad)), alpha];
  }
  const nums = parts.map((p) => parseNumberOrPercent(p, 1));
  if (nums.some((n) => Number.isNaN(n))) return null;
  return [...oklabToRgb(nums[0], nums[1], nums[2]), alpha];
}

/** Parse `var(--name[, fallback])` inner text into { name, fallback }. */
function parseVarInner(inner) {
  const parts = splitTopLevel(inner, ',');
  return { name: parts[0] ?? '', fallback: parts.length > 1 ? parts.slice(1).join(',') : undefined };
}

/**
 * Resolve a single color token to [r, g, b, a] (r/g/b 0-255, a 0-1).
 * `varMap` holds raw custom-property values; resolution recurses with a
 * depth cap and cycle guard. Returns null when unresolvable.
 */
export function parseColor(token, varMap, seen = new Set()) {
  const text = token.trim();
  if (text === '') return null;
  const lower = text.toLowerCase();
  if (lower === 'currentcolor') return null;
  if (Object.hasOwn(NAMED_COLORS, lower)) return [...NAMED_COLORS[lower]];
  if (text.startsWith('#')) return parseHexColor(text);
  const fnMatch = /^([a-zA-Z-]+)\((.*)\)$/.exec(text);
  if (!fnMatch) return null;
  const fn = fnMatch[1].toLowerCase();
  const inner = fnMatch[2];
  if (fn === 'var') {
    if (seen.size > 10) return null;
    const { name, fallback } = parseVarInner(inner);
    if (seen.has(name)) return null;
    if (Object.hasOwn(varMap, name)) {
      seen.add(name);
      const resolved = parseColor(varMap[name], varMap, seen);
      seen.delete(name);
      if (resolved) return resolved;
    }
    return fallback === undefined ? null : parseColor(fallback, varMap, seen);
  }
  if (fn === 'rgb' || fn === 'rgba' || fn === 'hsl' || fn === 'hsla') return parseRgbOrHsl(fn, inner);
  if (fn === 'oklch' || fn === 'oklab') return parseOklab(fn, inner);
  // Nested mixes (Tailwind shadow color): the static string nests finitely.
  if (fn === 'color-mix') return computeColorMix(inner, varMap);
  return null;
}

/** Format [r, g, b, a] as Safari 13-safe CSS: hex when opaque, rgba() else. */
export function formatColor([r, g, b, a]) {
  const rr = clamp255(r);
  const gg = clamp255(g);
  const bb = clamp255(b);
  if (a >= 0.9995) {
    return `#${[rr, gg, bb].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  }
  const alpha = Number(a.toFixed(4));
  return `rgba(${rr}, ${gg}, ${bb}, ${alpha})`;
}

/**
 * Parse one `color-mix()` argument (`<color> [<percentage>]`) into
 * { color, weightToken } with weightToken null when omitted. Handles the
 * minified no-space forms Tailwind emits (`var(--c)10%`,
 * `color-mix(...)var(--tw-alpha)`) as well as plain percentages and
 * percentage-valued vars.
 */
function parseMixArg(arg) {
  const text = arg.trim();
  if (text === '') return null;
  const squash = /^(.*\))\s*([\d.]+%|var\(--[^)]+\))$/.exec(text);
  if (squash) return { color: squash[1], weightToken: squash[2] };
  const parts = splitSpaces(text);
  if (parts.length > 1) {
    const last = parts[parts.length - 1];
    if (last.endsWith('%') || last.startsWith('var(')) {
      return { color: parts.slice(0, -1).join(' '), weightToken: last };
    }
  }
  return { color: text, weightToken: null };
}

/**
 * Resolve a `var(--name[, fallback])` token to its raw string value
 * (following chains with a depth cap and cycle guard). Returns null when
 * unresolvable. Used for percentage-valued weights, not colors.
 */
function resolveVarRaw(token, varMap, seen = new Set()) {
  const match = /^var\((.*)\)$/.exec(token.trim());
  if (!match) return token;
  if (seen.size > 10) return null;
  const { name, fallback } = parseVarInner(match[1]);
  if (seen.has(name)) return null;
  if (Object.hasOwn(varMap, name)) {
    seen.add(name);
    const resolved = resolveVarRaw(varMap[name], varMap, seen);
    seen.delete(name);
    if (resolved !== null) return resolved;
  }
  return fallback === undefined ? null : resolveVarRaw(fallback, varMap, seen);
}

/** Resolve a mix weight token (percentage or percentage-valued var) to 0-1. */
function resolveWeight(token, varMap) {
  if (token === null) return null;
  if (token.endsWith('%')) {
    const value = Number(token.slice(0, -1)) / 100;
    return Number.isNaN(value) ? null : value;
  }
  const raw = resolveVarRaw(token, varMap);
  if (raw === null || !raw.trim().endsWith('%')) return null;
  const value = Number(raw.trim().slice(0, -1)) / 100;
  return Number.isNaN(value) ? null : value;
}

/**
 * Compute `color-mix(in <space>, A, B)` to [r, g, b, a]. Two-color mixes
 * only (the only shape the repo emits); more colors or unknown spaces
 * return null. Mixes against `transparent` are colorspace-independent and
 * resolve exactly without conversion math.
 */
export function computeColorMix(inner, varMap) {
  const parts = splitTopLevel(inner, ',');
  if (parts.length !== 3) return null;
  const spaceMatch = /^in\s+([a-z0-9-]+)$/.exec(parts[0].trim().toLowerCase());
  if (!spaceMatch) return null;
  const space = spaceMatch[1];
  const first = parseMixArg(parts[1]);
  const second = parseMixArg(parts[2]);
  if (!first || !second) return null;
  const r1 = resolveWeight(first.weightToken, varMap);
  const r2 = resolveWeight(second.weightToken, varMap);
  if ((first.weightToken !== null && r1 === null) || (second.weightToken !== null && r2 === null)) return null;
  let [w1, w2] = [r1, r2];
  if (w1 === null && w2 === null) [w1, w2] = [0.5, 0.5];
  else if (w1 === null) w1 = 1 - w2;
  else if (w2 === null) w2 = 1 - w1;
  const sum = w1 + w2;
  if (sum > 1) {
    w1 /= sum;
    w2 /= sum;
  }
  const c1 = parseColor(first.color, varMap);
  const c2 = parseColor(second.color, varMap);
  if (!c1 || !c2) return null;
  if (space !== 'srgb' && c1[3] > 0 && c2[3] > 0) {
    // Two opaque colors in a non-sRGB space need that space's math; only
    // srgb/oklab-family inputs are convertible here, and oklab inputs were
    // already converted to sRGB above — mixing them in sRGB instead of
    // their nominal space is an approximation, but every real mix in the
    // build pairs an opaque color with `transparent` (exact, below).
    if (space !== 'oklab' && space !== 'oklch') return null;
  }
  // Premultiplied lerp; weights summing below 1 leave a transparent
  // remainder, which the premultiplied form expresses as alpha < 1.
  const alpha = Number((c1[3] * w1 + c2[3] * w2).toFixed(6));
  if (alpha <= 0) return [0, 0, 0, 0];
  return [
    clamp255((c1[0] * c1[3] * w1 + c2[0] * c2[3] * w2) / alpha),
    clamp255((c1[1] * c1[3] * w1 + c2[1] * c2[3] * w2) / alpha),
    clamp255((c1[2] * c1[3] * w1 + c2[2] * c2[3] * w2) / alpha),
    alpha,
  ];
}

/**
 * Find top-level `fn(` call spans in a declaration value. Returns
 * [{ fn, inner, start, end }] with end past the closing paren.
 */
function findFuncCalls(value, names) {
  const calls = [];
  const lower = value.toLowerCase();
  for (const name of names) {
    const needle = `${name}(`;
    let from = 0;
    for (;;) {
      const at = lower.indexOf(needle, from);
      if (at === -1) break;
      const before = at === 0 ? '' : lower[at - 1];
      if (/[a-z0-9_-]/.test(before)) {
        from = at + needle.length;
        continue;
      }
      let depth = 1;
      let i = at + needle.length;
      while (i < value.length && depth > 0) {
        if (value[i] === '(') depth += 1;
        else if (value[i] === ')') depth -= 1;
        i += 1;
      }
      if (depth === 0) calls.push({ fn: name, inner: value.slice(at + needle.length, i - 1), start: at, end: i });
      from = i;
    }
  }
  return calls.sort((a, b) => a.start - b.start);
}

const MODERN_COLOR_FNS = ['color-mix', 'oklch', 'oklab', 'lab', 'lch', 'color'];

/**
 * Rewrite every modern color function in a declaration value to its
 * Safari 13-safe equivalent. Returns { value, unresolved } where value is
 * null when nothing needed rewriting. `lab()`/`lch()`/`color()` have no
 * converter here and count as unresolved (warned, hand-fixed).
 */
export function fallbackColorValue(value, varMap) {
  const calls = [
    ...findFuncCalls(value, MODERN_COLOR_FNS),
    ...findFuncCalls(value, ['rgb', 'rgba', 'hsl', 'hsla']).filter(
      (call) => call.inner.includes('/') || !call.inner.includes(','),
    ),
  ].sort((a, b) => a.start - b.start);
  if (calls.length === 0) return { value: null, unresolved: [] };
  const unresolved = [];
  let out = '';
  let at = 0;
  for (const call of calls) {
    if (call.start < at) continue; // nested inside an already-handled call
    let replacement = null;
    if (call.fn === 'color-mix') {
      const mixed = computeColorMix(call.inner, varMap);
      if (mixed) replacement = formatColor(mixed);
    } else if (call.fn === 'lab' || call.fn === 'lch' || call.fn === 'color') {
      replacement = null;
    } else {
      const parsed = parseColor(`${call.fn}(${call.inner})`, varMap);
      if (parsed) replacement = formatColor(parsed);
    }
    if (replacement === null) unresolved.push(value.slice(call.start, call.end));
    out += value.slice(at, call.start) + (replacement ?? value.slice(call.start, call.end));
    at = call.end;
  }
  out += value.slice(at);
  return { value: out, unresolved };
}

/* ------------------------------------------------------------------ */
/* Shorthand expansion                                                 */
/* ------------------------------------------------------------------ */

/** Expand `inset: <1-4 values>` to [top, right, bottom, left] values. */
function expandBoxSides(value) {
  const parts = splitSpaces(value);
  if (parts.length < 1 || parts.length > 4) return null;
  const [top, right = top, bottom = top, left = right] = parts;
  return { top, right, bottom, left };
}

/** Expand `inset-inline: <1-2 values>` to [left, right] (LTR site). */
function expandInlinePair(value) {
  const parts = splitSpaces(value);
  if (parts.length < 1 || parts.length > 2) return null;
  return { left: parts[0], right: parts.length === 2 ? parts[1] : parts[0] };
}

/** Expand `inset-block: <1-2 values>` to [top, bottom]. */
function expandBlockPair(value) {
  const parts = splitSpaces(value);
  if (parts.length < 1 || parts.length > 2) return null;
  return { top: parts[0], bottom: parts.length === 2 ? parts[1] : parts[0] };
}

const LOGICAL_EXPANSIONS = {
  inset: (value) => {
    const sides = expandBoxSides(value);
    if (!sides) return null;
    return [
      ['top', sides.top],
      ['right', sides.right],
      ['bottom', sides.bottom],
      ['left', sides.left],
    ];
  },
  'inset-inline': (value) => {
    const pair = expandInlinePair(value);
    if (!pair) return null;
    return [
      ['left', pair.left],
      ['right', pair.right],
    ];
  },
  'inset-block': (value) => {
    const pair = expandBlockPair(value);
    if (!pair) return null;
    return [
      ['top', pair.top],
      ['bottom', pair.bottom],
    ];
  },
  'margin-inline': (value) => {
    const pair = expandInlinePair(value);
    if (!pair) return null;
    return [
      ['margin-left', pair.left],
      ['margin-right', pair.right],
    ];
  },
  'margin-block': (value) => {
    const pair = expandBlockPair(value);
    if (!pair) return null;
    return [
      ['margin-top', pair.top],
      ['margin-bottom', pair.bottom],
    ];
  },
  'padding-inline': (value) => {
    const pair = expandInlinePair(value);
    if (!pair) return null;
    return [
      ['padding-left', pair.left],
      ['padding-right', pair.right],
    ];
  },
  'padding-block': (value) => {
    const pair = expandBlockPair(value);
    if (!pair) return null;
    return [
      ['padding-top', pair.top],
      ['padding-bottom', pair.bottom],
    ];
  },
};

const GRID_GAP_ALIAS = { gap: 'grid-gap', 'row-gap': 'grid-row-gap', 'column-gap': 'grid-column-gap' };

/* ------------------------------------------------------------------ */
/* Flex gap fallback                                                   */
/* ------------------------------------------------------------------ */

/** Split a `gap` value into { row, column } components (parens-aware). */
function splitGapValue(prop, value) {
  if (prop === 'row-gap') return { row: value, column: null };
  if (prop === 'column-gap') return { row: null, column: value };
  const parts = splitSpaces(value);
  if (parts.length === 1) return { row: parts[0], column: parts[0] };
  if (parts.length === 2) return { row: parts[0], column: parts[1] };
  return { row: null, column: null };
}

/**
 * Ancestor at-rule chain of a rule, outermost first, as [{ name, params }].
 * Only conditional group rules (@media/@supports/@container) qualify —
 * keyframes selectors and font faces never reach here (no gap/inset).
 */
function ancestorChain(rule) {
  const chain = [];
  let node = rule.parent;
  while (node && node.type === 'atrule') {
    chain.unshift({ name: node.name, params: node.params });
    node = node.parent;
  }
  return chain;
}

function chainKey(chain) {
  return chain.map((link) => `@${link.name} ${link.params}`).join(' && ');
}

function describeRule(rule, source) {
  const selector = rule.selector.replace(/\s+/g, ' ');
  return `${source} :: ${selector.length > 80 ? `${selector.slice(0, 77)}...` : selector}`;
}

/**
 * True when the declarations immediately before `decl` equal `pairs`
 * ([prop, value] each, in order). Makes the transform idempotent: a
 * re-run sees its own fallbacks and inserts nothing. Author-written
 * pairs identical to the generated ones are equally (and correctly)
 * left alone.
 */
function precededBy(decl, pairs) {
  let node = decl.prev();
  for (let i = pairs.length - 1; i >= 0; i -= 1) {
    if (node?.type !== 'decl' || node.prop.toLowerCase() !== pairs[i][0] || node.value !== pairs[i][1]) {
      return false;
    }
    node = node.prev();
  }
  return true;
}

/* ------------------------------------------------------------------ */
/* Main transform                                                      */
/* ------------------------------------------------------------------ */

/**
 * Gap-bearing selectors that intentionally get no generated margin
 * fallback, so the transform stays silent for them:
 * - The four BEM flex overrides carry co-located hand fallbacks instead
 *   (see the `@supports not (inset: 0)` blocks beside their rules, pinned
 *   by tests/html/safari13-compat.test.ts).
 * - The two working-on grid overrides restyle grid gaps (display:grid
 *   from the `.c-grid` base, which shares no suffix text); grid gap works
 *   in Safari 13, so there is nothing to fall back to.
 */
const HANDLED_GAP_SELECTORS = new Set([
  '.hues-player--header',
  '.hues-card-rail--tight',
  '.hues-rail-end--center',
  '.hues-rail-end--stack',
  '.working-on .c-grid--2',
  '.working-on .c-grid--3',
]);

/**
 * Tailwind gap utilities (`.gap-4`, `.gap-x-3`, `.lg\:gap-8`): single-class
 * selectors with no layout context, so flex direction is unknowable and no
 * margin fallback can be generated. They exist only in the admin asset;
 * the transform counts them into one summary warning instead of warning
 * per utility. (Accepted: the admin dashboard keeps working in Safari 13
 * with collapsed flex spacing; every public layout gets real fallbacks.)
 */
const GAP_UTILITY_PATTERN = /^\.(?:[a-z0-9]+\\:)*gap(?:-[xy])?(?:-|$|\\:)/;

/**
 * Learn display/flex-direction per (context, selector) from a parsed
 * stylesheet. Later declarations win within a context, mirroring the
 * cascade. Returns { byContext, global }.
 */
export function collectDisplayMaps(root) {
  const byContext = new Map();
  const global = new Map();
  const record = (map, selector, patch) => {
    for (const sel of splitSelectors(selector)) {
      map.set(sel, { ...(map.get(sel) ?? {}), ...patch });
    }
  };
  root.walkRules((rule) => {
    let display = null;
    let dir = null;
    rule.walkDecls((decl) => {
      if (decl.prop === 'display') display = decl.value.trim().toLowerCase();
      if (decl.prop === 'flex-direction') dir = decl.value.trim().toLowerCase().split(' ')[0];
    });
    if (display === null && dir === null) return;
    const patch = {};
    if (display !== null) patch.display = display;
    if (dir !== null) patch.dir = dir;
    const key = chainKey(ancestorChain(rule));
    if (!byContext.has(key)) byContext.set(key, new Map());
    record(byContext.get(key), rule.selector, patch);
    record(global, rule.selector, patch);
  });
  return { byContext, global };
}

/**
 * Transform one stylesheet. `varMap` maps custom-property names (with the
 * leading `--`) to raw values, gathered across ALL shipped stylesheets;
 * `sharedDisplay` is the merged cross-asset selector display map (see
 * collectDisplayMaps), consulted after the file's own map.
 * @param {string} cssText
 * @param {{ varMap?: Object<string, string>, source?: string, sharedDisplay?: Map<string, { display?: string, dir?: string }> }} [opts]
 * @returns {{ css: string, warnings: string[] }}
 */
export function transformCss(cssText, { varMap = {}, source = '<css>', sharedDisplay = new Map() } = {}) {
  const warnings = [];
  const warn = (message) => warnings.push(`${source}: ${message}`);
  const root = postcss.parse(cssText);

  // Idempotency: drop previously generated blocks before regenerating
  // (collected first, removed after the walk).
  const stale = [];
  root.walkAtRules('supports', (atRule) => {
    if (atRule.params.trim() === SUPPORTS_GATE && atRule.first?.type === 'comment' && atRule.first.text === MARKER) {
      stale.push(atRule);
    }
  });
  for (const atRule of stale) atRule.remove();

  // Pass 1: learn display/flex-direction per (context, selector) so gap
  // overrides (whose display lives in another rule or asset) resolve.
  const { byContext: displayByContext, global: displayGlobal } = collectDisplayMaps(root);

  // Pass 2: declaration rewrites + gap candidate collection. The decl
  // list is snapshotted first: cloneBefore during a live walk would
  // revisit the original declaration forever.
  const gapCandidates = [];
  const decls = [];
  root.walkDecls((decl) => decls.push(decl));
  for (const decl of decls) {
    const prop = decl.prop.toLowerCase();
    const rule = decl.parent;
    // Declarations directly under at-rules (@font-face descriptors, page
    // margins) carry no layout/color fallbacks of interest — skip them.
    if (rule?.type !== 'rule') continue;

    // 1+2. Logical shorthand -> physical longhands first, original kept.
    const expand = LOGICAL_EXPANSIONS[prop];
    if (expand) {
      const longhands = expand(decl.value);
      if (!longhands) {
        warn(`cannot expand ${prop}: ${decl.value} (${describeRule(rule, source)})`);
      } else if (!precededBy(decl, longhands)) {
        for (const [name, value] of longhands) {
          decl.cloneBefore({ prop: name, value });
        }
      }
    }

    // 3. grid-gap alias first (same property family, same value).
    if (Object.hasOwn(GRID_GAP_ALIAS, prop) && !precededBy(decl, [[GRID_GAP_ALIAS[prop], decl.value]])) {
      decl.cloneBefore({ prop: GRID_GAP_ALIAS[prop] });
    }

    // 6. Vendor prefixes Safari 13 still needs.
    if (
      prop === 'position' &&
      decl.value.trim().toLowerCase() === 'sticky' &&
      !precededBy(decl, [['position', '-webkit-sticky']])
    ) {
      decl.cloneBefore({ prop: 'position', value: '-webkit-sticky' });
    }
    if (prop === 'backdrop-filter' && !precededBy(decl, [['-webkit-backdrop-filter', decl.value]])) {
      decl.cloneBefore({ prop: '-webkit-backdrop-filter' });
    }

    // 4. Modern color functions -> computed comma-syntax duplicate first.
    // The rule's own custom properties (Tailwind per-utility vars like
    // --tw-shadow-alpha) shadow the global map for this declaration.
    if (decl.value.includes('(')) {
      let localMap = varMap;
      const ownVars = {};
      let hasOwn = false;
      rule.walkDecls((own) => {
        if (own.prop.startsWith('--')) {
          ownVars[own.prop] = own.value;
          hasOwn = true;
        }
      });
      if (hasOwn) localMap = { ...varMap, ...ownVars };
      const { value, unresolved } = fallbackColorValue(decl.value, localMap);
      if (value !== null) {
        if (unresolved.length > 0) {
          warn(`unresolved color in ${prop}: ${unresolved.join(' | ')} (${describeRule(rule, source)})`);
        } else if (!precededBy(decl, [[prop, value]])) {
          decl.cloneBefore({ prop: decl.prop, value });
        }
      }
    }

    // 5. Flex gap candidates (margins emitted after the walk).
    if (Object.hasOwn(GRID_GAP_ALIAS, prop)) {
      gapCandidates.push({ rule, prop, value: decl.value, important: decl.important });
    }
  }

  // Pass 3: flex-gap margin rules, grouped by ancestor chain.
  const groups = new Map(); // chainKey -> { chain, rules: AtRule[] }
  let gapUtilSkips = 0;
  for (const { rule, prop, value, important } of gapCandidates) {
    const trimmed = value.trim().toLowerCase();
    if (trimmed === 'normal') continue;
    const key = chainKey(ancestorChain(rule));
    const contextMap = displayByContext.get(key) ?? new Map();
    const selectors = splitSelectors(rule.selector);
    // A multi-selector rule may mix flex and grid subjects; resolve and
    // emit per selector.
    const perSelector = new Map(); // selector -> margin rule (dedupes repeats)
    for (const sel of selectors) {
      let display = null;
      let dir = null;
      rule.walkDecls((decl) => {
        if (decl.prop === 'display') display = decl.value.trim().toLowerCase();
        if (decl.prop === 'flex-direction') dir = decl.value.trim().toLowerCase().split(' ')[0];
      });
      // Exact match first; else the subject (last compound selector):
      // `.shell:has(.player) .pill ul` is laid out by `.pill ul`'s rule.
      // Emission still uses the full selector, preserving the cascade.
      const lookup = (key) => contextMap.get(key) ?? displayGlobal.get(key) ?? sharedDisplay.get(key);
      let known = lookup(sel);
      if (!known) {
        // Try progressively longer trailing compounds: the subject of
        // `.shell:has(.player) .pill ul` may be keyed as `.pill ul`.
        const compounds = splitSpaces(sel).filter((part) => part !== '>' && part !== '+' && part !== '~');
        for (let i = compounds.length - 1; i >= 0 && !known; i -= 1) {
          const suffix = compounds.slice(i).join(' ');
          if (suffix !== sel) known = lookup(suffix);
        }
      }
      if (display === null) display = known?.display ?? null;
      if (dir === null) dir = known?.dir ?? 'row';
      if (display === null || (!display.includes('flex') && !display.includes('grid'))) {
        if (GAP_UTILITY_PATTERN.test(sel)) {
          gapUtilSkips += 1;
          continue;
        }
        if (!HANDLED_GAP_SELECTORS.has(sel)) {
          warn(`gap without known flex/grid display, no margin fallback: ${prop}: ${value} (${source} :: ${sel})`);
        }
        continue;
      }
      if (display.includes('grid') && !display.includes('flex')) continue; // grid gap works in Safari 13
      const { row, column } = splitGapValue(prop, value);
      // A cross-axis-only declaration is redundant when the same rule
      // carries the main-axis gap too (its margin fallback covers the
      // container); only a lone cross-axis gap needs a hand fallback.
      const siblingGaps = new Set();
      rule.walkDecls((decl) => {
        if (Object.hasOwn(GRID_GAP_ALIAS, decl.prop.toLowerCase())) siblingGaps.add(decl.prop.toLowerCase());
      });
      let marginProp = null;
      let marginValue = null;
      if (dir === 'row' || dir === 'row-reverse') {
        if (column === null) {
          if (siblingGaps.has('column-gap') || siblingGaps.has('gap')) continue;
          warn(`row flex with only row-gap, needs a hand fallback: ${source} :: ${sel}`);
          continue;
        }
        marginProp = dir === 'row' ? 'margin-left' : 'margin-right';
        marginValue = column;
      } else if (dir === 'column' || dir === 'column-reverse') {
        if (row === null) {
          if (siblingGaps.has('row-gap') || siblingGaps.has('gap')) continue;
          warn(`column flex with only column-gap, needs a hand fallback: ${source} :: ${sel}`);
          continue;
        }
        marginProp = dir === 'column' ? 'margin-top' : 'margin-bottom';
        marginValue = row;
      } else {
        warn(`unknown flex-direction "${dir}", no margin fallback: ${source} :: ${sel}`);
        continue;
      }
      const marginRule = postcss.rule({ selector: `${sel} > * + *` });
      marginRule.append(postcss.decl({ prop: marginProp, value: marginValue, important }));
      perSelector.set(sel, marginRule);
    }
    if (perSelector.size === 0) continue;
    if (!groups.has(key)) groups.set(key, { chain: ancestorChain(rule), rules: [] });
    groups.get(key).rules.push(...perSelector.values());
  }
  if (gapUtilSkips > 0) {
    warn(
      `${gapUtilSkips} tailwind gap utilities without layout context ` +
        `(direction unknowable, no margin fallback; admin only, accepted)`,
    );
  }

  // Pass 4: `@property` initial-values as plain `:root` values (item 6).
  // Safari 13 drops `@property`, so registered-but-unset variables would
  // resolve empty there; the same initial as a :root value keeps every
  // use resolving identically. Modern engines see the same value from
  // both, so rendering is unchanged. Self-stabilizing: a re-run finds
  // the generated values declared and emits nothing.
  const registered = new Map();
  root.walkAtRules('property', (atRule) => {
    const name = atRule.params.trim().split(/\s/, 1)[0];
    if (name === undefined || !name.startsWith('--')) return;
    atRule.walkDecls('initial-value', (decl) => {
      if (!registered.has(name)) registered.set(name, decl.value);
    });
  });
  if (registered.size > 0) {
    const declared = new Set();
    root.walkRules((rule) => {
      if (!splitSelectors(rule.selector).includes(':root')) return;
      rule.walkDecls((decl) => {
        if (decl.prop.startsWith('--')) declared.add(decl.prop);
      });
    });
    const missing = [...registered].filter(([name]) => !declared.has(name));
    if (missing.length > 0) {
      const fallbackRoot = postcss.rule({ selector: ':root' });
      for (const [name, initial] of missing) fallbackRoot.append(postcss.decl({ prop: name, value: initial }));
      root.append(fallbackRoot);
    }
  }

  if (groups.size > 0) {
    const supports = postcss.atRule({ name: 'supports', params: SUPPORTS_GATE });
    supports.append(postcss.comment({ text: MARKER }));
    for (const { chain, rules } of groups.values()) {
      let host = supports;
      for (const link of chain) {
        const wrapper = postcss.atRule({ name: link.name, params: link.params });
        host.append(wrapper);
        host = wrapper;
      }
      for (const rule of rules) host.append(rule);
    }
    root.append(supports);
  }

  return { css: root.toString(), warnings };
}

/**
 * Collect raw custom-property values from :root / [data-theme] rules (plus
 * bare-`*` rules, which is where Tailwind keeps its --tw-* defaults like
 * --tw-shadow-alpha) into `varMap`. First definition wins: base tokens beat
 * theme overrides for fallback purposes — always a real token color.
 */
export function collectVars(root, varMap) {
  root.walkRules((rule) => {
    const selectors = splitSelectors(rule.selector);
    if (!selectors.some((sel) => sel === ':root' || sel === '*' || sel.startsWith('[data-theme'))) return;
    rule.walkDecls((decl) => {
      if (decl.prop.startsWith('--') && !Object.hasOwn(varMap, decl.prop)) {
        varMap[decl.prop] = decl.value;
      }
    });
  });
}

function runCli() {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const files = fg.sync('dist/client/**/*.css', { cwd: root, absolute: true });
  if (files.length === 0) {
    console.error('safari13-css: no dist/client CSS found — run `vike build` first.');
    process.exit(1);
  }
  // Global maps first (var() refs and gap-override display cross assets).
  const varMap = {};
  const sharedDisplay = new Map();
  const parsed = files.map((file) => ({ file, root: postcss.parse(readFileSync(file, 'utf8')) }));
  for (const { root: parsedRoot } of parsed) {
    collectVars(parsedRoot, varMap);
    // First asset wins per selector: shared/base sheets sort before
    // route sheets, so base display beats later overrides here.
    for (const [selector, info] of collectDisplayMaps(parsedRoot).global) {
      if (!sharedDisplay.has(selector)) sharedDisplay.set(selector, info);
    }
  }
  let totalWarnings = 0;
  for (const { file, root: parsedRoot } of parsed) {
    const source = file.replace(`${root}/`, '');
    const { css, warnings } = transformCss(parsedRoot.toString(), { varMap, source, sharedDisplay });
    for (const warning of warnings) console.log(`safari13-css warning: ${warning}`);
    totalWarnings += warnings.length;
    writeFileSync(file, css);
  }
  console.log(`safari13-css: transformed ${files.length} stylesheets (${totalWarnings} warnings).`);
}

const invokedAsScript = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (invokedAsScript) runCli();
