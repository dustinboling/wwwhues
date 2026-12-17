import { describe, expect, it } from 'vitest'
import { computeColorMix, fallbackColorValue, formatColor, parseColor, transformCss } from '../../scripts/safari13-css.mjs'

// Unit coverage for the Safari 13.1 fallback transform (scripts/safari13-css.mjs):
// every fallback must be inert in modern browsers (same-value duplicate
// BEFORE the original, or margin rules behind `@supports not (inset: 0)`).
describe('parseColor', () => {
  it('parses hex, keywords, and comma rgb()', () => {
    expect(parseColor('#b08d37', {})).toEqual([176, 141, 55, 1])
    expect(parseColor('#fff', {})).toEqual([255, 255, 255, 1])
    expect(parseColor('transparent', {})).toEqual([0, 0, 0, 0])
    expect(parseColor('white', {})).toEqual([255, 255, 255, 1])
    expect(parseColor('rgba(255, 255, 255, 0.85)', {})).toEqual([255, 255, 255, 0.85])
  })

  it('parses space/slash rgb() and hsl()', () => {
    expect(parseColor('rgb(0 0 0 / 0.05)', {})).toEqual([0, 0, 0, 0.05])
    expect(parseColor('hsl(0 0% 0% / 50%)', {})).toEqual([0, 0, 0, 0.5])
    expect(parseColor('hsl(120, 100%, 25%)', {})).toEqual([0, 128, 0, 1])
  })

  it('resolves var() chains, fallbacks, and rejects cycles/currentColor', () => {
    const varMap = { '--a': 'var(--b)', '--b': '#ff0000' }
    expect(parseColor('var(--a)', varMap)).toEqual([255, 0, 0, 1])
    expect(parseColor('var(--missing, #00ff00)', varMap)).toEqual([0, 255, 0, 1])
    expect(parseColor('var(--missing)', varMap)).toBeNull()
    expect(parseColor('currentColor', varMap)).toBeNull()
    expect(parseColor('var(--a)', { '--a': 'var(--a)' })).toBeNull()
  })

  it('parses oklch anchors', () => {
    expect(parseColor('oklch(1 0 0)', {})).toEqual([255, 255, 255, 1])
    expect(parseColor('oklch(0 0 0)', {})).toEqual([0, 0, 0, 1])
  })
})

describe('formatColor', () => {
  it('emits hex when opaque, comma rgba() otherwise (Safari 13 syntax)', () => {
    expect(formatColor([176, 141, 55, 1])).toBe('#b08d37')
    expect(formatColor([176, 141, 55, 0.35])).toBe('rgba(176, 141, 55, 0.35)')
    expect(formatColor([0, 0, 0, 0.0500001])).toBe('rgba(0, 0, 0, 0.05)')
  })
})

describe('computeColorMix', () => {
  const varMap = { '--ref-color-gold-2': '#b08d37' }

  it('mixes a static color against transparent exactly', () => {
    // 35% gold over transparent = gold at 35% alpha (colorspace-free).
    expect(computeColorMix('in srgb, #b08d37 35%, transparent', {})).toEqual([176, 141, 55, 0.35])
  })

  it('resolves var() inputs', () => {
    expect(computeColorMix('in srgb, var(--ref-color-gold-2) 60%, transparent', varMap)).toEqual([
      176, 141, 55, 0.6,
    ])
  })

  it('mixes two opaque colors in srgb', () => {
    expect(computeColorMix('in srgb, #ff0000 50%, #0000ff 50%', {})).toEqual([128, 0, 128, 1])
  })

  it('defaults omitted percentages to 50/50', () => {
    expect(computeColorMix('in srgb, #ffffff, #000000', {})).toEqual([128, 128, 128, 1])
  })

  it('rejects three-color mixes and unknown spaces', () => {
    expect(computeColorMix('in srgb, red, green, blue', {})).toBeNull()
    expect(computeColorMix('in foo, red, blue', {})).toBeNull()
  })

  it('unsquashes minified var() weights (no space before the percent)', () => {
    const varMap = { '--color-lime-900': '#3f6212' }
    expect(computeColorMix('in oklab, var(--color-lime-900)60%, transparent', varMap)).toEqual([63, 98, 18, 0.6])
  })

  it('resolves nested mixes with var weights', () => {
    const varMap = { '--color-black': '#000000', '--tw-shadow-alpha': '20%' }
    expect(
      computeColorMix(
        'in oklab, color-mix(in oklab, var(--color-black)20%, transparent)var(--tw-shadow-alpha), transparent',
        varMap,
      ),
    ).toEqual([0, 0, 0, 0.04])
  })
})

