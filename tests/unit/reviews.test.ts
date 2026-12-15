import { describe, expect, it } from 'vitest'
import { REVIEW_QUOTES, reviewAttribution, type ReviewQuotePage } from '../../content/reviews'

// Sprinkled Google reviews (Dustin 2026-12-15): verbatim excerpts from
// the named reviewers' public Google reviews — used EXACTLY as given,
// never reworded, never extended, no further reviews invented.

const PAGES: ReviewQuotePage[] = ['home', 'dahlias', 'how-u-cut-works', 'floral-park', 'music']

describe('REVIEW_QUOTES placement', () => {
  it('carries exactly the five placed pages, keyed by page', () => {
    expect(Object.keys(REVIEW_QUOTES).sort()).toEqual([...PAGES].sort())
    for (const page of PAGES) {
      expect(REVIEW_QUOTES[page].quote.length).toBeGreaterThan(0)
      expect(REVIEW_QUOTES[page].reviewer.length).toBeGreaterThan(0)
    }
  })

  it('keeps the five excerpts verbatim with their reviewers', () => {
    expect(REVIEW_QUOTES.home).toEqual({
      quote:
        "Such a beautiful experience... Beautiful flowers, animals, area, view of sunset! Wasn't crowded at all and everyone was nice.",
      reviewer: 'Summer',
    })
    expect(REVIEW_QUOTES.dahlias).toEqual({
      quote: "So many flower varieties... it's just you and nature in your own little world.",
      reviewer: 'Maricsa P.',
    })
    expect(REVIEW_QUOTES['how-u-cut-works']).toEqual({
      quote:
        "I got the large bouquet and it's like two big ones and I still had more room in my bucket to keep adding more. Highly recommend!!",
      reviewer: 'Maricsa P.',
    })
    expect(REVIEW_QUOTES['floral-park']).toEqual({
      quote:
        'The owners are lovely, they have music, seating areas... Very cute vibe, we will be coming back for sure!',
      reviewer: 'Sara M.',
    })
    expect(REVIEW_QUOTES.music).toEqual({
      quote: 'The music playing really added to the vibe',
      reviewer: 'Melissa L.',
    })
  })

  it('formats the attribution line as "— Name · Google review"', () => {
    expect(reviewAttribution('Summer')).toBe('— Summer · Google review')
    for (const page of PAGES) {
      expect(reviewAttribution(REVIEW_QUOTES[page].reviewer)).toBe(
        `— ${REVIEW_QUOTES[page].reviewer} · Google review`,
      )
    }
  })
})

describe('REVIEW_QUOTES binding exclusions', () => {
  const corpus = PAGES.map(
    (page) => `${REVIEW_QUOTES[page].quote} ${reviewAttribution(REVIEW_QUOTES[page].reviewer)}`,
  ).join('\n')

  it('mentions no flock and no feeding animals (case-insensitive)', () => {
    for (const banned of ['duck', 'chicken', 'poultry', 'turkey', 'feeding animals']) {
      expect(corpus.toLowerCase(), `banned term present: ${banned}`).not.toContain(banned)
    }
  })

  it('carries no prices and no price figures', () => {
    expect(corpus).not.toContain('$')
    for (const banned of ['price', 'dollar', 'bucks', 'admission']) {
      expect(corpus.toLowerCase(), `banned term present: ${banned}`).not.toContain(banned)
    }
    // No digits at all: no bucket figures, old or new.
    expect(corpus).not.toMatch(/\d/)
  })

  it('reads as no invitation to visit right now', () => {
    for (const banned of [
      'come see us',
      'come visit',
      'come wander',
      'plan your visit',
      'every day',
      '9:30',
    ]) {
      expect(corpus.toLowerCase(), `invitation language present: ${banned}`).not.toContain(banned)
    }
  })
})
