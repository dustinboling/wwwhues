import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { DAHLIAS, DAHLIAS_OG_IMAGE_KEY } from '../../content/dahlias'
import { OG_IMAGE_KEY } from '../../content/home'
import { MUSIC_OG_IMAGE_KEY } from '../../content/music'
import { CANONICAL_ROUTES } from '../../content/routes'
import { SHELL_ART, SITE_URL } from '../../content/site'
import {
  MEDIA_ORIGIN,
  collectMediaKeys,
  mediaKeyFromUrl,
  resolveMediaOriginal,
} from '../../scripts/media-map.mjs'
import {
  IMAGE_SITEMAP_SITE_URL,
  isImageSitemapKey,
} from '../../scripts/write-image-sitemap.mjs'
import { readBuiltFile } from './html-helpers'

// Deployed-shape pins (Slice G): the build output must BE the deployable
// artifact — the input config carries the assets contract, the generated
// server config deploys on current wrangler, and the trailing-slash 301
// map covers exactly what the prerender emitted. The runtime half of the
// contract (statuses on the wire) is scripts/smoke-deployed.mjs.

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')

/** Minimal JSONC reader (string-aware): wrangler-spa.jsonc has // comments. */
function readJsonc(name: string): unknown {
  const raw = readFileSync(join(root, name), 'utf8')
  let out = ''
  let inString = false
  let escaped = false
  for (let i = 0; i < raw.length; i += 1) {
    const char = raw[i]
    if (inString) {
      out += char
      if (escaped) escaped = false
      else if (char === '\\') escaped = true
      else if (char === '"') inString = false
      continue
    }
    if (char === '"') {
      inString = true
      out += char
      continue
    }
    if (char === '/' && raw[i + 1] === '/') {
      while (i < raw.length && raw[i] !== '\n') i += 1
      continue
    }
    out += char
  }
  return JSON.parse(out) as unknown
}

interface AssetsConfig {
  html_handling?: string
  not_found_handling?: string
  directory?: string
}

function prerenderedRoutes(): string[] {
  const client = join(root, 'dist', 'client')
  const routes: string[] = []
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry)
      if (!statSync(full).isDirectory()) continue
      if (existsSync(join(full, 'index.html'))) {
        routes.push(`/${relative(client, full).split(sep).join('/')}`)
      }
      walk(full)
    }
  }
  walk(client)
  return routes.sort()
}

const REQUIRED_DO_BINDING = { name: 'SITE_BOARD', class_name: 'SiteBoard' }

function doBindings(config: unknown): string[] {
  const bindings = (config as { durable_objects?: { bindings?: unknown } }).durable_objects?.bindings
  if (!Array.isArray(bindings)) return []
  return bindings.map((entry) => {
    if (entry === null || typeof entry !== 'object') return ''
    const typed = entry as { name?: unknown; class_name?: unknown }
    return `${String(typed.name)}→${String(typed.class_name)}`
  })
}

function sqliteMigrations(config: unknown): string[] {
  const migrations = (config as { migrations?: unknown }).migrations
  if (!Array.isArray(migrations)) return []
  const classes: string[] = []
  for (const entry of migrations) {
    if (entry === null || typeof entry !== 'object') continue
    const typed = entry as { new_sqlite_classes?: unknown }
    if (Array.isArray(typed.new_sqlite_classes)) {
      for (const name of typed.new_sqlite_classes) classes.push(String(name))
    }
  }
  return classes
}

function routePatterns(config: unknown): string[] {
  const routes = (config as { routes?: unknown }).routes
  if (!Array.isArray(routes)) return []
  return routes
    .map((entry) => {
      if (entry === null || typeof entry !== 'object') return ''
      const typed = entry as { pattern?: unknown; custom_domain?: unknown }
      return typed.custom_domain === true ? String(typed.pattern) : ''
    })
    .filter((pattern) => pattern !== '')
    .sort()
}

function workerFirst(config: unknown): string[] {
  const list = (config as { assets?: { run_worker_first?: unknown } }).assets?.run_worker_first
  if (!Array.isArray(list)) return []
  return list.map((entry) => String(entry))
}

// Retired per-board admin pages (task §5): exact worker-first entries
// so the asset layer hands them to the worker's one-hop 301s instead
// of answering 404 (with not_found_handling 404-page the worker never
// sees a path no entry covers).
const OLD_ADMIN_FIRST = ['/arcade/admin', '/volunteer/admin']

