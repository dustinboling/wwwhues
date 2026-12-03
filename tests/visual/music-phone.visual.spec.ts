import { expect, test, type Page } from '@playwright/test'

// P8 music composition: the phone gains production's hero band
// treatment (the /m heading, soft intro, dusk painting inside the
// band) while desktop keeps its packet hero; the Sound packet and
// both set lists render once and are shared at both widths. P10e2b:
// Stay Tuned is one h2 with one text span per breakpoint ("Stay
// tuned!" phone, "Stay Tuned!" desktop) and the sign-off splits into
// the plain phone variant and the desktop packet. DOM assertions only
// (no screenshots): the active variant is pinned visible, the
// inactive one pinned hidden.

async function stabilize(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  await page.waitForLoadState('networkidle').catch(() => undefined)
}

test.beforeEach(async ({ page }) => {
  // Layout comes from aspect-ratio slots; media bytes never arrive.
  await page.route('https://media.hues.flowers/**', (route) => route.abort())
})

interface Rect {
  left: number
  right: number
  top: number
  bottom: number
  width: number
}

async function rectOf(page: Page, selector: string, index: number): Promise<Rect> {
  const box = await page.locator(selector).nth(index).boundingBox()
  expect(box, `${selector}[${index}] has a box`).not.toBeNull()
  const x = box?.x ?? -1
  const y = box?.y ?? -1
  const width = box?.width ?? -1
  const height = box?.height ?? -1
  return { left: x, right: x + width, top: y, bottom: y + height, width }
}

async function expectNoHorizontalOverflow(page: Page, width: number): Promise<void> {
  const overflow = await page.evaluate(() => {
    const el = document.scrollingElement ?? document.documentElement
    return el.scrollWidth - el.clientWidth
  })
  expect(overflow, `no horizontal overflow at ${width}px (got ${overflow}px)`).toBeLessThanOrEqual(1)
}

test.describe('music composition', () => {
  test('phone renders the hero band over the shared song lists', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'phone composition only')
    await page.goto('/music')
    await stabilize(page)

    const hero = page.locator('.music-hero-m .hues-phone-hero')
    await expect(hero).toBeVisible()
    await expect(page.locator('.music-hero-d')).toBeHidden()
    await expect(hero.locator('.hues-phone-hero__eyebrow')).toContainText('Listen')
    await expect(hero.getByRole('heading', { level: 1 })).toContainText(
      'The music that plays in the park.',
    )
    await expect(hero.locator('.hues-phone-hero__intro')).toContainText(
      'music drifting over the beds under the string lights',
    )
    await expect(
      hero.getByRole('img', { name: 'Watercolor of the dahlia beds at dusk' }),
    ).toBeVisible()

    // The shared body: Sound packet, both complete sets, Stay Tuned.
    await expect(page.locator('.music-sound')).toBeVisible()
    await expect(page.locator('.music-sound')).toContainText('The Sound of Hues')
    const sets = page.locator('.music-set')
    await expect(sets).toHaveCount(2)
    await expect(sets.first().locator('.music-set__title')).toContainText('With Vocals')
    await expect(sets.first().locator('.music-row')).toHaveCount(19)
    await expect(sets.nth(1).locator('.music-set__title')).toContainText('Instrumentals')
    await expect(sets.nth(1).locator('.music-row')).toHaveCount(19)
    // Stay Tuned prints the /m sentence case at phone width (P10e2b);
    // the sign-off is the plain variant, and the /m shell carries no
    // footer here.
    await expect(page.locator('#stay-tuned')).toContainText('Stay tuned!')
    await expect(page.locator('.music-staytuned__m')).toBeVisible()
    await expect(page.locator('.music-staytuned__d')).toBeHidden()
    await expect(page.locator('.music-signoff')).toBeHidden()
    await expect(page.locator('.music-signoff-m')).toBeVisible()
    await expect(page.locator('.music-signoff-m__park')).toContainText(
      'Hues Floral Park, A little world apart.',
    )
    await expect(page.locator('.hues-site-footer--phone')).toBeHidden()
  })

  test('desktop keeps its packet hero over the same song lists', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'desktop composition only')
    await page.goto('/music')
    await stabilize(page)
    await expect(page.locator('.music-hero-m')).toBeHidden()
    const hero = page.locator('.music-hero-d')
    await expect(hero).toBeVisible()
    // One h1 per breakpoint (P9b): the phone hero carries the page h1
    // and the desktop title keeps production's h1 in its own words —
    // the inactive hero is display:none.
    await expect(hero.locator('h1.c-title')).toContainText('The Music of Hues')
    await expect(hero.locator('.c-tagline')).toContainText('The music that plays in the park.')
    await expect(page.locator('.music-set')).toHaveCount(2)
    await expect(page.locator('.music-row')).toHaveCount(38)
    // Desktop keeps its title case, packet sign-off, and footer
    // (P10e2b: the phone spans stay out of this presentation).
    await expect(page.locator('#stay-tuned')).toContainText('Stay Tuned!')
    await expect(page.locator('.music-staytuned__m')).toBeHidden()
    await expect(page.locator('.music-staytuned__d')).toBeVisible()
    await expect(page.locator('.music-signoff')).toBeVisible()
    await expect(page.locator('.music-signoff-m')).toBeHidden()
  })
})

