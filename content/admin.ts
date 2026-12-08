// Central admin dashboard: copy, state shapes, and pure helpers (Part 2).
//
// The shapes below mirror server/site-board.ts adminState() exactly —
// the dashboard reads GET /api/admin/state, writes POST
// /api/admin/action, and downloads GET /api/admin/plaques.csv —
// and nothing else. Field spellings (including the
// This-or-That leaderboard's snake_case photo_url/color_family) match
// the board's payloads key for key, so the section pages render the
// responses as-is. Payload builders turn form drafts (strings) into
// clean action bodies (numbers as numbers, blanks as null); the board
// clamps ranges itself, so builders only coerce types.

import type { PaverSize, PlayItem } from './play'
import type { VolunteerSlot, VolunteerTask } from './volunteer'

export type { PaverSize, PlayItem, VolunteerSlot, VolunteerTask }

export const ADMIN_TITLE = 'Park dashboard — Hues Floral Park'

export const ADMIN_DESCRIPTION =
  'The one working dashboard for hues.flowers: sponsorships, gatherings, volunteers, This or That, and visitor accounts.'

export const ADMIN_EYEBROW = 'Hues Floral Park'

export const ADMIN_HEADING = 'Park dashboard'

export const ADMIN_INTRO =
  'Everything on the site, looked after from one place. Changes show in the app right away.'

export interface AdminSection {
  key: string
  path: string
  label: string
  blurb: string
  title: string
}

// Sidebar order = section order. Paths are Vike pages under routes/admin.
export const ADMIN_SECTIONS: AdminSection[] = [
  {
    key: 'overview',
    path: '/admin',
    label: 'Overview',
    blurb: 'Counts from every board, and dashboard access.',
    title: ADMIN_TITLE,
  },
  {
    key: 'sponsorships',
    path: '/admin/sponsorships',
    label: 'Sponsorships',
    blurb: 'Items, orders and plaques, interests, and pavers.',
    title: 'Sponsorships — Park dashboard',
  },
  {
    key: 'gatherings',
    path: '/admin/gatherings',
    label: 'Gatherings & RSVPs',
    blurb: 'Project days and who is coming.',
    title: 'Gatherings & RSVPs — Park dashboard',
  },
  {
    key: 'volunteers',
    path: '/admin/volunteers',
    label: 'Volunteers',
    blurb: 'Tasks, times, and signups.',
    title: 'Volunteers — Park dashboard',
  },
  {
    key: 'this-or-that',
    path: '/admin/this-or-that',
    label: 'This or That',
    blurb: 'The game board, voters, and previews.',
    title: 'This or That — Park dashboard',
  },
  {
    key: 'visitors',
    path: '/admin/visitors',
    label: 'Visitors',
    blurb: 'Visitor accounts on the site.',
    title: 'Visitors — Park dashboard',
  },
]

/** Route title for an admin section (+title.ts in each section dir). */
export function adminSectionTitle(key: string): string {
  const section = ADMIN_SECTIONS.find((entry) => entry.key === key)
  if (section === undefined) throw new Error(`admin section missing: ${key}`)
  return section.title
}

/** Route description for an admin section (+description.ts in each section dir). */
export function adminSectionBlurb(key: string): string {
  const section = ADMIN_SECTIONS.find((entry) => entry.key === key)
  if (section === undefined) throw new Error(`admin section missing: ${key}`)
  return section.blurb
}

/* ---------------- state shapes (board payloads, verbatim keys) ---------------- */

export interface AdminStatus {
  setupDone: boolean
  authed: boolean
}

export interface AdminOverview {
  visitors: number
  sponsorOrders: number
  itemInterests: number
  paverOrders: number
  paverInterests: number
  events: number
  rsvps: number
  volunteerTasks: number
  volunteerSignups: number
  votes: number
  voters: number
}

// Admin events carry no spotsLeft (unlike the public PlayEvent) — the
// board returns the stored row plus status/createdAt.
export interface AdminPlayEvent {
  id: string
  title: string
  date: string
  startTime: string
  endTime: string
  project: string
  cap: number
  priceCents: number
  bring: string
  confirmText: string
  spotsPer: number
  status: string
  createdAt: string
}

export interface PlayRsvp {
  id: string
  eventId: string
  name: string
  email: string
  phone: string
  spots: number
  confirmed: boolean
  attended: boolean
  createdAt: string
}

