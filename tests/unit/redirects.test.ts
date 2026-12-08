import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { REDIRECTS, resolveRedirect } from '../../server/redirects'

// Canonical on-host routes per the plan (§2.1 route table + Bea §2.1/§2.2
// as adjusted by N1/N2). Later slices build these; the redirect test
// asserts destinations against this list until the routes exist.
const CANONICAL_EXACT = new Set([
  '/',
  '/visit',
  '/remembrance',
  '/floral-park',
  '/whats-in-season',
  '/season/spring',
  '/season/summer',
  '/season/fall',
  '/how-u-cut-works',
  '/music',
  '/working-on',
  '/volunteer',
  '/dahlias',
  '/nursery',
  '/about',
  '/gather',
  '/sponsor',
  '/privacy',
  '/terms',
  '/arcade',
  '/admin',
  '/account',
  '/help',
])

// Every legacy source the table must carry (Bea §2.3 + N1/N2 + template
// leftovers + cross-app game entries). This list guards completeness: a
// dropped row fails here, not on day-0 crawl.
const EXPECTED_FROMS = [
  '/m',
  '/m/visit',
  '/m/dahlias',
  '/m/music',
  '/m/story',
  '/m/season',
  '/m/season/spring',
  '/m/season/summer',
  '/m/season/fall',
  '/m/how-u-cut-works',
  '/m/volunteer',
  '/m/gather',
  '/m/sponsor',
  '/m/help',
  '/m/arcade',
  '/m/play',
  '/m/remembrance',
  '/m/account',
  '/m/give',
  '/give',
  '/m2',
  '/m2/season',
  '/m2/dahlias',
  '/m2/visit',
  '/m2/story',
  '/product',
  '/product/*',
  '/play',
  '/play/admin',
  '/arcade/admin',
  '/volunteer/admin',
  '/articles',
  '/articles/*',
  '/projects',
  '/speaking',
  '/uses',
  '/thank-you',
  '/m/this-or-that',
  '/m/this-or-that/my-list',
  '/this-or-that',
  '/this-or-that/my-list',
  '/this-or-that/admin',
  '/this-or-that/preview/*',
  '/m/arcade/match',
  '/m/arcade/dahlia-match',
  '/m/arcade/mahjong',
  '/m/arcade/dahlia-mahjong',
  '/m/arcade/sorting-table',
  '/m/arcade/season-sort',
  '/m/arcade/hues-hop',
  '/preview/hues-hop',
  '/preview/hues-hop.html',
  '/preview/*',
  '/music-server',
  '/music-server/*',
]

function coveredByGlob(from: string, target: string): boolean {
  if (!from.endsWith('/*')) return from === target
  return target.startsWith(from.slice(0, -1))
}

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

function runWorkerFirst(): string[] {
  const config = readJsonc('wrangler-spa.jsonc') as { assets?: { run_worker_first?: unknown } }
  const list = config.assets?.run_worker_first
  if (!Array.isArray(list)) throw new Error('wrangler-spa.jsonc assets.run_worker_first is missing')
  return list.map((entry) => String(entry))
}

/** Cloudflare run_worker_first match: exact, or a trailing-* prefix. */
function coveredByWorkerFirst(from: string, patterns: string[]): boolean {
  for (const pattern of patterns) {
    if (pattern === from) return true
    if (pattern.endsWith('*') && from.startsWith(pattern.slice(0, -1))) return true
  }
  return false
}

