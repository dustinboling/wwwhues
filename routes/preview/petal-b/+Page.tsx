import type { JSX } from 'react'
import { PETAL_B_COPY } from '../../../content/petal-preview'
import { PETAL_PREVIEW_B } from '../../../renderer/petal-transition'
import { PetalPrototype } from '../PetalPrototype'

// Prototype page B (brief step 1, isolated): deep-green sample,
// unlinked from all nav, noindex, out of the sitemap.
export default function Page(): JSX.Element {
  return <PetalPrototype copy={PETAL_B_COPY} selfPath={PETAL_PREVIEW_B} wash="b" />
}
