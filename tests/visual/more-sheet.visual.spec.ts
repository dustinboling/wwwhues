import { AxeBuilder } from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

// More sheet fidelity (field report 2026-11-29): production's sheet is
// a designed object (src/app/m/TabBar.tsx MoreSheet + MenuBadge);
// staging's was a plain bulleted list with gold labels. The parity
// harness never sees the sheet (it opens only on a tap), so this spec
// OPENS it at 390px and pins the designed surface with computed
// style, in the plan-pill pattern: title words + type, six badge
// discs with the production fills, ink labels, the current-page
// underline, and the share + socials row.

async function stabilize(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  await page.waitForLoadState('networkidle').catch(() => undefined)
}

test.beforeEach(async ({ page }) => {
  // Layout comes from aspect-ratio slots; media bytes never arrive.
  await page.route('https://media.hues.flowers/**', (route) => route.abort())
})

async function openSheet(page: Page, path: string): Promise<void> {
  await page.goto(path)
  await stabilize(page)
  await page.locator('.hues-tab--more button').click()
  await expect(page.locator('.hues-sheet')).toBeVisible()
}

/** href → production MenuBadge fill, resolved to computed rgb(). */
const BADGE_FILLS: Array<[string, string]> = [
  ['/account', 'rgb(35, 54, 43)'],
  ['/dahlias', 'rgb(158, 61, 52)'],
  ['/gather', 'rgb(168, 132, 47)'],
  ['/about', 'rgb(84, 112, 127)'],
  ['/sponsor', 'rgb(84, 112, 127)'],
  ['/volunteer', 'rgb(95, 112, 82)'],
]

const SOCIALS: Array<[string, string, boolean]> = [
  ['Hues on Instagram', 'https://instagram.com/huesflowers', true],
  ['Hues on Facebook', 'https://www.facebook.com/HuesFlowerFarm', true],
  ['Hues on TikTok', 'https://www.tiktok.com/@www.hues.flowers', true],
  ['Email Hues', 'mailto:hello@hues.flowers', false],
]