describe('redirect table (§5 chain-proof)', () => {
  it('carries the full legacy map', () => {
    expect(REDIRECTS.map((entry) => entry.from).sort()).toEqual([...EXPECTED_FROMS].sort())
  })

  it('uses 301 for moves and 302 only for cross-app game entries', () => {
    const moved = REDIRECTS.filter((entry) => entry.status === 301)
    const crossApp = REDIRECTS.filter((entry) => entry.status === 302)
    expect(REDIRECTS.length).toBe(EXPECTED_FROMS.length)
    expect(moved.length).toBe(37)
    expect(crossApp.length).toBe(18)
    for (const entry of REDIRECTS) {
      if (entry.status === 301) {
        expect(entry.to.startsWith('/')).toBe(true)
      } else {
        expect(entry.to.startsWith('https://')).toBe(true)
      }
    }
  })

  it('has unique, well-formed sources', () => {
    const froms = REDIRECTS.map((entry) => entry.from)
    expect(new Set(froms).size).toBe(froms.length)
    for (const from of froms) {
      expect(from.startsWith('/')).toBe(true)
      expect(from).not.toContain('?')
      expect(from).not.toContain('#')
      const stars = from.split('*').length - 1
      expect(stars <= 1).toBe(true)
      if (stars === 1) expect(from.endsWith('/*')).toBe(true)
    }
  })

  it('sends every 301 to a canonical route', () => {
    for (const entry of REDIRECTS.filter((e) => e.status === 301)) {
      expect(CANONICAL_EXACT.has(entry.to)).toBe(true)
    }
  })

  it('sends every 302 off-host: game subdomains, or the old worker direct address', () => {
    for (const entry of REDIRECTS.filter((e) => e.status === 302)) {
      const gameSubdomain = /^https:\/\/[a-z]+\.hues\.flowers(\/.*)?$/.test(entry.to)
      const ogWorker = entry.to.startsWith('https://huesflowers.dustin-boling.workers.dev')
      expect(gameSubdomain || ogWorker).toBe(true)
      // Game-subdomain targets never point back into the old /m tree.
      // The old worker direct address is the sanctioned exception
      // since the 2026-12-08 lockdown: og.hues.flowers is no longer
      // public, and the standalone preview pages and the music-server
      // feed are served by that worker at its workers.dev address
      // (the remembrance page left on 2026-12-08 — it lives in the
      // SPA now).
      if (!ogWorker) {
        expect(entry.to).not.toContain('/m/')
        expect(entry.to).not.toContain('/m2')
      }
    }
  })

  it('has no chains: no destination is itself a source', () => {
    const froms = REDIRECTS.map((entry) => entry.from)
    for (const entry of REDIRECTS) {
      const target = entry.to.endsWith('/*') ? null : entry.to
      if (target === null) continue
      for (const from of froms) {
        expect(coveredByGlob(from, target)).toBe(false)
      }
    }
  })

  it('has no loops: no entry resolves to itself', () => {
    for (const entry of REDIRECTS) {
      expect(entry.to).not.toBe(entry.from)
    }
  })

  it('lands N1/N2 destinations', () => {
    expect(resolveRedirect('/m/season/spring')).toEqual({ to: '/season/spring', status: 301 })
    expect(resolveRedirect('/m/season/summer')).toEqual({ to: '/season/summer', status: 301 })
    expect(resolveRedirect('/m/season/fall')).toEqual({ to: '/season/fall', status: 301 })
    expect(resolveRedirect('/play')).toEqual({ to: '/arcade', status: 301 })
    expect(resolveRedirect('/play/admin')).toEqual({ to: '/admin', status: 301 })
    expect(resolveRedirect('/arcade/admin')).toEqual({ to: '/admin', status: 301 })
    expect(resolveRedirect('/volunteer/admin')).toEqual({ to: '/admin', status: 301 })
    expect(resolveRedirect('/m/arcade')).toEqual({ to: '/arcade', status: 301 })
    expect(resolveRedirect('/m/play')).toEqual({ to: '/arcade', status: 301 })
  })

  it('routes every legacy help entry to the real /help hub', () => {
    // B1: the shell's Help tab links /help, so every redirect targeting
    // it must land on a built page — /help is in CANONICAL_EXACT above
    // (pinned by 'sends every 301 to a canonical route') and its
    // prerendered HTML is pinned by the JS-disabled content test.
    const toHelp = REDIRECTS.filter((entry) => entry.to === '/help')
    expect(toHelp.map((entry) => entry.from)).toEqual(['/m/help'])
    expect(resolveRedirect('/m/help')).toEqual({ to: '/help', status: 301 })
  })

  it('collapses the historical chains to one hop', () => {
    // Bea §2.3 flag + middleware LEGACY: match/mahjong went through
    // /m/arcade/dahlia-*; /m2/* went through /m/*. All direct now.
    expect(resolveRedirect('/m/arcade/match')).toEqual({
      to: 'https://dahliamatch.hues.flowers',
      status: 302,
    })
    expect(resolveRedirect('/m/arcade/mahjong')).toEqual({
      to: 'https://dahliamahjong.hues.flowers',
      status: 302,
    })
    for (const from of ['/m2', '/m2/season', '/m2/dahlias', '/m2/visit', '/m2/story']) {
      const resolved = resolveRedirect(from)
      expect(resolved).not.toBeNull()
      expect(resolved?.to.startsWith('/m/') ?? false).toBe(false)
      expect(resolved?.to).not.toBe('/m')
    }
    expect(resolveRedirect('/m/give')).toEqual({ to: '/sponsor', status: 301 })
  })

  it('reaches the worker: every source is covered by assets.run_worker_first', () => {
    // not_found_handling 404-page serves an unmatched asset path WITHOUT
    // invoking the worker — a redirect source with no asset file and no
    // run_worker_first entry 404s instead of redirecting. That is how
    // /arcade/admin and /volunteer/admin 404d in production: part 1
    // added the table rows but no worker-first entry covered them.
    const patterns = runWorkerFirst()
    for (const entry of REDIRECTS) {
      expect(
        coveredByWorkerFirst(entry.from, patterns),
        `redirect source never reaches the worker: ${entry.from}`,
      ).toBe(true)
    }
  })

  it('matches globs, carries preview tokens, and misses cleanly', () => {
    expect(resolveRedirect('/product')).toEqual({ to: '/dahlias', status: 301 })
    expect(resolveRedirect('/product/old-shop-url')).toEqual({ to: '/dahlias', status: 301 })
    expect(resolveRedirect('/articles/some-slug')).toEqual({ to: '/', status: 301 })
    expect(resolveRedirect('/this-or-that/preview/abc123')).toEqual({
      to: 'https://thisorthat.hues.flowers/preview/abc123',
      status: 302,
    })
    expect(resolveRedirect('/')).toBeNull()
    expect(resolveRedirect('/visit')).toBeNull()
    expect(resolveRedirect('/m/arcade/unknown-game')).toBeNull()
  })

  it('serves the remembrance page from the SPA: no forward to the og archive', () => {
    // Dustin 2026-12-08: the remembrance link must NOT go to the og
    // site — the page lives in the SPA now. The canonical path serves
    // natively; the legacy /m path 301s to it like every other /m page.
    expect(resolveRedirect('/remembrance')).toBeNull()
    expect(resolveRedirect('/m/remembrance')).toEqual({
      to: '/remembrance',
      status: 301,
    })
    expect(CANONICAL_EXACT.has('/remembrance')).toBe(true)
  })

  it('keeps the remaining old-worker forwards, re-pointed at its direct address', () => {
    expect(resolveRedirect('/preview/spring-visitors')).toEqual({
      to: 'https://huesflowers.dustin-boling.workers.dev/preview/spring-visitors',
      status: 302,
    })
    expect(resolveRedirect('/music-server')).toEqual({
      to: 'https://huesflowers.dustin-boling.workers.dev/music-server',
      status: 302,
    })
    expect(resolveRedirect('/music-server/feed.xml')).toEqual({
      to: 'https://huesflowers.dustin-boling.workers.dev/music-server/feed.xml',
      status: 302,
    })
  })
})
