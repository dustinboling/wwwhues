import { expect, test, type Page } from '@playwright/test'

// Dahlias filter-rail fit (Dustin 2026-12-02, iPad landscape): at
// every width ≥1024px the filter card lives in the fixed 16rem rail,
// and its contents did not fit — every photo-segment label wrapped
// ("No / photo / yet" onto three lines) and the search field crossed
// the card's stitched right border (scrollWidth 258 vs clientWidth
// 254). This pins the rail geometry at iPad-landscape widths with
// DOM measurements only (no screenshots): nothing inside the card
// crosses its border box, every segment label renders on one line,
// and the card does not scroll horizontally.

const WIDTHS = [
  { width: 1024, height: 768 },
  { width: 1180, height: 820 },
] as const

// Below 1024px the photo selector is the horizontal single-line
// control; its segment height is the single-line reference the rail
// stack must match.
const REFERENCE_VIEWPORT = { width: 900, height: 768 }

async function stabilize(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  await page.waitForLoadState('networkidle').catch(() => undefined)
}

test.beforeEach(async ({ page }) => {
  // Layout comes from aspect-ratio slots; media bytes never arrive.
  await page.route('https://media.hues.flowers/**', (route) => route.abort())
})

interface RailGeometry {
  scrollWidth: number
  clientWidth: number
  // `"label"` entries name segments whose text wraps past one line.
  wrapped: string[]
  segmentHeights: number[]
  // `"selector"` entries name descendants escaping the card's box.
  escaped: string[]
  stacked: boolean
}

async function railGeometry(page: Page): Promise<RailGeometry> {
  const card = page.locator('.dahl-d form[role="search"]')
  await expect(card).toBeVisible()
  return card.evaluate((el): RailGeometry => {
    const box = el.getBoundingClientRect()
    const escaped: string[] = []
    for (const descendant of el.querySelectorAll('*')) {
      const rect = descendant.getBoundingClientRect()
      const inside =
        rect.left >= box.left - 1 &&
        rect.right <= box.right + 1 &&
        rect.top >= box.top - 1 &&
        rect.bottom <= box.bottom + 1
      if (!inside) {
        const target =
          descendant instanceof HTMLElement
            ? (descendant.innerText || descendant.tagName).slice(0, 40)
            : descendant.tagName
        escaped.push(`${descendant.tagName} ${target}`)
      }
    }
    const segments = [...el.querySelectorAll<HTMLElement>('[role="radio"]')]
    const wrapped: string[] = []
    const segmentHeights: number[] = []
    for (const segment of segments) {
      segmentHeights.push(segment.offsetHeight)
      const range = document.createRange()
      range.selectNodeContents(segment)
      if (range.getClientRects().length !== 1) wrapped.push(segment.innerText)
    }
    const group = el.querySelector('.hues-segmented')
    const groupBox = group?.getBoundingClientRect()
    const groupStyle = group !== null && group !== undefined ? getComputedStyle(group) : null
    const contentLeft =
      (groupBox?.left ?? 0) +
      Number.parseFloat(groupStyle?.borderLeftWidth ?? '0') +
      Number.parseFloat(groupStyle?.paddingLeft ?? '0')
    const contentRight =
      (groupBox?.right ?? 0) -
      Number.parseFloat(groupStyle?.borderRightWidth ?? '0') -
      Number.parseFloat(groupStyle?.paddingRight ?? '0')
    const tops = segments.map((segment) => segment.getBoundingClientRect().top)
    const stacked =
      groupBox !== undefined &&
      segments.length === 3 &&
      tops[1] > tops[0] &&
      tops[2] > tops[1] &&
      segments.every((segment) => {
        const rect = segment.getBoundingClientRect()
        return Math.abs(rect.left - contentLeft) <= 1 && Math.abs(rect.right - contentRight) <= 1
      })
    return {
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
      wrapped,
      segmentHeights,
      escaped,
      stacked,
    }
  })
}

interface CardLetters {
  chips: number
  headings: number
  // `"nav"` plus any chip text escaping the card's border box.
  outside: string[]
  last: boolean
}

async function cardLetters(page: Page): Promise<CardLetters> {
  const card = page.locator('.dahl-d form[role="search"]')
  await expect(card).toBeVisible()
  return card.evaluate((el): CardLetters => {
    const box = el.getBoundingClientRect()
    const letters = el.querySelector('nav[aria-label="Jump to a letter"]')
    const headings = document.querySelectorAll('.dahl-d .dahlias-letter__heading').length
    if (letters === null) return { chips: 0, headings, outside: ['nav missing'], last: false }
    const inside = (rect: DOMRect): boolean =>
      rect.left >= box.left - 1 &&
      rect.right <= box.right + 1 &&
      rect.top >= box.top - 1 &&
      rect.bottom <= box.bottom + 1
    const outside: string[] = []
    if (!inside(letters.getBoundingClientRect())) outside.push('nav')
    for (const chip of letters.querySelectorAll('a')) {
      if (!inside(chip.getBoundingClientRect())) outside.push(chip.textContent ?? 'chip')
    }
    return {
      chips: letters.querySelectorAll('a').length,
      headings,
      outside,
      last: el.lastElementChild === letters,
    }
  })
}

