// Real Google reviews, sprinkled (Dustin 2026-12-15): the listing
// ("Hues Flower Farm & Nursery", 93485 River Rd) stands at 5.0 stars
// from 19 reviews, all five stars. The five excerpts below are verbatim
// excerpts from the named reviewers' public Google reviews — ellipses
// mark omissions, and the text is used EXACTLY as given: never
// reworded, never extended, no further reviews invented.
//
// Binding exclusions: no mention of ducks, chickens, poultry, turkeys,
// or feeding animals anywhere (the flock is gone and the park is
// closed); no prices (2027 pricing is not set, old prices never appear
// on the site); no review reads as an invitation to visit right now
// (no hours, no "come see us").

/** The five pages that carry a review quote, one each. */
export type ReviewQuotePage = 'home' | 'dahlias' | 'how-u-cut-works' | 'floral-park' | 'music'

export interface ReviewQuote {
  /** Verbatim excerpt from the reviewer's public Google review. */
  quote: string
  /** The reviewer's public display name. */
  reviewer: string
}

export const REVIEW_QUOTES: Record<ReviewQuotePage, ReviewQuote> = {
  home: {
    quote:
      "Such a beautiful experience... Beautiful flowers, animals, area, view of sunset! Wasn't crowded at all and everyone was nice.",
    reviewer: 'Summer',
  },
  dahlias: {
    quote: "So many flower varieties... it's just you and nature in your own little world.",
    reviewer: 'Maricsa P.',
  },
  'how-u-cut-works': {
    quote:
      "I got the large bouquet and it's like two big ones and I still had more room in my bucket to keep adding more. Highly recommend!!",
    reviewer: 'Maricsa P.',
  },
  'floral-park': {
    quote:
      'The owners are lovely, they have music, seating areas... Very cute vibe, we will be coming back for sure!',
    reviewer: 'Sara M.',
  },
  music: {
    quote: 'The music playing really added to the vibe',
    reviewer: 'Melissa L.',
  },
}

/** The small attribution line under a quote: "— Summer · Google review". */
export function reviewAttribution(reviewer: string): string {
  return `— ${reviewer} · Google review`
}