export interface SponsorOrder {
  id: string
  itemId: string
  plaqueType: string
  plaqueText: string
  passHolder: string
  email: string
  phone: string
  paid: boolean
  assigned: string
  createdAt: string
}

export interface ItemInterest {
  id: string
  itemId: string
  name: string
  email: string
  createdAt: string
}

export interface PaverOrder {
  id: string
  sizeId: string
  choice: string
  printName: string
  printDate: string
  contactName: string
  email: string
  phone: string
  paid: boolean
  productionStatus: string
  location: string
  createdAt: string
}

export interface PaverInterest {
  id: string
  name: string
  email: string
  interest: string
  createdAt: string
}

export interface AdminPlayState {
  events: Array<AdminPlayEvent>
  rsvps: Array<PlayRsvp>
  items: Array<PlayItem>
  sponsorOrders: Array<SponsorOrder>
  itemInterest: Array<ItemInterest>
  paverSizes: Array<PaverSize>
  paverOrders: Array<PaverOrder>
  paverInterest: Array<PaverInterest>
}

export interface VolunteerSignup {
  id: string
  name: string
  email: string
  phone: string
  note: string
  createdAt: string
}

export interface AdminVolunteerState {
  tasks: Array<VolunteerTask>
  slots: Array<VolunteerSlot>
  signupsBySlot: Record<string, Array<VolunteerSignup>>
}

export interface TotLeaderboardEntry {
  rank: number
  id: string
  name: string
  photo_url: string
  color: string
  color_family: string
  form: string
  available: boolean
  excluded: boolean
  inPool: boolean
  elo: number
  wins: number
  losses: number
  winPct: number
  matchups: number
  confidence: string
  cheapestVendor: string
  cheapestPrice: number | null
  vendorNote: string
  vendors: string
}

export interface TotVoter {
  id: string
  name: string
  phone: string
  votesCast: number
  optedOut: boolean
  joined: string
  lastActive: string
}

export interface TotTotals {
  votes: number
  voters: number
}

export interface TotPreviewPick {
  winner: string
  loser: string
  at: string
}

export interface TotPreviewLink {
  createdAt: string
  expiresAt: number
  usedAt: string | null
}

export interface AdminTotState {
  leaderboard: Array<TotLeaderboardEntry>
  voters: Array<TotVoter>
  totals: TotTotals
  votingPaused: boolean
  pool: number
  previewPicks: Array<TotPreviewPick>
  previewLinks: Array<TotPreviewLink>
}

export interface AdminVisitor {
  id: string
  name: string
  email: string
  phone: string
  createdAt: string
  lastSeenAt: string
}

export interface AdminState extends AdminStatus {
  setupDone: true
  authed: true
  overview: AdminOverview
  play: AdminPlayState
  volunteer: AdminVolunteerState
  thisorthat: AdminTotState
  visitors: Array<AdminVisitor>
}

/** Which screen the admin shell shows for a status probe result. */
export type AdminScreen = 'loading' | 'error' | 'setup' | 'login' | 'app'

export function adminScreenFor(status: AdminStatus | null, loadError: boolean): AdminScreen {
  if (loadError) return 'error'
  if (status === null) return 'loading'
  if (!status.setupDone) return 'setup'
  if (!status.authed) return 'login'
  return 'app'
}

export function plural(n: number, one: string, many?: string): string {
  return n === 1 ? one : (many ?? `${one}s`)
}

/* ---------------- money ---------------- */

export const PRODUCTION_STAGES = ['ordered', 'print_done', 'cast', 'cured', 'installed'] as const

export const PRODUCTION_LABEL: Record<string, string> = {
  ordered: 'Ordered',
  print_done: 'Print session done',
  cast: 'Cast',
  cured: 'Cured',
  installed: 'Installed',
}

/** cents → "12" / "12.50" for the admin price inputs. */
export function centsToDollars(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return ''
  return String(cents / 100)
}

/** "12.50" → 1250 (null when blank/invalid). */
export function dollarsToCents(value: string): number | null {
  if (value.trim() === '') return null
  const parsed = Number.parseFloat(value)
  return Number.isNaN(parsed) ? null : Math.round(parsed * 100)
}

