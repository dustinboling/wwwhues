import type { JSX } from 'react'
import { Link } from '@hues/ui'
import { usePageContext } from 'vike-react/usePageContext'
import {
  PETAL_HOME_HREF,
  PETAL_HOME_LABEL,
  PETAL_VARIANT_LABEL,
  PETAL_VARIANT_NOTE,
  type PetalPrototypeCopy,
} from '../../content/petal-preview'
import { parsePetalVariant } from '../../renderer/petal-transition'
import './petal.css'

// Shared body for the two Petal Unfold prototype pages (brief step 1,
// isolated): palette block, heading, paragraph, a link across to the
// other prototype (carrying the current variant), same-page links that
// switch petals/duration, and a quiet way home. The current variant
// comes from vike's parsed search, so prerender and hydration agree.
export function PetalPrototype({
  copy,
  selfPath,
  wash,
}: {
  copy: PetalPrototypeCopy
  selfPath: string
  wash: 'a' | 'b'
}): JSX.Element {
  const pageContext = usePageContext()
  const search = (pageContext.urlParsed?.search ?? {}) as Record<string, string>
  const variant = parsePetalVariant(search)
  const crossHref = `${copy.otherHref}?petals=${variant.petals}&dur=${variant.dur}`
  const variants = [
    {
      label: '3 petals',
      href: `${selfPath}?petals=3&dur=${variant.dur}`,
      active: variant.petals === 3,
    },
    {
      label: '5 petals',
      href: `${selfPath}?petals=5&dur=${variant.dur}`,
      active: variant.petals === 5,
    },
    {
      label: 'Full duration',
      href: `${selfPath}?petals=${variant.petals}&dur=full`,
      active: variant.dur === 'full',
    },
    {
      label: 'Short duration',
      href: `${selfPath}?petals=${variant.petals}&dur=short`,
      active: variant.dur === 'short',
    },
  ]
  return (
    <div className={`petal-prototype petal-prototype--${wash}`} data-petal-wash={wash}>
      <p className="petal-prototype__kicker">{copy.kicker}</p>
      <h1 data-route-title className="petal-prototype__title">
        {copy.heading}
      </h1>
      <figure className="petal-prototype__figure">
        <div
          className={`petal-prototype__swatch petal-prototype__swatch--${wash}`}
          aria-hidden="true"
        />
        <figcaption>{copy.swatchLabel}</figcaption>
      </figure>
      <p className="petal-prototype__lede">{copy.lede}</p>
      <p className="petal-prototype__cross">
        <Link href={crossHref} context="nav" className="hues-button hues-button--primary">
          {copy.otherLabel} →
        </Link>
      </p>
      <nav className="petal-prototype__variants" aria-label={PETAL_VARIANT_LABEL}>
        <p>{PETAL_VARIANT_NOTE}</p>
        <ul className="petal-prototype__variant-list">
          {variants.map((item) => (
            <li key={item.label}>
              <Link
                href={item.href}
                context="prose"
                aria-current={item.active ? 'true' : undefined}
              >
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <p className="petal-prototype__home">
        <Link href={PETAL_HOME_HREF} context="prose">
          {PETAL_HOME_LABEL}
        </Link>
      </p>
    </div>
  )
}
