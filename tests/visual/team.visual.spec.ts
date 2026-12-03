import { expect, test, type Page } from '@playwright/test'

// Team composition: one responsive listing, composed per width —
// phones read a single column of tier groups, desktop opens card
// grids per group (two across for the small groups, three for the
// large ones) with the leadership tier centered. DOM assertions only
// (no screenshots): column counts and centering are pinned by box
// geometry, in the music-phone pattern.

async function stabilize(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  await page.waitForLoadState('networkidle').catch(() => undefined)
}

test.beforeEach(async ({ page }) => {
  // Layout comes from aspect-ratio slots; media bytes never arrive.
  await page.route('https://media.hues.flowers/**', (route) => route.abort())
})

interface Box {
  left: number
  right: number
  top: number
  bottom: number
}

async function boxOf(page: Page, selector: string, index: number): Promise<Box> {
  const box = await page.locator(selector).nth(index).boundingBox()
  expect(box, `${selector}[${index}] has a box`).not.toBeNull()
  const x = box?.x ?? -1
  const y = box?.y ?? -1
  const width = box?.width ?? -1
  const height = box?.height ?? -1
  return { left: x, right: x + width, top: y, bottom: y + height }
}

async function expectNoHorizontalOverflow(page: Page, width: number): Promise<void> {
  const overflow = await page.evaluate(() => {
    const el = document.scrollingElement ?? document.documentElement
    return el.scrollWidth - el.clientWidth
  })
  expect(overflow, `no horizontal overflow at ${width}px (got ${overflow}px)`).toBeLessThanOrEqual(1)
}

const GROUP_IDS = [
  'leadership',
  'standards',
  'design',
  'words',
  'web-data',
  'marketing',
  'music',
  'operations',
  'animation',
]

test.describe('team composition', () => {
  test('phone stacks a single column of tier groups', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'phone composition only')
    await page.goto('/team')
    await stabilize(page)

    await expect(page.getByRole('heading', { level: 1 })).toContainText('The team')
    await expect(page.locator('.team-card')).toHaveCount(84)
    for (const id of GROUP_IDS) {
      await expect(page.locator(`#${id}`)).toBeVisible()
    }

    // Leadership stacks: Hue's card starts below Dusty's, same left edge.
    const dusty = await boxOf(page, '#leadership .team-card', 0)
    const hue = await boxOf(page, '#leadership .team-card', 1)
    expect(hue.top).toBeGreaterThanOrEqual(dusty.bottom)
    expect(Math.abs(hue.left - dusty.left)).toBeLessThanOrEqual(1)

    // Group grids run one across: every standards card shares the left
    // edge and stacks below the last.
    const first = await boxOf(page, '#standards .team-card', 0)
    for (let index = 1; index < 6; index += 1) {
      const card = await boxOf(page, '#standards .team-card', index)
      const above = await boxOf(page, '#standards .team-card', index - 1)
      expect(Math.abs(card.left - first.left)).toBeLessThanOrEqual(1)
      expect(card.top).toBeGreaterThanOrEqual(above.bottom)
    }

    await expectNoHorizontalOverflow(page, 390)
  })

  test('desktop opens card grids with leadership centered', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'desktop composition only')
    await page.goto('/team')
    await stabilize(page)

    await expect(page.getByRole('heading', { level: 1 })).toContainText('The team')
    await expect(page.locator('.team-card')).toHaveCount(84)

    // Leadership centers its two cards side by side: same row, equal
    // gutters to the section edges.
    const dusty = await boxOf(page, '#leadership .team-card', 0)
    const hue = await boxOf(page, '#leadership .team-card', 1)
    expect(Math.abs(hue.top - dusty.top)).toBeLessThanOrEqual(2)
    expect(hue.left).toBeGreaterThan(dusty.right)
    const leadSection = await boxOf(page, '#leadership', 0)
    const leadGrid = await boxOf(page, '#leadership .team-grid--lead', 0)
    const gutterLeft = leadGrid.left - leadSection.left
    const gutterRight = leadSection.right - leadGrid.right
    expect(Math.abs(gutterLeft - gutterRight)).toBeLessThanOrEqual(2)

    // Large groups run three across: the first three standards cards
    // share a row, the fourth starts the next.
    const row = [
      await boxOf(page, '#standards .team-card', 0),
      await boxOf(page, '#standards .team-card', 1),
      await boxOf(page, '#standards .team-card', 2),
    ]
    expect(Math.abs(row[1].top - row[0].top)).toBeLessThanOrEqual(2)
    expect(Math.abs(row[2].top - row[0].top)).toBeLessThanOrEqual(2)
    expect(row[1].left).toBeGreaterThan(row[0].right)
    expect(row[2].left).toBeGreaterThan(row[1].right)
    const fourth = await boxOf(page, '#standards .team-card', 3)
    expect(fourth.top).toBeGreaterThanOrEqual(row[0].bottom)
    expect(Math.abs(fourth.left - row[0].left)).toBeLessThanOrEqual(1)

    // Small groups stop at two across: the music trio runs 2 + 1.
    const aria = await boxOf(page, '#music .team-card', 0)
    const cadence = await boxOf(page, '#music .team-card', 1)
    const calla = await boxOf(page, '#music .team-card', 2)
    expect(Math.abs(cadence.top - aria.top)).toBeLessThanOrEqual(2)
    expect(cadence.left).toBeGreaterThan(aria.right)
    expect(calla.top).toBeGreaterThanOrEqual(aria.bottom)

    await expectNoHorizontalOverflow(page, 1280)
  })
})
