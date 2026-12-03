import type { JSX } from 'react'
import { RouteHead } from '../../content/head'
import {
  TEAM_OG_IMAGE_ALT,
  TEAM_OG_IMAGE_KEY,
  TEAM_TWITTER_DESCRIPTION,
  TEAM_TWITTER_TITLE,
} from '../../content/team'

export default function Head(): JSX.Element {
  return (
    <RouteHead
      path="/team"
      twitterTitle={TEAM_TWITTER_TITLE}
      twitterDescription={TEAM_TWITTER_DESCRIPTION}
      ogImageKey={TEAM_OG_IMAGE_KEY}
      ogImageAlt={TEAM_OG_IMAGE_ALT}
    />
  )
}
