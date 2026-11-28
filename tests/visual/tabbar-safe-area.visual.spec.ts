import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'

// Tab-bar safe-area backdrop (Dustin 2026-11-28): with a nonzero bottom
// safe-area inset, the paper backdrop must cover from the panel top
// (y=47px) to the viewport's bottom edge, and the strip under the plate
// must compute to the paper token — at every width (mobile 390px and
// desktop 1280px projects alike). Headless browsers report a 0px inset,
// so this tries a CDP safe-area override first (real env() inset) and
// falls back to a test-only class substituting 34px for the env() value;
// the substitution never touches ::before, the rule under test. The
// route taken is recorded as an `inset-route` annotation. Self-contained:
// the built token + kit stylesheets are inlined, so the spec exercises
// the shipped CSS (renderer/app.css is deliberately NOT inlined — its
// ≥768px tab-bar hide would remove the bar on the desktop project).

const INSET = 34

function builtFile(path: string): string {
  // Paths are relative to the repo root, the suite's cwd (per the shell
  // fixtures in shell.visual.spec.ts) — no import.meta: specs load as CJS.
  try {
    return readFileSync(join(process.cwd(), path), 'utf8')
  } catch {
    throw new Error(`Missing ${path}: run npm run build:app first.`)
  }
}

/** 1×1 transparent GIF: artwork stand-in (geometry, not art, is pinned). */
const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'

function tab(id: string, label: string, href: string | null, artClass: string): string {
  const art = `<img src="${PIXEL}" alt="" aria-hidden="true" class="${artClass}" />`
  const text = `<span class="hues-tab__label">${label}</span>`
  const inner = `${art}${text}`
  const link =
    href === null
      ? `<button type="button" aria-expanded="false" class="hues-tab__link">${inner}</button>`
      : `<a href="${href}" class="hues-tab__link">${inner}</a>`
  return `<li class="hues-tab hues-tab--${id}">${link}</li>`
}

function pageHtml(tokensCss: string, kitCss: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Forced inset: tab bar</title>
<style>${tokensCss}</style>
<style>${kitCss}</style>
<style>
  /* Forced-inset fallback: substitutes the env() value only. */
  .forced-inset .hues-tabbar { padding-bottom: ${INSET}px; }
  .forced-inset .hues-tabbar__plate { bottom: ${INSET}px; }
  /* Content behind the bar: if the strip were transparent, this dark
     ground — not paper — would show through under the labels. */
  .probe-content {
    position: fixed;
    inset: 0;
    background-color: #23362b;
  }
</style>
</head>
<body>
<div class="hues-shell" data-theme="park" data-density="comfortable">
  <div class="probe-content"></div>
  <main id="content" class="hues-shell__main"><p>Season heading and body</p></main>
  <nav aria-label="Hues" class="hues-tabbar">
    <div class="hues-tabbar__plate" role="presentation">
      <img src="${PIXEL}" alt="" aria-hidden="true" class="hues-tabbar__plate-art" />
    </div>
    <ul class="hues-tabbar__tabs">
      ${tab('home', 'Home', '/', 'hues-tab__medallion')}
      ${tab('visit', 'Visit', '/visit', 'hues-tab__medallion')}
      ${tab('help', 'Help', '/help', 'hues-tab__medallion')}
      ${tab('seasons', 'Seasons', '/whats-in-season', 'hues-tab__disc')}
      ${tab('arcade', 'Arcade', '/arcade', 'hues-tab__medallion')}
      ${tab('music', 'Music', '/music', 'hues-tab__medallion')}
      ${tab('more', 'More', null, 'hues-tab__medallion')}
    </ul>
  </nav>
</div>
</body>
</html>`
}

test.describe('tab-bar safe-area backdrop', () => {
  test('paints the strip paper from the panel top to the viewport bottom', async ({ page }, testInfo) => {
    await page.setContent(
      pageHtml(builtFile('packages/tokens/dist/tokens.css'), builtFile('packages/ui/dist/styles.css')),
    )

    // Route 1: CDP safe-area override (a real env() inset). Route 2, when
    // the harness browser refuses it: the forced-inset class. Either way
    // the test fails loudly unless a 34px bottom inset is really in
    // effect — an unapplied override must never read as a pass.
    let route = 'cdp'
    try {
      const session = await page.context().newCDPSession(page)
      await session.send('Emulation.setSafeAreaInsetsOverride', {
        insets: { top: 0, left: 0, bottom: INSET, right: 0 },
      })
    } catch {
      route = 'forced-class'
    }
    const inset = await page.evaluate((bottom) => {
      const nav = document.querySelector('.hues-tabbar')
      if (nav === null) throw new Error('missing tab bar')
      const before = getComputedStyle(nav).paddingBottom
      if (before !== `${bottom}px`) document.documentElement.classList.add('forced-inset')
      return { before, after: getComputedStyle(nav).paddingBottom }
    }, INSET)
    if (inset.before !== `${INSET}px`) route = 'forced-class'
    testInfo.annotations.push({ type: 'inset-route', description: route })
    expect(inset.after).toBe(`${INSET}px`)

    const measured = await page.evaluate(() => {
      const nav = document.querySelector('.hues-tabbar')
      const plate = document.querySelector('.hues-tabbar__plate')
      if (nav === null || plate === null) throw new Error('missing tab bar')
      const navRect = nav.getBoundingClientRect()
      const plateRect = plate.getBoundingClientRect()
      const before = getComputedStyle(nav, '::before')
      // The paper token resolved in-page: no hardcoded color needed for
      // the equality leg (the literal below pins the known park value).
      const probe = document.createElement('div')
      probe.style.cssText = 'position:absolute;left:-9999px;background-color:var(--color-bg);'
      document.body.append(probe)
      const paper = getComputedStyle(probe).backgroundColor
      probe.remove()
      const stripY = window.innerHeight - 8
      const hit = document.elementFromPoint(window.innerWidth / 2, stripY)
      return {
        viewportHeight: window.innerHeight,
        navBottom: navRect.bottom,
        navHeight: navRect.height,
        plateBottom: plateRect.bottom,
        stripY,
        position: before.position,
        top: before.top,
        bottom: before.bottom,
        left: before.left,
        right: before.right,
        background: before.backgroundColor,
        paper,
        hitIsBar: hit !== null && (hit === nav || nav.contains(hit)),
      }
    })

    // The bar closes the viewport: its bottom edge is the screen edge,
    // 112px of plate plus the 34px strip.
    expect(measured.navBottom).toBe(measured.viewportHeight)
    expect(measured.navHeight).toBe(112 + INSET)
    // The probed point is genuinely in the strip, below the plate box.
    expect(measured.stripY).toBeGreaterThan(measured.plateBottom)
    // The backdrop spans the bar full-width from the panel top to the
    // container's bottom edge — through the strip.
    expect(measured.position).toBe('absolute')
    expect(measured.top).toBe('47px')
    expect(measured.bottom).toBe('0px')
    expect(measured.left).toBe('0px')
    expect(measured.right).toBe('0px')
    // …painted the paper token, opaque, topmost over page content.
    expect(measured.background).toBe(measured.paper)
    expect(measured.background).toBe('rgb(247, 241, 222)')
    expect(measured.hitIsBar).toBe(true)
  })
})