test.describe('music set columns', () => {
  // Dustin 2026-12-02: on desktop and iPad landscape (≥768px) the
  // vocal and instrumental cards sit side by side in two equal
  // columns, tops aligned; below 768px they stack as before.
  // Geometry with bounding boxes, not pixels: no baselines.
  test('desktop lays the two set cards out as two equal side-by-side columns', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'desktop composition only')
    await page.goto('/music')
    await stabilize(page)
    await expect(page.locator('.music-set')).toHaveCount(2)

    for (const width of [1280, 1024]) {
      await page.setViewportSize({ width, height: 900 })
      await stabilize(page)
      const first = await rectOf(page, '.music-set', 0)
      const second = await rectOf(page, '.music-set', 1)
      expect(
        second.left,
        `second card left (${second.left}) sits right of the first card right (${first.right}) at ${width}px`,
      ).toBeGreaterThan(first.right)
      expect(
        Math.abs(first.top - second.top),
        `card tops align at ${width}px (got ${first.top} and ${second.top})`,
      ).toBeLessThanOrEqual(2)
      expect(
        Math.abs(first.width - second.width),
        `columns are equal at ${width}px (got ${first.width} and ${second.width})`,
      ).toBeLessThanOrEqual(2)
      await expectNoHorizontalOverflow(page, width)
    }

    // iPad portrait width still shows the desktop composition: the
    // columns hold with no horizontal overflow.
    await page.setViewportSize({ width: 768, height: 900 })
    await stabilize(page)
    const first = await rectOf(page, '.music-set', 0)
    const second = await rectOf(page, '.music-set', 1)
    expect(
      second.left,
      `second card left (${second.left}) sits right of the first card right (${first.right}) at 768px`,
    ).toBeGreaterThan(first.right)
    await expectNoHorizontalOverflow(page, 768)
  })

  test('phone stacks the two set cards', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'phone composition only')
    await page.goto('/music')
    await stabilize(page)
    await expect(page.locator('.music-set')).toHaveCount(2)
    const first = await rectOf(page, '.music-set', 0)
    const second = await rectOf(page, '.music-set', 1)
    expect(
      second.top,
      `second card top (${second.top}) sits below the first card bottom (${first.bottom}) at 390px`,
    ).toBeGreaterThanOrEqual(first.bottom - 1)
    expect(
      Math.abs(first.left - second.left),
      `stacked cards share a left edge at 390px (got ${first.left} and ${second.left})`,
    ).toBeLessThanOrEqual(2)
    await expectNoHorizontalOverflow(page, 390)
  })
})
