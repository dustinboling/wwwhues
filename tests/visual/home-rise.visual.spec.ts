import { expect, test, type Page } from '@playwright/test'

// Phone home opening rise (production's /m p-rise): the kit's .hues-rise
// (900ms, house ease) staggers the SPA opening in production's order
// with production's delays — brand 0ms, tagline + rule 100ms,
// Procession figure 220ms, the Sound card with the status block 360ms —
// on the session's first home mount only. Later tab returns render
// settled; desktop home has no rise at all; reduced motion keeps the
// kit's plain fade. DOM and computed-style assertions only (no
// screenshots).

async function stabilize(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  await page.waitForLoadState('networkidle').catch(() => undefined)
}

test.beforeEach(async ({ page }) => {
  // Layout comes from aspect-ratio slots; media bytes never arrive.
  await page.route('https://media.hues.flowers/**', (route) => route.abort())
})

async function animationOf(page: Page, selector: string): Promise<{ name: string; delay: string; duration: string }> {
  return page.locator(selector).first().evaluate((el) => {
    const style = getComputedStyle(el)
    return {
      name: style.animationName,
      delay: style.animationDelay,
      duration: style.animationDuration,
    }
  })
}

test.describe('home opening rise', () => {
  test('first mount carries the rise with production stagger', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'phone opening only')
    await page.goto('/')
    await stabilize(page)
    // All six openers rise, in order, on the kit animation.
    for (const selector of [
      '.home-masthead__brand',
      '.home-masthead__tagline',
      '.home-masthead__rule',
      '.home-procession',
      '.home-sound',
      '.home-status',
    ]) {
      await expect(page.locator(`${selector}.hues-rise`)).toHaveCount(1)
      const animation = await animationOf(page, selector)
      expect(animation.name, `${selector} rises on the kit keyframes`).toBe('hues-reveal')
      expect(animation.duration, `${selector} rises over the 900ms token`).toBe('0.9s')
    }
    // Production's four steps mapped in order: brand 0, tagline + rule
    // share the masthead's second step, figure 220, the Sound card with
    // the status block 360.
    expect((await animationOf(page, '.home-masthead__brand')).delay).toBe('0s')
    expect((await animationOf(page, '.home-masthead__tagline')).delay).toBe('0.1s')
    expect((await animationOf(page, '.home-masthead__rule')).delay).toBe('0.1s')
    expect((await animationOf(page, '.home-procession')).delay).toBe('0.22s')
    expect((await animationOf(page, '.home-sound')).delay).toBe('0.36s')
    expect((await animationOf(page, '.home-status')).delay).toBe('0.36s')
  })

  test('a tab return renders settled', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'phone opening only')
    await page.goto('/')
    await stabilize(page)
    await expect(page.locator('.home .hues-rise')).toHaveCount(6)
    // Away and back by client-side tab moves: the same session, a
    // second home mount — the gate holds back the rise.
    await page.locator('.hues-tab--visit a').click()
    await page.waitForURL('**/visit')
    await page.locator('.hues-tab--home a').click()
    await page.waitForURL('/')
    // The zero-count only means settled once the remounted home is on
    // screen — /visit has no .home tree, so an early check would pass
    // vacuously mid-transition.
    await expect(page.locator('.home-masthead')).toBeVisible()
    await expect(page.locator('.home .hues-rise')).toHaveCount(0)
    // Settled means rendered, not hidden: the opening stands complete.
    await expect(page.locator('.home-procession')).toBeVisible()
    await expect(page.locator('.home-status')).toBeVisible()
  })

  test('reduced motion keeps the plain fade with the gate in place', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'phone opening only')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    await stabilize(page)
    // The gate still applies the classes on first mount; the kit still
    // converts them to its plain fade — the stagger stands down so the
    // content settles immediately.
    await expect(page.locator('.home-masthead__brand.hues-rise')).toHaveCount(1)
    const animation = await animationOf(page, '.home-masthead__brand')
    expect(animation.name).toBe('hues-fade-in')
    expect(animation.delay).toBe('0s')
  })

  test('desktop home has no rise', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'desktop stand-down only')
    await page.goto('/')
    await stabilize(page)
    // Production's rise is /m-only: the status block — the one opener
    // shared with desktop — carries no animation at the split.
    const animation = await animationOf(page, '.home-status')
    expect(animation.name).toBe('none')
  })
})
