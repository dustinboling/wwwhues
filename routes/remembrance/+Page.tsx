import { Fragment, type JSX } from 'react'
import { Image } from '../../renderer/dusk-image'
import { useAfterDusk } from '../../renderer/after-dusk'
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
// flock — head plate, paragraphs, closing line, photographs. One
// telling at every width: the same content source serves phone and
// desktop, so the words are identical everywhere. No eyebrow, no
// caption, no new copy of any kind.
//
// Storybook presentation (Dustin, 2026-12-31: "make this page look
// more storybook"): the telling sits on one aged-paper leaf with a
// stitched inner rule, a drop-cap opening, quiet ornament breaks
// between the movements of the story, and the photographs pasted in
// like album plates. Presentation only — every word, photograph,
// attribution, and link is unchanged and in the same order.

function Ornament(): JSX.Element {
  return (
    <div className="remembrance__ornament" aria-hidden="true">
      <span className="remembrance__ornament-line" />
      <span className="remembrance__ornament-diamond" />
      <span className="remembrance__ornament-line" />
    </div>
  )
}

// Paragraph indexes after which a quiet ornament break falls: after
// the closed, silent park (the loss told), and after the families
// who made the flock part of their story (the remembering).
const ORNAMENT_AFTER = new Set([2, 4])

// Painterly storybook plates drawn from Dustin's own flock
// photographs (iCloud album, 2026-12-31), set into the story at its
// movements: the welcoming committee before the remembering, the
// turkey hen keeping watch after it, and the quiet pond before the
// closing line. No captions — the words stand alone.
const DRAWING_AFTER: Record<
  number,
  { src: string; nightSrc: string; alt: string }
> = {
  2: {
    src: '/photos/remembrance-storybook-welcoming-v1.webp',
    nightSrc: '/photos/remembrance-storybook-welcoming-night-v1.webp',
    alt: 'Painting of the flock — ducks and hens — gathering on the garden path by the coop in autumn light',
  },
  4: {
    src: '/photos/remembrance-storybook-turkey-watch-v1.webp',
    nightSrc: '/photos/remembrance-storybook-turkey-watch-night-v1.webp',
    alt: 'Painting of the turkey hen keeping watch over ducks, a grey hen, and the two guinea fowl',
  },
}

export default function Page(): JSX.Element {
  // The storybook paintings have After Dusk night versions (Dustin,
  // 2027-01-01), redrawn from scratch in twilight — never recolors.
  // The real photographs stay photographs at every hour.
  const afterDusk = useAfterDusk()
  return (
    <div className="c-page c-page--narrow remembrance">
      <div className="remembrance__leaf">
        <header className="c-head">
          <h1 data-route-title className="c-title">
            {REMEMBRANCE_HEADING}
          </h1>
          <Ornament />
        </header>

        <figure className="c-plate hues-packet-card remembrance__plate">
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
          {REMEMBRANCE_PARAGRAPHS.map((paragraph, index) => (
            <Fragment key={paragraph.slice(0, 24)}>
              <p
                className={
                  index === 0 ? 'c-prose remembrance__opening' : 'c-prose'
                }
              >
                {paragraph}
              </p>
              {ORNAMENT_AFTER.has(index) ? <Ornament /> : null}
              {DRAWING_AFTER[index] ? (
                <figure className="c-plate hues-packet-card remembrance__drawing">
                  <img
                    src={
                      afterDusk
                        ? DRAWING_AFTER[index].nightSrc
                        : DRAWING_AFTER[index].src
                    }
                    alt={DRAWING_AFTER[index].alt}
                    loading="lazy"
                  />
                </figure>
              ) : null}
            </Fragment>
          ))}
          <Ornament />
          <figure className="c-plate hues-packet-card remembrance__drawing">
            <img
              src={
                afterDusk
                  ? '/photos/remembrance-storybook-quiet-pond-night-v1.webp'
                  : '/photos/remembrance-storybook-quiet-pond-v1.webp'
              }
              alt="Painting of the still pond in late autumn, banks deep in fallen leaves under the persimmon tree"
              loading="lazy"
            />
          </figure>
          <p className="c-prose remembrance__closing">{REMEMBRANCE_CLOSING}</p>
        </div>

        {/* Real photographs of the flock (Dustin, 2026-12-29): no
            captions, no new copy — the words above stand alone. */}
        <figure className="c-plate hues-packet-card remembrance__photo remembrance__photo--tilt-left">
          <img
            src="/photos/remembrance-path.webp"
            alt="Dusty walking the duck flock down the garden path in autumn light"
            loading="lazy"
          />
        </figure>
        <figure className="c-plate hues-packet-card remembrance__photo remembrance__photo--tilt-right">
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
    </div>
  )
}