/* ---------------- Oregon wall clock (DST-safe, carried over verbatim) ---------------- */

export const OREGON_TZ = 'America/Los_Angeles'

export function fmtDay(iso: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: OREGON_TZ,
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  }).format(new Date(iso))
}

export function fmtDayShort(iso: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: OREGON_TZ,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(new Date(iso))
}

export function fmtTime(iso: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: OREGON_TZ,
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso))
}

/** "Saturday, November 7 · 9:30 AM" */
export function fmtWhen(iso: string): string {
  return `${fmtDay(iso)} · ${fmtTime(iso)}`
}

export function fmtDateTime(iso: string): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: OREGON_TZ,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso))
}

/*
  A datetime-local value is Oregon wall-clock time. Convert it to a
  true UTC ISO string by measuring the zone's offset at that moment
  (carried over from the original admin client — DST-safe).
*/
export function localToISO(local: string): string {
  const naive = new Date(`${local}:00Z`).getTime()
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: OREGON_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(naive))
  const get = (t: string): string => parts.find((p) => p.type === t)?.value ?? '00'
  const asIfUTC = Date.UTC(
    Number(get('year')),
    Number(get('month')) - 1,
    Number(get('day')),
    Number(get('hour')),
    Number(get('minute')),
    Number(get('second')),
  )
  const offsetMs = asIfUTC - naive
  return new Date(naive - offsetMs).toISOString()
}

/** "2026-11-07" + "09:30" -> ISO instant, as Oregon local time. */
export function dateTimeToISO(date: string, time: string): string {
  return localToISO(`${date}T${time}`)
}

