import { expect, test, type Page } from '@playwright/test'

// Sprinkled Google reviews (Dustin 2026-12-15): each of the five
// placed pages carries exactly one quote in the shared element — the
// verbatim excerpt, five small flat-gold stars, and the "— Name ·
// Google review" attribution. DOM + geometry + dress assertions only
// (no screenshots): the quote renders once and visible at both
// widths, low on the home page below the sound card, and beside the
// content it speaks to on the other four.

const PLACED = [
  {
    path: '/',
    quote:
      "Such a beautiful experience... Beautiful flowers, animals, area, view of sunset! Wasn't crowded at all and everyone was nice.",
    attribution: '— Summer · Google review',
  },
  {
    path: '/dahlias',
    quote: "So many flower varieties... it's just you and nature in your own little world.",
    attribution: '— Maricsa P. · Google review',
  },
  {
    path: '/how-u-cut-works',
    quote:
      "I got the large bouquet and it's like two big ones and I still had more room in my bucket to keep adding more. Highly recommend!!",
    attribution: '— Maricsa P. · Google review',
  },
  {
    path: '/floral-park',
    quote:
      'The owners are lovely, they have music, seating areas... Very cute vibe, we will be coming back for sure!',
    attribution: '— Sara M. · Google review',
  },
  {
    path: '/music',
    quote: 'The music playing really added to the vibe',
    attribution: '— Melissa L. · Google review',
  },
] as const

async function stabilize(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  await page.waitForLoadState('networkidle').catch(() => undefined)
}

test.beforeEach(async ({ page }) => {
  // Layout comes from aspect-ratio slots; media bytes never arrive.
  await page.route('https://media.hues.flowers/**', (route) => route.abort())
})

async function topOf(page: Page, selector: string): Promise<number> {
  const box = await page.locator(selector).first().boundingBox()
  expect(box, `${selector} has a box`).not.toBeNull()
  return box?.y ?? -1
}

test.describe('sprinkled review quotes', () => {
  for (const { path, quote, attribution } of PLACED) {
    test(`${path} renders its one quote with stars and attribution`, async ({ page }) => {
      await page.goto(path)
      await stabilize(page)
      // Exactly one shared element, visible at this width.
      await expect(page.locator('.review-quote')).toHaveCount(1)
      const card = page.locator('.review-quote')
      await expect(card).toBeVisible()
      await expect(card.locator('.review-quote__quote')).toContainText(quote)
      await expect(card.locator('.review-quote__by')).toContainText(attribution)
      // Five small stars, one labelled rating image, no headings.
      await expect(card.locator('.review-quote__stars svg')).toHaveCount(5)
      await expect(card.getByRole('img', { name: 'Rated 5 out of 5 stars' })).toBeVisible()
      await expect(card.locator('h1, h2, h3, h4, h5, h6')).toHaveCount(0)
    })

    test(`${path} dresses the quote: Newsreader italic, flat-gold stars`, async ({ page }) => {
      await page.goto(path)
      await stabilize(page)
      const card = page.locator('.review-quote')
      // The quote sets in italic Newsreader (the editorial face).
      const quoteStyle = await card
        .locator('.review-quote__quote')
        .evaluate((el) => [getComputedStyle(el).fontStyle, getComputedStyle(el).fontFamily])
      expect(quoteStyle[0]).toBe('italic')
      expect(quoteStyle[1]).toContain('Newsreader')
      // The stars take the flat gold — never poppy, never text gold.
      const starColor = await card
        .locator('.review-quote__stars')
        .evaluate((el) => getComputedStyle(el).color)
      expect(starColor).toBe('rgb(176, 141, 55)')
      // A supporting element, not a hero: narrower than the page column.
      const widths = await card.evaluate((el) => ({
        card: el.getBoundingClientRect().width,
        parent: (el.parentElement as HTMLElement).getBoundingClientRect().width,
      }))
      expect(widths.card).toBeLessThanOrEqual(widths.parent)
    })
  }

  test('home keeps its quote low: below the hero, status, sound, and sunset band', async ({
    page,
  }, testInfo) => {
    await page.goto('/')
    await stabilize(page)
    const quoteTop = await topOf(page, '.review-quote')
    // The opening is per-breakpoint: desktop renders the H1 hero block,
    // phone the masthead opening (the hero is display:none below 768px,
    // so it has no box there) — the quote sits below whichever opening
    // this width renders.
    expect(await topOf(page, testInfo.project.name === 'mobile' ? '.home-masthead' : '.home-hero')).toBeLessThan(
      quoteTop,
    )
    expect(await topOf(page, '.home-status')).toBeLessThan(quoteTop)
    expect(await topOf(page, '.home-sound')).toBeLessThan(quoteTop)
    expect(await topOf(page, '.home-bandframe')).toBeLessThan(quoteTop)
    expect(quoteTop).toBeLessThan(await topOf(page, '.home-dusty'))
  })

  test('floral-park keeps its quote between the visitors and the closed notice', async ({
    page,
  }) => {
    await page.goto('/floral-park')
    await stabilize(page)
    const quoteTop = await topOf(page, '.review-quote')
    expect(await topOf(page, '#for-whom')).toBeLessThan(quoteTop)
    expect(quoteTop).toBeLessThan(await topOf(page, '#park-closed'))
  })

  test('music keeps its quote between the song sets and Stay Tuned', async ({ page }) => {
    await page.goto('/music')
    await stabilize(page)
    const quoteTop = await topOf(page, '.review-quote')
    expect(await topOf(page, '.music-sets')).toBeLessThan(quoteTop)
    expect(quoteTop).toBeLessThan(await topOf(page, '#stay-tuned'))
  })
})
