import type { JSX } from 'react'
import { Image as UiImage, SpotArt as UiSpotArt } from '@hues/ui'
import type { ImageProps, SpotArtProps } from '@hues/ui'
import { useAfterDusk } from './after-dusk'
import { AFTER_DUSK_ART } from './after-dusk-art'
import { FireflyField } from './fireflies'

/*
  After Dusk image swaps (Dustin, 2026-12-24): drop-in replacements
  for the @hues/ui Image and SpotArt that routes import instead.
  In daylight they render the stock components untouched. After dusk,
  any illustration or icon whose key carries an after-dusk version in
  AFTER_DUSK_ART renders that version instead, with fireflies inside
  the frame. Photos are never in the map, so photography never swaps.
*/

function seedFromKey(key: string): number {
  let hash = 0
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) | 0
  }
  return Math.abs(hash)
}

export function Image(props: ImageProps): JSX.Element {
  const afterDusk = useAfterDusk()
  const duskSrc = afterDusk ? AFTER_DUSK_ART[props.src] : undefined
  if (duskSrc === undefined) {
    return <UiImage {...props} />
  }
  const {
    alt,
    decorative = false,
    priority = false,
    ratio,
    kind = 'photo',
    focalPoint = '50% 50%',
    className,
    imageClassName,
  } = props
  // The dusk frame carries the stock component's own classes, so every
  // route rule that sizes .hues-image (fixed-height art slots, plate
  // contain vs photo cover) sizes the night version identically.
  // Without them the frame took the painting's natural height and
  // spilled over the text below fixed slots (home arcade banner,
  // photographed by Dustin 2026-12-26).
  return (
    <span
      className={`hues-image hues-image--${kind} after-dusk-frame${className !== undefined ? ` ${className}` : ''}`}
      style={ratio === undefined ? undefined : { aspectRatio: ratio }}
    >
      <img
        src={duskSrc}
        alt={decorative ? '' : alt}
        aria-hidden={decorative ? true : undefined}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : 'auto'}
        decoding="async"
        style={{ objectPosition: focalPoint }}
        className={`hues-image__img${imageClassName !== undefined ? ` ${imageClassName}` : ''}`}
      />
      <FireflyField seed={seedFromKey(props.src)} count={14} />
    </span>
  )
}

export function SpotArt(props: SpotArtProps): JSX.Element {
  const afterDusk = useAfterDusk()
  const duskSrc = afterDusk ? AFTER_DUSK_ART[props.src] : undefined
  if (duskSrc === undefined) {
    return <UiSpotArt {...props} />
  }
  const { size = 'sm', placement = 'beside', className } = props
  return (
    <span
      className={`hues-spot-art hues-spot-art--${size}${placement === 'above' ? ' hues-spot-art--above' : ''}${className !== undefined ? ` ${className}` : ''}`}
    >
      <img src={duskSrc} alt="" aria-hidden="true" className="after-dusk-spot-img" loading="lazy" decoding="async" />
    </span>
  )
}
