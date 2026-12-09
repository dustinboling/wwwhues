import { describe, expect, it } from 'vitest'
import { headOf, readBuiltFile } from './html-helpers'

// Google Analytics 4 served shape (Dustin 2026-12-09): the tag loads on
// every route, the measurement ID appears in the served head exactly once,
// and the site's _headers policy carries the GA sources.
// Runs after build:app.

const MEASUREMENT_ID = 'G-6MGRH9H92F'
const TAG_URL = `https://www.googletagmanager.com/gtag/js?id=${MEASUREMENT_ID}`

function countOccurrences(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1
}

describe('GA tag in the served head', () => {
  it.each([
    ['home', 'index.html'],
    ['privacy', 'privacy/index.html'],
    ['visit', 'visit/index.html'],
  ])('loads gtag.js once, async, on %s', (_route, file) => {
    const head = headOf(readBuiltFile(file))
    expect(countOccurrences(head, TAG_URL)).toBe(1)
    expect(head).toMatch(/<script[^>]*async[^>]*googletagmanager\.com\/gtag\/js[^>]*>/)
    expect(countOccurrences(head, MEASUREMENT_ID)).toBe(1)
  })

  it('carries the same-origin bootstrap on every checked route', () => {
    for (const file of ['index.html', 'privacy/index.html', 'visit/index.html']) {
      expect(headOf(readBuiltFile(file))).toContain('<script src="/ga-bootstrap.js">')
    }
  })
})

describe('GA bootstrap file', () => {
  it('serves the standard snippet with the ID exactly once', () => {
    const source = readBuiltFile('ga-bootstrap.js')
    expect(source).toContain('window.dataLayer = window.dataLayer || [];')
    expect(source).toContain("window.gtag('js', new Date());")
    expect(source).toContain(`window.gtag('config', '${MEASUREMENT_ID}'`)
    expect(countOccurrences(source, MEASUREMENT_ID)).toBe(1)
  })
})

describe('GA sources in the site _headers policy', () => {
  it('carries the tag and measurement origins', () => {
    const headers = readBuiltFile('_headers')
    expect(headers).toContain('https://www.googletagmanager.com')
    expect(headers).toContain('https://www.google-analytics.com')
    expect(headers).toContain('https://region1.google-analytics.com')
  })
})
