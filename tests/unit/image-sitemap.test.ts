import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { MEDIA_ORIGIN, mediaKeyFromUrl, resolveMediaOriginal } from '../../scripts/media-map.mjs'
import {
  buildImageSitemapXml,
  canonicalPathsFromSitemap,
  collectImageSitemapEntries,
  collectPageImageKeys,
  IMAGE_SITEMAP_SITE_URL,
} from '../../scripts/write-image-sitemap.mjs'

// Image-sitemap generator contracts: the writer derives page→image
// entries from prerendered HTML and serializes a Google image sitemap.
// These pin the rules on fixtures (no build needed); the html tests pin
// the real dist/client bytes. Fixture keys resolve through the real
// media map (overrides + prefix rules) — none are invented.

interface ImageSitemapEntry {
  path: string
  keys: string[]
}

const FIXTURE_SITEMAP = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://hues.flowers/</loc>
  </url>
  <url>
    <loc>https://hues.flowers/visit</loc>
  </url>
  <url>
    <loc>https://hues.flowers/season/spring</loc>
  </url>
  <url>
    <loc>https://hues.flowers/empty</loc>
  </url>
</urlset>
`

const HOME_HTML = `<!doctype html><html><head>
<meta property="og:image" content="https://media.hues.flowers/cdn-cgi/image/format=auto,width=1024,quality=80/hues/og/home.webp" />
<script type="application/json">{"tabArt":"hues/shell/tab-home.webp"}</script>
</head><body>
<img src="https://media.hues.flowers/cdn-cgi/image/format=auto,width=768,quality=80/hues/m-art/fixture-hero.webp" srcset="https://media.hues.flowers/cdn-cgi/image/format=auto,width=320,quality=80/hues/m-art/fixture-hero.webp 320w, https://media.hues.flowers/cdn-cgi/image/format=auto,width=768,quality=80/hues/m-art/fixture-hero.webp 768w" alt="" />
<img src="https://media.hues.flowers/hues/m-art/a&b.webp" alt="" />
<link rel="stylesheet" href="/assets/app.css" />
<!-- lookalikes that must never enter the sitemap -->
<p>import { x } from '@hues/ui'; see hues/no-raw-hex and hues/tokens/tokens.</p>
<audio src="https://media.hues.flowers/music/tracks/01-song.mp3"></audio>
<link rel="preload" href="https://media.hues.flowers/hues/fonts/files/newsreader-roman-latin.woff2" as="font" />
<script>const track = "hues/dahlias/fixture/song.mp3";</script>
</body></html>
`

const VISIT_HTML = `<!doctype html><html><head>
<meta property="og:image" content="https://media.hues.flowers/cdn-cgi/image/format=auto,width=1024,quality=80/hues/og/home.webp" />
</head><body>
<img src="https://media.hues.flowers/cdn-cgi/image/format=auto,width=480,quality=80/hues/m-art/stones.webp" srcset="https://media.hues.flowers/cdn-cgi/image/format=auto,width=320,quality=80/hues/m-art/stones.webp 320w, https://media.hues.flowers/cdn-cgi/image/format=auto,width=480,quality=80/hues/m-art/stones.webp 480w" alt="" />
</body></html>
`

const SPRING_HTML = `<!doctype html><html><head></head><body>
<img src="https://media.hues.flowers/cdn-cgi/image/format=auto,width=768,quality=85,fit=pad,background=%23f7f1de/hues/seasons/cards/early-may.webp" alt="" />
</body></html>
`

const EMPTY_HTML = '<!doctype html><html><head></head><body><p>No images here.</p></body></html>'

function fixtureClientDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'image-sitemap-'))
  writeFileSync(join(dir, 'sitemap.xml'), FIXTURE_SITEMAP)
  writeFileSync(join(dir, 'index.html'), HOME_HTML)
  mkdirSync(join(dir, 'visit'), { recursive: true })
  writeFileSync(join(dir, 'visit', 'index.html'), VISIT_HTML)
  mkdirSync(join(dir, 'season', 'spring'), { recursive: true })
  writeFileSync(join(dir, 'season', 'spring', 'index.html'), SPRING_HTML)
  mkdirSync(join(dir, 'empty'), { recursive: true })
  writeFileSync(join(dir, 'empty', 'index.html'), EMPTY_HTML)
  return dir
}

/** Minimal XML text unescape (&amp; last, so &amp;lt; stays &lt;). */
function unescapeXml(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
}

interface ParsedUrl {
  loc: string
  images: string[]
}

function parseImageSitemap(xml: string): ParsedUrl[] {
  const urls: ParsedUrl[] = []
  for (const block of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
    const body = block[1] ?? ''
    const loc = body.match(/<loc>([^<]+)<\/loc>/)
    if (loc?.[1] === undefined) throw new Error('sitemap <url> without <loc>')
    const images = [...body.matchAll(/<image:loc>([^<]+)<\/image:loc>/g)].map((m) =>
      unescapeXml(m[1] ?? ''),
    )
    urls.push({ loc: unescapeXml(loc[1]), images })
  }
  return urls
}

describe('canonicalPathsFromSitemap', () => {
  it('reads canonical paths in sitemap order', () => {
    expect(canonicalPathsFromSitemap(FIXTURE_SITEMAP)).toEqual(['/', '/visit', '/season/spring', '/empty'])
  })
})

describe('collectPageImageKeys', () => {
  it('decodes transform URLs, inlines bare keys, and dedupes widths', () => {
    expect(collectPageImageKeys(HOME_HTML)).toEqual([
      'hues/m-art/a&b.webp',
      'hues/m-art/fixture-hero.webp',
      'hues/og/home.webp',
      'hues/shell/tab-home.webp',
    ])
    expect(collectPageImageKeys(VISIT_HTML)).toEqual(['hues/m-art/stones.webp', 'hues/og/home.webp'])
  })

  it('excludes audio, fonts, tracks, and hues/ lookalikes', () => {
    const keys = collectPageImageKeys(HOME_HTML)
    for (const key of keys) {
      expect(key).not.toContain('music/tracks')
      expect(key).not.toContain('woff2')
      expect(key).not.toContain('mp3')
      expect(key).not.toContain('no-raw-hex')
    }
    expect(keys.some((key) => key.includes('tokens'))).toBe(false)
    expect(keys.some((key) => key === 'hues/ui')).toBe(false)
  })
})

describe('collectImageSitemapEntries', () => {
  it('groups keys under their canonical page, omitting imageless pages', () => {
    const entries = collectImageSitemapEntries(fixtureClientDir()) as ImageSitemapEntry[]
    expect(entries.map((entry) => entry.path)).toEqual(['/', '/visit', '/season/spring', '/empty'])
    expect(entries[0]?.keys).toEqual([
      'hues/m-art/a&b.webp',
      'hues/m-art/fixture-hero.webp',
      'hues/og/home.webp',
      'hues/shell/tab-home.webp',
    ])
    expect(entries[2]?.keys).toEqual(['hues/seasons/cards/early-may.webp'])
    expect(entries[3]?.keys).toEqual([])
  })

  it('fails on an orphaned key (referenced by the app, in no page HTML)', () => {
    const dir = fixtureClientDir()
    mkdirSync(join(dir, 'assets'), { recursive: true })
    writeFileSync(
      join(dir, 'assets', 'app.js'),
      'const sprite="https://media.hues.flowers/cdn-cgi/image/format=auto,width=320,quality=80/hues/m-art/fixture-orphan.webp";',
    )
    expect(() => collectImageSitemapEntries(dir)).toThrow(/hues\/m-art\/fixture-orphan\.webp/)
  })

  it('fails when a canonical page has no prerendered HTML', () => {
    const dir = fixtureClientDir()
    writeFileSync(
      join(dir, 'sitemap.xml'),
      FIXTURE_SITEMAP.replace('https://hues.flowers/empty', 'https://hues.flowers/ghost'),
    )
    expect(() => collectImageSitemapEntries(dir)).toThrow(/\/ghost/)
  })
})

describe('buildImageSitemapXml', () => {
  it('emits a valid image urlset with both namespaces', () => {
    const entries = collectImageSitemapEntries(fixtureClientDir()) as ImageSitemapEntry[]
    const xml = buildImageSitemapXml(entries) as string
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n')).toBe(true)
    expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"')
    expect(xml).toContain('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"')
    expect(xml.endsWith('</urlset>\n')).toBe(true)
    const urls = parseImageSitemap(xml)
    // The imageless page is omitted; order follows the sitemap.
    expect(urls.map((url) => url.loc)).toEqual([
      'https://hues.flowers/',
      'https://hues.flowers/visit',
      'https://hues.flowers/season/spring',
    ])
    expect(urls[0]?.images).toEqual([
      'https://media.hues.flowers/hues/m-art/a&b.webp',
      'https://media.hues.flowers/hues/m-art/fixture-hero.webp',
      'https://media.hues.flowers/hues/og/home.webp',
      'https://media.hues.flowers/hues/shell/tab-home.webp',
    ])
    for (const url of urls) {
      expect(url.images.length).toBeGreaterThan(0)
      expect(new Set(url.images).size).toBe(url.images.length)
    }
  })

  it('XML-escapes URLs', () => {
    const entries = collectImageSitemapEntries(fixtureClientDir()) as ImageSitemapEntry[]
    const xml = buildImageSitemapXml(entries) as string
    expect(xml).toContain('https://media.hues.flowers/hues/m-art/a&amp;b.webp')
    expect(xml).not.toContain('hues/m-art/a&b.webp')
  })

  it('emits only canonical media URLs whose keys return from the media map', () => {
    const entries = collectImageSitemapEntries(fixtureClientDir()) as ImageSitemapEntry[]
    const xml = buildImageSitemapXml(entries) as string
    expect(IMAGE_SITEMAP_SITE_URL).toBe('https://hues.flowers')
    expect(MEDIA_ORIGIN).toBe('https://media.hues.flowers')
    for (const url of parseImageSitemap(xml)) {
      expect(url.loc.startsWith('https://hues.flowers/')).toBe(true)
      for (const image of url.images) {
        expect(image.startsWith(`${String(MEDIA_ORIGIN)}/`)).toBe(true)
        const key = mediaKeyFromUrl(image) as string | null
        expect(key).not.toBeNull()
        // No invented keys: every emitted image resolves to a mapped original.
        expect(resolveMediaOriginal(key as string)).not.toBeNull()
      }
    }
  })

  it('is deterministic', () => {
    const dir = fixtureClientDir()
    const first = buildImageSitemapXml(collectImageSitemapEntries(dir) as ImageSitemapEntry[])
    const second = buildImageSitemapXml(collectImageSitemapEntries(dir) as ImageSitemapEntry[])
    expect(first).toBe(second)
  })
})