describe('input wrangler-spa.jsonc', () => {
  it('keeps the drop-trailing-slash assets contract in source', () => {
    const config = readJsonc('wrangler-spa.jsonc') as { assets: AssetsConfig }
    expect(config.assets.html_handling).toBe('drop-trailing-slash')
    expect(config.assets.not_found_handling).toBe('404-page')
  })

  it('declares the SiteBoard binding + migration in source (one database, no services)', () => {
    const config = readJsonc('wrangler-spa.jsonc')
    expect(doBindings(config)).toContain(`${REQUIRED_DO_BINDING.name}→${REQUIRED_DO_BINDING.class_name}`)
    expect(sqliteMigrations(config)).toContain('SiteBoard')
    expect(config as object).not.toHaveProperty('services')
  })

  it('claims the four production custom domains in source (cutover 2026-12-01)', () => {
    const config = readJsonc('wrangler-spa.jsonc') as { routes?: unknown }
    expect(routePatterns(config)).toEqual([
      'hues.flowers',
      'huesflowers.com',
      'www.hues.flowers',
      'www.huesflowers.com',
    ])
  })

  it('sends the retired admin pages worker-first in source (else the 301s never run)', () => {
    const first = workerFirst(readJsonc('wrangler-spa.jsonc'))
    for (const path of OLD_ADMIN_FIRST) {
      expect(first).toContain(path)
    }
  })
})

describe('generated dist/server/wrangler.json', () => {
  const config = JSON.parse(readFileSync(join(root, 'dist', 'server', 'wrangler.json'), 'utf8')) as {
    main?: string
    assets?: AssetsConfig
  } & Record<string, unknown>

  it('carries no legacy_env key (current wrangler rejects the file otherwise)', () => {
    expect(config).not.toHaveProperty('legacy_env')
  })

  it('carries the SiteBoard binding + migration (a deploy without them has no database)', () => {
    expect(doBindings(config)).toContain(`${REQUIRED_DO_BINDING.name}→${REQUIRED_DO_BINDING.class_name}`)
    expect(sqliteMigrations(config)).toContain('SiteBoard')
  })

  it('carries the four production custom domains (a deploy without them un-claims hues.flowers)', () => {
    expect(routePatterns(config)).toEqual([
      'hues.flowers',
      'huesflowers.com',
      'www.hues.flowers',
      'www.huesflowers.com',
    ])
  })

  it('keeps the retired admin pages worker-first (a deploy without them 404s /arcade/admin)', () => {
    for (const path of OLD_ADMIN_FIRST) {
      expect(workerFirst(config)).toContain(path)
    }
  })

  it('keeps the entry, assets directory, and html handling the deploy needs', () => {
    expect(typeof config.main).toBe('string')
    expect(existsSync(join(root, 'dist', 'server', config.main as string))).toBe(true)
    expect(config.assets?.html_handling).toBe('drop-trailing-slash')
    expect(config.assets?.not_found_handling).toBe('404-page')
    expect(existsSync(join(root, 'dist', 'server', config.assets?.directory as string, 'index.html'))).toBe(true)
  })
})

describe('generated dist/client/_redirects', () => {
  const rules = readBuiltFile('_redirects')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#'))
    .map((line) => line.split(/\s+/))

  it('is all exact one-hop 301s: <route>/ → <route>', () => {
    expect(rules.length).toBeGreaterThan(0)
    for (const tokens of rules) {
      expect(tokens).toHaveLength(3)
      const [from, to, status] = tokens as [string, string, string]
      expect(status).toBe('301')
      expect(from.endsWith('/')).toBe(true)
      expect(to).toBe(from.slice(0, -1))
      expect(to).not.toBe('')
    }
  })

  it('covers exactly the prerendered directories — nothing missing, nothing stale', () => {
    const froms = rules.map((tokens) => (tokens as [string, string, string])[0]).sort()
    const expected = prerenderedRoutes().map((route) => `${route}/`)
    expect(froms).toEqual(expected)
  })

  it('covers every canonical content route (except /)', () => {
    const targets = new Set(rules.map((tokens) => (tokens as [string, string, string])[1]))
    for (const route of CANONICAL_ROUTES.filter((entry) => entry.path !== '/')) {
      expect(targets.has(route.path)).toBe(true)
    }
  })
})

