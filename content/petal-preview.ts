// Petal Unfold prototype copy (brief step 1, isolated): two unlinked sample
// pages at /preview/petal-a and /preview/petal-b for Dustin's motion
// approval. Single-sourced like every route: the pages render from here
// and the content tests pin the same strings.

export const PETAL_A_TITLE = 'Petal prototype A — Hues Floral Park'

export const PETAL_A_DESCRIPTION =
  'Motion prototype A for Hues Floral Park: a meadow-gold sample page paired with prototype B to preview the petal-unfold route transition.'

export const PETAL_B_TITLE = 'Petal prototype B — Hues Floral Park'

export const PETAL_B_DESCRIPTION =
  'Motion prototype B for Hues Floral Park: a deep-green sample page paired with prototype A to preview the petal-unfold route transition.'

export interface PetalPrototypeCopy {
  kicker: string
  heading: string
  lede: string
  swatchLabel: string
  otherHref: string
  otherLabel: string
}

export const PETAL_A_COPY: PetalPrototypeCopy = {
  kicker: 'Motion prototype · 1 of 2',
  heading: 'Petal A — Meadow Gold',
  lede: 'A meadow-gold sample page. Follow the link below to prototype B and the incoming page unfolds through the petal mask — same gesture, same timing, whichever variant you pick.',
  swatchLabel: 'Meadow-gold palette block',
  otherHref: '/preview/petal-b',
  otherLabel: 'Open prototype B',
}

export const PETAL_B_COPY: PetalPrototypeCopy = {
  kicker: 'Motion prototype · 2 of 2',
  heading: 'Petal B — Deep Green',
  lede: 'A deep-green sample page. Head back to prototype A to watch the unfold again — browser Back reverses the reveal direction, taps always play it forward.',
  swatchLabel: 'Deep-green palette block',
  otherHref: '/preview/petal-a',
  otherLabel: 'Open prototype A',
}

export const PETAL_VARIANT_LABEL = 'Transition variants'

export const PETAL_VARIANT_NOTE =
  'Pick a petal count and a duration, then cross to the other prototype — all four combinations work in one visit.'

export const PETAL_HOME_LABEL = 'Back to the park home'

export const PETAL_HOME_HREF = '/'