/** ISO instant -> "2026-11-07T09:30" in Oregon wall-clock (for datetime-local inputs). */
export function isoToDateTimeLocal(iso: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: OREGON_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(iso))
  const get = (t: string): string => parts.find((p) => p.type === t)?.value ?? '00'
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`
}

/* ---------------- volunteer sessions ---------------- */

export interface SessionView {
  slot: VolunteerSlot
  task: VolunteerTask
  signups: Array<VolunteerSignup>
  taken: number
  spotsLeft: number
  isFull: boolean
  isPast: boolean
  /** Starts within the next 7 days (and hasn't happened yet). */
  isThisWeek: boolean
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000

export function buildSessions(state: AdminVolunteerState, now = Date.now()): Array<SessionView> {
  const taskById = new Map(state.tasks.map((t) => [t.id, t]))
  const sessions: Array<SessionView> = []
  for (const slot of state.slots) {
    const task = taskById.get(slot.taskId)
    if (task === undefined) continue
    const signups = state.signupsBySlot[slot.id] ?? []
    const start = new Date(slot.startsAt).getTime()
    sessions.push({
      slot,
      task,
      signups,
      taken: signups.length,
      spotsLeft: Math.max(0, slot.capacity - signups.length),
      isFull: signups.length >= slot.capacity,
      isPast: start < now,
      isThisWeek: start >= now && start - now <= WEEK_MS,
    })
  }
  sessions.sort((a, b) => new Date(a.slot.startsAt).getTime() - new Date(b.slot.startsAt).getTime())
  return sessions
}

/* ---------------- form drafts → action bodies ---------------- */

export interface EventDraft {
  id?: string
  title: string
  date: string
  startTime: string
  endTime: string
  project: string
  cap: string
  price: string
  bring: string
  confirmText: string
  spotsPer: string
  status: string
}

export interface ItemDraft {
  id?: string
  name: string
  description: string
  price: string
  cap: string
  includesPass: boolean
  status: PlayItem['status']
  sort: string
}

export interface SizeDraft {
  id?: string
  name: string
  dimensions: string
  price: string
  fits: string
  sort: string
}

export interface TaskDraft {
  id?: string
  title: string
  description: string
  duration: string
  setting: string
  physical: string
  status: string
}

export interface SlotDraft {
  taskId: string
  startsAt: string
  capacity: string
}

function intOr(value: string, fallback: number): number {
  const parsed = Number.parseInt(value, 10)
  return Number.isNaN(parsed) ? fallback : parsed
}

function blankToNull(value: string): string | null {
  return value.trim() === '' ? null : value.trim()
}

/** Event form → the board's event object (dollars become cents). */
export function buildEventPayload(draft: EventDraft): Record<string, unknown> {
  return {
    ...(draft.id === undefined ? {} : { id: draft.id }),
    title: draft.title.trim(),
    date: draft.date.trim(),
    startTime: draft.startTime.trim(),
    endTime: draft.endTime.trim(),
    project: draft.project.trim(),
    cap: intOr(draft.cap, 12),
    priceCents: dollarsToCents(draft.price) ?? 0,
    bring: draft.bring.trim(),
    confirmText: draft.confirmText.trim(),
    spotsPer: intOr(draft.spotsPer, 1),
    status: draft.status.trim() === '' ? 'open' : draft.status.trim(),
  }
}

/** Item form → the board's item object (blank price/cap become null = unset). */
export function buildItemPayload(draft: ItemDraft): Record<string, unknown> {
  return {
    ...(draft.id === undefined ? {} : { id: draft.id }),
    name: draft.name.trim(),
    description: draft.description.trim(),
    priceCents: dollarsToCents(draft.price),
    cap: draft.cap.trim() === '' ? null : Math.max(1, intOr(draft.cap, 1)),
    includesPass: draft.includesPass,
    status: draft.status,
    sort: intOr(draft.sort, 99),
  }
}

/** Paver-size form → the board's size object. */
export function buildPaverSizePayload(draft: SizeDraft): Record<string, unknown> {
  return {
    ...(draft.id === undefined ? {} : { id: draft.id }),
    name: draft.name.trim(),
    dimensions: draft.dimensions.trim(),
    priceCents: dollarsToCents(draft.price) ?? 0,
    fits: draft.fits.trim(),
    sort: intOr(draft.sort, 99),
  }
}

/** Task form → the board's task object. */
export function buildTaskPayload(draft: TaskDraft): Record<string, unknown> {
  return {
    ...(draft.id === undefined ? {} : { id: draft.id }),
    title: draft.title.trim(),
    description: draft.description.trim(),
    duration: draft.duration.trim(),
    setting: draft.setting.trim(),
    physical: draft.physical.trim(),
    status: draft.status.trim() === '' ? 'open' : draft.status.trim(),
  }
}

/**
 * Slot form → the board's slot object. The datetime-local value is
 * Oregon wall-clock; null when the date/time is missing or invalid.
 */
export function buildSlotPayload(draft: SlotDraft): Record<string, unknown> | null {
  if (draft.taskId === '' || draft.startsAt === '') return null
  const startsAt = new Date(localToISO(draft.startsAt)).getTime()
  if (Number.isNaN(startsAt)) return null
  return {
    taskId: draft.taskId,
    startsAt: new Date(startsAt).toISOString(),
    capacity: Math.max(1, intOr(draft.capacity, 4)),
  }
}

/** Sponsor-order edit → the board's order patch (paid + assigned only). */
export function buildSponsorOrderPayload(order: {
  id: string
  paid: boolean
  assigned: string
}): Record<string, unknown> {
  return { id: order.id, paid: order.paid, assigned: order.assigned.trim() }
}

/** Paver-order edit → the board's order patch. */
export function buildPaverOrderPayload(order: {
  id: string
  paid: boolean
  productionStatus: string
  location: string
}): Record<string, unknown> {
  return {
    id: order.id,
    paid: order.paid,
    productionStatus: order.productionStatus,
    location: order.location.trim(),
  }
}

/** Gathering date + free-text time → one readable line. */
export function eventWhenLabel(event: AdminPlayEvent): string {
  const when = [event.date, event.startTime, event.endTime].filter((part) => part !== '').join(' · ')
  return when === '' ? 'Date to be set' : when
}

/** Item status → operator label (unknown values pass through raw). */
export function itemStatusLabel(status: string): string {
  if (status === 'active') return 'Open'
  if (status === 'coming_soon') return 'Coming soon'
  if (status === 'hidden') return 'Hidden'
  return status
}

/** RSVP name + spots → "Jamie (2 spots)". */
export function rsvpLabel(rsvp: PlayRsvp): string {
  return rsvp.spots > 1 ? `${rsvp.name} (${rsvp.spots} ${plural(rsvp.spots, 'spot')})` : rsvp.name
}

/** Interest word → "hand print" stays readable; unknown passes through. */
export function paverInterestLabel(interest: string): string {
  return blankToNull(interest) ?? '—'
}