interface ImageSitemapUrl {
  loc: string
  images: string[]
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

function parseImageSitemap(xml: string): ImageSitemapUrl[] {
  const urls: ImageSitemapUrl[] = []
  for (const block of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
    const body = block[1] ?? ''
    const loc = body.match(/<loc>([^<]+)<\/loc>/)
    if (loc?.[1] === undefined) throw new Error('sitemap-images.xml <url> without <loc>')
    const images = [...body.matchAll(/<image:loc>([^<]+)<\/image:loc>/g)].map((m) =>
      unescapeXml(m[1] ?? ''),
    )
    urls.push({ loc: unescapeXml(loc[1]), images })
  }
  return urls
}

describe('generated dist/client/sitemap-images.xml', () => {
  const xml = readBuiltFile('sitemap-images.xml')
  const urls = parseImageSitemap(xml)
  const byLoc = new Map(urls.map((url) => [url.loc, url.images]))

  it('is a well-formed Google image sitemap with non-empty entries', () => {
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n')).toBe(true)
    expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"')
    expect(xml).toContain('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"')
    expect(xml.endsWith('</urlset>\n')).toBe(true)
    expect(urls.length).toBeGreaterThan(0)
    // One entry per page, images sorted and deduplicated.
    expect(byLoc.size).toBe(urls.length)
    for (const url of urls) {
      expect(url.images.length).toBeGreaterThan(0)
      expect([...url.images].sort()).toEqual(url.images)
      expect(new Set(url.images).size).toBe(url.images.length)
    }
  })

  it('lists canonical pages only, on the canonical site URL', () => {
    expect(IMAGE_SITEMAP_SITE_URL).toBe(SITE_URL)
    const canonical = new Set(CANONICAL_ROUTES.map((route) => route.path))
    for (const url of urls) {
      expect(url.loc.startsWith(`${SITE_URL}/`)).toBe(true)
      const path = url.loc.slice(SITE_URL.length) === '' ? '/' : url.loc.slice(SITE_URL.length)
      expect(canonical.has(path)).toBe(true)
    }
  })

  it('emits only canonical media URLs whose keys return from the media map', () => {
    expect(MEDIA_ORIGIN).toBe('https://media.hues.flowers')
    for (const url of urls) {
      for (const image of url.images) {
        expect(image.startsWith(`${String(MEDIA_ORIGIN)}/`)).toBe(true)
        const key = mediaKeyFromUrl(image) as string | null
        expect(key).not.toBeNull()
        expect(isImageSitemapKey(key)).toBe(true)
        // No invented keys: every emitted image resolves to a mapped original.
        expect(resolveMediaOriginal(key as string)).not.toBeNull()
      }
    }
  })

  it('groups images under the page that references them', () => {
    const home = byLoc.get(`${SITE_URL}/`)
    expect(home).toBeDefined()
    expect(home).toContain(`${String(MEDIA_ORIGIN)}/${OG_IMAGE_KEY}`)
    expect(home).toContain(`${String(MEDIA_ORIGIN)}/${SHELL_ART.tabPlate}`)
    const music = byLoc.get(`${SITE_URL}/music`)
    expect(music).toBeDefined()
    expect(music).toContain(`${String(MEDIA_ORIGIN)}/${MUSIC_OG_IMAGE_KEY}`)
    const dahlias = byLoc.get(`${SITE_URL}/dahlias`)
    expect(dahlias).toBeDefined()
    expect(dahlias).toContain(`${String(MEDIA_ORIGIN)}/${DAHLIAS_OG_IMAGE_KEY}`)
    const cultivar = DAHLIAS.find((entry) => entry.photoKey !== null)
    expect(cultivar?.photoKey).not.toBeNull()
    expect(dahlias).toContain(`${String(MEDIA_ORIGIN)}/${cultivar?.photoKey as string}`)
  })

  it('covers every image the built client references', () => {
    const sitemapKeys = new Set(
      urls.flatMap((url) => url.images.map((image) => mediaKeyFromUrl(image) as string)),
    )
    const referenced = (collectMediaKeys(join(root, 'dist', 'client')) as string[]).filter((key) =>
      isImageSitemapKey(key),
    )
    expect(referenced.length).toBeGreaterThan(0)
    for (const key of referenced) {
      expect(sitemapKeys.has(key)).toBe(true)
    }
  })
})
