import { afterEach, describe, expect, it, vi } from 'vitest'
import { GA_MEASUREMENT_ID, GA_TAG_URL, renderGaBootstrap } from '@hues/ui'
import { trackPageView } from '../../renderer/analytics'

// Google Analytics 4 wiring (Dustin 2026-12-09): the measurement ID's
// single source of truth, the bootstrap source, and the exactly-one
// page_view per render contract — with gtag mocked.

afterEach(() => {
  vi.unstubAllGlobals()
})

function countOccurrences(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1
}

describe('GA measurement ID (single source of truth)', () => {
  it('is the Hues Floral Park property ID, referenced — never re-literalized', () => {
    expect(GA_MEASUREMENT_ID).toBe('G-6MGRH9H92F')
    expect(GA_TAG_URL).toBe('https://www.googletagmanager.com/gtag/js?id=G-6MGRH9H92F')
    expect(countOccurrences(GA_TAG_URL, GA_MEASUREMENT_ID)).toBe(1)
  })
})

describe('gtag bootstrap source', () => {
  it('runs the standard snippet with the automatic page_view disabled', () => {
    const source = renderGaBootstrap()
    expect(source).toContain('window.dataLayer = window.dataLayer || [];')
    expect(source).toContain("window.gtag('js', new Date());")
    expect(source).toContain(`window.gtag('config', '${GA_MEASUREMENT_ID}', { send_page_view: false });`)
    // The ID appears exactly once: the config call. (The loader URL in the
    // document head carries the other reference, pinned in tests/html.)
    expect(countOccurrences(source, GA_MEASUREMENT_ID)).toBe(1)
  })
})

describe('trackPageView', () => {
  it('sends exactly one page_view with the path, title, and property', () => {
    const calls: unknown[][] = []
    vi.stubGlobal('window', {
      dataLayer: [],
      gtag: (...args: unknown[]) => {
        calls.push(args)
      },
    })
    trackPageView('/visit', 'Visit Hues Floral Park')
    expect(calls).toHaveLength(1)
    expect(calls[0]).toEqual([
      'event',
      'page_view',
      { page_path: '/visit', page_title: 'Visit Hues Floral Park', send_to: GA_MEASUREMENT_ID },
    ])
  })

  it('sends one view per call across successive route changes', () => {
    const calls: unknown[][] = []
    vi.stubGlobal('window', {
      dataLayer: [],
      gtag: (...args: unknown[]) => {
        calls.push(args)
      },
    })
    trackPageView('/', 'Home')
    trackPageView('/visit', 'Visit')
    trackPageView('/privacy', 'Privacy')
    expect(calls).toHaveLength(3)
    expect(calls[2]?.[2]).toEqual({
      page_path: '/privacy',
      page_title: 'Privacy',
      send_to: GA_MEASUREMENT_ID,
    })
  })

  it('queues through a shim when the head bootstrap has not run yet', () => {
    const dataLayer: unknown[] = []
    vi.stubGlobal('window', { dataLayer })
    trackPageView('/visit', 'Visit')
    // One queued command; the shim defines gtag for later calls.
    expect(dataLayer).toHaveLength(1)
    const w = window as unknown as { gtag: (...args: unknown[]) => void }
    expect(typeof w.gtag).toBe('function')
    trackPageView('/privacy', 'Privacy')
    expect(dataLayer).toHaveLength(2)
  })

  it('no-ops off the client (server render)', () => {
    expect(() => trackPageView('/visit', 'Visit')).not.toThrow()
  })
})
