import { createDeflateRaw } from 'node:zlib'
import { expect, test, type Page } from '@playwright/test'

// Remembrance baselines (Dustin 2026-12-08): the flock page renders one
// quiet telling at every width — head plate, four paragraphs, closing
// line. Full-page screenshots at phone + desktop pin the composition.
//
// Deterministic media: the flock procession plate serves its committed
// original bytes (public/m-art/remembrance/ — the same file
// check:app:media resolves the key to), so the baseline shows the
// real painting; every other media request gets the solid paper PNG
// (aspect-ratio slots keep layout exact).

function crc32Table(): Uint32Array {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let c = n
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c
  }
  return table
}

const CRC_TABLE = crc32Table()

function crc32(data: Buffer): number {
  let crc = 0xffffffff
  for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 0xff]! ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length, 0)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body), 0)
  return Buffer.concat([length, body, crc])
}

/** 32×32 solid paper PNG (#f7f1de) — layout-exact stand-in art. */
function placeholderPng(): Buffer {
  const header = Buffer.from('89504e470d0a1a0a', 'hex')
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(32, 0)
  ihdr.writeUInt32BE(32, 4)
  ihdr[8] = 8
  ihdr[9] = 2
  const raw = Buffer.alloc(32 * (1 + 32 * 3))
  for (let y = 0; y < 32; y += 1) {
    raw[y * 97] = 0
    for (let x = 0; x < 32; x += 1) {
      raw[y * 97 + 1 + x * 3] = 0xf7
      raw[y * 97 + 1 + x * 3 + 1] = 0xf1
      raw[y * 97 + 1 + x * 3 + 2] = 0xde
    }
  }
  const deflate = createDeflateRaw()
  const parts: Buffer[] = []
  deflate.on('data', (part: Buffer) => parts.push(part))
  deflate.end(raw)
  return Buffer.concat([
    header,
    chunk('IHDR', ihdr),
    chunk('IDAT', Buffer.concat(parts)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const REMEMBRANCE_ART_KEY = 'hues/remembrance/flock-remembrance-v4.webp'
const REMEMBRANCE_ART_FIXTURE = 'public/m-art/remembrance/flock-remembrance-v4.webp'

async function stabilize(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  await page.waitForLoadState('networkidle').catch(() => undefined)
  await page.evaluate(async () => {
    const finite = document
      .getAnimations()
      .filter((a) => a.playState === 'running' && Number.isFinite(a.effect?.getTiming().iterations))
    await Promise.race([
      Promise.all(finite.map((a) => a.finished.catch(() => undefined))),
      new Promise((resolve) => setTimeout(resolve, 3000)),
    ])
  })
}

test.beforeEach(async ({ page }) => {
  await page.route('https://media.hues.flowers/**', (route) => {
    const url = route.request().url()
    if (url.endsWith(`/${REMEMBRANCE_ART_KEY}`)) {
      return route.fulfill({ status: 200, path: REMEMBRANCE_ART_FIXTURE })
    }
    return route.fulfill({ status: 200, contentType: 'image/png', body: placeholderPng() })
  })
})

test.describe('remembrance baselines', () => {
  test('remembrance page', async ({ page }) => {
    await page.goto('/remembrance')
    await stabilize(page)

    await expect(page.getByRole('heading', { level: 1 })).toContainText('For the Flock at Hues')
    await expect(
      page.getByRole('img', {
        name: 'The Hues flock — ducks, hens, guinea fowl and our turkey hen — in procession along the pond path',
      }),
    ).toBeVisible()
    for (const opening of [
      'Our flock is gone',
      'If you walked here',
      'Hue and Cocoa',
      'I do not know how to picture',
    ]) {
      await expect(page.locator('.remembrance').getByText(opening, { exact: false })).toBeVisible()
    }
    await expect(page.locator('.remembrance__closing')).toContainText(
      'Hues Floral Park, A little world apart',
    )

    await expect(page).toHaveScreenshot('remembrance.png', { fullPage: true })
  })
})
