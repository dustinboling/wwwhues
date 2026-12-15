import { beforeAll, describe, expect, it } from 'vitest'
import { bodyOf, headOf, oneLine, readBuiltFile } from './html-helpers'
import { DAHLIA_STRIP, HOME_SOUND } from '../../content/home'
import { REVIEW_QUOTES, reviewAttribution } from '../../content/reviews'

// JS-disabled content test (Bea's gate condition): the prerendered HTML
// must carry the route's complete primary content, metadata, and JSON-LD
// in the raw HTML — no JavaScript required. Runs after build:app.

let html = ''
let text = ''

beforeAll(() => {
  html = readBuiltFile('index.html')
  text = oneLine(html)
})

describe('prerendered home HTML', () => {
  it('renders the shell: skip link, header, tab bar, footer — and no idle MiniPlayer', () => {
    expect(text).toContain('Skip to content')
    expect(text).toContain('href="#content"')
    expect(html).toContain('aria-label="Primary"')
    expect(html).toContain('aria-label="Hues"')
    for (const href of ['/', '/visit', '/help', '/whats-in-season', '/arcade', '/music']) {
      expect(html).toContain(`href="${href}"`)
    }
    expect(text).toContain('More')
    expect(text).toContain('Plan Your Visit')
    expect(html).toContain('tel:+14582451323')
    // Idle chrome (Dustin 2026-12-07): the header holds the note button,
    // never the playing bar or an open panel.
    expect(html).toContain('hues-player-idle')
    expect(html).toContain('aria-label="Open the music player"')
    for (const absent of [
      'hues-player__',
      'hues-player-chip',
      'hues-player--header',
      'hues-player-idle__panel',
    ]) {
      expect(html).not.toContain(absent)
    }
  })

  it('carries the hero: h1, lede, CTAs, and the hero plate as a real img', () => {
    expect(text).toContain(
      'A U-Pick Flower Farm Near Eugene, Oregon — Designed for Wandering and Wonder',
    )
    expect(text).toContain('cottage beds around soft green lawns')
    expect(text).toContain('Hues Floral Park · Junction City, Oregon')
    expect(text).toContain('Golden Hour Over the Beds · Hues Floral Park')
    expect(html).toContain('Watercolor of the park at golden hour')
    expect(html).toContain('as="image"')
    // React renders the prop camelCase; HTML attribute names are
    // ASCII case-insensitive, so browsers honor it either way.
    expect(html).toMatch(/imagesrcset/i)
    expect(html).toContain('media.hues.flowers')
  })

  it('carries the Sound of Hues card below the hero and the status packet', () => {
    // The shared player's home control surface (Dustin 2026-12-07): one
    // packet card in the composition for both breakpoints. The prerender
    // is idle (the shell engine only builds its audio element on first
    // play), so the card carries the play affordance and no audio bytes.
    expect(html).toContain('<h2 id="home-sound-title"')
    expect(text).toContain(HOME_SOUND.heading)
    expect(text).toContain(HOME_SOUND.copy)
    expect(text).toContain(HOME_SOUND.playLabel)
    expect(html).toContain(`href="${HOME_SOUND.more.href}"`)
    expect(text).toContain(HOME_SOUND.more.label)
    const procession = html.indexOf('home-procession')
    const hero = html.indexOf('home-hero')
    const status = html.indexOf('home-status hues-packet-card')
    const sound = html.indexOf('home-sound hues-packet-card')
    expect(procession).toBeGreaterThanOrEqual(0)
    expect(status).toBeGreaterThan(procession)
    expect(status).toBeGreaterThan(hero)
    // Dustin 2026-12-10: the music card never sits above the heading —
    // it renders below the hero and the status packet at both widths.
    expect(sound).toBeGreaterThan(status)
    expect(html).not.toContain('<audio')
  })

  it('carries the remembrance card with its title, line, and link', () => {
    expect(text).toContain('The park is closed')
    expect(text).toContain('We lost our ducks and chickens this fall')
    expect(text).toContain('the park is closed while we hold them in our hearts')
    expect(html).toContain('href="/remembrance"')
    expect(text).toContain('Remember them with us')
    expect(text).toMatch(/Season status · [A-Z][a-z]+ \d{1,2}, \d{4}/)
    expect(text).toContain('Status snapshot from')
    expect(text).toContain('the picking changes with the season')
  })

  it('retires the open-status claims: no surface still says the park is open', () => {
    for (const retired of [
      'The park is open — the picking is done',
      'The park is open',
      'Plan your visit',
      'the park stays open all winter',
      'open every day, 9:30 to sunset',
      'Every day, 9:30 AM to sunset',
      'Come wander the paths',
      'feed the ducks and chickens',
      'Free to wander',
      'Hue and Cocoa, our Angora bunnies',
    ]) {
      expect(text, `retired claim still present: ${retired}`).not.toContain(retired)
    }
  })

  it('carries Right Now, the season chapters, and their N1 links', () => {
    expect(text).toContain('Spring doesn’t start in spring. It starts now.')
    for (const title of ['Bulbs going in', 'Waking up the spring stars', 'Seed starting, cool and slow']) {
      expect(text).toContain(title)
    }
    expect(text).toContain('The year in blooms')
    for (const title of ['Spring', 'Summer', 'Fall']) {
      expect(text).toContain(title)
    }
    for (const slug of ['spring', 'summer', 'fall']) {
      expect(html).toContain(`href="/season/${slug}"`)
    }
    expect(text).toContain('March – May')
    expect(text).toContain('The full season')
  })

  it('carries the one review quote low on the page, below the sound card', () => {
    // Guest voice (Dustin 2026-12-15): the shared element, once, beside
    // the sunset band it speaks to — never in or above the hero.
    const { quote, reviewer } = REVIEW_QUOTES.home
    const attribution = reviewAttribution(reviewer)
    expect(text).toContain(quote)
    expect(text.split(quote).length - 1).toBe(1)
    expect(text).toContain(attribution)
    expect(text.split(attribution).length - 1).toBe(1)
    expect(html.match(/<figure class="hues-packet-card review-quote">/g)).toHaveLength(1)
    const hero = html.indexOf('home-hero')
    const status = html.indexOf('home-status hues-packet-card')
    const sound = html.indexOf('home-sound hues-packet-card')
    const band = html.indexOf('home-bandframe')
    const quoteAt = html.indexOf('<figure class="hues-packet-card review-quote">')
    const dusty = html.indexOf('home-dusty')
    for (const marker of [hero, status, sound, band, quoteAt, dusty]) {
      expect(marker).toBeGreaterThanOrEqual(0)
    }
    expect(hero).toBeLessThan(quoteAt)
    expect(status).toBeLessThan(quoteAt)
    expect(sound).toBeLessThan(quoteAt)
    expect(band).toBeLessThan(quoteAt)
    expect(quoteAt).toBeLessThan(dusty)
    // No sibling quote leaks onto the page.
    for (const key of ['dahlias', 'how-u-cut-works', 'floral-park', 'music'] as const) {
      expect(text, `sibling quote leaked: ${key}`).not.toContain(REVIEW_QUOTES[key].quote)
    }
  })

  it('carries the dahlia strip, dusk band, and Meet Dusty', () => {
    // Athene F4: the strip heading derives from the cultivar data —
    // tests/unit pins the derivation itself.
    expect(text).toContain(DAHLIA_STRIP.heading)
    for (const key of [
      'hues/dahlias/labyrinth-closeup.jpg',
      'hues/dahlias/break-out-closeup.jpg',
      'hues/dahlias/strawberry-ice-closeup.jpg',
      'hues/dahlias/thomas-edison-closeup.jpg',
      'hues/dahlias/golden-scepter-closeup.jpg',
      'hues/dahlias/penhill-autumn-shade-closeup.jpg',
    ]) {
      expect(html).toContain(key)
    }
    expect(text).toContain('Dinnerplates, balls, pompoms, cactus and collarettes')
    expect(text).toContain('A place created for people who need a gentle escape')
    expect(text).toContain('Evenings at Hues — music, string lights')
    expect(text).toContain('Hues didn’t start as a business plan. It started as a feeling')
    expect(text).toContain('once a Disneyland Jungle Cruise skipper')
    expect(html).toContain('alt="Dusty, farmer and creator of Hues"')
  })

  it('carries the closed visit packet: where the park is, and the remembrance door', () => {
    expect(text).toContain('The park is closed')
    expect(text).toContain('Entrance on Browns Landing Rd')
    expect(text).toContain('93485 River Road, Junction City, Oregon')
    expect(html).toContain('href="/remembrance"')
    expect(text).toContain('Remember them with us')
    expect(html).toContain('href="/how-u-cut-works"')
    // No hours, no admission line, no driving directions, no Maps doors.
    for (const retired of [
      'Every day, 9:30 AM to sunset',
      'Free admission',
      'From Eugene — about 20 minutes',
      'From Junction City — about 5 minutes',
      'Get directions',
    ]) {
      expect(text, `retired packet claim still present: ${retired}`).not.toContain(retired)
    }
    // The entity graph keeps its hasMap location (a fact that remains
    // true); the driving-directions doors are gone.
    expect(html).not.toContain('google.com/maps/dir')
    expect(html).not.toContain('home-driving__title')
  })

  it('carries the gather/sponsor/volunteer/music cards', () => {
    for (const [href, title] of [
      ['/gather', 'Project gatherings'],
      ['/sponsor', 'Help the park grow'],
      ['/volunteer', 'Lend a hand in the beds'],
      ['/music', 'The Music of Hues'],
    ]) {
      expect(html).toContain(`href="${href}"`)
      expect(text).toContain(title)
    }
    expect(text).toContain('Sponsor a bed, a bench, a stretch of path')
    expect(text).toContain('press play, and the park’s easy-listening songs')
  })

  it('carries complete metadata in the head', () => {
    expect(html).toContain('<html lang="en"')
    expect(text).toContain(
      '<title>Hues | U-Pick Flower Farm & Immersive Garden Experience in Junction City, Oregon</title>',
    )
    expect(html).toContain('name="description"')
    expect(html).toContain('u-pick flower farm and garden park in Junction City, Oregon')
    expect(html).toContain('rel="canonical"')
    expect(html).toContain('href="https://hues.flowers/"')
    expect(html).toContain('name="robots"')
    expect(html).toContain('content="index, follow"')
    expect(html).toContain('name="theme-color"')
    expect(html).toContain('content="#f7f1de"')
    expect(html).toContain('name="viewport"')
    for (const property of [
      'og:type',
      'og:site_name',
      'og:locale',
      'og:url',
      'og:title',
      'og:description',
      'og:image',
    ]) {
      expect(html).toContain(`property="${property}"`)
    }
    expect(html).toContain('content="website"')
    expect(html).toContain('content="Hues Floral Park"')
    for (const name of ['twitter:card', 'twitter:title', 'twitter:description', 'twitter:image']) {
      expect(html).toContain(`name="${name}"`)
    }
    expect(html).toContain('content="summary_large_image"')
    expect(html).toContain('application/rss+xml')
    // Deliberate preload budget (Perf #11): ≤2 font files + the hero
    // image in <head>, nothing else. (React 19's automatic eager-image
    // preloads live in the body and are characterized separately below.)
    const head = headOf(html)
    const fontPreloads = head.match(/<link rel="preload"[^>]*as="font"[^>]*>/g) ?? []
    expect(fontPreloads.length).toBe(2)
    expect(html).toContain('.woff2')
    const imagePreloads = head.match(/<link rel="preload"[^>]*as="image"[^>]*>/g) ?? []
    expect(imagePreloads.length).toBe(1)
    expect(imagePreloads[0]).toContain('hues/home/hero-golden-hour.webp')
  })

  it('carries valid JSON-LD mirroring the visible page', () => {
    const match = html.match(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/)
    expect(match).not.toBeNull()
    const jsonld = JSON.parse(match?.[1] ?? '') as {
      '@graph': Array<{ '@type'?: string | string[]; sameAs?: string[]; geo?: object }>
    }
    const business = jsonld['@graph'].find((node) =>
      Array.isArray(node['@type']) ? node['@type'].includes('LocalBusiness') : false,
    )
    expect(business).toBeDefined()
    expect(business?.['@type']).toContain('TouristAttraction')
    expect(business?.sameAs).toHaveLength(3)
    expect(business?.geo).toBeDefined()
    expect(jsonld['@graph'].some((node) => node['@type'] === 'WebSite')).toBe(true)
    expect(match?.[1]).toContain('Hues Flower Farm & Nursery')
  })
})

