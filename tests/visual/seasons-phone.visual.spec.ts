import { expect, test, type Page } from '@playwright/test'

// P8 seasons compositions (December tablet/desktop for the details):
// the hub renders the /m order on the phone (hero band, /m status +
// glance + working-on) while its desktop keeps the Slice B
// composition; the season details render ONE responsive composition
// at every width — the /m order stacked below 768px, the same
// content in a grid under the unified shell at ≥768px (Dustin's
// December tablet report retired the full-width /m parity). DOM
// assertions only (no screenshots): the active variant is pinned
// visible and in order by geometry, the inactive one pinned hidden.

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
  expect(box).not.toBeNull()
  return box?.y ?? -1
}

// The unified shell at ≥768px: SiteHeader (never the TopBar/tab
// bar), desktop footer (never the phone footer), with the header
// player, account, and nav present.
async function expectWideShell(page: Page): Promise<void> {
  await expect(page.locator('.hues-site-header')).toBeVisible()
  await expect(page.locator('.hues-topbar')).toBeHidden()
  await expect(page.locator('.hues-tabbar')).toBeHidden()
  await expect(page.locator('.hues-site-footer--desktop')).toBeVisible()
  await expect(page.locator('.hues-site-footer--phone')).toBeHidden()
  const header = page.locator('.hues-site-header')
  await expect(header.locator('.hues-account-button')).toBeVisible()
  await expect(header.locator('.hues-account-button')).toHaveAttribute('href', '/account')
  // Idle (nothing plays in these tests): the note button holds the
  // header player slot.
  await expect(header.locator('.hues-player-idle')).toBeVisible()
}

// Resolved grid track counts for every flower grid on the page.
async function gridTrackCounts(page: Page): Promise<number[]> {
  return page.evaluate((): number[] =>
    [...document.querySelectorAll('.seas-m__flowers')].map(
      (grid) =>
        getComputedStyle(grid).gridTemplateColumns.split(' ').filter((track) => track.length > 0)
          .length,
    ),
  )
}

async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }))
  expect(overflow.scroll).toBeLessThanOrEqual(overflow.client + 1)
}

test.describe('season hub composition', () => {
  test('phone renders the /m order with the desktop variant hidden', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'phone composition only')
    await page.goto('/whats-in-season')
    await stabilize(page)
    const phone = page.locator('.seash-m')
    await expect(phone).toBeVisible()
    await expect(page.locator('.seash-d')).toBeHidden()

    // Frost-frame hero band: eyebrow, h1, panorama plate.
    const hero = phone.locator('.hues-phone-hero')
    await expect(hero).toBeVisible()
    await expect(hero.locator('.hues-phone-hero__eyebrow')).toContainText('What’s in season')
    await expect(hero.getByRole('heading', { level: 1 })).toContainText(
      'A little magic blooms in every season.',
    )
    await expect(
      hero.getByRole('img', { name: 'Watercolor panorama of the Hues year' }),
    ).toBeVisible()

    // The /m status card (P10e2b): production's /m hub carries no
    // snapshot note — the HTML stays for desktop, hidden at phone —
    // and the /m shell carries no footer here.
    await expect(phone.locator('.seash-m__statustitle')).toContainText(
      'The 2026 bloom season has ended',
    )
    await expect(phone.locator('.seash-m__statuscard')).toContainText('Season status ·')
    await expect(phone.locator('.seash-m__statuscard .c-snapshot')).toBeHidden()
    await expect(page.locator('.hues-site-footer--phone')).toBeHidden()

    // The rainbow over the glance, and the three chapter cards.
    await expect(phone.locator('.seash-m__rainbow')).toHaveCount(1)
    await expect(phone.locator('#seash-glance')).toContainText('The season at a glance')
    const chapters = phone.locator('.seash-m__chapter')
    await expect(chapters).toHaveCount(3)
    await expect(chapters.first().locator('.seash-m__when')).toContainText('March – May')
    await expect(chapters.first().locator('.seash-m__chaptertitle')).toContainText('Spring')
    await expect(chapters.first().locator('.seash-m__point')).toHaveCount(3)
    await expect(chapters.first().locator('.seash-m__cta')).toContainText('Meet the flowers ›')
    await expect(phone.locator('.seash-m__chapterlink').first()).toHaveAttribute(
      'href',
      '/season/spring',
    )

    // Working-on in the /m words, six cards.
    await expect(phone.locator('.seash-m__eyebrow')).toContainText('Working on')
    await expect(phone.locator('#seash-work')).toContainText('What it’s all for')
    await expect(phone.locator('.seash-m__workcard')).toHaveCount(6)
    await expect(phone.locator('.seash-m__workcard').first()).toContainText('Bulbs going in')

    // Geometric order: hero → status → glance → working-on.
    expect(await topOf(page, '.seash-m .hues-phone-hero')).toBeLessThan(
      await topOf(page, '.seash-m .seash-m__status'),
    )
    expect(await topOf(page, '.seash-m .seash-m__status')).toBeLessThan(
      await topOf(page, '.seash-m .seash-m__glance'),
    )
    expect(await topOf(page, '.seash-m .seash-m__glance')).toBeLessThan(
      await topOf(page, '.seash-m .seash-m__work'),
    )
  })

  test('desktop keeps its composition with the phone variant hidden', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'desktop composition only')
    await page.goto('/whats-in-season')
    await stabilize(page)
    await expect(page.locator('.seash-m')).toBeHidden()
    const desktop = page.locator('.seash-d')
    await expect(desktop).toBeVisible()
    // One h1 per breakpoint (P10e4b item 3, the P9b precedent):
    // production's desktop hub title is an h1, while the phone hero
    // keeps the /m h1 — the inactive variant is display:none.
    await expect(desktop.locator('h1.c-title')).toContainText('What’s in Season')
    await expect(desktop.locator('.c-status__title')).toContainText('The park is closed')
    await expect(desktop.locator('.c-status__body')).toContainText(
      'We lost our ducks and chickens this fall',
    )
    await expect(desktop.locator('.c-status__more a')).toHaveAttribute('href', '/remembrance')
    await expect(desktop.locator('.seasons-panel')).toHaveCount(3)
    await expect(desktop.locator('.seasons-work')).toHaveCount(6)
    await expect(desktop.locator('.seasons-plan')).toContainText('The park is closed')
    await expect(desktop.locator('.seasons-plan__remembrance a')).toHaveAttribute(
      'href',
      '/remembrance',
    )
  })
})

