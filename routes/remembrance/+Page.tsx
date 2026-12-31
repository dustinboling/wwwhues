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

      {/* Real photographs of the flock (Dustin, 2026-12-29): no
          captions, no new copy — the words above stand alone. */}
      <figure className="c-plate hues-packet-card remembrance__photo">
        <img
          src="/photos/remembrance-path.webp"
          alt="Dusty walking the duck flock down the garden path in autumn light"
          loading="lazy"
        />
      </figure>
      <figure className="c-plate hues-packet-card remembrance__photo">
        <img
          src="/photos/remembrance-pond.webp"
          alt="The duck flock together on the pond"
          loading="lazy"
        />
      </figure>
      <figure className="c-plate hues-packet-card remembrance__photo remembrance__photo--portrait">
        <img
          src="/photos/remembrance-turkey.webp"
          alt="The turkey standing on the gravel path in evening light"
          loading="lazy"
        />
      </figure>

      <p className="remembrance__credit">
        Photographs by{' '}
        <a href="https://jaceycooperphotography.mypixieset.com/" target="_blank" rel="noreferrer">
          Jacey Cooper Photography
        </a>{' '}
        ·{' '}
        <a href="https://www.instagram.com/jaceycooperphoto/" target="_blank" rel="noreferrer">
          Instagram
        </a>{' '}
        ·{' '}
        <a href="https://www.tiktok.com/@jaceycooperphotography" target="_blank" rel="noreferrer">
          TikTok
        </a>
      </p>
    </div>
  )
}