describe('React 19 automatic image preloads', () => {
  it('covers only eager images: tab chrome plus the hero duplicate', () => {
    // React 19's server renderer emits <link rel="preload" as="image">
    // for every eager <img> (verified by probe against react-dom/server
    // directly). Lazy content images get none. The tab chrome (8 tiny
    // above-fold artworks) is the shell's fixed cost on every route; the
    // hero duplicate carries the same srcset as the head preload, so the
    // browser fetches it once.
    const body = bodyOf(html)
    const auto = body.match(/<link rel="preload" as="image"[^>]*>/g) ?? []
    expect(auto.length).toBe(9)
    for (const tag of auto) {
      const shell = tag.includes('hues/shell/')
      const hero = tag.includes('hues/home/hero-golden-hour.webp')
      expect(shell || hero).toBe(true)
    }
  })
})

describe('prerendered 404 HTML (§5 static file)', () => {
  it('exists with the shared 404 content and both doors', () => {
    const notFound = oneLine(readBuiltFile('404.html'))
    expect(notFound).toContain('This path doesn’t lead anywhere')
    expect(notFound).toContain('404 · Off the path')
    expect(notFound).toContain('Back to the homepage')
    expect(notFound).toContain('Plan your visit')
    expect(notFound).toContain('href="/"')
    expect(notFound).toContain('href="/visit"')
  })
})