test.describe('season detail composition', () => {
  test('phone renders the /m order with the desktop variant hidden', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'phone composition only')
    await page.goto('/season/spring')
    await stabilize(page)
    const phone = page.locator('.seas-m')
    await expect(phone).toBeVisible()
    // Single composition (P10e5c): no desktop variant exists.
    await expect(page.locator('.seas-d')).toHaveCount(0)

    // Hero band: eyebrow, h1, lede.
    const hero = phone.locator('.hues-phone-hero')
    await expect(hero).toBeVisible()
    await expect(hero.locator('.hues-phone-hero__eyebrow')).toContainText(
      'What’s in season · March – May',
    )
    await expect(hero.getByRole('heading', { level: 1 })).toContainText('Spring at Hues')
    await expect(hero.locator('.hues-phone-hero__intro')).toContainText(
      'Spring arrives at Hues in waves',
    )

    // Three group cards with when chips; all 19 spring flowers as
    // stacked phone cards with edge-to-edge paintings.
    await expect(phone.locator('.seas-m__card')).toHaveCount(3)
    await expect(phone.locator('.seas-m__card').first().locator('.seas-m__when')).toContainText(
      'March',
    )
    await expect(phone.locator('.seas-m__grouptitle').first()).toContainText('The First Flowers')
    const flowers = phone.locator('.seas-m__flower')
    await expect(flowers).toHaveCount(19)
    await expect(flowers.first().locator('.seas-m__flowername')).toContainText('Daffodils')
    await expect(flowers.first().locator('.seas-m__tag')).toContainText('Look & linger')
    await expect(
      flowers.first().getByRole('img', { name: 'Watercolor plate of daffodils' }),
    ).toBeVisible()

    // Closing nav + the /m sign-off (no trailing period); the /m
    // shell carries no footer here (P10e2b).
    await expect(phone.locator('.seas-m__footer')).toContainText('‹ The season at a glance')
    await expect(phone.locator('.seas-m__footer')).toContainText('Next: Summer ›')
    await expect(phone.locator('.seas-m__signoff')).toContainText(
      'Hues Floral Park, A little world apart',
    )
    await expect(page.locator('.hues-site-footer--phone')).toBeHidden()

    // Geometric order: hero → first group → closing.
    expect(await topOf(page, '.seas-m .hues-phone-hero')).toBeLessThan(
      await topOf(page, '.seas-m .seas-m__group'),
    )
    expect(await topOf(page, '.seas-m .seas-m__group')).toBeLessThan(
      await topOf(page, '.seas-m .seas-m__footer'),
    )
  })

  test('fall phone carries the dahlias catalog card', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'phone composition only')
    await page.goto('/season/fall')
    await stabilize(page)
    const phone = page.locator('.seas-m')
    await expect(phone).toBeVisible()
    const catalog = phone.locator('.seas-m__catalog')
    await expect(catalog).toBeVisible()
    await expect(catalog).toContainText('Every dahlia variety, A to Z ›')
    await expect(catalog).toHaveAttribute('href', '/dahlias')
    await expect(phone.locator('.seas-m__flower')).toHaveCount(14)
  })

  test('desktop wears the unified shell with a 3-column grid', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'desktop composition only')
    await page.goto('/season/spring')
    await stabilize(page)
    await expectWideShell(page)
    // No separate desktop variant: the one composition reflows.
    await expect(page.locator('.seas-d')).toHaveCount(0)
    const composition = page.locator('.seas-m')
    await expect(composition).toBeVisible()

    // Same content, same order, same words: hero h1, three group
    // bands, all 19 flowers, closing nav + sign-off.
    const hero = composition.locator('.hues-phone-hero')
    await expect(hero.getByRole('heading', { level: 1 })).toContainText('Spring at Hues')
    await expect(composition.locator('.seas-m__card')).toHaveCount(3)
    await expect(composition.locator('.seas-m__flower')).toHaveCount(19)
    await expect(composition.locator('.seas-m__footer')).toContainText('Next: Summer ›')
    await expect(composition.locator('.seas-m__signoff')).toContainText(
      'Hues Floral Park, A little world apart',
    )

    // 3 columns at ≥1024px, in every group grid.
    expect(await gridTrackCounts(page)).toEqual([3, 3, 3])
    // Geometry proves the columns are real: the first group's four
    // cards sit three-across, the fourth starting the next row.
    const tops: number[] = []
    for (let i = 0; i < 4; i += 1) {
      const box = await composition
        .locator('.seas-m__flowers')
        .first()
        .locator('.seas-m__flower')
        .nth(i)
        .boundingBox()
      expect(box).not.toBeNull()
      tops.push(box?.y ?? -1)
    }
    expect(Math.abs((tops[1] ?? -1) - (tops[0] ?? -2))).toBeLessThanOrEqual(2)
    expect(Math.abs((tops[2] ?? -1) - (tops[0] ?? -2))).toBeLessThanOrEqual(2)
    expect(tops[3] ?? -1).toBeGreaterThan((tops[0] ?? -1) + 50)

    // The group band is no ribbon: 320px at ≥1024px (computed CSS
    // height — the card's 1px ring sits outside it, no global
    // border-box). Paintings still crop edge-to-edge (Q6).
    await expect(composition.locator('.seas-m__card').first()).toHaveCSS('height', '320px')
    const fits = await page.evaluate((): string[] =>
      [...document.querySelectorAll('.seas-m__card img, .seas-m__flowerart img')]
        .slice(0, 4)
        .map((img) => getComputedStyle(img).objectFit),
    )
    expect(fits).toEqual(['cover', 'cover', 'cover', 'cover'])

    // The 1280 header shows the nav pill (the Menu popover serves
    // 768–1279px); nothing spills horizontally.
    await expect(page.locator('.hues-site-header__pill')).toBeVisible()
    await expect(page.locator('.hues-site-header__menu')).toBeHidden()
    await expectNoHorizontalOverflow(page)

    // Geometric order: hero → first group → closing.
    expect(await topOf(page, '.seas-m .hues-phone-hero')).toBeLessThan(
      await topOf(page, '.seas-m .seas-m__group'),
    )
    expect(await topOf(page, '.seas-m .seas-m__group')).toBeLessThan(
      await topOf(page, '.seas-m .seas-m__footer'),
    )
  })

  test('tablet portrait renders 2 columns under the SiteHeader', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'the tablet plate runs on desktop only')
    await page.setViewportSize({ width: 768, height: 1024 })
    await page.goto('/season/spring')
    await stabilize(page)
    await expectWideShell(page)
    const composition = page.locator('.seas-m')
    await expect(composition.locator('.seas-m__flower')).toHaveCount(19)

    // 2 columns at 768–1023px, in every group grid; the first
    // group's four cards sit two-across in two rows.
    expect(await gridTrackCounts(page)).toEqual([2, 2, 2])
    const tops: number[] = []
    for (let i = 0; i < 4; i += 1) {
      const box = await composition
        .locator('.seas-m__flowers')
        .first()
        .locator('.seas-m__flower')
        .nth(i)
        .boundingBox()
      expect(box).not.toBeNull()
      tops.push(box?.y ?? -1)
    }
    expect(Math.abs((tops[1] ?? -1) - (tops[0] ?? -2))).toBeLessThanOrEqual(2)
    expect(tops[2] ?? -1).toBeGreaterThan((tops[0] ?? -1) + 50)
    expect(Math.abs((tops[3] ?? -1) - (tops[2] ?? -2))).toBeLessThanOrEqual(2)

    // Taller band, Menu nav below 1280px, no horizontal spill.
    await expect(composition.locator('.seas-m__card').first()).toHaveCSS('height', '260px')
    await expect(page.locator('.hues-site-header__menu-button')).toBeVisible()
    await expect(page.locator('.hues-site-header__pill')).toBeHidden()
    await expectNoHorizontalOverflow(page)
  })

  test('tablet landscape renders 3 columns with a working Menu', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'the tablet plate runs on desktop only')
    await page.setViewportSize({ width: 1180, height: 820 })
    await page.goto('/season/spring')
    await stabilize(page)
    await expectWideShell(page)
    const composition = page.locator('.seas-m')
    await expect(composition.locator('.seas-m__flower')).toHaveCount(19)

    // 1180px is past the 1024px grid step: 3 columns, tall band.
    expect(await gridTrackCounts(page)).toEqual([3, 3, 3])
    await expect(composition.locator('.seas-m__card').first()).toHaveCSS('height', '320px')
    await expectNoHorizontalOverflow(page)

    // The Menu popover opens and its links navigate (last: this
    // leaves the season page).
    const menu = page.locator('.hues-site-header__menu-button')
    await expect(menu).toBeVisible()
    await menu.click()
    const panel = page.locator('.hues-site-header__panel')
    await expect(panel).toBeVisible()
    await expect(panel.getByRole('link', { name: 'Gather' })).toBeVisible()
    await panel.getByRole('link', { name: 'Gather' }).click()
    await page.waitForURL('**/gather')
  })

  test('every season shares the desktop composition', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'desktop composition only')
    // The three detail pages (spring's 19 flowers in 3 groups,
    // summer's 7 in 1, fall's 14 in 2): one shared composition, so
    // the shell, the 3-column grid, and the overflow pin hold on all.
    const SEASONS = [
      { slug: 'spring', flowers: 19, grids: [3, 3, 3] },
      { slug: 'summer', flowers: 7, grids: [3] },
      { slug: 'fall', flowers: 14, grids: [3, 3] },
    ] as const
    for (const season of SEASONS) {
      await page.goto(`/season/${season.slug}`)
      await stabilize(page)
      await expectWideShell(page)
      await expect(page.locator('.seas-m__flower')).toHaveCount(season.flowers)
      expect(await gridTrackCounts(page)).toEqual([...season.grids])
      await expectNoHorizontalOverflow(page)
    }
  })

  test('fall desktop carries the full-width catalog card', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'desktop composition only')
    await page.goto('/season/fall')
    await stabilize(page)
    const catalog = page.locator('.seas-m__catalog')
    await expect(catalog).toBeVisible()
    await expect(catalog).toContainText('Every dahlia variety, A to Z ›')
    await expect(catalog).toHaveAttribute('href', '/dahlias')
    // The card spans the container in the section gutters: its width
    // matches the flower grids above, not a grid column.
    const catalogBox = await catalog.boundingBox()
    const gridBox = await page.locator('.seas-m__flowers').first().boundingBox()
    expect(catalogBox).not.toBeNull()
    expect(gridBox).not.toBeNull()
    expect(Math.abs((catalogBox?.width ?? -1) - (gridBox?.width ?? -2))).toBeLessThanOrEqual(2)
    await expectNoHorizontalOverflow(page)
  })

  test('winter has no detail page — unknown slugs 404', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'desktop composition only')
    // Only spring, summer, and fall exist in the seasons source; an
    // unknown slug serves the true 404 page (the in-place NotFound
    // covers client-side navigation).
    const response = await page.goto('/season/winter')
    expect(response?.status()).toBe(404)
    await expect(page.locator('.hues-notfound')).toBeVisible()
  })
})
