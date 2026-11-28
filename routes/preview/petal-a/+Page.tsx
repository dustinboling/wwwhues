import type { JSX } from 'react'
import { PETAL_A_COPY } from '../../../content/petal-preview'
import { PETAL_PREVIEW_A } from '../../../renderer/petal-transition'
import { PetalPrototype } from '../PetalPrototype'

// Prototype page A (brief step 1, isolated): meadow-gold sample,
// unlinked from all nav, noindex, out of the sitemap.
export default function Page(): JSX.Element {
  return <PetalPrototype copy={PETAL_A_COPY} selfPath={PETAL_PREVIEW_A} wash="a" />
}
