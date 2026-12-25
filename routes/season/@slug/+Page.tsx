import type { JSX } from 'react'
import {
  Link,
  PhoneHero,
} from '@hues/ui'
import { Image } from '../../../renderer/dusk-image'
import { usePageContext } from 'vike-react/usePageContext'
import { NotFound } from '../../../content/NotFound'
import {
  SEASON_DAHLIAS_CARD,
  SEASON_DETAIL_FOOTER,
  SEASON_PHONE_SIGNOFF,
  seasonBySlug,
  seasonNext,
  type Season,
  type SeasonFlower,
} from '../../../content/seasons'
import '../../../renderer/content.css'
import '../../../renderer/seasons.css'
import './season.css'

function PhoneFlowerCard({ flower }: { flower: SeasonFlower }): JSX.Element {
  const tag = <span className="seas-m__tag">{flower.tag}</span>
  if (flower.photoKey === undefined) {
    return (
      <article className="seas-m__flowerplain">
        <div className="seas-m__plainhead">
          <span
            aria-hidden="true"
            className="seas-m__swatch"
            style={{ backgroundColor: flower.swatch ?? 'transparent' }}
          />
          <h3 className="seas-m__plainname">{flower.name}</h3>
          {tag}
        </div>
        <p className="seas-m__plainwhen">{flower.when}</p>
        <p className="seas-m__plaintext">{flower.text}</p>
      </article>
    )
  }
  return (
    <article className="seas-m__flower">
      <div className="seas-m__flowerart">
        <Image
          src={flower.photoKey}
          alt={flower.photoAlt ?? `${flower.name} at Hues Floral Park`}
          kind="photo"
          slot="plate"
        />
      </div>
      <div className="seas-m__flowerbody">
        <div className="seas-m__flowerhead">
          <h3 className="seas-m__flowername">{flower.name}</h3>
          {tag}
        </div>
        <p className="seas-m__flowerwhen">{flower.when}</p>
        <p className="seas-m__flowertext">{flower.text}</p>
      </div>
    </article>
  )
}

// Season detail (/season/:slug, N1): one responsive composition at
// every width — the same content, order, and words, one h1 carried by
// the hero band. Below 768px it is the /m order byte-for-byte: the
// hero band, the group card art with its when chip, and the flower
// cards stacked with their paintings cropped edge-to-edge (Q6:
// kind="photo" cover, overriding the pad-never-crop plate rule for
// season cards specifically). At ≥768px the same composition opens
// into a real tablet/desktop presentation under the unified shell —
// flower cards in a grid (2 columns to 1023px, 3 above), a taller
// group art band — instead of the old stretched phone column
// (Dustin's December tablet report retired the P10e5b/P10e5c
// full-width /m parity for the season routes).
//
// Preloads: the head preload covers the first group card art (cover
// fit, the rendered URL); the art loads lazily in-viewport below the
// hero band (the home-procession precedent).
function SeasonDetail({ season }: { season: Season }): JSX.Element {
  const next = seasonNext(season.slug)
  return (
    <div className="seas">
      <div className="seas-m">
        <PhoneHero
          eyebrow={`What’s in season · ${season.when}`}
          title={`${season.title} at Hues`}
          intro={season.lede}
          routeTitle
        />

        {season.groups.map((group, index) => (
          <section key={group.heading} className="seas-m__group" aria-labelledby={`m-group-${index}`}>
            <div className="seas-m__card">
              <Image
                src={group.artKey}
                alt=""
                decorative
                kind="photo"
                slot="plate"
              />
              <span className="seas-m__when">{group.when}</span>
            </div>
            <p className="seas-m__eyebrow">{SEASON_DETAIL_FOOTER.groupEyebrow(group.when)}</p>
            <h2 id={`m-group-${index}`} className="seas-m__grouptitle">
              {group.heading}
            </h2>
            <div className="seas-m__flowers">
              {group.flowers.map((flower) => (
                <PhoneFlowerCard key={flower.name} flower={flower} />
              ))}
            </div>
          </section>
        ))}

        {season.slug === 'fall' && (
          <section className="seas-m__catalogwrap" aria-label={SEASON_DAHLIAS_CARD.eyebrow}>
            <Link
              href={SEASON_DAHLIAS_CARD.href}
              context="nav"
              className="seas-m__catalog"
            >
              <span className="seas-m__catalogeyebrow">{SEASON_DAHLIAS_CARD.eyebrow}</span>
              <span className="seas-m__catalogtitle">{SEASON_DAHLIAS_CARD.title}</span>
              <span className="seas-m__catalogtext">{SEASON_DAHLIAS_CARD.text}</span>
            </Link>
          </section>
        )}

        <nav className="seas-m__footer" aria-label="More seasons">
          <Link href={SEASON_DETAIL_FOOTER.hub.href} context="prose">
            {SEASON_DETAIL_FOOTER.hub.label}
          </Link>
          <Link href={`/season/${next.slug}`} context="prose">
            {`Next: ${next.title} ›`}
          </Link>
        </nav>
        <p className="seas-m__signoff">{SEASON_PHONE_SIGNOFF}</p>
      </div>
    </div>
  )
}

// Season detail (/season/:slug, N1): each season's full flower cards
// from the single seasons source. Unknown slugs render the branded
// 404 in place on client-side navigation; cold requests 404 at the
// edge, where no such asset exists.
export default function Page(): JSX.Element {
  const { routeParams } = usePageContext()
  const season = seasonBySlug(routeParams.slug ?? '')
  if (season === undefined) return <NotFound />
  return <SeasonDetail season={season} />
}
