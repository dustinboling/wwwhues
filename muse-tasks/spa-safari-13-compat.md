# Safari 13.1.2 rendering compatibility (Dustin, 2026-12-16)

Dustin reports hues.flowers "is not rendering very well" in Safari
13.1.2 (2020-era Safari — old Macs/iPads). A source scan on main today
shows why; the site uses several CSS features Safari 13 does not
support at all, so those declarations are silently dropped:

- `color-mix(` — 74 uses. Unsupported until Safari 16.2. Colors
  computed this way vanish (transparent/inherited) in Safari 13.
- `inset` shorthand (Tailwind `inset-*` utilities) — 91 uses.
  Unsupported until Safari 14.1: absolutely-positioned elements lose
  their placement where only the shorthand is set.
- Flex `gap` (Tailwind `gap-*`) — 78 uses. Flexbox gap unsupported
  until Safari 14.5 (grid gap is fine): flex rows/columns collapse
  their spacing.
- `aspect-ratio` — 10 uses. Unsupported until Safari 15: plates and
  media boxes lose their proportions.
- `@container` queries — 9 uses. Unsupported until Safari 16: any
  layout adjustments inside them never happen.
- `@property` — 21 uses. Unsupported until Safari 16.4: registered
  custom-property behavior (notably transitions) is lost; plain
  custom-property values still resolve.

## Goal

The site renders WELL in Safari 13.1.2 — layout intact, spacing
right, real colors everywhere, proportions held, content fully
readable and usable — with ZERO change to how it renders in modern
browsers. Pixel parity on the old engine is not the goal; a complete,
correct, good-looking page is.

## Required approach

Use cascade/`@supports` fallbacks so modern browsers keep today's
exact rendering (visual baselines must NOT move):

1. **inset**: shipped CSS must not rely on the bare `inset:` shorthand
   — expand to longhands (top/right/bottom/left) in the emitted CSS,
   via the build pipeline (a transform step) or source changes,
   whichever fits the repo's existing setup with least duplication.
2. **color-mix**: every `color-mix()` declaration in shipped CSS is
   preceded, for the same property, by a static fallback color that
   Safari 13 will use (it drops the color-mix line and keeps the
   fallback). Where both mixed colors are static tokens, precompute
   the mixed value; where a mix involves transparency over an unknown
   background, choose the nearest solid token color as the fallback.
3. **Flex gap**: flex layouts whose spacing comes from `gap` get a
   fallback that produces the same spacing in Safari 13 (e.g. an
   `@supports not (gap: 1px)`-style margin technique, or restructuring
   that specific layout onto grid, whose gap Safari 13 supports).
   Cover at minimum: site header, phone tab bar, header player, home
   cards, dahlias filter rail, season grids, footer.
4. **aspect-ratio**: each use gets fallback sizing under
   `@supports not (aspect-ratio: 1/1)` (explicit dimensions or the
   padding technique) so plates/media hold proportion.
5. **Container queries**: each `@container` rule gets an equivalent
   non-query fallback so the layout is complete without it (the
   fallback may be the layout the query was adjusting FROM, when that
   layout is itself complete and correct at the affected sizes).
6. **@property**: verify every registered property also has a plain
   `:root` value so unregistered use in Safari 13 resolves to the
   same value; fix any that do not.
7. **JavaScript**: pin the bundle's syntax target to Safari 13.1
   (esbuild/bundler target), and audit the shipped bundle for runtime
   APIs Safari 13.1 lacks — logical assignment operators,
   `String.prototype.replaceAll`, `Array.prototype.at`,
   `Object.hasOwn`, `structuredClone`, `Promise.any`, RegExp
   lookbehind. Rewrite or polyfill the hits (expected to be few);
   the player, forms, and games entry points must run.
8. **Regression guard**: add an automated check (in the existing
   content/deployed test family) that scans the BUILT css/js output
   for the banned patterns above (bare inset shorthand without
   longhands, color-mix without a preceding fallback, the listed JS
   APIs) so this cannot silently regress.

## Non-goals

- No redesign, no copy changes, no layout changes on modern browsers.
- The tab-bar disc's standalone `rotate`/`scale` animation
  properties are unsupported in Safari 13 — the disc simply resting
  still there is acceptable; its static position must be correct.

## Tests and gate

- The standard gate is the dispatch's verify_command, run in the
  foreground stage by stage. Visual baselines must not move; if one
  does, that is a defect to explain in the PR body, not a
  regeneration to sneak in.
- The new regression check runs as part of the gate's test stages.

## Execution rules

- Approval: Dustin's standing auto-approval covers running this repo's
  own code for gates, builds, and tests — proceed without waiting on
  approval prompts (the run is headless regardless).
- Implement first; checkpoint-push as soon as typecheck passes; never
  end a turn waiting on a backgrounded command.
- Never touch `.github/workflows/*`.
- The @hues packages are the in-repo `file:packages/...` lift — never
  route them to a registry, never pin registry versions.
- Commit hygiene: stage files by explicit path only. Recent runs swept
  sandbox-residue dotfiles (.claude, .envrc, .gemini, .mcp.json,
  .tbh-sandbox-mountpoint markers) into their commits — that residue
  must not appear in this PR's diff.
