import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Google Analytics service-worker passthrough, pinned at the source level
// like the Slice J policy pins: the worker only runs in worker scope, so
// these assertions read sw/sw.ts — tag and measurement requests must go
// straight to the network, never into any cache.

const ROOT = new URL('../..', import.meta.url)
const source = readFileSync(new URL('sw/sw.ts', ROOT), 'utf8')

describe('service worker analytics passthrough', () => {
  it('imports the GA origins from the kit constants', () => {
    expect(source).toContain("from '@hues/ui/analytics'")
    expect(source).toContain('GA_SCRIPT_ORIGIN')
    expect(source).toContain('GA_CONNECT_ORIGINS')
  })

  it('registers a first-match NetworkOnly route for the GA origins', () => {
    const marker = 'GA_ORIGINS.includes(url.origin)'
    expect(source).toContain(marker)
    const start = source.indexOf(marker)
    const block = source.slice(start, source.indexOf('registerRoute(', start + marker.length))
    expect(block).toContain('new NetworkOnly()')
  })

  it('matches GA before the extension-based static-asset route', () => {
    const ga = source.indexOf('GA_ORIGINS.includes(url.origin)')
    const statik = source.indexOf("=== 'static-asset'")
    expect(ga).toBeGreaterThanOrEqual(0)
    expect(statik).toBeGreaterThanOrEqual(0)
    expect(ga).toBeLessThan(statik)
  })
})
