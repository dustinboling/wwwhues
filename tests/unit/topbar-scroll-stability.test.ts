import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// TopBar scroll stability (shell visual proof, 66px idle vs 67px after):
// the scrolled bar once added a 1px bottom border, growing the header
// the moment the page passed 28px — and the mini-player spec's
// outside-tap scrolls mid-test, so idle-after measured 1px over
// idle-before. The separator now paints as a shadow directly below the
// box (same pixels, zero layout height), with a real border restored
// under forced-colors where shadows do not survive. Static guards on
// the kit source (no browser needed).

const ROOT = new URL('../..', import.meta.url)

function cssOf(file: string): string {
  return readFileSync(new URL(file, ROOT), 'utf8')
}

/** The declaration block of the first rule whose selector line is exactly `selector {`. */
function ruleBlock(css: string, selector: string): string {
  const start = css.indexOf(`${selector} {`)
  expect(start, `rule ${selector} exists`).toBeGreaterThanOrEqual(0)
  const end = css.indexOf('}', start)
  return css.slice(start, end)
}

const SHELL = cssOf('packages/ui/src/styles/shell.css')
const FORCED = cssOf('packages/ui/src/styles/forced-colors.css')

describe('topbar scroll stability', () => {
  it('carries the scrolled separator as a shadow, never a border', () => {
    const scrolled = ruleBlock(SHELL, '.hues-topbar[data-scrolled]')
    expect(scrolled).not.toContain('border-bottom')
    expect(scrolled).toContain('box-shadow: var(--elevation-header), 0 var(--shell-topbar-border) 0 0 var(--color-line);')
  })

  it('restores a real border for the scrolled bar under forced-colors', () => {
    const scrolled = ruleBlock(FORCED, '.hues-topbar[data-scrolled]')
    expect(scrolled).toContain('border-bottom: var(--shell-topbar-border) solid ButtonText;')
  })
})
