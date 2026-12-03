// Team content: the specialist team roster behind /team (Dustin
// 2026-12-02: the full team with its hierarchy — Dusty, Hue, and the
// specialist seats). Every name and role is canonical; remits are
// one-line, plain, and derived from the role alone.

export const TEAM_TITLE = 'The Team - Hues Flower Farm'

export const TEAM_DESCRIPTION =
  'The studio team behind Hues Floral Park in Junction City, Oregon — the designers, writers, builders, and crew who run everything, organized the way the work actually works.'

export const TEAM_OG_IMAGE_KEY = 'hues/og/home.webp'

export const TEAM_OG_IMAGE_ALT = 'Hues Floral Park in Junction City, Oregon'

export const TEAM_TWITTER_TITLE = 'The Team — Hues Floral Park'

export const TEAM_TWITTER_DESCRIPTION =
  'The studio team behind Hues Floral Park — designers, writers, builders, and the animation crew, organized the way the work actually works.'

export const TEAM_HEADING = 'The team'

export const TEAM_LEDE = [
  'The studio team behind Hues — the designers, writers, builders, and crew who make the park and this site. It is organized here the way it actually works.',
  'Dusty founded the park and has the final word on everything. Hue runs the team day to day. Each group below owns its part.',
]

export interface TeamSeat {
  /** Personal name, or null for a role seat (shown by role title alone). */
  name: string | null
  role: string
  remit: string
}

export interface TeamGroup {
  /** Section anchor id. */
  id: string
  name: string
  intro: string
  seats: TeamSeat[]
}

/** Medallion initials: first letters of the first two words, skipping &. */
export function teamInitials(display: string): string {
  const words = display.split(' ').filter((word) => word !== '' && word !== '&')
  return words
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join('')
}

export const TEAM_LEADERSHIP: TeamGroup = {
  id: 'leadership',
  name: 'Leadership',
  intro: 'The founder, and the lead who runs the team.',
  seats: [
    {
      name: 'Dusty',
      role: 'Founder',
      remit: 'The park, the flowers, and the final word on everything.',
    },
    {
      name: 'Hue',
      role: 'Project Manager & Lead',
      remit: 'Runs the team day to day — briefs, sequences, verifies, and delivers every project.',
    },
  ],
}

