import type { JSX } from 'react'
import { Icon } from '@hues/ui'
import { REVIEW_QUOTES, reviewAttribution, type ReviewQuotePage } from '../content/reviews'
import './review-quote.css'

const STARS = [0, 1, 2, 3, 4]

// Shared Google-review quote (Dustin 2026-12-15): the one element all
// five placements use — a quiet stitched-edge card (the kit's
// hues-packet-card), the verbatim excerpt in Newsreader italic, five
// small flat-gold stars above it, and the "— Name · Google review"
// attribution under it. A supporting element only: centered, narrow,
// never a hero. No headings (parity heading-outline), no media, no
// poppy (quarantined to the player) — stars use the flat-gold
// graphics token. Exactly one instance renders per placed page.
export function ReviewQuote({ page }: { page: ReviewQuotePage }): JSX.Element {
  const { quote, reviewer } = REVIEW_QUOTES[page]
  return (
    <figure className="hues-packet-card review-quote">
      <div className="review-quote__stars" role="img" aria-label="Rated 5 out of 5 stars">
        {STARS.map((star) => (
          <Icon key={star} name="star" size={16} />
        ))}
      </div>
      <blockquote className="review-quote__quote">
        <p>{quote}</p>
      </blockquote>
      <figcaption className="review-quote__by">{reviewAttribution(reviewer)}</figcaption>
    </figure>
  )
}