describe('fallbackColorValue', () => {
  it('rewrites every color-mix() in a compound value', () => {
    const { value, unresolved } = fallbackColorValue(
      '0 0 0 1px color-mix(in srgb, #b08d37 70%, transparent), 0 1px 2px 0 rgb(0 0 0 / 0.05)',
      {},
    )
    expect(unresolved).toEqual([])
    expect(value).toBe('0 0 0 1px rgba(176, 141, 55, 0.7), 0 1px 2px 0 rgba(0, 0, 0, 0.05)')
  })

  it('returns null when nothing needs rewriting', () => {
    expect(fallbackColorValue('rgba(255, 255, 255, 0.85)', {}).value).toBeNull()
    expect(fallbackColorValue('#b08d37', {}).value).toBeNull()
  })

  it('reports unresolvable colors without a fallback', () => {
    const { unresolved } = fallbackColorValue('color-mix(in srgb, currentColor 50%, white)', {})
    expect(unresolved).toHaveLength(1)
  })
})

describe('transformCss', () => {
  it('expands inset to longhands, keeping the original after', () => {
    const { css, warnings } = transformCss('.a{position:absolute;inset:0}', {})
    expect(warnings).toEqual([])
    expect(css).toBe('.a{position:absolute;top:0;right:0;bottom:0;left:0;inset:0}')
  })

  it('expands two-value inset and logical shorthands', () => {
    const { css } = transformCss('.a{inset:4px 8px}.b{margin-inline:auto}.c{padding-block:1px 2px}', {})
    expect(css).toContain('.a{top:4px;right:8px;bottom:4px;left:8px;inset:4px 8px}')
    expect(css).toContain('.b{margin-left:auto;margin-right:auto;margin-inline:auto}')
    expect(css).toContain('.c{padding-top:1px;padding-bottom:2px;padding-block:1px 2px}')
  })

  it('prefixes sticky and backdrop-filter', () => {
    const { css } = transformCss('.a{position:sticky;backdrop-filter:blur(4px)}', {})
    expect(css).toBe('.a{position:-webkit-sticky;position:sticky;-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px)}')
  })

  it('prepends computed color fallbacks for the same property', () => {
    const { css, warnings } = transformCss(
      ':root{--ref-color-gold-2:#b08d37;--line:color-mix(in srgb, var(--ref-color-gold-2) 35%, transparent)}',
      { varMap: { '--ref-color-gold-2': '#b08d37' } },
    )
    expect(warnings).toEqual([])
    expect(css).toContain('--line:rgba(176, 141, 55, 0.35);--line:color-mix(in srgb, var(--ref-color-gold-2) 35%, transparent)')
  })

  it('adds grid-gap aliases and gated margin fallbacks for flex gap', () => {
    const { css, warnings } = transformCss('.row{display:flex;gap:12px}.col{display:flex;flex-direction:column;gap:8px}', {})
    expect(warnings).toEqual([])
    expect(css).toContain('.row{display:flex;grid-gap:12px;gap:12px}')
    expect(css).toContain('@supports not (inset: 0)')
    expect(css).toContain('.row > * + *{margin-left:12px}')
    expect(css).toContain('.col > * + *{margin-top:8px}')
  })

  it('uses the column component of two-value gaps for rows', () => {
    const { css } = transformCss('.r{display:flex;gap:4px 16px}', {})
    expect(css).toContain('.r > * + *{margin-left:16px}')
  })

  it('skips margin fallbacks for grid containers (grid gap works)', () => {
    const { css, warnings } = transformCss('.g{display:grid;gap:12px}', {})
    expect(warnings).toEqual([])
    expect(css).toContain('grid-gap:12px;gap:12px')
    expect(css).not.toContain('@supports')
  })

  it('resolves gap overrides through the subject display map', () => {
    const { css, warnings } = transformCss('.pill ul{display:flex;gap:8px}.wrap .pill ul{gap:4px}', {})
    expect(warnings).toEqual([])
    expect(css).toContain('.pill ul > * + *{margin-left:8px}')
    expect(css).toContain('.wrap .pill ul > * + *{margin-left:4px}')
  })

  it('warns on BEM-modifier gap overrides instead of guessing', () => {
    // `.rail--tight` shares no selector text with its base `.rail` rule;
    // these few get hand-written fallbacks in source (doubled specificity
    // so they win over the generated base fallback at any bundle order).
    const { css, warnings } = transformCss('.rail{display:flex;gap:16px}.rail--tight{gap:8px}', {})
    expect(warnings).toHaveLength(1)
    expect(css).toContain('.rail > * + *{margin-left:16px}')
    expect(css).not.toContain('.rail--tight > * + *')
  })

  it('skips lone cross-axis gaps silently when the main-axis gap is present', () => {
    const { css, warnings } = transformCss('.r{display:flex;flex-wrap:wrap;column-gap:24px;row-gap:8px}', {})
    expect(warnings).toEqual([])
    expect(css).toContain('.r > * + *{margin-left:24px}')
  })

  it('warns on gap with unknown display instead of guessing', () => {
    const { warnings } = transformCss('.mystery{gap:8px}', {})
    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toContain('no margin fallback')
  })

  it('preserves media ancestry inside the gated block', () => {
    const { css } = transformCss('@media (min-width:768px){.r{display:flex;gap:8px}}', {})
    expect(css).toContain('@supports not (inset: 0)')
    expect(css).toContain('@media (min-width:768px)')
    expect(css).toContain('.r > * + *{margin-left:8px}')
  })

  it("sees the rule's own custom properties when resolving colors", () => {
    const { css, warnings } = transformCss(
      '.s{--tw-shadow-alpha:20%;--tw-shadow-color:color-mix(in oklab, var(--color-black)var(--tw-shadow-alpha), transparent)}',
      { varMap: { '--color-black': '#000000' } },
    )
    expect(warnings).toEqual([])
    expect(css).toContain('--tw-shadow-color:rgba(0, 0, 0, 0.2)')
  })

  it('mirrors @property initials as plain :root values', () => {
    const { css, warnings } = transformCss('@property --tw-x{syntax:"*";inherits:false;initial-value:0}:root{--other:1px}', {})
    expect(warnings).toEqual([])
    expect(css).toContain(':root{--tw-x:0}')
  })

  it('consults the shared cross-asset display map for gap overrides', () => {
    const sharedDisplay = new Map([['.sheet-row', { display: 'flex', dir: 'row' }]])
    const { css, warnings } = transformCss('.more .sheet-row{gap:14px}', { sharedDisplay })
    expect(warnings).toEqual([])
    expect(css).toContain('.more .sheet-row > * + *{margin-left:14px}')
  })

  it('stays silent for the four hand-fallback gap overrides', () => {
    const { warnings } = transformCss('.hues-player--header{gap:4px}', {})
    expect(warnings).toEqual([])
  })

  it('is idempotent', () => {
    const once = transformCss('.r{display:flex;gap:8px}.a{inset:0}', {})
    const twice = transformCss(once.css, {})
    expect(twice.css).toBe(once.css)
    expect(twice.warnings).toEqual([])
  })
})
