import { createDeflateRaw } from 'node:zlib'
import { expect, test, type Page } from '@playwright/test'

// Shell visual baselines (Quinn F1 return condition): header, tab bar,
// MiniPlayer idle + playing, at phone + desktop. Locator shots pin the
// components in place; the idle shot pins the player's absence (the bar
// is absent, not collapsed, when nothing plays).
//
// Deterministic media: the media domain is unreachable from CI, so the
// spec fulfills it — playable WAV bytes for audio (headless Chromium
// really starts playback, which is what flips player state), a solid
// paper PNG for images (aspect-ratio slots keep layout exact). The one
// exception is the tab bar test, which serves the repo's own shell-art
// fixtures (below) so the baseline pins the real drawn artwork — a DOM
// rect check cannot see plate-art scale, which is how the ~2× socket
// shipped with every rect green.

/** One second of 8 kHz mono 16-bit sine — valid, playable, tiny. */
function wavBytes(): Buffer {
  // 30 seconds of silence: the fixture track must outlast the test flow.
  // At 1s (the old value) the song ended mid-test whenever navigation +
  // stabilize took longer — the engine auto-advanced and the playing
  // baseline captured the NEXT track (measured 2026-12-01: the shot
  // showed "Petal Opener" instead of the clicked "Petals Open").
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

const AUDIO_PATTERN = /\.(mp3|m4a|ogg|wav|opus|weba)(\?|$)/i

// Shell-art stand-ins for the tab bar and footer tests: media key
// (SHELL_ART in content/site.ts) → the same artwork as served fixtures
// (the tab bar takes the live /m filename map under public/m-art/tabbar/:
// v19 plate, v18 disc, v18 flank medallions — Help's medallion is the
// grow variant, as on live /m; the phone footer takes the procession
// art). Paths are relative to the repo root, the suite's cwd. Served
// ONLY to those tests: every other baseline keeps the layout-exact
// placeholder, so this art coverage touches no other shot.
const SHELL_FIXTURES: Record<string, string> = {
  'hues/shell/tab-plate.webp': 'public/m-art/tabbar/tabbar-v19-plate.webp',
  'hues/shell/seasons-disc.webp': 'public/m-art/tabbar/tabbar-v18-disc.webp',
  'hues/shell/tab-home.webp': 'public/m-art/tabbar/tabbar-v18-med-home.webp',
  'hues/shell/tab-visit.webp': 'public/m-art/tabbar/tabbar-v18-med-visit.webp',
  'hues/shell/tab-help.webp': 'public/m-art/tabbar/tabbar-v18-med-grow.webp',
  'hues/shell/tab-arcade.webp': 'public/m-art/tabbar/tabbar-v18-med-arcade.webp',
  'hues/shell/tab-music.webp': 'public/m-art/tabbar/tabbar-v18-med-music.webp',
  'hues/shell/tab-more.webp': 'public/m-art/tabbar/tabbar-v18-med-more.webp',
  'hues/shell/procession.webp': 'public/m-art/procession-full.webp',
}

function shellFixture(url: string): string | null {
  for (const [key, fixture] of Object.entries(SHELL_FIXTURES)) {
    if (url.endsWith(`/${key}`)) return fixture
  }
  return null
}

async function stabilize(page: Page): Promise<void> {
  // Fonts settle before any pixel is pinned; the live queries resolve
  // to the snapshot bytes from serve-dist (no layout change either way).
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  await page.waitForLoadState('networkidle').catch(() => undefined)
  // Finite entrance animations settle too: the phone home's first-visit
  // rise runs ~1.26s (900ms + 360ms stagger), and a baseline captured
  // mid-rise diffs on exactly the risen elements (measured 2026-12-01:
  // 1,079 px on miniplayer-idle, all on the staggered masthead text).
  // Infinite state animations (player pulse, skeleton breathe) are
  // excluded by the finite-iteration filter; a 3s race caps the wait.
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

test.beforeEach(async ({ page }, testInfo) => {
  // Only the tab bar and footer baselines pin shell artwork; the rest
  // keep the placeholder (see SHELL_FIXTURES). A rename of a test below
  // fails loudly — the real-art baseline mismatches the placeholder
  // render.
  const realShellArt = testInfo.title === 'tab bar' || testInfo.title === 'footer'
  await page.route('https://media.hues.flowers/**', (route) => {
    const url = route.request().url()
    if (AUDIO_PATTERN.test(url)) {
      return route.fulfill({ status: 200, contentType: 'audio/wav', body: wavBytes() })
    }
    const fixture = realShellArt ? shellFixture(url) : null
    if (fixture !== null) {
      return route.fulfill({ status: 200, path: fixture })
    }
    return route.fulfill({ status: 200, contentType: 'image/png', body: placeholderPng() })
  })
})

test.describe('shell baselines', () => {
  test('header', async ({ page }, testInfo) => {
    await page.goto('/')
    await stabilize(page)
    // The phone header is the TopBar, the desktop header the SiteHeader.
    const selector = testInfo.project.name === 'mobile' ? '.hues-topbar' : '.hues-site-header'
    await expect(page.locator(selector).first()).toHaveScreenshot('header.png')
  })

  test('tab bar', async ({ page }, testInfo) => {
    await page.goto('/')
    await stabilize(page)
    // Nadia §3: phone gets the tab bar, tablet/desktop get the SiteHeader
    // (exactly one labelled navigation per breakpoint, the inactive tree
    // display:none). On desktop there is nothing to shoot, so the test
    // pins the absence instead of screenshotting a hidden element.
    if (testInfo.project.name === 'mobile') {
      await expect(page.locator('.hues-tabbar')).toHaveScreenshot('tabbar.png')
    } else {
      await expect(page.locator('.hues-tabbar')).toBeHidden()
    }
  })

  test('footer', async ({ page }, testInfo) => {
    await page.goto('/')
    await stabilize(page)
    // The phone footer is the compact Print Edition ending, the desktop
    // footer the deep-green card.
    const selector =
      testInfo.project.name === 'mobile'
        ? '.hues-site-footer--phone'
        : '.hues-site-footer--desktop'
    await expect(page.locator(selector).first()).toHaveScreenshot('footer.png')
  })

  test('mini player idle (note button)', async ({ page }) => {
    await page.goto('/')
    await stabilize(page)
    // Idle is the music-note button, at every width (Dustin 2026-12-07:
    // the player lives in the header at all times): exactly one idle
    // button renders; neither the playing bar nor the phone chip does.
    await expect(page.locator('.hues-player-idle')).toHaveCount(1)
    await expect(page.locator('.hues-player')).toHaveCount(0)
    await expect(page.locator('.hues-player-chip')).toHaveCount(0)
    // Full viewport pins the idle chrome: tab bar last, no player above it.
    // Quinn re-gate tolerance (Slice F): this full-page shot carries
    // environment antialiasing variance — measured 403 px mobile / 396 px
    // desktop, antialiasing only, content verified identical. The
    // per-assertion cap absorbs it; baselines are environment-neutral and
    // are never regenerated for environment reasons. Locator shots keep
    // the global 150 px cap. (No maxDiffPixelRatio: Playwright takes the
    // minimum of the two, so a ratio beside the cap can never loosen.)
    await expect(page).toHaveScreenshot('miniplayer-idle.png', { maxDiffPixels: 600 })
  })

  test('mini player playing', async ({ page }, testInfo) => {
    // Idle-before header height: the header with no player anywhere,
    // measured on / — the same route the playing assertions use. The core
    // proof is rendered, not token arithmetic: the header total must
    // measure IDENTICAL idle-before, playing(-collapsed, -expanded on
    // phone), and idle-after.
    const isMobile = testInfo.project.name === 'mobile'
    const headerSelector = isMobile ? '.hues-topbar' : '.hues-site-header'
    let idleBeforeHeight: number | undefined
    await page.goto('/')
    await stabilize(page)
    await expect(page.locator('.hues-player')).toHaveCount(0)
    await expect(page.locator('.hues-player-chip')).toHaveCount(0)
    idleBeforeHeight = (await page.locator(headerSelector).first().boundingBox())?.height
    expect(idleBeforeHeight).toBeDefined()
    await page.goto('/music')
    await stabilize(page)
    // A real tap on a real song: headless Chromium plays the fulfilled
    // WAV, the audio element fires play, engine state flips to playing.
    // /music is the full view (Nadia §4.4), so the shell bar stays away
    // here: playback is pinned on the song row's Now-playing state.
    await page.getByRole('button', { name: /^Play / }).first().click()
    await expect(page.locator('.music-row__state', { hasText: 'Now playing' })).toBeVisible()
    // The bar lives in the shell, not the route: a client-side move to
    // Home keeps the song playing (a document load would restore paused).
    // Home is the tab-bar tab on phone, the brand lockup on desktop.
    if (testInfo.project.name === 'mobile') {
      await page.locator('.hues-tabbar').getByRole('link', { name: 'Home' }).click()
    } else {
      await page.locator('.hues-site-header').getByRole('link', { name: 'Hues home: Floral Park a little world apart' }).click()
    }
    await page.waitForURL('/')
    await stabilize(page)
    const player = page.locator('.hues-player')
    const chip = page.locator('.hues-player-chip')
    if (isMobile) {
      // Phone header chip: exactly one chip in the TopBar, no corner card
      // anywhere below 768px.
      await expect(chip).toHaveCount(1)
      await expect(player).toHaveCount(0)
      await expect(chip).toBeVisible()
      await expect(chip).toHaveAttribute('data-playing', 'true')
      const header = page.locator(headerSelector).first()
      const headerBox = await header.boundingBox()
      const chipBox = await chip.boundingBox()
      expect(headerBox).not.toBeNull()
      expect(chipBox).not.toBeNull()
      // The chip sits inside the header box, and the header keeps its
      // idle height with the chip playing-collapsed.
      expect(chipBox!.x).toBeGreaterThanOrEqual(headerBox!.x)
      expect(chipBox!.x + chipBox!.width).toBeLessThanOrEqual(headerBox!.x + headerBox!.width)
      expect(chipBox!.y).toBeGreaterThanOrEqual(headerBox!.y)
      expect(chipBox!.y + chipBox!.height).toBeLessThanOrEqual(headerBox!.y + headerBox!.height)
      expect(headerBox!.height).toBe(idleBeforeHeight)
      // Row fit: chip + account round inside the viewport (winter
      // 2026: no Plan pill in the header), and the header never scrolls
      // horizontally.
      const viewport = page.viewportSize()
      expect(viewport).not.toBeNull()
      await expect(page.locator('.hues-topbar__plan')).toHaveCount(0)
      const accountBox = await page.locator('.hues-topbar .hues-account-button').first().boundingBox()
      for (const box of [chipBox, accountBox]) {
        expect(box).not.toBeNull()
        expect(box!.x).toBeGreaterThanOrEqual(0)
        expect(box!.x + box!.width).toBeLessThanOrEqual(viewport!.width)
      }
      const overflow = await page.evaluate(() => {
        const el = document.querySelector('.hues-topbar')
        if (el === null) return null
        return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth }
      })
      expect(overflow).not.toBeNull()
      expect(overflow!.scrollWidth).toBe(overflow!.clientWidth)
      // Height = account button height (Dustin 2026-12-07): exact
      // equality on the rendered border boxes.
      expect(chipBox!.height).toBe(accountBox!.height)
      // Chip anatomy: dot, play/pause, truncated text title — no link.
      await expect(chip.locator('.hues-player-chip__dot')).toBeVisible()
      const toggle = chip.getByRole('button', { name: /^(Play|Pause) / })
      await expect(toggle).toBeVisible()
      await expect(chip.locator('.hues-player-chip__title')).toHaveCSS('white-space', 'nowrap')
      await expect(chip.locator('.hues-player-chip__title')).toHaveCSS('text-overflow', 'ellipsis')
      await expect(chip.locator('a')).toHaveCount(0)
      const expand = chip.getByRole('button', { name: /^(Show|Hide) full player/ })
      await expect(expand).toHaveAttribute('aria-expanded', 'false')
      await expect(chip).toHaveScreenshot('miniplayer-playing.png')
      // Play/pause on the chip toggles without opening the panel.
      await toggle.click()
      await expect(expand).toHaveAttribute('aria-expanded', 'false')
      await expect(page.getByRole('dialog', { name: /^Now playing/ })).toHaveCount(0)
      await toggle.click()
      await expect(chip).toHaveAttribute('data-playing', 'true')
      // The panel opens on chip tap: labelled dialog, full title text,
      // set label, the standard controls, a close control — no link.
      const contentBefore = await page.locator('#content').first().boundingBox()
      await expand.click()
      await expect(expand).toHaveAttribute('aria-expanded', 'true')
      const panel = page.getByRole('dialog', { name: /^Now playing/ })
      await expect(panel).toBeVisible()
      await stabilize(page)
      expect(await panel.getAttribute('id')).toBe(await expand.getAttribute('aria-controls'))
      await expect(panel.locator('a')).toHaveCount(0)
      await expect(panel.getByRole('button', { name: 'Next track' })).toBeVisible()
      await expect(panel.getByRole('button', { name: /^(Play|Pause) / })).toBeVisible()
      await expect(panel.getByRole('button', { name: /^Stop / })).toBeVisible()
      const close = panel.getByRole('button', { name: 'Close player' })
      await expect(close).toBeVisible()
      // Overlay, not reflow: the header keeps its idle height and the
      // page content box does not move under the open panel.
      expect((await header.boundingBox())?.height).toBe(idleBeforeHeight)
      expect(await page.locator('#content').first().boundingBox()).toEqual(contentBefore)
      await expect(panel).toHaveScreenshot('miniplayer-panel.png')
      // Every close path collapses to the chip with focus on the chip.
      await page.keyboard.press('Escape')
      await expect(panel).toHaveCount(0)
      await expect(expand).toHaveAttribute('aria-expanded', 'false')
      await expect(expand).toBeFocused()
      await expand.click()
      await expect(panel).toBeVisible()
      await close.click()
      await expect(panel).toHaveCount(0)
      await expect(expand).toBeFocused()
      await expand.click()
      await expect(panel).toBeVisible()
      // Outside tap: the visible page h1 (never a link, outside the chip).
      await page.getByRole('heading', { level: 1 }).click()
      await expect(panel).toHaveCount(0)
      await expect(expand).toBeFocused()
      // The tap can leave the page scrolled (the h1 may sit below the
      // fold), and a scrolled TopBar legitimately carries its 1px bottom
      // border — but every geometry assertion below compares against the
      // scroll-0 idle height, so restore the top first.
      await page.evaluate(() => window.scrollTo(0, 0))
      await expect.poll(async () => (await header.boundingBox())?.height).toBe(idleBeforeHeight)
      await expand.click()
      await expect(panel).toBeVisible()
      await expand.click()
      await expect(panel).toHaveCount(0)
      await expect(expand).toHaveAttribute('aria-expanded', 'false')
      // Stop from the panel unmounts the chip; the header returns to idle.
      await expand.click()
      await expect(panel).toBeVisible()
      await panel.getByRole('button', { name: /^Stop / }).click()
      await expect(chip).toHaveCount(0)
      await expect(player).toHaveCount(0)
      expect((await header.boundingBox())?.height).toBe(idleBeforeHeight)
    } else {
      await expect(player).toBeVisible()
      await expect(player).toHaveAttribute('data-playing', 'true')
      // Header placement: exactly one player, inside the header box — no
      // corner card anywhere — and the header keeps its idle height while
      // the player comes and goes.
      await expect(player).toHaveCount(1)
      const header = page.locator('.hues-site-header').first()
      const headerBox = await header.boundingBox()
      const playerBox = await player.boundingBox()
      expect(headerBox).not.toBeNull()
      expect(playerBox).not.toBeNull()
      expect(playerBox!.x).toBeGreaterThanOrEqual(headerBox!.x)
      expect(playerBox!.x + playerBox!.width).toBeLessThanOrEqual(headerBox!.x + headerBox!.width)
      expect(playerBox!.y).toBeGreaterThanOrEqual(headerBox!.y)
      expect(playerBox!.y + playerBox!.height).toBeLessThanOrEqual(headerBox!.y + headerBox!.height)
      // Rendered content fit (repair gate): the player must not exceed the
      // header's CONTENT height — the inner box minus its own rendered
      // vertical padding — measured live, never from token arithmetic.
      const innerBox = await page.locator('.hues-site-header__inner').first().boundingBox()
      expect(innerBox).not.toBeNull()
      const paddingY = await page.evaluate(() => {
        const el = document.querySelector('.hues-site-header__inner')
        if (el === null) return null
        const cs = getComputedStyle(el)
        return Number.parseFloat(cs.paddingTop) + Number.parseFloat(cs.paddingBottom)
      })
      expect(paddingY).not.toBeNull()
      const contentHeight = innerBox!.height - (paddingY as number)
      expect(playerBox!.height).toBeLessThanOrEqual(contentHeight)
      // One-line compact row, rendered: dot, the song title alone,
      // previous, play/pause, next, stop, the seek slider, the mute
      // round, and the volume slider share one vertical center within
      // the player, and the player is shallower than two stacked
      // control rows. The set label and the seek times never display
      // in the header player (Dustin 2026-12-11) — the title is the
      // only visible text.
      const playerCenterY = playerBox!.y + playerBox!.height / 2
      const dotBox = await player.locator('.hues-player__dot').boundingBox()
      const titleBox = await player.locator('.hues-player__title').boundingBox()
      const prevBox = await player.getByRole('button', { name: 'Previous track' }).boundingBox()
      const nextBox = await player.getByRole('button', { name: 'Next track' }).boundingBox()
      const toggleBox = await player.getByRole('button', { name: /^(Play|Pause) / }).boundingBox()
      const stopBox = await player.getByRole('button', { name: /^Stop / }).boundingBox()
      const seekBox = await player.getByRole('slider', { name: /^Seek in / }).boundingBox()
      const muteBox = await player.getByRole('button', { name: /^(Mute|Unmute) / }).boundingBox()
      const volumeBox = await player.getByRole('slider', { name: 'Volume' }).boundingBox()
      for (const box of [dotBox, titleBox, prevBox, nextBox, toggleBox, stopBox, seekBox, muteBox, volumeBox]) {
        expect(box).not.toBeNull()
        expect(Math.abs(box!.y + box!.height / 2 - playerCenterY)).toBeLessThanOrEqual(2)
        expect(box!.y).toBeGreaterThanOrEqual(playerBox!.y)
        expect(box!.y + box!.height).toBeLessThanOrEqual(playerBox!.y + playerBox!.height)
      }
      // Full transport (Dustin 2026-12-10): every control visible and
      // labelled — the seek slider announces its position, the volume
      // slider its percent. The set label and the seek times stay in
      // the DOM but never display (Dustin 2026-12-11): the slider
      // rides alone, its value text still announcing both times.
      await expect(player.getByRole('button', { name: 'Previous track' })).toBeVisible()
      await expect(player.getByRole('slider', { name: /^Seek in / })).toBeVisible()
      await expect(player.getByRole('slider', { name: 'Volume' })).toBeVisible()
      await expect(player.locator('.hues-player__set')).toHaveCount(1)
      await expect(player.locator('.hues-player__set')).toBeHidden()
      await expect(player.locator('.hues-player__time')).toHaveCount(2)
      await expect(player.locator('.hues-player__time').first()).toBeHidden()
      await expect(player.locator('.hues-player__time').last()).toBeHidden()
      // Transport fills the pill (Dustin 2026-12-11): every round —
      // previous, play/pause, next, stop, mute — renders at the
      // pill-height size with the larger glyph, and the seek slider
      // rides longer where the set label and times used to be.
      for (const box of [prevBox, toggleBox, nextBox, stopBox, muteBox]) {
        expect(box).not.toBeNull()
        expect(box!.width).toBe(32)
        expect(box!.height).toBe(32)
      }
      const glyphSizes = await page.evaluate(() => {
        const svgs = [...document.querySelectorAll('.hues-player--header button svg')]
        return svgs.map((svg) => {
          const rect = svg.getBoundingClientRect()
          return { width: rect.width, height: rect.height }
        })
      })
      expect(glyphSizes).toHaveLength(5)
      for (const glyph of glyphSizes) {
        expect(glyph.width).toBe(20)
        expect(glyph.height).toBe(20)
      }
      expect(seekBox).not.toBeNull()
      expect(seekBox!.width).toBe(96)
      // The wider pill (Dustin 2026-12-10): past 300px at 1280 (the
      // old three-round pill measured ~157). The larger rounds and the
      // longer seek narrowed the 1280 title to ~57px (Dustin
      // 2026-12-11) — past 48px, truncating gracefully where the
      // header genuinely runs out of room, never a control.
      expect(playerBox!.width).toBeGreaterThan(300)
      expect(titleBox!.width).toBeGreaterThanOrEqual(48)
      await expect(player.locator('.hues-player__title')).toHaveCSS('white-space', 'nowrap')
      await expect(player.locator('.hues-player__title')).toHaveCSS('text-overflow', 'ellipsis')
      expect(toggleBox).not.toBeNull()
      expect(playerBox!.height).toBeLessThan(2 * toggleBox!.height)
      // Idle-before identical: the header total with the player playing
      // matches the idle header measured before playback started.
      expect(headerBox!.height).toBe(idleBeforeHeight)
      // Row fit (continuation gate): nothing renders outside the header's
      // box at 1280px — the header never scrolls horizontally, and the
      // player + account round (the row's right edge, the spill the
      // repair head showed) stay inside the viewport. Winter 2026: no
      // Plan pill in the header.
      const overflow = await page.evaluate(() => {
        const el = document.querySelector('.hues-site-header')
        if (el === null) return null
        return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth }
      })
      expect(overflow).not.toBeNull()
      expect(overflow!.scrollWidth).toBe(overflow!.clientWidth)
      const viewport = page.viewportSize()
      expect(viewport).not.toBeNull()
      await expect(page.locator('.hues-site-header__plan')).toHaveCount(0)
      const accountBox = await page.locator('.hues-site-header .hues-account-button').first().boundingBox()
      for (const box of [playerBox, accountBox]) {
        expect(box).not.toBeNull()
        expect(box!.x).toBeGreaterThanOrEqual(0)
        expect(box!.x + box!.width).toBeLessThanOrEqual(viewport!.width)
      }
      // Playing-only squeeze (Dustin 2026-12-10): the brand lockup
      // stays away (script logo alone), while every nav-pill link keeps
      // its full text — the squeeze comes from chrome, never text.
      await expect(header.locator('.hues-site-header__lockup')).toBeHidden()
      const clippedLinks = await page.evaluate(() => {
        const links = [...document.querySelectorAll('.hues-site-header__pill a')]
        return links.filter((link) => link.scrollWidth > link.clientWidth + 1).length
      })
      expect(clippedLinks).toBe(0)
      // Height = account button height (Dustin 2026-12-07): exact
      // equality on the rendered border boxes.
      expect(playerBox!.height).toBe(accountBox!.height)
      await expect(player).toHaveScreenshot('miniplayer-playing.png')
      const playingHeight = (await header.boundingBox())?.height
      await player.getByRole('button', { name: /^Stop / }).click()
      await expect(player).toHaveCount(0)
      const idleAfterHeight = (await header.boundingBox())?.height
      expect(idleAfterHeight).toBe(playingHeight)
      expect(idleAfterHeight).toBe(idleBeforeHeight)
    }
  })

  test('mini player header height equals account button at 1180x820', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'the iPad plate runs on desktop only')
    await page.setViewportSize({ width: 1180, height: 820 })
    await page.goto('/')
    await stabilize(page)
    await expect(page.locator('.hues-player')).toHaveCount(0)
    await expect(page.locator('.hues-player-chip')).toHaveCount(0)
    const idleHeight = (await page.locator('.hues-site-header').first().boundingBox())?.height
    expect(idleHeight).toBeDefined()
    await page.goto('/music')
    await stabilize(page)
    await page.getByRole('button', { name: /^Play / }).first().click()
    await expect(page.locator('.music-row__state', { hasText: 'Now playing' })).toBeVisible()
    await page.locator('.hues-site-header').getByRole('link', { name: 'Hues home: Floral Park a little world apart' }).click()
    await page.waitForURL('/')
    await stabilize(page)
    const player = page.locator('.hues-player')
    await expect(player).toBeVisible()
    await expect(player).toHaveAttribute('data-playing', 'true')
    // Title-only text at iPad width (Dustin 2026-12-11): the song
    // title shows — in full, never truncated — with NO visible set
    // label and NO visible time readouts. Both stay in the DOM (the
    // slider's value text still announces the times); only the
    // visible spans went away.
    await expect(player.locator('.hues-player__title')).toBeVisible()
    await expect(player.locator('.hues-player__set')).toHaveCount(1)
    await expect(player.locator('.hues-player__set')).toBeHidden()
    await expect(player.locator('.hues-player__time')).toHaveCount(2)
    await expect(player.locator('.hues-player__time').first()).toBeHidden()
    await expect(player.locator('.hues-player__time').last()).toBeHidden()
    await expect(player.getByRole('button', { name: 'Previous track' })).toBeVisible()
    await expect(player.getByRole('slider', { name: /^Seek in / })).toBeVisible()
    await expect(player.getByRole('slider', { name: 'Volume' })).toBeVisible()
    const titleClipped = await page.evaluate(() => {
      const title = document.querySelector('.hues-player__title')
      if (title === null) return null
      return title.scrollWidth > title.clientWidth + 1
    })
    expect(titleClipped).toBe(false)
    // Transport fills the pill (Dustin 2026-12-11): every round
    // renders at the pill-height size with the larger glyph.
    const prevBox = await player.getByRole('button', { name: 'Previous track' }).boundingBox()
    const toggleBox = await player.getByRole('button', { name: /^(Play|Pause) / }).boundingBox()
    const nextBox = await player.getByRole('button', { name: 'Next track' }).boundingBox()
    const stopBox = await player.getByRole('button', { name: /^Stop / }).boundingBox()
    const muteBox = await player.getByRole('button', { name: /^(Mute|Unmute) / }).boundingBox()
    for (const box of [prevBox, toggleBox, nextBox, stopBox, muteBox]) {
      expect(box).not.toBeNull()
      expect(box!.width).toBe(32)
      expect(box!.height).toBe(32)
    }
    await expect(player).toHaveScreenshot('miniplayer-playing-1180.png')
    // Height = account button height (Dustin 2026-12-07): exact equality
    // on the rendered border boxes. Rendered assertions only — no new
    // baseline; the 1280 locator shot already pins the player's pixels.
    const playerBox = await player.boundingBox()
    const accountBox = await page.locator('.hues-site-header .hues-account-button').first().boundingBox()
    expect(playerBox).not.toBeNull()
    expect(accountBox).not.toBeNull()
    expect(playerBox!.height).toBe(accountBox!.height)
    // The header keeps its idle height and the row fits the viewport
    // with no horizontal scroll, as at 1280.
    expect((await page.locator('.hues-site-header').first().boundingBox())?.height).toBe(idleHeight)
    const overflow = await page.evaluate(() => {
      const el = document.querySelector('.hues-site-header')
      if (el === null) return null
      return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth }
    })
    expect(overflow).not.toBeNull()
    expect(overflow!.scrollWidth).toBe(overflow!.clientWidth)
    // Winter 2026: no Plan pill in the header — same as the 1280 case.
    await expect(page.locator('.hues-site-header__plan')).toHaveCount(0)
    for (const box of [playerBox, accountBox]) {
      expect(box).not.toBeNull()
      expect(box!.x).toBeGreaterThanOrEqual(0)
      expect(box!.x + box!.width).toBeLessThanOrEqual(1180)
    }
  })

  test('mini player header at 820x1180 (iPad portrait)', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'the iPad plate runs on desktop only')
    await page.setViewportSize({ width: 820, height: 1180 })
    await page.goto('/')
    await stabilize(page)
    await expect(page.locator('.hues-player')).toHaveCount(0)
    await expect(page.locator('.hues-player-chip')).toHaveCount(0)
    const idleHeight = (await page.locator('.hues-site-header').first().boundingBox())?.height
    expect(idleHeight).toBeDefined()
    await page.goto('/music')
    await stabilize(page)
    await page.getByRole('button', { name: /^Play / }).first().click()
    await expect(page.locator('.music-row__state', { hasText: 'Now playing' })).toBeVisible()
    await page.locator('.hues-site-header').getByRole('link', { name: 'Hues home: Floral Park a little world apart' }).click()
    await page.waitForURL('/')
    await stabilize(page)
    const player = page.locator('.hues-player')
    await expect(player).toBeVisible()
    await expect(player).toHaveAttribute('data-playing', 'true')
    // Title-only text in portrait too (Dustin 2026-12-11): the song
    // title shows with NO visible set label and NO visible time
    // readouts — both stay in the DOM, only the visible spans went.
    await expect(player.locator('.hues-player__title')).toBeVisible()
    await expect(player.locator('.hues-player__set')).toHaveCount(1)
    await expect(player.locator('.hues-player__set')).toBeHidden()
    await expect(player.locator('.hues-player__time')).toHaveCount(2)
    await expect(player.locator('.hues-player__time').first()).toBeHidden()
    await expect(player.locator('.hues-player__time').last()).toBeHidden()
    await expect(player.getByRole('button', { name: 'Previous track' })).toBeVisible()
    await expect(player.getByRole('slider', { name: /^Seek in / })).toBeVisible()
    await expect(player.getByRole('slider', { name: 'Volume' })).toBeVisible()
    // Transport fills the pill: every round at the pill-height size.
    const prevBox = await player.getByRole('button', { name: 'Previous track' }).boundingBox()
    const toggleBox = await player.getByRole('button', { name: /^(Play|Pause) / }).boundingBox()
    const nextBox = await player.getByRole('button', { name: 'Next track' }).boundingBox()
    const stopBox = await player.getByRole('button', { name: /^Stop / }).boundingBox()
    const muteBox = await player.getByRole('button', { name: /^(Mute|Unmute) / }).boundingBox()
    for (const box of [prevBox, toggleBox, nextBox, stopBox, muteBox]) {
      expect(box).not.toBeNull()
      expect(box!.width).toBe(32)
      expect(box!.height).toBe(32)
    }
    // The portrait row is tighter than landscape, so the title yields
    // with an ellipsis (~73px) — never a control.
    const titleBox = await player.locator('.hues-player__title').boundingBox()
    expect(titleBox).not.toBeNull()
    expect(titleBox!.width).toBeGreaterThanOrEqual(48)
    await expect(player.locator('.hues-player__title')).toHaveCSS('white-space', 'nowrap')
    await expect(player.locator('.hues-player__title')).toHaveCSS('text-overflow', 'ellipsis')
    await expect(player).toHaveScreenshot('miniplayer-playing-portrait.png')
    // Height = account button height (Dustin 2026-12-07): exact equality
    // on the rendered border boxes.
    const playerBox = await player.boundingBox()
    const accountBox = await page.locator('.hues-site-header .hues-account-button').first().boundingBox()
    expect(playerBox).not.toBeNull()
    expect(accountBox).not.toBeNull()
    expect(playerBox!.height).toBe(accountBox!.height)
    // The header keeps its idle height and the row fits the viewport
    // with no horizontal scroll, as at 1280 and 1180.
    expect((await page.locator('.hues-site-header').first().boundingBox())?.height).toBe(idleHeight)
    const overflow = await page.evaluate(() => {
      const el = document.querySelector('.hues-site-header')
      if (el === null) return null
      return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth }
    })
    expect(overflow).not.toBeNull()
    expect(overflow!.scrollWidth).toBe(overflow!.clientWidth)
    await expect(page.locator('.hues-site-header__plan')).toHaveCount(0)
    for (const box of [playerBox, accountBox]) {
      expect(box).not.toBeNull()
      expect(box!.x).toBeGreaterThanOrEqual(0)
      expect(box!.x + box!.width).toBeLessThanOrEqual(820)
    }
  })

  test('mini player phone fit at 360px', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'the 360px fit case runs on mobile only')
    await page.setViewportSize({ width: 360, height: 740 })
    await page.goto('/')
    await stabilize(page)
    await expect(page.locator('.hues-player-chip')).toHaveCount(0)
    await expect(page.locator('.hues-player')).toHaveCount(0)
    const idleHeight = (await page.locator('.hues-topbar').first().boundingBox())?.height
    expect(idleHeight).toBeDefined()
    await page.goto('/music')
    await stabilize(page)
    await page.getByRole('button', { name: /^Play / }).first().click()
    await expect(page.locator('.music-row__state', { hasText: 'Now playing' })).toBeVisible()
    await page.locator('.hues-tabbar').getByRole('link', { name: 'Home' }).click()
    await page.waitForURL('/')
    await stabilize(page)
    const chip = page.locator('.hues-player-chip')
    await expect(chip).toBeVisible()
    await expect(page.locator('.hues-player')).toHaveCount(0)
    const header = page.locator('.hues-topbar').first()
    // Identical header height idle, playing-collapsed, playing-expanded.
    expect((await header.boundingBox())?.height).toBe(idleHeight)
    await chip.getByRole('button', { name: /^Show full player/ }).click()
    await expect(page.getByRole('dialog', { name: /^Now playing/ })).toBeVisible()
    expect((await header.boundingBox())?.height).toBe(idleHeight)
    // Chip + account round inside the viewport, no spill (winter 2026:
    // no Plan pill in the header).
    const chipBox = await chip.boundingBox()
    await expect(page.locator('.hues-topbar__plan')).toHaveCount(0)
    const accountBox = await page.locator('.hues-topbar .hues-account-button').first().boundingBox()
    for (const box of [chipBox, accountBox]) {
      expect(box).not.toBeNull()
      expect(box!.x).toBeGreaterThanOrEqual(0)
      expect(box!.x + box!.width).toBeLessThanOrEqual(360)
    }
    const overflow = await page.evaluate(() => {
      const el = document.querySelector('.hues-topbar')
      if (el === null) return null
      return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth }
    })
    expect(overflow).not.toBeNull()
    expect(overflow!.scrollWidth).toBe(overflow!.clientWidth)
  })
})