interface TrackDress {
  borderWidth: string
  borderStyle: string
  padding: string
  radius: string
  selectedBackground: string | null
}

async function trackDress(page: Page): Promise<TrackDress> {
  const track = page.locator('.dahl-d form[role="search"] .hues-segmented')
  await expect(track).toBeVisible()
  return track.evaluate((el): TrackDress => {
    const style = getComputedStyle(el)
    const selected = el.querySelector('[role="radio"][data-selected]')
    return {
      borderWidth: style.borderTopWidth,
      borderStyle: style.borderTopStyle,
      padding: style.paddingTop,
      radius: style.borderTopLeftRadius,
      selectedBackground:
        selected === null ? null : getComputedStyle(selected).backgroundColor,
    }
  })
}

test.describe('dahlias filter rail', () => {
  for (const viewport of WIDTHS) {
    test(`filter card fits the rail at ${viewport.width}×${viewport.height}`, async ({
      page,
    }, testInfo) => {
      test.skip(testInfo.project.name !== 'desktop', 'rail widths only')
      // Reference first: the horizontal control's single-line height.
      await page.setViewportSize(REFERENCE_VIEWPORT)
      await page.goto('/dahlias')
      await stabilize(page)
      const referenceHeights = await page
        .locator('.dahl-d form[role="search"] [role="radio"]')
        .evaluateAll((segments) =>
          segments.map((segment) => (segment as HTMLElement).offsetHeight),
        )
      expect(referenceHeights).toHaveLength(3)

      await page.setViewportSize(viewport)
      await page.waitForFunction(() => window.matchMedia('(min-width: 1024px)').matches)
      await stabilize(page)
      const geometry = await railGeometry(page)

      expect(
        geometry.escaped,
        `descendants escaping the card: ${geometry.escaped.join('; ')}`,
      ).toEqual([])
      expect(
        geometry.scrollWidth,
        `card scrollWidth (${geometry.scrollWidth}) equals clientWidth (${geometry.clientWidth})`,
      ).toBe(geometry.clientWidth)
      expect(
        geometry.wrapped,
        `segments wrapping past one line: ${geometry.wrapped.join('; ')}`,
      ).toEqual([])
      expect(geometry.segmentHeights).toEqual(referenceHeights)
      expect(geometry.stacked, 'segments stack full-width in the rail').toBe(true)
    })

    // Alphabet in the card (Dustin 2026-12-02): the letters nav is
    // the card's last block with one chip per letter group, and the
    // results column holds groups only.
    test(`alphabet lives in the card at ${viewport.width}×${viewport.height}`, async ({
      page,
    }, testInfo) => {
      test.skip(testInfo.project.name !== 'desktop', 'rail widths only')
      await page.setViewportSize(viewport)
      await page.goto('/dahlias')
      await stabilize(page)

      await expect(
        page.locator('.dahl-d .dahlias-results nav[aria-label="Jump to a letter"]'),
      ).toHaveCount(0)
      const nav = page.locator('.dahl-d form[role="search"] nav[aria-label="Jump to a letter"]')
      await expect(nav).toBeVisible()
      await expect(nav.locator('.dahlias-letters__chip').first()).toHaveAttribute(
        'href',
        '#letter-A',
      )

      const placement = await cardLetters(page)
      expect(
        placement.outside,
        `nav/chips escaping the card: ${placement.outside.join('; ')}`,
      ).toEqual([])
      expect(placement.chips, 'one chip per letter group').toBe(placement.headings)
      expect(placement.chips).toBeGreaterThan(0)
      expect(placement.last, 'nav is the card’s last block').toBe(true)
    })

    // Stacked selector ring fix (Dustin 2026-12-02): the vertical
    // track loses the horizontal pill ring while the selected segment
    // keeps its filled pill.
    test(`stacked track loses its ring at ${viewport.width}×${viewport.height}`, async ({
      page,
    }, testInfo) => {
      test.skip(testInfo.project.name !== 'desktop', 'rail widths only')
      await page.setViewportSize(viewport)
      await page.goto('/dahlias')
      await stabilize(page)

      const dress = await trackDress(page)
      expect(dress.borderWidth, 'track border width').toBe('0px')
      expect(dress.borderStyle, 'track border style').toBe('none')
      expect(dress.padding, 'track padding').toBe('0px')
      expect(dress.radius, 'track radius').toBe('0px')
      expect(dress.selectedBackground).not.toBeNull()
      expect(dress.selectedBackground, 'selected segment stays filled').not.toBe(
        'rgba(0, 0, 0, 0)',
      )
    })
  }
})
