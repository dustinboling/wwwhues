import type { JSX } from 'react'
import { GA_TAG_URL } from '@hues/ui'

// Shared document head (cumulative Head: renders on every route alongside
// the route's own +Head): the Google Analytics 4 tag — gtag.js async plus
// the same-origin bootstrap (external because script-src carries no
// 'unsafe-inline' and would refuse the snippet inline). Head is SSR-only —
// Vike never re-applies it on client-side navigation — so the tag loads
// and the bootstrap runs exactly once per document load.
export default function Head(): JSX.Element {
  return (
    <>
      <script src="/after-dusk-boot.js" />
      <script async src={GA_TAG_URL} />
      <script src="/ga-bootstrap.js" />
    </>
  )
}