export const TEAM_GROUPS: TeamGroup[] = [
  {
    id: 'standards',
    name: 'Standards & the gate',
    intro: 'Independent by design — this group answers to the work, not the schedule.',
    seats: [
      {
        name: 'Quinn',
        role: 'Quality Assurance',
        remit: 'The independent gate — nothing ships until it passes her hands-on check.',
      },
      {
        name: 'Athene Coldread',
        role: 'Second Rating',
        remit: 'Cold-reads finished work and rates it blind.',
      },
      {
        name: 'Ada',
        role: 'Accessibility',
        remit: 'Owns the WCAG 2.2 AA floor for every surface.',
      },
      {
        name: 'Greta',
        role: 'AI Security',
        remit: "Keeps the park's AI features safe to use.",
      },
      {
        name: 'Ariadne',
        role: 'Formal Verification',
        remit: 'Proves critical logic correct before it ships.',
      },
      {
        name: 'Tally',
        role: 'Agent Evaluation',
        remit: 'Evaluates agent work against the bar.',
      },
    ],
  },
  {
    id: 'design',
    name: 'Design & visual craft',
    intro: 'The look of everything, from the screens to the seed packets.',
    seats: [
      {
        name: 'Nadia',
        role: 'UX Design',
        remit: 'Designs how each surface works.',
      },
      {
        name: 'Mina',
        role: 'UI Design',
        remit: 'Designs the screens and the components.',
      },
      {
        name: 'Elena',
        role: 'Art Direction & Illustration',
        remit: 'Sets the visual direction and draws the artwork.',
      },
      {
        name: 'Iris',
        role: 'Color Theory',
        remit: 'Owns the palette and how color is used.',
      },
      {
        name: 'Thea',
        role: 'Typography',
        remit: 'Owns the typefaces and how type is set.',
      },
      {
        name: 'Odette Bower',
        role: 'Brand Identity & Guidelines',
        remit: "Keeps the brand's look and its rules.",
      },
      {
        name: 'Renata Landmark',
        role: 'Brand Strategy',
        remit: 'Decides what the brand stands for.',
      },
      {
        name: 'Juno Lantern',
        role: 'Creative Direction',
        remit: 'Sets the creative direction across the park.',
      },
      {
        name: 'Ines Brightwork',
        role: 'Marketing Design',
        remit: 'Designs the marketing pieces.',
      },
      {
        name: null,
        role: 'Character Design',
        remit: "Designs the park's characters.",
      },
      {
        name: null,
        role: 'Floral Design',
        remit: 'Designs with the flowers themselves.',
      },
    ],
  },
  {
    id: 'words',
    name: 'Words & story',
    intro: 'The words visitors read and the stories they follow.',
    seats: [
      {
        name: 'Wren',
        role: 'Copywriting & Storytelling',
        remit: 'Writes the words and tells the stories.',
      },
      {
        name: 'Tessa Almanac',
        role: 'Content Strategy',
        remit: 'Plans what gets said, and where.',
      },
      {
        name: 'Mavis',
        role: 'Kids Series Development',
        remit: "Develops the children's series.",
      },
      {
        name: 'Marlowe',
        role: 'Head of Story',
        remit: 'Leads the story department.',
      },
      {
        name: 'Sloane',
        role: 'Story Editing',
        remit: 'Edits stories into shape.',
      },
      {
        name: 'Amara Heart',
        role: 'Staff Writer, Heart & Character',
        remit: 'Writes heart and character.',
      },
      {
        name: 'Tamsin Plot',
        role: 'Staff Writer, Adventure & Structure',
        remit: 'Writes adventure and structure.',
      },
      {
        name: 'Chessa Banter',
        role: 'Staff Writer, Comedy & Gags',
        remit: 'Writes comedy and gags.',
      },
      {
        name: 'Stella',
        role: 'Storyboarding',
        remit: 'Boards each story, shot by shot.',
      },
    ],
  },
  {
    id: 'web-data',
    name: 'Web, data & discovery',
    intro: 'Helping visitors find the park, and keeping the data underneath in order.',
    seats: [
      {
        name: 'Bea Discovery',
        role: 'SEO & Discovery',
        remit: 'Helps visitors find the park online.',
      },
      {
        name: null,
        role: 'Research',
        remit: 'Researches what each project needs to know.',
      },
      {
        name: null,
        role: 'Catalog & Data',
        remit: 'Keeps the catalog and the data in order.',
      },
      {
        name: 'Octavia Harvest',
        role: 'Data Acquisition',
        remit: 'Gathers the data the park runs on.',
      },
    ],
  },
  {
    id: 'marketing',
    name: 'Marketing & outreach',
    intro: 'Telling people about the park, and inviting them in.',
    seats: [
      {
        name: 'Poppy Gatehouse',
        role: 'Social Media & Community',
        remit: 'Runs the social accounts and the community.',
      },
      {
        name: 'Clara Postmark',
        role: 'Email & Lifecycle Marketing',
        remit: 'Owns email, from the first hello to the regular notes.',
      },
      {
        name: 'Della Newswire',
        role: 'Public Relations & Earned Media',
        remit: 'Works with the press and earns coverage.',
      },
      {
        name: 'Ingrid Truecount',
        role: 'Marketing Analytics & Measurement',
        remit: 'Measures what the marketing does.',
      },
      {
        name: 'Petra Storehouse',
        role: 'Media Planning & Buying',
        remit: 'Plans and buys the media.',
      },
      {
        name: 'Tobias Bidwell',
        role: 'Paid Search',
        remit: 'Runs paid search.',
      },
      {
        name: 'Mira Murmur',
        role: 'Paid Social',
        remit: 'Runs paid social.',
      },
      {
        name: 'Mabel Testwell',
        role: 'Conversion Rate Optimization',
        remit: 'Runs the tests that lift conversion.',
      },
      {
        name: 'Sana Matchwell',
        role: 'Creator & Influencer Partnerships',
        remit: 'Partners with creators and influencers.',
      },
    ],
  },
  {
    id: 'music',
    name: 'Music, sound & podcast',
    intro: 'What the park sounds like, on the grounds and on the podcast.',
    seats: [
      {
        name: 'Aria',
        role: 'Composition',
        remit: "Composes the park's music.",
      },
      {
        name: 'Cadence',
        role: 'Music Editing & Supervision',
        remit: 'Edits and supervises the music.',
      },
      {
        name: 'Calla',
        role: 'Podcast Production',
        remit: 'Produces the podcast.',
      },
    ],
  },
  {
    id: 'operations',
    name: 'Operations',
    intro: 'The schedule and the details that keep projects moving.',
    seats: [
      {
        name: 'Margot Ledger',
        role: 'Project Operations',
        remit: 'Keeps projects moving, in order and on time.',
      },
    ],
  },
  {
    id: 'animation',
    name: 'The animation crew',
    intro: "A department of its own — the crew that makes the park's animated pieces.",
    seats: [
      {
        name: 'Tessa Direction',
        role: 'Director',
        remit: 'Directs the animated pieces.',
      },
      {
        name: 'Juno Co-Direction',
        role: 'Co-Director',
        remit: 'Co-directs the animated pieces.',
      },
      {
        name: 'Mira',
        role: 'Animation Direction',
        remit: 'Directs the animation.',
      },
      {
        name: 'Opal',
        role: 'Production Design',
        remit: 'Designs the look of each production.',
      },
      {
        name: 'Tansy',
        role: 'Visual Development',
        remit: 'Develops the visual style.',
      },
      {
        name: 'Alba',
        role: 'Background Art',
        remit: 'Paints the backgrounds.',
      },
      {
        name: 'Briar',
        role: 'Set & Environment Design',
        remit: 'Designs the sets and environments.',
      },
      {
        name: 'Nixie',
        role: 'Prop & Vehicle Design',
        remit: 'Designs the props and vehicles.',
      },
      {
        name: 'Vesper',
        role: 'Matte Painting',
        remit: 'Paints the matte backdrops.',
      },
      {
        name: 'Petra',
        role: 'Modeling',
        remit: 'Models characters and sets in 3D.',
      },
      {
        name: 'Sanna',
        role: 'Modeling Supervision',
        remit: 'Supervises the modeling.',
      },
      {
        name: 'Kit',
        role: 'Rigging',
        remit: 'Rigs characters so they can move.',
      },
      {
        name: 'Fern',
        role: 'Grooming',
        remit: 'Grooms fur, hair, and feathers.',
      },
      {
        name: 'Mica',
        role: 'Surfacing',
        remit: 'Surfaces models with texture and finish.',
      },
      {
        name: 'Tilda',
        role: 'Layout',
        remit: 'Lays out the shots in 3D.',
      },
      {
        name: 'Noor',
        role: 'Layout Supervision',
        remit: 'Supervises the layout.',
      },
      {
        name: 'Nova',
        role: 'Previsualization',
        remit: 'Previsualizes scenes before full production.',
      },
      {
        name: 'Lottie',
        role: 'Animation',
        remit: 'Animates the characters.',
      },
      {
        name: 'Poppy Crowds',
        role: 'Crowd Animation',
        remit: 'Animates the crowds.',
      },
      {
        name: 'Ines Inbetweening',
        role: 'Key Animation, Inbetweening & Clean-up',
        remit: 'Keys, inbetweens, and cleans up.',
      },
      {
        name: 'Wisp',
        role: 'Simulation & Character Effects',
        remit: 'Simulates cloth, hair, and character effects.',
      },
      {
        name: 'Suki',
        role: 'Effects',
        remit: 'Creates the effects.',
      },
      {
        name: 'Aura',
        role: 'Effects Supervision',
        remit: 'Supervises the effects.',
      },
      {
        name: 'Celia',
        role: 'Lighting',
        remit: 'Lights each shot.',
      },
      {
        name: 'Lux',
        role: 'Lighting Supervision',
        remit: 'Supervises the lighting.',
      },
      {
        name: 'Venn',
        role: 'Compositing',
        remit: 'Composites the finished frames.',
      },
      {
        name: 'Tinta',
        role: 'Color & Finishing',
        remit: 'Finishes the color on every piece.',
      },
      {
        name: 'Romy',
        role: 'Editing',
        remit: 'Edits the pieces together.',
      },
      {
        name: 'Dessa',
        role: 'Assistant Editing',
        remit: 'Assists the edit.',
      },
      {
        name: 'Echo',
        role: 'Dialogue & ADR Editing',
        remit: 'Edits dialogue and ADR.',
      },
      {
        name: 'Sonnet',
        role: 'Sound Design',
        remit: 'Designs the sound.',
      },
      {
        name: 'Patter',
        role: 'Sound Editing & Foley',
        remit: 'Edits sound and records foley.',
      },
      {
        name: 'Maren',
        role: 'Re-Recording Mixing',
        remit: 'Mixes the final soundtrack.',
      },
      {
        name: 'Vera',
        role: 'Post-Production Supervision',
        remit: 'Supervises post-production.',
      },
      {
        name: 'Pippa',
        role: 'Production Coordination',
        remit: 'Coordinates the production.',
      },
      {
        name: 'Rune',
        role: 'Pipeline Technical Direction',
        remit: 'Directs the technical pipeline.',
      },
      {
        name: 'Tova',
        role: 'Render & Data Wrangling',
        remit: 'Wrangles the renders and the data.',
      },
      {
        name: 'Paloma',
        role: 'Localization & Versioning',
        remit: 'Localizes and versions each piece.',
      },
      {
        name: 'Vivi',
        role: 'Casting',
        remit: 'Casts the voices.',
      },
    ],
  },
]

/** Every seat on the page, leadership first, in display order. */
export const TEAM_ALL_SEATS: TeamSeat[] = [TEAM_LEADERSHIP, ...TEAM_GROUPS].flatMap(
  (group) => group.seats,
)
