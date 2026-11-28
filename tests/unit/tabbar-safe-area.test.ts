import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Tab-bar safe-area backdrop (Dustin 2026-11-28, production vs staging):
// staging painted nothing under the plate — on a home-indicator iPhone
// the ~34px strip below the plate was transparent and page content
// scrolled visibly beneath the bar. Production paints a full-width paper
// backdrop from the panel top (y=47px) through the safe-area strip to
// the screen's bottom edge (src/app/m/TabBar.tsx). Every automated
// environment reports a 0px safe-area inset, so no browser here can see
// the strip: this pins the shipped structure statically, on the BUILT
// kit stylesheet (not the source), plus a forced-inset browser page in
// tests/visual/tabbar-safe-area.visual.spec.ts that proves the shape
// paints the strip when the inset is nonzero. Verification route: CSS
// assertion + forced-inset page (no CDP safe-area override in the
// harness browsers).

const ROOT = new URL('../..', import.meta.url)

function builtCss(): string {
  const url = new URL('packages/ui/dist/styles.css', ROOT)
  if (!existsSync(url)) {
    throw new Error('Missing packages/ui/dist/styles.css: run npm run build:app:deps first.')
  }
  return readFileSync(url, 'utf8')
}

function builtTokens(): string {
  const url = new URL('packages/tokens/dist/tokens.css', ROOT)
  if (!existsSync(url)) {
    throw new Error('Missing packages/tokens/dist/tokens.css: run npm run build:app:deps first.')
  }
  return readFileSync(url, 'utf8')
}

/** The declaration block of the first rule whose selector line is exactly `selector {`. */
function ruleBlock(css: string, selector: string): string {
  const start = css.indexOf(`${selector} {`)
  expect(start, `rule ${selector} exists in the built stylesheet`).toBeGreaterThanOrEqual(0)
  const end = css.indexOf('}', start)
  return css.slice(start, end)
}

const CSS = builtCss()
const TOKENS = builtTokens()

describe('tab-bar safe-area backdrop (built stylesheet)', () => {
  it('paints a full-width paper backdrop from the panel top to the container bottom edge', () => {
    // Absolutely positioned against the container's padding box: top at
    // the panel token, bottom:0 at the padding-box bottom edge — which
    // the safe-area padding pushes to the viewport bottom (pinned below).
    const backdrop = ruleBlock(CSS, '.hues-tabbar::before')
    expect(backdrop).toContain('content: "";')
    expect(backdrop).toContain('position: absolute;')
    expect(backdrop).toContain('right: 0;')
    expect(backdrop).toContain('bottom: 0;')
    expect(backdrop).toContain('left: 0;')
    expect(backdrop).toContain('top: var(--tabbar-panel-top);')
    expect(backdrop).toContain('background-color: var(--color-bg);')
    expect(backdrop).toContain('border-top: var(--shell-topbar-border) solid var(--tabbar-panel-line);')
    expect(backdrop).toContain('pointer-events: none;')
  })

  it('anchors the container to the viewport bottom with the inset in its padding box', () => {
    const bar = ruleBlock(CSS, '.hues-tabbar')
    expect(bar).toContain('position: fixed;')
    expect(bar).toContain('bottom: 0;')
    // The padding — not a margin or a child offset — is what pulls the
    // padding-box bottom (and the backdrop's bottom:0 with it) to the
    // screen edge on inset devices.
    expect(bar).toContain('padding-bottom: env(safe-area-inset-bottom);')
  })

  it('retires the ≥391px-only plate panel: no width gate, no plate ::after', () => {
    // The old panel only existed at ≥391px and only inside the plate
    // box — it never reached the strip. The container backdrop covers
    // every width, so the gated rule is gone, not duplicated.
    expect(CSS).not.toContain('.hues-tabbar__plate::after')
    expect(CSS).not.toContain('@media (min-width: 391px)')
  })

  it('resolves the panel top to the locked 47px', () => {
    expect(TOKENS).toContain('--tabbar-panel-top: 47px;')
  })

  it('leaves the locked geometry untouched', () => {
    // Mina §2.3: plate 390×112, disc 74×74 at +10, medallions 32×32 at
    // +55, labels at +92. The backdrop sits UNDER the plate art; none
    // of these declarations move.
    const plate = ruleBlock(CSS, '.hues-tabbar__plate')
    expect(plate).toContain('height: var(--tabbar-plate-height);')
    expect(plate).toContain('bottom: env(safe-area-inset-bottom);')
    const art = ruleBlock(CSS, '.hues-tabbar__plate-art')
    expect(art).toContain('width: var(--tabbar-plate-width);')
    expect(art).toContain('height: var(--tabbar-plate-height);')
    const tabs = ruleBlock(CSS, '.hues-tabbar__tabs')
    expect(tabs).toContain('width: var(--tabbar-plate-width);')
    expect(tabs).toContain('height: var(--tabbar-plate-height);')
    const disc = ruleBlock(CSS, '.hues-tab__disc')
    expect(disc).toContain('top: var(--tabbar-disc-top);')
    expect(disc).toContain('width: var(--tabbar-disc-size);')
    expect(disc).toContain('height: var(--tabbar-disc-size);')
    const medallion = ruleBlock(CSS, '.hues-tab__medallion')
    expect(medallion).toContain('top: var(--tabbar-medallion-top);')
    expect(medallion).toContain('width: var(--tabbar-medallion-size);')
    expect(medallion).toContain('height: var(--tabbar-medallion-size);')
    const label = ruleBlock(CSS, '.hues-tab__label')
    expect(label).toContain('top: var(--tabbar-label-top);')
    for (const [token, value] of [
      ['--tabbar-plate-width', '390px'],
      ['--tabbar-plate-height', '112px'],
      ['--tabbar-disc-size', '74px'],
      ['--tabbar-disc-top', '10px'],
      ['--tabbar-medallion-size', '32px'],
      ['--tabbar-medallion-top', '55px'],
      ['--tabbar-label-top', '92px'],
    ] as const) {
      expect(TOKENS, `locked token ${token}`).toContain(`${token}: ${value};`)
    }
  })
})
