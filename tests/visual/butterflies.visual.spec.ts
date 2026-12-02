import { expect, test, type Page } from '@playwright/test'

// Seasons butterfly burst (production src/app/m/Butterflies.tsx): every
// Seasons-disc press flies one batch of 16 painted butterflies up the
// screen — palette-painted mirrored wing pairs, 23–36px, WAAPI flight —
// in an aria-hidden, pointer-events-none fixed layer at z-45 (above the
// tab bar, below the sheet). Reduced motion flies nothing at all: the
// layer's own matchMedia check returns before batching. DOM assertions
// only (no screenshots).

async function stabilize(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  await page.waitForLoadState('networkidle').catch(() => undefined)
}

test.beforeEach(async ({ page }) => {
  // Layout comes from aspect-ratio slots; media bytes never arrive.
  await page.route('https://media.hues.flowers/**', (route) => route.abort())
})

test.describe('butterfly burst', () => {
  test('a Seasons press spawns exactly one batch of 16', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'disc press is a phone-tab gesture')
    await page.goto('/')
    await stabilize(page)
    // No burst before any press: the layer renders null at rest.
    await expect(page.locator('.hues-butterfly-layer')).toHaveCount(0)
    await page.locator('.hues-tab--seasons a').click()
    // Client-side move to the seasons page; the shell (and its burst
    // state) survives the navigation.
    await page.waitForURL('**/whats-in-season')
    const layer = page.locator('.hues-butterfly-layer')
    await expect(layer).toHaveCount(1)
    await expect(layer).toHaveAttribute('aria-hidden', 'true')
    const dress = await layer.evaluate((el) => {
      const style = getComputedStyle(el)
      return {
        pointerEvents: style.pointerEvents,
        position: style.position,
        zIndex: style.zIndex,
      }
    })
    // Above content (and the z-40 tab bar), below the z-50 sheet.
    expect(dress.pointerEvents).toBe('none')
    expect(dress.position).toBe('fixed')
    expect(dress.zIndex).toBe('45')
    // Exactly one batch: 16 flyers, no more, no fewer.
    const flyers = layer.locator('.hues-butterfly-flyer')
    await expect(flyers).toHaveCount(16)
    // Production's numbers: 23–36px wingspans, the mirrored 64×48 art.
    const sizes = await flyers.evaluateAll((els) =>
      els.map((el) => el.getBoundingClientRect().width),
    )
    expect(sizes).toHaveLength(16)
    for (const width of sizes) {
      expect(width, `flyer width ${width} sits in 23–36px`).toBeGreaterThanOrEqual(23)
      expect(width, `flyer width ${width} sits in 23–36px`).toBeLessThanOrEqual(36)
    }
    const art = layer.locator('.hues-butterfly-flyer svg').first()
    await expect(art).toHaveAttribute('viewBox', '0 0 64 48')
    await expect(art).toHaveAttribute('aria-hidden', 'true')
  })

  test('a reduced-motion press spawns none', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'disc press is a phone-tab gesture')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    await stabilize(page)
    // The press still registers (the disc link navigates) but the layer
    // stands down at its own matchMedia check.
    await page.locator('.hues-tab--seasons a').click()
    await page.waitForURL('**/whats-in-season')
    await expect(page.locator('.hues-butterfly-layer')).toHaveCount(0)
    await expect(page.locator('.hues-butterfly-flyer')).toHaveCount(0)
  })
})
