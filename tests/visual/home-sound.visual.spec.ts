import { expect, test, type Page } from '@playwright/test'

// Homepage Sound of Hues card (Dustin 2026-12-07): the shared player's
// home control surface — one packet card between the Procession figure
// and the season-status packet at both widths. DOM + geometry + live
// playback assertions (no screenshots): the card sits in position, its
// idle play control starts the park music through the one shared audio
// element, and the card itself is in-flow only — never a fixed or
// overlay player.

async function stabilize(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  await page.waitForLoadState('networkidle').catch(() => undefined)
}

/* 30 seconds of 8 kHz mono 16-bit sine — valid, playable, tiny (the
 * shell spec's fixture, duplicated: spec files cannot import each other
 * without re-registering tests). */
function wavBytes(): Buffer {
  const samples = 8000 * 30
  const data = Buffer.alloc(44 + samples * 2)
  data.write('RIFF', 0)
  data.writeUInt32LE(36 + samples * 2, 4)
  data.write('WAVE', 8)
  data.write('fmt ', 12)
  data.writeUInt32LE(16, 16)
  data.writeUInt16LE(1, 20)
  data.writeUInt16LE(1, 22)
  data.writeUInt32LE(8000, 24)
  data.writeUInt32LE(16000, 28)
  data.writeUInt16LE(2, 32)
  data.writeUInt16LE(16, 34)
  data.write('data', 36)
  data.writeUInt32LE(samples * 2, 40)
  for (let i = 0; i < samples; i += 1) {
    data.writeInt16LE(Math.round(Math.sin((i / samples) * Math.PI * 2 * 4) * 12000), 44 + i * 2)
  }
  return data
}

const AUDIO_PATTERN = /\.(mp3|m4a|ogg|wav|opus|weba)(\?|$)/i

test.beforeEach(async ({ page }) => {
  // Layout comes from aspect-ratio slots; media bytes never arrive —
  // except audio, which fulfills playable WAV so headless Chromium
  // really starts playback (which is what flips player state).
  await page.route('https://media.hues.flowers/**', (route) => {
    const url = route.request().url()
    if (AUDIO_PATTERN.test(url)) {
      return route.fulfill({ status: 200, contentType: 'audio/wav', body: wavBytes() })
    }
    return route.abort()
  })
})

async function topOf(page: Page, selector: string): Promise<number> {
  const box = await page.locator(selector).first().boundingBox()
  expect(box, `${selector} has a box`).not.toBeNull()
  return box?.y ?? -1
}

async function domOrder(page: Page): Promise<{ processionBeforeStatus: boolean; statusBeforeSound: boolean } | null> {
  return page.evaluate(() => {
    const procession = document.querySelector('.home-procession')
    const sound = document.querySelector('.home-sound')
    const status = document.querySelector('.home-status')
    if (procession === null || sound === null || status === null) return null
    return {
      processionBeforeStatus:
        (procession.compareDocumentPosition(status) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
      statusBeforeSound:
        (status.compareDocumentPosition(sound) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
    }
  })
}

test.describe('home Sound of Hues card', () => {
  test('phone renders the card below the status packet, under the phone heading', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'phone composition only')
    await page.goto('/')
    await stabilize(page)
    const card = page.locator('.home-sound')
    await expect(card).toBeVisible()
    await expect(card.getByRole('heading', { level: 2 })).toContainText('The Sound of Hues')
    await expect(card).toContainText('hear what the beds hear')
    expect(await domOrder(page)).toEqual({ processionBeforeStatus: true, statusBeforeSound: true })
    expect(await topOf(page, '.home-procession')).toBeLessThan(await topOf(page, '.home-status'))
    expect(await topOf(page, '.home-status')).toBeLessThan(await topOf(page, '.home-sound'))
  })

  test('desktop renders the one shared card below the hero and the overlapping status packet', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'desktop composition only')
    await page.goto('/')
    await stabilize(page)
    // The Procession figure is phone-only (display:none here), but the
    // DOM order still holds: one shared card, no -m/-d variants.
    await expect(page.locator('.home-procession')).toBeHidden()
    const card = page.locator('.home-sound')
    await expect(card).toBeVisible()
    await expect(card.getByRole('heading', { level: 2 })).toContainText('The Sound of Hues')
    expect(await domOrder(page)).toEqual({ processionBeforeStatus: true, statusBeforeSound: true })
    // Visually the card follows the hero and the overlapping status
    // packet — never above the page heading (Dustin 2026-12-10).
    expect(await topOf(page, '.home-hero')).toBeLessThan(await topOf(page, '.home-status'))
    expect(await topOf(page, '.home-status')).toBeLessThan(await topOf(page, '.home-sound'))
  })

  test('idle play starts the park music through the one shared audio element', async ({
    page,
  }) => {
    await page.goto('/')
    await stabilize(page)
    const card = page.locator('.home-sound')
    // From idle the card offers the play affordance and the document
    // holds no audio element yet (the engine builds it on first play).
    await expect(card.getByRole('button', { name: 'Play the park music' })).toBeVisible()
    await expect(page.locator('audio')).toHaveCount(0)
    await card.getByRole('button', { name: 'Play the park music' }).click()
    // Starting from the card is the Music page's first-row entry point:
    // the first set's first song, through the shared player — exactly
    // one audio element, the live title, and the standard controls.
    await expect(page.locator('audio')).toHaveCount(1)
    await expect(card.locator('.home-sound__state')).toContainText('Now playing')
    await expect(card.locator('.home-sound__track')).toContainText('Petals Open, Pale and New')
    await expect(
      card.getByRole('button', { name: 'Pause Petals Open, Pale and New' }),
    ).toBeVisible()
    await expect(card.getByRole('button', { name: 'Next track' })).toBeVisible()
    // The controls drive the shared queue: pause holds the song, next
    // advances within the set — still the one element throughout.
    await card.getByRole('button', { name: 'Pause Petals Open, Pale and New' }).click()
    await expect(card.locator('.home-sound__state')).toContainText('Paused')
    await card.getByRole('button', { name: 'Play Petals Open, Pale and New' }).click()
    await expect(card.locator('.home-sound__state')).toContainText('Now playing')
    await card.getByRole('button', { name: 'Next track' }).click()
    await expect(card.locator('.home-sound__track')).toContainText('Petal Opener')
    await expect(page.locator('audio')).toHaveCount(1)
  })

  test('the card introduces no fixed or overlay player', async ({ page }) => {
    await page.goto('/')
    await stabilize(page)
    // In-flow by construction: the card never positions, and it carries
    // no shell player chrome of its own (the header player owns playback
    // chrome once music is playing).
    const position = await page
      .locator('.home-sound')
      .evaluate((el) => getComputedStyle(el).position)
    expect(position).toBe('static')
    await expect(page.locator('.home-sound .hues-player')).toHaveCount(0)
    await page.locator('.home-sound').getByRole('button', { name: 'Play the park music' }).click()
    await expect(page.locator('.home-sound__state')).toContainText('Now playing')
    const playingPosition = await page
      .locator('.home-sound')
      .evaluate((el) => getComputedStyle(el).position)
    expect(playingPosition).toBe('static')
    await expect(page.locator('.home-sound .hues-player')).toHaveCount(0)
  })
})
