// Visit content — a quiet closed notice (Dustin 2026-12-07). The park
// is closed because of the loss of the birds; this page carries no
// hours, no invitations to wander or feed the animals, and no
// plan-your-visit framing — only the closure, where the park is, and
// the door to the Remembrance page. The FAQPage JSON-LD is built from
// this same faqs array (Data #1.7 single-source rule), never
// hand-maintained in the template.

export const VISIT_TITLE = 'The Park Is Closed - Hues Flower Farm'

export const VISIT_DESCRIPTION =
  'Hues Floral Park in Junction City, Oregon is closed — we lost our ducks and chickens this fall, and we hold them in our hearts. Remember them with us.'

export const VISIT_OG_IMAGE_KEY = 'hues/og/home.webp'

export const VISIT_OG_IMAGE_ALT = 'Dahlia beds at Hues Floral Park in Junction City, Oregon'

export const VISIT_TWITTER_TITLE = 'The Park Is Closed — Hues Floral Park'

export const VISIT_TWITTER_DESCRIPTION =
  'Hues Floral Park is closed — we lost our ducks and chickens this fall. Remember them with us.'

export const VISIT_HERO = {
  eyebrow: 'Hues Floral Park',
  heading: 'The park is closed',
  lede: 'We lost our ducks and chickens this fall, and the park is closed while we hold them in our hearts.',
  // Same circle-seating photograph Slice A established for the home page.
  artKey: 'hues/park/circle-seating-2025.webp',
  artAlt: 'Circle seating among the flower beds at Hues Floral Park',
  caption: '“Held in our hearts.”',
}

export const VISIT_REMEMBRANCE = { href: '/remembrance', label: 'Remember them with us' }

export interface VisitFact {
  icon: string
  title: string
  text: string
}

export const VISIT_FACTS: VisitFact[] = [
  {
    icon: '🕊️',
    title: 'The park is closed',
    text: 'We lost our ducks and chickens this fall, and the park is closed while we hold them in our hearts.',
  },
  {
    icon: '📍',
    title: 'Find us',
    text: 'The visitor entrance is on Browns Landing Rd, just off River Road — about twenty minutes from Eugene, five from Junction City. Mailing address: 93485 River Road, Junction City. Browns Landing has no street numbers, so follow the signs to the entrance.',
  },
]

export interface Faq {
  question: string
  answer: string
}

// Every answer states a settled fact Dustin set himself. The visitor
// policies retired with the closure — only what remains true stays:
// the park is closed, the birds are lost, and where the park is.
export const VISIT_FAQS: Faq[] = [
  {
    question: 'Is the park open?',
    answer:
      'No — the park is closed. We lost our ducks and chickens this fall, and we hold them in our hearts.',
  },
  {
    question: 'Can we feed the animals?',
    answer:
      'No — the park is closed. We lost our ducks and chickens this fall, and we hold them in our hearts.',
  },
  {
    question: 'Where is the entrance?',
    answer:
      'The visitor entrance is on Browns Landing Rd, just off River Road. Our mailing address is 93485 River Road, Junction City, OR 97448 — but Browns Landing has no street numbers, so follow the signs to the entrance.',
  },
]

export function buildFaqJsonLd(faqs: Faq[]): {
  '@context': string
  '@type': string
  mainEntity: Array<{
    '@type': string
    name: string
    acceptedAnswer: { '@type': string; text: string }
  }>
} {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: { '@type': 'Answer', text: faq.answer },
    })),
  }
}

// Phone composition: the same closed notice in the phone's card dress.
// The Find us card is plain text now — no Maps door on a closed park.

export const VISIT_PHONE_FACTS: VisitFact[] = [
  {
    icon: '🕊️',
    title: 'The park is closed',
    text: 'We lost our ducks and chickens this fall, and the park is closed while we hold them in our hearts.',
  },
  {
    icon: '📍',
    title: 'Find us',
    text: 'The visitor entrance is on Browns Landing Rd, just off River Road — about twenty minutes from Eugene, five from Junction City. Mailing address: 93485 River Road, Junction City. Browns Landing has no street numbers, so follow the signs to the entrance.',
  },
]

export const VISIT_PHONE_UCUT_DOOR = {
  icon: '✂️',
  title: 'How U-Cut works',
  text: 'New to cutting your own? Here’s the whole gentle process — and a cutting guide for every flower in the beds, so your bouquet lasts.',
  cta: 'See how it works',
  href: '/how-u-cut-works',
}

export const VISIT_PHONE_INSTALL = {
  heading: 'Take Hues with you',
  body: 'Add this little site to your home screen and it opens like an app — full-screen, one tap away, all season long.',
  spotKey: 'hues/m-art/stones.webp',
  steps: [
    { lead: 'Tap the ', strong: 'Share', tail: ' button in Safari' },
    { lead: 'Choose ', strong: 'Add to Home Screen', tail: '' },
    { lead: 'Tap ', strong: 'Add', tail: ' — look for the green Hues icon' },
  ],
}

export const VISIT_NEXT_STEPS = [
  {
    href: '/whats-in-season',
    eyebrow: 'The flowers',
    title: 'See what each season brings',
    text: 'From the first spring daffodils to dahlias at their September peak.',
  },
  {
    href: '/how-u-cut-works',
    eyebrow: 'First time?',
    title: 'See how U-Cut works',
    text: 'The simple steps, plus a cutting guide for every flower in the beds.',
  },
  {
    href: '/floral-park',
    eyebrow: 'The place',
    title: 'Discover Hues Floral Park',
    text: 'The story of a flower farm designed for wandering, music, and wonder.',
  },
]
