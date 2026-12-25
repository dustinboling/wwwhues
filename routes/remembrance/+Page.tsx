import type { JSX } from 'react'
import { Image } from '../../renderer/dusk-image'
import {
  REMEMBRANCE_ART_ALT,
  REMEMBRANCE_ART_KEY,
  REMEMBRANCE_CLOSING,
  REMEMBRANCE_HEADING,
  REMEMBRANCE_PARAGRAPHS,
} from '../../content/remembrance'
import '../../renderer/content.css'
import './remembrance.css'

// Remembrance (/remembrance): the quiet single-column page for the
// flock — head plate, four paragraphs, closing line. One telling at
// every width: the same content source serves phone and desktop, so
// the words are identical everywhere. No eyebrow, no caption, no
// links: the ruling allows no new copy of any kind.
export default function Page(): JSX.Element {
  return (
    <div className="c-page c-page--narrow remembrance">
      <header className="c-head">
        <h1 data-route-title className="c-title">
          {REMEMBRANCE_HEADING}
        </h1>
      </header>

      <figure className="c-plate hues-packet-card">
        <Image
          src={REMEMBRANCE_ART_KEY}
          alt={REMEMBRANCE_ART_ALT}
          kind="plate"
          slot="hero"
          ratio="3/2"
          priority
        />
      </figure>

      <div className="c-narrow">
        {REMEMBRANCE_PARAGRAPHS.map((paragraph) => (
          <p key={paragraph.slice(0, 24)} className="c-prose">
            {paragraph}
          </p>
        ))}
        <p className="c-prose remembrance__closing">{REMEMBRANCE_CLOSING}</p>
      </div>
    </div>
  )
}
