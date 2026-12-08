import type { JSX } from 'react'
import { RouteHead } from '../../content/head'
import {
  REMEMBRANCE_ART_KEY,
  REMEMBRANCE_OG_IMAGE_ALT,
  REMEMBRANCE_OG_IMAGE_KEY,
  REMEMBRANCE_TWITTER_DESCRIPTION,
  REMEMBRANCE_TWITTER_TITLE,
} from '../../content/remembrance'

export default function Head(): JSX.Element {
  return (
    <RouteHead
      path="/remembrance"
      twitterTitle={REMEMBRANCE_TWITTER_TITLE}
      twitterDescription={REMEMBRANCE_TWITTER_DESCRIPTION}
      ogImageKey={REMEMBRANCE_OG_IMAGE_KEY}
      ogImageAlt={REMEMBRANCE_OG_IMAGE_ALT}
      hero={{ src: REMEMBRANCE_ART_KEY, slot: 'hero', kind: 'plate' }}
    />
  )
}