test.describe('more sheet', () => {
  test('title reads "More at Hues" in display 22/26 semibold deep', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'sheet opens from the phone tab bar only')
    await openSheet(page, '/')
    const title = page.locator('.hues-sheet__title')
    await expect(title).toHaveText('More at Hues')
    const type = await title.evaluate((el) => {
      const style = getComputedStyle(el)
      return {
        size: style.fontSize,
        leading: style.lineHeight,
        weight: style.fontWeight,
        color: style.color,
        face: style.fontFamily,
      }
    })
    expect(type.size).toBe('22px')
    expect(type.leading).toBe('26px')
    expect(type.weight).toBe('600')
    expect(type.color).toBe('rgb(35, 54, 43)')
    expect(type.face).toContain('Fraunces')
  })

  test('six badge discs carry the production fills at 34px', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'sheet opens from the phone tab bar only')
    await openSheet(page, '/')
    const badges = page.locator('.hues-sheet__menu .hues-menu-badge')
    await expect(badges).toHaveCount(6)
    for (const [href, fill] of BADGE_FILLS) {
      const badge = page.locator(`.hues-sheet-row[href="${href}"] .hues-menu-badge`)
      await expect(badge).toHaveCount(1)
      const dress = await badge.evaluate((el) => {
        const box = el.getBoundingClientRect()
        const style = getComputedStyle(el)
        const glyph = el.querySelector('svg')?.getBoundingClientRect()
        // Rects are floats: sub-pixel rendering noise (±0.001) flaked
        // exact-equality on the design values (34.00003 on 2026-12-08,
        // 33.99997 earlier), so compare rounded — the 34px/19px design
        // values stay pinned, the noise does not fail unrelated gates.
        return {
          fill: style.backgroundColor,
          width: Math.round(box.width),
          height: Math.round(box.height),
          glyph: glyph === undefined ? undefined : Math.round(glyph.width),
        }
      })
      expect(dress.fill, `${href} disc fill`).toBe(fill)
      expect(dress.width, `${href} disc width`).toBe(34)
      expect(dress.height, `${href} disc height`).toBe(34)
      expect(dress.glyph, `${href} glyph size`).toBe(19)
    }
  })

  test('labels read ink 18/22 medium, never gold', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'sheet opens from the phone tab bar only')
    // Home lights no sheet row, so every label reads at rest.
    await openSheet(page, '/')
    const labels = page.locator('.hues-sheet-row__label')
    await expect(labels).toHaveCount(6)
    const type = await labels.evaluateAll((els) =>
      els.map((el) => {
        const style = getComputedStyle(el)
        return [style.color, style.fontSize, style.lineHeight, style.fontWeight, style.fontFamily] as const
      }),
    )
    for (const [color, size, leading, weight, face] of type) {
      expect(color, 'label color is ink, not gold').toBe('rgb(46, 68, 56)')
      expect(size).toBe('18px')
      expect(leading).toBe('22px')
      expect(weight).toBe('500')
      expect(face).toContain('Fraunces')
    }
  })

  test('current page takes deep semibold with the gold underline', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'sheet opens from the phone tab bar only')
    await openSheet(page, '/gather')
    const row = page.locator('.hues-sheet-row[href="/gather"]')
    await expect(row).toHaveAttribute('aria-current', 'page')
    const label = row.locator('.hues-sheet-row__label')
    const type = await label.evaluate((el) => {
      const style = getComputedStyle(el)
      return {
        color: style.color,
        weight: style.fontWeight,
        line: style.textDecorationLine,
        decoration: style.textDecorationColor,
        thickness: style.textDecorationThickness,
        offset: style.textUnderlineOffset,
      }
    })
    expect(type.color).toBe('rgb(35, 54, 43)')
    expect(type.weight).toBe('600')
    expect(type.line).toBe('underline')
    expect(type.decoration).toBe('rgb(176, 141, 55)')
    expect(type.thickness).toBe('2px')
    expect(type.offset).toBe('4px')
  })

  test('glosses render right-aligned; the account row stays gloss-free when signed out', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'sheet opens from the phone tab bar only')
    await openSheet(page, '/')
    const notes = page.locator('.hues-sheet-row__note')
    await expect(notes).toHaveText([
      'The collection, A to Z',
      'Project days and RSVPs',
      'How the park came to be',
      'A bed, a tree, a bench — your name in the park',
      'Lend a hand in the beds',
    ])
    const type = await notes.first().evaluate((el) => {
      const style = getComputedStyle(el)
      return {
        size: style.fontSize,
        leading: style.lineHeight,
        color: style.color,
        align: style.textAlign,
      }
    })
    expect(type.size).toBe('12.5px')
    expect(type.leading).toBe('16px')
    expect(type.color).toBe('rgb(78, 93, 71)')
    expect(type.align).toBe('right')
    await expect(page.locator('.hues-sheet-row[href="/account"] .hues-sheet-row__note')).toHaveCount(0)
  })

  test('social row carries share plus the four socials as 44px rounds', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'sheet opens from the phone tab bar only')
    await openSheet(page, '/')
    const rounds = page.locator('.hues-sheet__socials .hues-sheet__round')
    await expect(rounds).toHaveCount(5)
    // The share round leads; the socials follow in production order.
    await expect(page.getByRole('button', { name: 'Share Hues Floral Park with a friend' })).toBeVisible()
    for (const [label, href, external] of SOCIALS) {
      const link = page.getByRole('link', { name: label })
      await expect(link).toHaveAttribute('href', href)
      if (external) {
        await expect(link).toHaveAttribute('target', '_blank')
        await expect(link).toHaveAttribute('rel', 'noreferrer')
      } else {
        await expect(link).not.toHaveAttribute('target', '_blank')
      }
    }
    const box = await rounds.first().evaluate((el) => {
      const rect = el.getBoundingClientRect()
      const style = getComputedStyle(el)
      return { width: rect.width, height: rect.height, color: style.color }
    })
    expect(box.width).toBe(44)
    expect(box.height).toBe(44)
    expect(box.color).toBe('rgb(35, 54, 43)')
  })

  test('open sheet carries no serious/critical axe violations', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'sheet opens from the phone tab bar only')
    await openSheet(page, '/gather')
    const results = await new AxeBuilder({ page }).include('.hues-sheet').analyze()
    const violations = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
    expect(violations.map((v) => v.id)).toEqual([])
  })
})
