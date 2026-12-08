// First-run seed content for the unified SiteBoard.
//
// The live inventory at cutover was seed content only (0 gatherings, 0
// sponsorships taken, no signups), and Dustin directed a fresh start
// with no migration — so the board re-seeds exactly these rows on
// first run. Byte-identical to the retired boards' seeds (same ids,
// same copy, same timestamps), which keeps the build-time snapshots
// and every public-state shape unchanged.

export interface SeedItem {
  id: string
  name: string
  description: string
  price_cents: number | null
  cap: number | null
  includes_pass: number
  status: string
  sort: number
  created_at: string
}

/* Only facts Dustin confirmed: dahlia bed $100 + season pass + plaque.
   No prices/counts invented for the coming-soon items. */
export const SEED_ITEMS: SeedItem[] = [
  {
    id: 'item-dahlia-bed',
    name: 'Sponsor a Dahlia Bed',
    description:
      'A whole bed of dahlias, blooming in your name all season. Your plaque stands at the end of the bed, and a season pass for one person comes with it.',
    price_cents: 10000,
    cap: null,
    includes_pass: 1,
    status: 'active',
    sort: 1,
    created_at: '2026-10-26T00:00:00.000Z',
  },
  {
    id: 'item-fruit-tree',
    name: 'Sponsor a Fruit Tree',
    description:
      'A fruit tree planted and tended in the park, growing a little taller every year.',
    price_cents: null,
    cap: null,
    includes_pass: 0,
    status: 'coming_soon',
    sort: 2,
    created_at: '2026-10-26T00:00:01.000Z',
  },
  {
    id: 'item-picnic-table',
    name: 'Sponsor a Picnic Table',
    description:
      'A shady place to sit with a bouquet and a picnic, in the middle of the blooms.',
    price_cents: null,
    cap: null,
    includes_pass: 0,
    status: 'coming_soon',
    sort: 3,
    created_at: '2026-10-26T00:00:02.000Z',
  },
  {
    id: 'item-bench',
    name: 'Sponsor a Bench',
    description:
      'A quiet bench along a path, where someone will linger a little longer than they planned.',
    price_cents: null,
    cap: null,
    includes_pass: 0,
    status: 'coming_soon',
    sort: 4,
    created_at: '2026-10-26T00:00:03.000Z',
  },
]

export interface SeedTask {
  id: string
  title: string
  description: string
  duration: string
  setting: string
  physical: string
  created_at: string
}

export const SEED_TASKS: SeedTask[] = [
  {
    id: 'task-bulb-planting',
    title: 'Bulb Planting Day',
    description:
      'Tulips and giant alliums going in for spring. Digging, dropping, covering — satisfying work, and gloves are provided.',
    duration: 'About 2–3 hours',
    setting: 'Outdoors',
    physical: 'Some kneeling',
    created_at: '2026-10-26T16:30:00.000Z',
  },
  {
    id: 'task-tuber-dividing',
    title: 'Dahlia Tuber Dividing',
    description:
      "Help lift, divide, and store this year's tubers — next summer's color, sleeping in boxes until spring. We'll teach you; it's easier than it looks.",
    duration: 'About 2 hours',
    setting: 'Under cover',
    physical: 'Seated option available',
    created_at: '2026-10-26T16:30:01.000Z',
  },
  {
    id: 'task-bed-cleanup',
    title: 'Bed Cleanup & Leaf Mulch',
    description:
      'Clearing the finished beds and tucking them in under leaf mulch for winter. Quiet, steady work with a very visible before-and-after.',
    duration: 'About 2 hours',
    setting: 'Outdoors',
    physical: 'Light lifting',
    created_at: '2026-10-26T16:30:02.000Z',
  },
  {
    id: 'task-seed-starting',
    title: 'Seed-Starting Help',
    description:
      'Sowing the slow seeds — sweet peas, lupine, columbine — into trays to grow on cool through winter. Labeling, watering, and dreaming about May.',
    duration: 'About 1–2 hours',
    setting: 'Under cover',
    physical: 'Seated, gentle work',
    created_at: '2026-10-26T16:30:03.000Z',
  },
]

export interface SeedSlot {
  id: string
  task_id: string
  starts_at: string
  capacity: number
}

export const SEED_SLOTS: SeedSlot[] = [
  { id: 'slot-bulb-1', task_id: 'task-bulb-planting', starts_at: '2026-11-07T09:30:00-08:00', capacity: 6 },
  { id: 'slot-bulb-2', task_id: 'task-bulb-planting', starts_at: '2026-11-08T13:00:00-08:00', capacity: 6 },
  { id: 'slot-tuber-1', task_id: 'task-tuber-dividing', starts_at: '2026-11-14T10:00:00-08:00', capacity: 4 },
  { id: 'slot-cleanup-1', task_id: 'task-bed-cleanup', starts_at: '2026-11-07T13:00:00-08:00', capacity: 6 },
  { id: 'slot-cleanup-2', task_id: 'task-bed-cleanup', starts_at: '2026-11-21T09:30:00-08:00', capacity: 6 },
  { id: 'slot-seed-1', task_id: 'task-seed-starting', starts_at: '2026-11-15T13:00:00-08:00', capacity: 4 },
]
