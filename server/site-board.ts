/*
  SiteBoard — the single database for hues.flowers.

  One Durable Object class in the SPA worker itself (worker
  `huesflowers-spa`) with SQLite storage, holding every table the site
  needs: admin credentials; visitors + visitor sessions; sponsorship
  items + sponsorships; item interests; paver sizes + paver interests +
  paver orders; gatherings + RSVPs; volunteer tasks + signups; and the
  This-or-That cultivars, voters, pairs + votes.

  It replaces four separate backend workers (accounts, play,
  volunteers, this-or-that), each with its own store and admin
  password. There is one admin account for the whole dashboard now:
  first-run setup takes the one-time code from the worker secret
  ADMIN_SETUP_CODE, the admin sets ONE password, and one session
  covers every /api/admin/* route.

  Fresh start, no migration (Dustin 2026-12-07): the live inventory
  was seed content only, so the board re-seeds from the repo's data
  on first run and carries no legacy migrations.

  Structure: SiteBoardStore holds all domain logic against the small
  SiteSql interface (satisfied by Durable Object SQLite in
  production, node:sqlite in tests); SiteBoard is the thin Durable
  Object shell wrangler instantiates. Internal paths are namespaced
  per domain (/account/*, /play/*, /volunteer/*, /thisorthat/*,
  /admin/*); server/api.ts maps the public /api routes onto them.
*/

import {
  ADMIN_SESSION_TTL_MS,
  EMAIL_RE,
  PREVIEW_LINK_TTL_MS,
  PREVIEW_PHONE,
  VISITOR_SESSION_TTL_MS,
  createAdminToken,
  createVoterToken,
  hashPassword,
  newId,
  randomHex,
  normalizeEmail,
  normalizeUSPhone,
  sha256Hex,
  str,
  verifyAdminToken,
  verifyVoterToken,
} from './site-crypto'
import {
  ADMIN_URL,
  GATHER_IMG,
  GIVE_IMG,
  REPLY_TO,
  TRIO_ALT_GATHER,
  TRIO_ALT_GIVE,
  TRIO_ALT_VOLUNTEER,
  VOLUNTEER_IMG,
  confirmationHtml,
  confirmationText,
  formatCents,
  formatSlotTime,
  sendResendMail,
  type ConfirmationParts,
  type MailArgs,
} from './site-mail'
import { SEED_CULTIVARS } from './seed-cultivars'
import { SEED_ITEMS, SEED_SLOTS, SEED_TASKS } from './site-seed'

/** The slice of Durable Object SQLite the store touches. */
export interface SiteSql {
  exec<T = Record<string, unknown>>(query: string, ...params: Array<string | number | null>): Iterable<T>
}

/** Structural Durable Object types (no dependency on worker types). */
export interface SiteDurableObjectState {
  storage: { sql: SiteSql }
  waitUntil(promise: Promise<unknown>): void
}

export interface SiteBoardEnv {
  ADMIN_SETUP_CODE?: string
  RESEND_API_KEY?: string
  NOTIFY_TO?: string
}

export interface BoardOptions {
  /** The ADMIN_SETUP_CODE secret value (never hardcoded). */
  setupCode: string
  resendApiKey?: string
  notifyTo?: string
  /** Used for Resend sends + the pair-photo proxy; default global fetch. */
  fetcher?: typeof fetch
  /** Durable Object waitUntil; tests may collect instead. */
  waitUntil?: (promise: Promise<unknown>) => void
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

interface VisitorRow {
  id: string
  name: string
  email: string
  phone: string
  created_at: string
  last_seen_at: string
}

function publicVisitor(v: VisitorRow) {
  return { id: v.id, name: v.name, email: v.email, phone: v.phone }
}

function adminVisitor(v: VisitorRow) {
  return {
    id: v.id,
    name: v.name,
    email: v.email,
    phone: v.phone,
    createdAt: v.created_at,
    lastSeenAt: v.last_seen_at,
  }
}

interface CultivarRow {
  id: string
  name: string
  type: string
  form: string
  color: string
  color_family: string
  photo_url: string
  available: number
  excluded: number
  cheapest_vendor: string
  cheapest_price: number | null
  vendor_note: string
  vendors: string
  bloom_size: string | null
  elo: number
  wins: number
  losses: number
  matchups: number
}

type SqlRow = Record<string, unknown>

function rows(sql: SiteSql, query: string, ...params: Array<string | number | null>): SqlRow[] {
  return [...sql.exec<SqlRow>(query, ...params)]
}

function count(sql: SiteSql, query: string, ...params: Array<string | number | null>): number {
  const found = rows(sql, query, ...params)[0]
  return typeof found?.n === 'number' ? found.n : 0
}

export class SiteBoardStore {
  private sql: SiteSql
  private setupCode: string
  private resendApiKey: string | undefined
  private notifyTo: string | undefined
  private fetcher: typeof fetch
  private waitUntil: (promise: Promise<unknown>) => void
  private seeded = false

  constructor(sql: SiteSql, opts: BoardOptions) {
    this.sql = sql
    this.setupCode = opts.setupCode
    this.resendApiKey = opts.resendApiKey
    this.notifyTo = opts.notifyTo
    this.fetcher = opts.fetcher ?? fetch
    this.waitUntil = opts.waitUntil ?? (() => undefined)
    const s = this.sql
    s.exec('CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT)')
    // Visitor accounts (passwordless: name + email + mobile).
    s.exec(`CREATE TABLE IF NOT EXISTS visitors (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL, last_seen_at TEXT NOT NULL)`)
    s.exec(`CREATE TABLE IF NOT EXISTS visitor_sessions (
      token_hash TEXT PRIMARY KEY, visitor_id TEXT NOT NULL, created_at TEXT NOT NULL,
      expires_at INTEGER NOT NULL, revoked_at TEXT)`)
    // Play: gatherings + RSVPs, sponsorships, pavers.
    s.exec(`CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY, title TEXT, date TEXT, start_time TEXT,
      end_time TEXT, project TEXT, cap INTEGER, price_cents INTEGER,
      bring TEXT, confirm_text TEXT, spots_per INTEGER, status TEXT,
      created_at TEXT)`)
    s.exec(`CREATE TABLE IF NOT EXISTS rsvps (
      id TEXT PRIMARY KEY, event_id TEXT, name TEXT, email TEXT,
      phone TEXT, spots INTEGER, confirmed INTEGER, attended INTEGER,
      created_at TEXT)`)
    s.exec(`CREATE TABLE IF NOT EXISTS items (
      id TEXT PRIMARY KEY, name TEXT, description TEXT,
      price_cents INTEGER, cap INTEGER, includes_pass INTEGER,
      status TEXT, sort INTEGER, created_at TEXT)`)
    s.exec(`CREATE TABLE IF NOT EXISTS sponsor_orders (
      id TEXT PRIMARY KEY, item_id TEXT, plaque_type TEXT,
      plaque_text TEXT, pass_holder TEXT, email TEXT, phone TEXT,
      paid INTEGER, assigned TEXT, created_at TEXT)`)
    s.exec(`CREATE TABLE IF NOT EXISTS item_interest (
      id TEXT PRIMARY KEY, item_id TEXT, name TEXT, email TEXT,
      created_at TEXT)`)
    s.exec(`CREATE TABLE IF NOT EXISTS paver_sizes (
      id TEXT PRIMARY KEY, name TEXT, dimensions TEXT,
      price_cents INTEGER, fits TEXT, sort INTEGER, created_at TEXT)`)
    s.exec(`CREATE TABLE IF NOT EXISTS paver_orders (
      id TEXT PRIMARY KEY, size_id TEXT, choice TEXT, print_name TEXT,
      print_date TEXT, contact_name TEXT, email TEXT, phone TEXT,
      paid INTEGER, production_status TEXT, location TEXT,
      created_at TEXT)`)
    s.exec(`CREATE TABLE IF NOT EXISTS paver_interest (
      id TEXT PRIMARY KEY, name TEXT, email TEXT, interest TEXT,
      created_at TEXT)`)
    // Volunteer board.
    s.exec(`CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY, title TEXT, description TEXT, duration TEXT,
      setting TEXT, physical TEXT, status TEXT, created_at TEXT)`)
    s.exec(`CREATE TABLE IF NOT EXISTS slots (
      id TEXT PRIMARY KEY, task_id TEXT, starts_at TEXT, capacity INTEGER)`)
    s.exec(`CREATE TABLE IF NOT EXISTS signups (
      id TEXT PRIMARY KEY, slot_id TEXT, name TEXT, email TEXT,
      phone TEXT, note TEXT, created_at TEXT)`)
    // This-or-That: cultivars, voters, pairs, votes. Fresh schema —
    // preview columns and bloom sizes included from the start (the
    // retired worker grew them via ALTER TABLE; there is no old data
    // to migrate). The retired texted-code tables (codes, sms_log)
    // are gone with texting itself.
    s.exec(`CREATE TABLE IF NOT EXISTS cultivars (
      id TEXT PRIMARY KEY, name TEXT, type TEXT, form TEXT, color TEXT,
      color_family TEXT, photo_url TEXT, available INTEGER, excluded INTEGER,
      cheapest_vendor TEXT, cheapest_price REAL, vendor_note TEXT, vendors TEXT,
      bloom_size TEXT, elo REAL DEFAULT 1500, wins INTEGER DEFAULT 0,
      losses INTEGER DEFAULT 0, matchups INTEGER DEFAULT 0)`)
    s.exec(`CREATE TABLE IF NOT EXISTS voters (
      id TEXT PRIMARY KEY, name TEXT, phone TEXT UNIQUE, votes_cast INTEGER DEFAULT 0,
      opted_out INTEGER DEFAULT 0, is_preview INTEGER DEFAULT 0,
      created_at TEXT, last_active TEXT)`)
    s.exec(`CREATE TABLE IF NOT EXISTS pairs (
      token TEXT PRIMARY KEY, voter_id TEXT, a_id TEXT, b_id TEXT,
      c_id TEXT, d_id TEXT, created_at TEXT, used INTEGER DEFAULT 0)`)
    s.exec(`CREATE TABLE IF NOT EXISTS votes (
      id TEXT PRIMARY KEY, voter_id TEXT, winner_id TEXT, loser_id TEXT,
      preview INTEGER DEFAULT 0, created_at TEXT)`)
    s.exec(`CREATE TABLE IF NOT EXISTS preview_links (
      token_hash TEXT PRIMARY KEY, created_at TEXT, expires_at INTEGER, used_at TEXT)`)
    s.exec(`CREATE TABLE IF NOT EXISTS entry_events (
      id TEXT PRIMARY KEY, phone TEXT, ip TEXT, created_at TEXT)`)
  }

  /* ---------------- seed (first run only) ---------------- */

  private seedIfEmpty(): void {
    if (this.seeded) return
    this.seeded = true
    if (count(this.sql, 'SELECT COUNT(*) AS n FROM items') === 0) {
      for (const it of SEED_ITEMS) {
        this.sql.exec(
          'INSERT INTO items VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          it.id, it.name, it.description, it.price_cents, it.cap,
          it.includes_pass, it.status, it.sort, it.created_at,
        )
      }
    }
    if (count(this.sql, 'SELECT COUNT(*) AS n FROM tasks') === 0) {
      for (const t of SEED_TASKS) {
        this.sql.exec(
          'INSERT INTO tasks VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          t.id, t.title, t.description, t.duration, t.setting, t.physical,
          'open', t.created_at,
        )
      }
      for (const sl of SEED_SLOTS) {
        this.sql.exec(
          'INSERT INTO slots VALUES (?, ?, ?, ?)',
          sl.id, sl.task_id, sl.starts_at, sl.capacity,
        )
      }
    }
    if (count(this.sql, 'SELECT COUNT(*) AS n FROM cultivars') === 0) {
      for (const c of SEED_CULTIVARS) {
        this.sql.exec(
          'INSERT INTO cultivars (id, name, type, form, color, color_family, photo_url, available, excluded, cheapest_vendor, cheapest_price, vendor_note, vendors, bloom_size, elo, wins, losses, matchups) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, 1500, 0, 0, 0)',
          c.id, c.name, c.type, c.form, c.color, c.color_family, c.photo_url,
          c.available, c.cheapest_vendor, c.cheapest_price, c.vendor_note, c.vendors, c.bloom_size,
        )
      }
    }
  }

  /* ---------------- meta + mail ---------------- */

  private meta(key: string): string | null {
    const found = rows(this.sql, 'SELECT value FROM meta WHERE key = ?', key)[0]
    return typeof found?.value === 'string' ? found.value : null
  }

  private setMeta(key: string, value: string): void {
    this.sql.exec(
      'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      key, value,
    )
  }

  private sendMail(args: MailArgs): void {
    this.waitUntil(sendResendMail(this.resendApiKey, args, this.fetcher))
  }

  /** Plain notification to the park (scannable, no artwork). */
  private notify(subject: string, lines: string[]): void {
    const to = this.notifyTo
    if (!to) {
      console.log(`mail skipped (no recipient): ${subject}`)
      return
    }
    this.sendMail({ to, subject, text: lines.join('\n') })
  }

  /** Designed confirmation to the visitor who submitted the form. */
  private confirm(to: string, subject: string, parts: ConfirmationParts): void {
    this.sendMail({
      to,
      subject,
      text: confirmationText(parts),
      html: confirmationHtml(parts),
      replyTo: REPLY_TO,
    })
  }

  /* ---------------- admin auth (one account, whole dashboard) ---------------- */

  private setupDone(): boolean {
    return this.meta('setup_done') === '1'
  }

  private async setupCodeMatches(code: string): Promise<boolean> {
    if (code === '' || this.setupCode === '') return false
    return (await sha256Hex(code)) === (await sha256Hex(this.setupCode))
  }

  private async adminAuthed(request: Request): Promise<boolean> {
    return verifyAdminToken(this.meta('session_secret'), request.headers.get('X-Session'))
  }

  private voterSecret(): string {
    let s = this.meta('voter_secret')
    if (!s) {
      s = randomHex(32)
      this.setMeta('voter_secret', s)
    }
    return s
  }

  /* ---------------- visitor accounts ---------------- */

  private visitorByEmail(email: string): VisitorRow | null {
    const found = rows(this.sql, 'SELECT * FROM visitors WHERE email = ?', email)[0]
    return found ? (found as unknown as VisitorRow) : null
  }

  private visitorByPhone(phone: string): VisitorRow | null {
    const found = rows(this.sql, 'SELECT * FROM visitors WHERE phone = ?', phone)[0]
    return found ? (found as unknown as VisitorRow) : null
  }

  private async issueVisitorSession(visitorId: string): Promise<string> {
    const token = randomHex(32)
    const hash = await sha256Hex(token)
    const now = new Date()
    this.sql.exec(
      'INSERT INTO visitor_sessions (token_hash, visitor_id, created_at, expires_at, revoked_at) VALUES (?, ?, ?, ?, NULL)',
      hash, visitorId, now.toISOString(), now.getTime() + VISITOR_SESSION_TTL_MS,
    )
    this.sql.exec(
      'UPDATE visitors SET last_seen_at = ? WHERE id = ?',
      now.toISOString(), visitorId,
    )
    return token
  }

  private async sessionVisitor(request: Request): Promise<VisitorRow | null> {
    const token = request.headers.get('X-Account-Session')
    if (!token) return null
    const hash = await sha256Hex(token)
    const found = rows(
      this.sql,
      'SELECT visitor_id, expires_at, revoked_at FROM visitor_sessions WHERE token_hash = ?',
      hash,
    )[0]
    if (!found) return null
    if (found.revoked_at !== null || Date.now() > Number(found.expires_at)) return null
    const vrows = rows(this.sql, 'SELECT * FROM visitors WHERE id = ?', String(found.visitor_id))
    return vrows.length ? (vrows[0] as unknown as VisitorRow) : null
  }

  /* ---------------- play: public + admin state ---------------- */

  private static itemRow(r: SqlRow) {
    return {
      id: r.id, name: r.name, description: r.description,
      priceCents: r.price_cents, cap: r.cap,
      includesPass: r.includes_pass === 1, status: r.status,
      sort: r.sort, createdAt: r.created_at,
    }
  }

  private playPublicState() {
    const events = rows(this.sql, "SELECT * FROM events WHERE status = 'open' ORDER BY date, start_time").map((e) => {
      const taken = count(this.sql, 'SELECT COALESCE(SUM(spots), 0) AS n FROM rsvps WHERE event_id = ?', String(e.id))
      const cap = Number(e.cap)
      return {
        id: e.id, title: e.title, date: e.date,
        startTime: e.start_time, endTime: e.end_time,
        project: e.project, cap, priceCents: e.price_cents,
        bring: e.bring, confirmText: e.confirm_text,
        spotsPer: e.spots_per, spotsLeft: Math.max(0, cap - taken),
      }
    })
    const items = rows(this.sql, "SELECT * FROM items WHERE status IN ('active', 'coming_soon') ORDER BY sort, created_at").map((r) => {
      const it = SiteBoardStore.itemRow(r)
      const taken = count(this.sql, 'SELECT COUNT(*) AS n FROM sponsor_orders WHERE item_id = ?', String(it.id))
      return {
        ...it,
        taken,
        spotsLeft: it.cap === null ? null : Math.max(0, Number(it.cap) - taken),
      }
    })
    const paverSizes = rows(this.sql, 'SELECT * FROM paver_sizes ORDER BY sort, created_at').map((s) => ({
      id: s.id, name: s.name, dimensions: s.dimensions,
      priceCents: s.price_cents, fits: s.fits, sort: s.sort,
    }))
    return { events, items, paverSizes }
  }

  private playAdminState() {
    const events = rows(this.sql, 'SELECT * FROM events ORDER BY date DESC, created_at DESC').map((e) => ({
      id: e.id, title: e.title, date: e.date, startTime: e.start_time,
      endTime: e.end_time, project: e.project, cap: e.cap,
      priceCents: e.price_cents, bring: e.bring,
      confirmText: e.confirm_text, spotsPer: e.spots_per,
      status: e.status, createdAt: e.created_at,
    }))
    const rsvps = rows(this.sql, 'SELECT * FROM rsvps ORDER BY created_at').map((v) => ({
      id: v.id, eventId: v.event_id, name: v.name, email: v.email,
      phone: v.phone, spots: v.spots, confirmed: v.confirmed === 1,
      attended: v.attended === 1, createdAt: v.created_at,
    }))
    const items = rows(this.sql, 'SELECT * FROM items ORDER BY sort, created_at').map((r) =>
      SiteBoardStore.itemRow(r),
    )
    const sponsorOrders = rows(this.sql, 'SELECT * FROM sponsor_orders ORDER BY created_at DESC').map((o) => ({
      id: o.id, itemId: o.item_id, plaqueType: o.plaque_type,
      plaqueText: o.plaque_text, passHolder: o.pass_holder,
      email: o.email, phone: o.phone, paid: o.paid === 1,
      assigned: o.assigned, createdAt: o.created_at,
    }))
    const itemInterest = rows(this.sql, 'SELECT * FROM item_interest ORDER BY created_at DESC').map((o) => ({
      id: o.id, itemId: o.item_id, name: o.name, email: o.email, createdAt: o.created_at,
    }))
    const paverSizes = rows(this.sql, 'SELECT * FROM paver_sizes ORDER BY sort, created_at').map((s) => ({
      id: s.id, name: s.name, dimensions: s.dimensions,
      priceCents: s.price_cents, fits: s.fits, sort: s.sort,
    }))
    const paverOrders = rows(this.sql, 'SELECT * FROM paver_orders ORDER BY created_at DESC').map((o) => ({
      id: o.id, sizeId: o.size_id, choice: o.choice,
      printName: o.print_name, printDate: o.print_date,
      contactName: o.contact_name, email: o.email, phone: o.phone,
      paid: o.paid === 1, productionStatus: o.production_status,
      location: o.location, createdAt: o.created_at,
    }))
    const paverInterest = rows(this.sql, 'SELECT * FROM paver_interest ORDER BY created_at DESC').map((o) => ({
      id: o.id, name: o.name, email: o.email, interest: o.interest, createdAt: o.created_at,
    }))
    return {
      events, rsvps, items, sponsorOrders, itemInterest, paverSizes, paverOrders, paverInterest,
    }
  }

  /* ---------------- volunteer: public + admin state ---------------- */

  private volunteerPublicState() {
    const tasks = rows(this.sql, "SELECT * FROM tasks WHERE status = 'open' ORDER BY created_at").map((t) => ({
      id: t.id, title: t.title, description: t.description,
      duration: t.duration, setting: t.setting, physical: t.physical,
      status: t.status, createdAt: t.created_at,
    }))
    const slots = rows(this.sql, 'SELECT * FROM slots ORDER BY starts_at').map((s) => ({
      id: s.id, taskId: s.task_id, startsAt: s.starts_at, capacity: s.capacity,
    }))
    const counts: Record<string, number> = {}
    for (const row of this.sql.exec<{ slot_id: string; n: number }>(
      'SELECT slot_id, COUNT(*) AS n FROM signups GROUP BY slot_id',
    )) {
      counts[row.slot_id] = row.n
    }
    return { tasks, slots, counts }
  }

  private volunteerAdminState() {
    const tasks = rows(this.sql, 'SELECT * FROM tasks ORDER BY created_at').map((t) => ({
      id: t.id, title: t.title, description: t.description,
      duration: t.duration, setting: t.setting, physical: t.physical,
      status: t.status, createdAt: t.created_at,
    }))
    const slots = rows(this.sql, 'SELECT * FROM slots ORDER BY starts_at').map((s) => ({
      id: s.id, taskId: s.task_id, startsAt: s.starts_at, capacity: s.capacity,
    }))
    const signupsBySlot: Record<string, Array<unknown>> = {}
    for (const row of rows(this.sql, 'SELECT * FROM signups ORDER BY created_at')) {
      const key = String(row.slot_id)
      signupsBySlot[key] = signupsBySlot[key] ?? []
      signupsBySlot[key].push({
        id: row.id, name: row.name, email: row.email, phone: row.phone,
        note: row.note, createdAt: row.created_at,
      })
    }
    return { tasks, slots, signupsBySlot }
  }

  /* ---------------- this-or-that ---------------- */

  private async voterSession(request: Request): Promise<{ id: string; preview: boolean } | null> {
    const session = await verifyVoterToken(
      this.meta('voter_secret'),
      request.headers.get('X-Voter-Session'),
    )
    if (!session) return null
    if (count(this.sql, 'SELECT COUNT(*) AS n FROM voters WHERE id = ?', session.id) === 0) return null
    return session
  }

  private previewVoterId(): string | null {
    const found = rows(this.sql, 'SELECT id FROM voters WHERE is_preview = 1 LIMIT 1')[0]
    return found ? String(found.id) : null
  }

  private async mintPreviewLink(): Promise<{ token: string; url: string; expiresAt: number }> {
    const token = randomHex(24)
    const expiresAt = Date.now() + PREVIEW_LINK_TTL_MS
    this.sql.exec(
      'INSERT INTO preview_links (token_hash, created_at, expires_at, used_at) VALUES (?, ?, ?, NULL)',
      await sha256Hex(token), new Date().toISOString(), expiresAt,
    )
    return {
      token,
      url: `https://hues.flowers/this-or-that/preview/${token}`,
      expiresAt,
    }
  }

  private clearPreviewData(): void {
    this.sql.exec('DELETE FROM votes WHERE preview = 1')
    const pid = this.previewVoterId()
    if (pid) {
      this.sql.exec('DELETE FROM votes WHERE voter_id = ?', pid)
      this.sql.exec('DELETE FROM pairs WHERE voter_id = ?', pid)
      this.sql.exec('DELETE FROM voters WHERE id = ?', pid)
    }
    this.sql.exec('DELETE FROM preview_links')
  }

  private cultivarPool(): CultivarRow[] {
    return [...this.sql.exec<CultivarRow>(
      "SELECT * FROM cultivars WHERE type = 'dahlia' AND available = 1 AND excluded = 0 AND photo_url IS NOT NULL AND photo_url != ''",
    )]
  }

  // A round is TWO blooms, head to head; the voter picks one. The row
  // still lives in the pairs table, with c_id/d_id null — historical
  // four-member rows stay readable and still count toward the
  // seen-pairings exclusions below.
  private makeRound(voterId: string): { token: string; cultivars: Array<unknown>; picks: number } | { error: string; status: number } {
    if (this.meta('voting_paused') === '1') {
      return { error: 'Voting is paused just now — please come back soon.', status: 403 }
    }
    const pool = this.cultivarPool()
    if (pool.length < 2) return { error: 'No blooms to compare just now.', status: 503 }

    type RoundRow = { a_id: string; b_id: string; c_id: string | null; d_id: string | null }
    const memberIds = (r: RoundRow): Array<string> =>
      [r.a_id, r.b_id, r.c_id, r.d_id].filter((x): x is string => !!x)

    // Every unordered pairing this voter has already seen, across all
    // slots of past rounds (legacy two-bloom rows included).
    const seen = new Set<string>()
    for (const row of this.sql.exec<RoundRow>('SELECT a_id, b_id, c_id, d_id FROM pairs WHERE voter_id = ?', voterId)) {
      const ids = memberIds(row)
      for (let i = 0; i < ids.length; i++) {
        for (let j = i + 1; j < ids.length; j++) seen.add([ids[i], ids[j]].sort().join('|'))
      }
    }
    const lastRows = rows(this.sql, 'SELECT a_id, b_id, c_id, d_id FROM pairs WHERE voter_id = ? ORDER BY created_at DESC LIMIT 1', voterId)
    const lastIds = new Set<string>(lastRows.length ? memberIds(lastRows[0] as unknown as RoundRow) : [])

    const picks = (() => {
      const vr = rows(this.sql, 'SELECT votes_cast FROM voters WHERE id = ?', voterId)[0]
      return typeof vr?.votes_cast === 'number' ? vr.votes_cast : 0
    })()

    // Weighted pick: fewer matchups = more likely.
    const weightedPick = (list: CultivarRow[]): CultivarRow => {
      let total = 0
      const weights = list.map((c) => {
        const w = 1 / (c.matchups + 1)
        total += w
        return w
      })
      let r = Math.random() * total
      for (let i = 0; i < list.length; i++) {
        r -= weights[i] ?? 0
        if (r <= 0) return list[i] as CultivarRow
      }
      return list[list.length - 1] as CultivarRow
    }

    const chosen: CultivarRow[] = []
    // First bloom: weighted across the pool, steering away from the
    // previous round's members when the pool allows it.
    const freshPool = pool.filter((c) => !lastIds.has(c.id))
    chosen.push(weightedPick(freshPool.length >= 2 ? freshPool : pool))
    // Second bloom: among pairings this voter hasn't seen against
    // the bloom already chosen, closest Elo to it first, then
    // fewest matchups; sample the top slice.
    while (chosen.length < 2) {
      const chosenIds = new Set(chosen.map((c) => c.id))
      const meanElo = chosen.reduce((sum, c) => sum + c.elo, 0) / chosen.length
      let candidates = pool.filter(
        (c) => !chosenIds.has(c.id) && chosen.every((ch) => !seen.has([ch.id, c.id].sort().join('|'))),
      )
      if (!candidates.length) candidates = pool.filter((c) => !chosenIds.has(c.id))
      candidates.sort((x, y) => Math.abs(x.elo - meanElo) - Math.abs(y.elo - meanElo) || x.matchups - y.matchups)
      const slice = candidates.slice(0, Math.min(12, candidates.length))
      chosen.push(weightedPick(slice.length ? slice : candidates))
    }

    const token = randomHex(16)
    const first = chosen[0] as CultivarRow
    const second = chosen[1] as CultivarRow
    this.sql.exec(
      'INSERT INTO pairs (token, voter_id, a_id, b_id, c_id, d_id, created_at, used) VALUES (?, ?, ?, ?, ?, ?, ?, 0)',
      token, voterId, first.id, second.id, null, null, new Date().toISOString(),
    )
    // BLIND voting shape — photo by slot ONLY ("Remove the bloom
    // size. Just the photos."). No id (ids are name slugs), no name,
    // no color, no bloom size, and no photo URL: photos serve through
    // the opaque /pair-photo/:token/:slot proxy instead.
    return { token, cultivars: [{ slot: 'a' }, { slot: 'b' }], picks }
  }

  // Full-board recompute, used by /reset-me: wipe every cultivar
  // back to a fresh 1500 / 0 / 0 / 0, then replay ALL remaining
  // non-preview votes in the canonical order (created_at ASC,
  // rowid ASC), applying each vote row as one matchup with the EXACT
  // algorithm the /vote path applies incrementally.
  private recomputeBoard(): void {
    this.sql.exec('UPDATE cultivars SET elo = 1500, wins = 0, losses = 0, matchups = 0')
    const voted = [...this.sql.exec<{ winner_id: string; loser_id: string }>(
      'SELECT winner_id, loser_id FROM votes WHERE COALESCE(preview, 0) = 0 ORDER BY created_at ASC, rowid ASC',
    )]
    const state = new Map<string, { elo: number; wins: number; losses: number; matchups: number }>()
    const get = (id: string) => {
      let s = state.get(id)
      if (!s) {
        s = { elo: 1500, wins: 0, losses: 0, matchups: 0 }
        state.set(id, s)
      }
      return s
    }
    for (const v of voted) {
      const w = get(v.winner_id)
      const l = get(v.loser_id)
      const ew = 1 / (1 + Math.pow(10, (l.elo - w.elo) / 400))
      const el = 1 / (1 + Math.pow(10, (w.elo - l.elo) / 400))
      const kw = w.matchups >= 30 ? 16 : 32
      const kl = l.matchups >= 30 ? 16 : 32
      w.elo = Math.round((w.elo + kw * (1 - ew)) * 10) / 10
      l.elo = Math.round((l.elo + kl * (0 - el)) * 10) / 10
      w.wins += 1
      w.matchups += 1
      l.losses += 1
      l.matchups += 1
    }
    for (const [id, s] of state) {
      this.sql.exec(
        'UPDATE cultivars SET elo = ?, wins = ?, losses = ?, matchups = ? WHERE id = ?',
        s.elo, s.wins, s.losses, s.matchups, id,
      )
    }
  }

  private thisorthatAdminState() {
    const cultivars = [...this.sql.exec<CultivarRow>('SELECT * FROM cultivars ORDER BY elo DESC, name ASC')]
    const leaderboard = cultivars.map((c, i) => ({
      rank: i + 1, id: c.id, name: c.name, photo_url: c.photo_url, color: c.color,
      color_family: c.color_family, form: c.form,
      available: c.available === 1, excluded: c.excluded === 1,
      inPool: c.available === 1 && c.excluded === 0 && Boolean(c.photo_url),
      elo: c.elo, wins: c.wins, losses: c.losses,
      winPct: c.matchups ? Math.round((c.wins / c.matchups) * 1000) / 10 : 0,
      matchups: c.matchups,
      confidence: c.matchups >= 30 ? 'High' : c.matchups >= 10 ? 'Med' : 'Low',
      cheapestVendor: c.cheapest_vendor, cheapestPrice: c.cheapest_price,
      vendorNote: c.vendor_note, vendors: c.vendors,
    }))
    const voters = rows(this.sql, 'SELECT * FROM voters WHERE COALESCE(is_preview, 0) = 0 ORDER BY created_at DESC').map((v) => ({
      id: v.id, name: v.name, phone: v.phone, votesCast: v.votes_cast,
      optedOut: v.opted_out === 1, joined: v.created_at, lastActive: v.last_active,
    }))
    // A pick writes one vote row per beaten rival, all sharing the
    // pick's timestamp — totals count decided rounds so the number
    // matches voter pick counts.
    const totals = rows(
      this.sql,
      "SELECT (SELECT COUNT(DISTINCT voter_id || '|' || created_at) FROM votes WHERE COALESCE(preview, 0) = 0) AS votes, (SELECT COUNT(*) FROM voters WHERE COALESCE(is_preview, 0) = 0) AS voters",
    )[0] as unknown as { votes: number; voters: number }
    const previewPicks = rows(
      this.sql,
      `SELECT v.created_at AS at, w.name AS winner, l.name AS loser
       FROM votes v
       JOIN cultivars w ON w.id = v.winner_id
       JOIN cultivars l ON l.id = v.loser_id
       WHERE v.preview = 1 ORDER BY v.created_at DESC LIMIT 20`,
    ).map((p) => ({ winner: p.winner, loser: p.loser, at: p.at }))
    const previewLinks = rows(
      this.sql,
      'SELECT created_at, expires_at, used_at FROM preview_links ORDER BY created_at DESC LIMIT 10',
    ).map((p) => ({ createdAt: p.created_at, expiresAt: p.expires_at, usedAt: p.used_at }))
    return {
      leaderboard, voters, totals,
      votingPaused: this.meta('voting_paused') === '1',
      pool: this.cultivarPool().length, previewPicks, previewLinks,
    }
  }

  /* ---------------- unified admin state ---------------- */

  private adminState() {
    const s = this.sql
    const overview = {
      visitors: count(s, 'SELECT COUNT(*) AS n FROM visitors'),
      sponsorOrders: count(s, 'SELECT COUNT(*) AS n FROM sponsor_orders'),
      itemInterests: count(s, 'SELECT COUNT(*) AS n FROM item_interest'),
      paverOrders: count(s, 'SELECT COUNT(*) AS n FROM paver_orders'),
      paverInterests: count(s, 'SELECT COUNT(*) AS n FROM paver_interest'),
      events: count(s, 'SELECT COUNT(*) AS n FROM events'),
      rsvps: count(s, 'SELECT COUNT(*) AS n FROM rsvps'),
      volunteerTasks: count(s, 'SELECT COUNT(*) AS n FROM tasks'),
      volunteerSignups: count(s, 'SELECT COUNT(*) AS n FROM signups'),
      votes: count(s, 'SELECT COUNT(*) AS n FROM votes WHERE COALESCE(preview, 0) = 0'),
      voters: count(s, 'SELECT COUNT(*) AS n FROM voters WHERE COALESCE(is_preview, 0) = 0'),
    }
    const visitors = rows(s, 'SELECT * FROM visitors ORDER BY created_at DESC').map((v) =>
      adminVisitor(v as unknown as VisitorRow),
    )
    return {
      setupDone: true,
      authed: true,
      overview,
      play: this.playAdminState(),
      volunteer: this.volunteerAdminState(),
      thisorthat: this.thisorthatAdminState(),
      visitors,
    }
  }

  /** Pre-setup maintenance: wipe all activity, re-seed the catalogs. */
  private purgeAllActivity(): void {
    const s = this.sql
    s.exec('DELETE FROM rsvps')
    s.exec('DELETE FROM events')
    s.exec('DELETE FROM sponsor_orders')
    s.exec('DELETE FROM item_interest')
    s.exec('DELETE FROM paver_orders')
    s.exec('DELETE FROM paver_interest')
    s.exec('DELETE FROM paver_sizes')
    s.exec('DELETE FROM items')
    s.exec('DELETE FROM signups')
    s.exec('DELETE FROM slots')
    s.exec('DELETE FROM tasks')
    s.exec('DELETE FROM votes')
    s.exec('DELETE FROM pairs')
    s.exec('DELETE FROM voters')
    s.exec('DELETE FROM preview_links')
    s.exec('DELETE FROM entry_events')
    s.exec('DELETE FROM visitor_sessions')
    s.exec('DELETE FROM visitors')
    s.exec('UPDATE cultivars SET elo = 1500, wins = 0, losses = 0, matchups = 0, excluded = 0')
    s.exec("DELETE FROM meta WHERE key = 'voting_paused'")
    this.seeded = false
    this.seedIfEmpty()
  }

  private clearAdminCredentials(): void {
    this.sql.exec("DELETE FROM meta WHERE key IN ('password_hash', 'password_salt', 'session_secret', 'setup_done')")
  }

  /* ---------------- router ---------------- */

  async fetch(request: Request): Promise<Response> {
    this.seedIfEmpty()
    const url = new URL(request.url)
    const path = url.pathname

    let body: Record<string, unknown> = {}
    if (request.method === 'POST') {
      try {
        body = (await request.json()) as Record<string, unknown>
      } catch {
        return json({ error: 'Invalid request.' }, 400)
      }
      if (typeof body !== 'object' || body === null || Array.isArray(body)) {
        return json({ error: 'Invalid request.' }, 400)
      }
    }

    /* ---- visitor accounts (passwordless: name + email + mobile) ---- */

    if (path === '/account/signup' && request.method === 'POST') {
      const name = str(body.name).replace(/\s+/g, ' ')
      const email = normalizeEmail(str(body.email))
      const phone = normalizeUSPhone(str(body.phone))
      if (name.length < 2 || name.length > 80) {
        return json({ error: 'Please enter your name.' }, 400)
      }
      if (!email) {
        return json({ error: 'That email doesn’t look quite right — please check it.' }, 400)
      }
      if (!phone) {
        return json({ error: 'That mobile number doesn’t look quite right — please enter a 10-digit US number.' }, 400)
      }

      const byEmail = this.visitorByEmail(email)
      const byPhone = this.visitorByPhone(phone)
      if (byEmail && byPhone && byEmail.id !== byPhone.id) {
        return json(
          {
            error:
              'That email and that mobile number belong to two different accounts. Please use the email and number you signed up with — or call us at (458) 245-1323 and we’ll sort it out.',
          },
          409,
        )
      }

      let visitor = byEmail ?? byPhone
      if (!visitor) {
        const now = new Date().toISOString()
        const id = newId('visitor')
        this.sql.exec(
          'INSERT INTO visitors (id, name, email, phone, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?, ?)',
          id, name, email, phone, now, now,
        )
        visitor = { id, name, email, phone, created_at: now, last_seen_at: now }
      }
      const sessionToken = await this.issueVisitorSession(visitor.id)
      return json({ ok: true, sessionToken, visitor: publicVisitor(visitor) })
    }

    if (path === '/account/signin' && request.method === 'POST') {
      const email = normalizeEmail(str(body.email))
      const phone = normalizeUSPhone(str(body.phone))
      const fail = json(
        { error: 'We couldn’t find an account with that email and mobile number. Please check both and try again.' },
        401,
      )
      if (!email || !phone) return fail
      const visitor = this.visitorByEmail(email)
      if (!visitor || visitor.phone !== phone) return fail
      const sessionToken = await this.issueVisitorSession(visitor.id)
      return json({ ok: true, sessionToken, visitor: publicVisitor(visitor) })
    }

    if (path === '/account/me' && request.method === 'GET') {
      const visitor = await this.sessionVisitor(request)
      if (!visitor) return json({ error: 'Not signed in.' }, 401)
      return json({ ok: true, visitor: publicVisitor(visitor) })
    }

    if (path === '/account/update' && request.method === 'POST') {
      const me = await this.sessionVisitor(request)
      if (!me) return json({ error: 'Not signed in.' }, 401)

      const nameRaw = str(body.name).replace(/\s+/g, ' ')
      const name = nameRaw === '' ? me.name : nameRaw
      if (name.length < 2 || name.length > 80) {
        return json({ error: 'Please enter your name.' }, 400)
      }
      let email = me.email
      if (str(body.email) !== '') {
        const e = normalizeEmail(str(body.email))
        if (!e) {
          return json({ error: 'That email doesn’t look quite right — please check it.' }, 400)
        }
        email = e
      }
      let phone = me.phone
      if (str(body.phone) !== '') {
        const p = normalizeUSPhone(str(body.phone))
        if (!p) {
          return json({ error: 'That mobile number doesn’t look quite right — please enter a 10-digit US number.' }, 400)
        }
        phone = p
      }

      const byEmail = this.visitorByEmail(email)
      if (byEmail && byEmail.id !== me.id) {
        return json(
          { error: 'That email already belongs to another account. Please use a different one — or call us at (458) 245-1323 and we’ll sort it out.' },
          409,
        )
      }
      const byPhone = this.visitorByPhone(phone)
      if (byPhone && byPhone.id !== me.id) {
        return json(
          { error: 'That mobile number already belongs to another account. Please use a different one — or call us at (458) 245-1323 and we’ll sort it out.' },
          409,
        )
      }

      this.sql.exec(
        'UPDATE visitors SET name = ?, email = ?, phone = ? WHERE id = ?',
        name, email, phone, me.id,
      )
      const updated: VisitorRow = { ...me, name, email, phone }
      return json({ ok: true, visitor: publicVisitor(updated) })
    }

    if (path === '/account/signout' && request.method === 'POST') {
      const token = request.headers.get('X-Account-Session')
      if (token) {
        const hash = await sha256Hex(token)
        this.sql.exec(
          'UPDATE visitor_sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL',
          new Date().toISOString(), hash,
        )
      }
      return json({ ok: true })
    }

    /* ---- play: public state + writes (v1 takes NO payments — orders
       are reservations marked paid/unpaid; Dusty arranges payment) ---- */

    if (path === '/play/public-state' && request.method === 'GET') {
      return json(this.playPublicState())
    }

    if (path === '/play/rsvp' && request.method === 'POST') {
      if (str(body.website)) return json({ ok: true }) // honeypot
      const eventId = str(body.eventId)
      const name = str(body.name)
      const email = str(body.email)
      const phone = str(body.phone)
      if (!eventId || !name || !email) {
        return json({ error: 'Please add your name and email so we can reach you.' }, 400)
      }
      if (!EMAIL_RE.test(email)) {
        return json({ error: 'That email doesn’t look quite right — mind checking it?' }, 400)
      }
      if (name.length > 100 || email.length > 200 || phone.length > 40) {
        return json({ error: 'Invalid request.' }, 400)
      }
      const found = rows(this.sql, 'SELECT * FROM events WHERE id = ?', eventId)[0]
      if (!found) return json({ error: 'That event is no longer available.' }, 404)
      if (found.status !== 'open') {
        return json({ error: 'That event is closed for now.' }, 400)
      }
      const spotsPer = Math.max(1, Number(found.spots_per) || 1)
      let spots = Math.floor(Number(body.spots) || 1)
      if (spots < 1) spots = 1
      if (spots > spotsPer) spots = spotsPer
      if (str(found.confirm_text) && body.confirmed !== true) {
        return json({ error: 'Please tick the confirmation to RSVP.' }, 400)
      }
      const taken = count(this.sql, 'SELECT COALESCE(SUM(spots), 0) AS n FROM rsvps WHERE event_id = ?', eventId)
      if (taken + spots > Number(found.cap)) {
        return json({ error: 'That event just filled up — sorry!' }, 409)
      }
      if (count(this.sql, 'SELECT COUNT(*) AS n FROM rsvps WHERE event_id = ? AND lower(email) = lower(?)', eventId, email) > 0) {
        return json({ error: 'You’re already on the list for this event — thank you!' }, 409)
      }
      this.sql.exec(
        'INSERT INTO rsvps VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        newId('rsvp'), eventId, name, email, phone, spots,
        body.confirmed === true ? 1 : 0, 0, new Date().toISOString(),
      )
      const evTitle = String(found.title ?? 'Event')
      const evWhen = [found.date, found.start_time, found.end_time]
        .filter((v) => typeof v === 'string' && v)
        .join(' ')
      const rsvpLines = [
        'New event RSVP on hues.flowers',
        '',
        `Event: ${evTitle}`,
        `When: ${evWhen}`,
        `Spots: ${spots}`,
        `Name: ${name}`,
        `Email: ${email}`,
      ]
      if (phone) rsvpLines.push(`Phone: ${phone}`)
      rsvpLines.push('', `Manage it: ${ADMIN_URL}`)
      this.notify(`New event RSVP — ${evTitle}`, rsvpLines)
      this.confirm(email, `You're on the list — ${evTitle} at Hues`, {
        image: GATHER_IMG,
        imageAlt: TRIO_ALT_GATHER,
        heading: 'We’ll save you a spot',
        intro: [
          `Hello ${name} — thank you. We're so pleased you're coming.`,
          `Your ${spots === 1 ? 'spot is' : `${spots} spots are`} held for ${evTitle}. These little gatherings are some of our favourite hours in the park, and now you'll be part of this one.`,
        ],
        details: [
          ['Event', evTitle],
          ['When', evWhen],
          ['Spots held', String(spots)],
          ['Where', 'Hues Floral Park, 93485 River Road, Junction City, Oregon'],
        ],
        closing: [
          'What happens next: nothing at all, for now — just come as you are when the day arrives. If there’s anything worth knowing beforehand, Dusty will write to you at this email.',
          'If your plans change, just reply to this email and let us know, so someone else can take the spot.',
        ],
      })
      return json({ ok: true })
    }

    if (path === '/play/sponsor' && request.method === 'POST') {
      if (str(body.website)) return json({ ok: true }) // honeypot
      const itemId = str(body.itemId)
      const plaqueType = str(body.plaqueType)
      const plaqueText = str(body.plaqueText)
      const passHolder = str(body.passHolder)
      const email = str(body.email)
      const phone = str(body.phone)
      const PLAQUE_TYPES = ['own name', 'family name', 'business name', 'dedication']
      if (!itemId || !PLAQUE_TYPES.includes(plaqueType) || !plaqueText || !email) {
        return json({ error: 'Please choose a plaque style, add the plaque wording, and an email.' }, 400)
      }
      if (!EMAIL_RE.test(email)) {
        return json({ error: 'That email doesn’t look quite right — mind checking it?' }, 400)
      }
      if (plaqueText.length > 120 || email.length > 200 || passHolder.length > 100) {
        return json({ error: 'Invalid request.' }, 400)
      }
      const found = rows(this.sql, 'SELECT * FROM items WHERE id = ?', itemId)[0]
      if (!found) return json({ error: 'That sponsorship is no longer available.' }, 404)
      if (found.status !== 'active') {
        return json({ error: 'That sponsorship isn’t open yet.' }, 400)
      }
      if (found.includes_pass === 1 && !passHolder) {
        return json({ error: 'Please add the season pass holder’s full name.' }, 400)
      }
      if (found.cap !== null && found.cap !== undefined) {
        if (count(this.sql, 'SELECT COUNT(*) AS n FROM sponsor_orders WHERE item_id = ?', itemId) >= Number(found.cap)) {
          return json({ error: 'All of those have been sponsored — thank you!' }, 409)
        }
      }
      if (count(this.sql, 'SELECT COUNT(*) AS n FROM sponsor_orders WHERE item_id = ? AND lower(email) = lower(?) AND plaque_text = ?', itemId, email, plaqueText) > 0) {
        return json({ error: 'We already have that exact sponsorship from you — thank you!' }, 409)
      }
      this.sql.exec(
        'INSERT INTO sponsor_orders VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        newId('order'), itemId, plaqueType, plaqueText, passHolder,
        email, phone, 0, '', new Date().toISOString(),
      )
      const itemName = String(found.name ?? 'Sponsorship')
      const price = formatCents(found.price_cents)
      const sponsorLines = [
        'New sponsorship reservation on hues.flowers (no payment taken — reservation only)',
        '',
        `Item: ${itemName}${price ? ` (${price})` : ''}`,
        `Plaque type: ${plaqueType}`,
        `Plaque text: ${plaqueText}`,
      ]
      if (passHolder) sponsorLines.push(`Season pass holder: ${passHolder}`)
      sponsorLines.push(`Email: ${email}`)
      if (phone) sponsorLines.push(`Phone: ${phone}`)
      sponsorLines.push('', `Manage it: ${ADMIN_URL}`)
      this.notify(`New sponsorship — ${itemName}`, sponsorLines)
      const sponsorDetails: Array<[string, string]> = [['Item', itemName]]
      if (price) sponsorDetails.push(['Price', price])
      sponsorDetails.push(['Plaque style', plaqueType], ['Plaque wording', plaqueText])
      if (passHolder) sponsorDetails.push(['Season pass holder', passHolder])
      this.confirm(email, 'Thank you — your sponsorship is reserved', {
        image: GIVE_IMG,
        imageAlt: TRIO_ALT_GIVE,
        heading: 'Thank you for helping the park grow',
        intro: [
          `Hello${passHolder ? ` ${passHolder}` : ''} — thank you, truly.`,
          `We've set aside a ${itemName.replace(/^Sponsor /, '').toLowerCase()} for you. When the season opens, your plaque will stand at the end of the bed, and the flowers will do the rest, all summer long.`,
        ],
        details: sponsorDetails,
        closing: [
          'One honest note: this is a reservation, not a payment. No payment has been taken, and nothing has been charged. Dusty will be in touch at this email soon to arrange payment and talk through the details with you personally.',
          'If anything looks off, or your plans change, just reply to this email.',
        ],
      })
      return json({ ok: true })
    }

    if (path === '/play/item-interest' && request.method === 'POST') {
      if (str(body.website)) return json({ ok: true })
      const itemId = str(body.itemId)
      const name = str(body.name)
      const email = str(body.email)
      if (!itemId || !name || !EMAIL_RE.test(email)) {
        return json({ error: 'Please add your name and a valid email.' }, 400)
      }
      const found = rows(this.sql, 'SELECT id, name FROM items WHERE id = ?', itemId)[0]
      if (!found) return json({ error: 'Not found.' }, 404)
      if (count(this.sql, 'SELECT COUNT(*) AS n FROM item_interest WHERE item_id = ? AND lower(email) = lower(?)', itemId, email) > 0) {
        return json({ error: 'You’re already on that list — thank you!' }, 409)
      }
      this.sql.exec(
        'INSERT INTO item_interest VALUES (?, ?, ?, ?, ?)',
        newId('interest'), itemId, name, email, new Date().toISOString(),
      )
      const interestItemName = String(found.name ?? 'Sponsorship')
      this.notify(`New sponsorship interest — ${interestItemName}`, [
        'New coming-soon sponsorship interest on hues.flowers',
        '',
        `Item: ${interestItemName}`,
        `Name: ${name}`,
        `Email: ${email}`,
        '',
        `Manage it: ${ADMIN_URL}`,
      ])
      this.confirm(email, `You're on the list — ${interestItemName}`, {
        image: GIVE_IMG,
        imageAlt: TRIO_ALT_GIVE,
        heading: 'Thank you for dreaming along with us',
        intro: [
          `Hello ${name} — thank you.`,
          `${interestItemName} isn't open yet, but your name is on the list now, and you'll be among the very first to know when it is.`,
        ],
        details: [['Item', interestItemName]],
        closing: [
          'No payment has been taken or asked for — this is simply your place in line, held with thanks. When the day comes, Dusty will write to you at this email.',
          'If your plans change in the meantime, just reply to this email.',
        ],
      })
      return json({ ok: true })
    }

    if (path === '/play/paver-order' && request.method === 'POST') {
      if (str(body.website)) return json({ ok: true })
      const sizeId = str(body.sizeId)
      const choice = str(body.choice)
      const printName = str(body.printName)
      const printDate = str(body.printDate)
      const contactName = str(body.contactName)
      const email = str(body.email)
      const phone = str(body.phone)
      if (!sizeId || !choice || !printName || !contactName || !EMAIL_RE.test(email)) {
        return json({ error: 'Please pick a size, what goes on it, the name for the paver, and your contact details.' }, 400)
      }
      const found = rows(this.sql, 'SELECT id, name, price_cents FROM paver_sizes WHERE id = ?', sizeId)[0]
      if (!found) return json({ error: 'That paver size is no longer available.' }, 404)
      this.sql.exec(
        'INSERT INTO paver_orders VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        newId('paver'), sizeId, choice, printName, printDate, contactName,
        email, phone, 0, 'ordered', '', new Date().toISOString(),
      )
      const sizeName = String(found.name ?? 'Paver')
      const paverLines = [
        'New paver order on hues.flowers (no payment taken — reservation only)',
        '',
        `Size: ${sizeName}`,
        `What goes on it: ${choice}`,
        `Name for the paver: ${printName}`,
      ]
      if (printDate) paverLines.push(`Date for the paver: ${printDate}`)
      paverLines.push(`Contact: ${contactName}`, `Email: ${email}`)
      if (phone) paverLines.push(`Phone: ${phone}`)
      paverLines.push('', `Manage it: ${ADMIN_URL}`)
      this.notify(`New paver order — ${sizeName}`, paverLines)
      const sizePrice = formatCents(found.price_cents)
      const paverDetails: Array<[string, string]> = [
        ['Size', sizeName],
        ['What goes on it', choice],
        ['Name for the paver', printName],
      ]
      if (printDate) paverDetails.push(['Date for the paver', printDate])
      if (sizePrice) paverDetails.push(['Price', sizePrice])
      this.confirm(email, 'Thank you — your paver is reserved', {
        image: GIVE_IMG,
        imageAlt: TRIO_ALT_GIVE,
        heading: 'A little piece of the path, with your name on it',
        intro: [
          `Hello ${contactName} — thank you.`,
          'Your paver is reserved. One of these days, someone strolling the garden path will slow down right where your name is set in stone — and now that’s part of Hues because of you.',
        ],
        details: paverDetails,
        closing: [
          'One honest note: this is a reservation, not a payment. No payment has been taken, and nothing has been charged. Dusty will be in touch at this email soon to arrange payment and confirm the wording with you before anything is made.',
          'If anything looks off, just reply to this email.',
        ],
      })
      return json({ ok: true })
    }

    if (path === '/play/paver-interest' && request.method === 'POST') {
      if (str(body.website)) return json({ ok: true })
      const name = str(body.name)
      const email = str(body.email)
      const interest = str(body.interest)
      if (!name || !EMAIL_RE.test(email) || !['hand print', 'foot print', 'text'].includes(interest)) {
        return json({ error: 'Please add your name, a valid email, and what you’re interested in.' }, 400)
      }
      if (count(this.sql, 'SELECT COUNT(*) AS n FROM paver_interest WHERE lower(email) = lower(?)', email) > 0) {
        return json({ error: 'You’re already on the paver list — thank you!' }, 409)
      }
      this.sql.exec(
        'INSERT INTO paver_interest VALUES (?, ?, ?, ?, ?)',
        newId('pint'), name, email, interest, new Date().toISOString(),
      )
      this.notify(`New paver interest — ${interest}`, [
        'New paver interest signup on hues.flowers',
        '',
        `Interested in: ${interest}`,
        `Name: ${name}`,
        `Email: ${email}`,
        '',
        `Manage it: ${ADMIN_URL}`,
      ])
      this.confirm(email, 'You’re on the paver list', {
        image: GIVE_IMG,
        imageAlt: TRIO_ALT_GIVE,
        heading: 'Thank you for dreaming along with us',
        intro: [
          `Hello ${name} — thank you.`,
          `You're on the list for a paver with a ${interest}. The pathway pavers aren't open yet, but your name is held now, and you'll be among the very first to know when they are.`,
        ],
        details: [['Interested in', `Paver — ${interest}`]],
        closing: [
          'No payment has been taken or asked for — this is simply your place in line, held with thanks. When the day comes, Dusty will write to you at this email.',
          'If your plans change in the meantime, just reply to this email.',
        ],
      })
      return json({ ok: true })
    }

    /* ---- volunteer: public state + signup ---- */

    if (path === '/volunteer/public-state' && request.method === 'GET') {
      return json(this.volunteerPublicState())
    }

    if (path === '/volunteer/signup' && request.method === 'POST') {
      if (str(body.website)) return json({ ok: true }) // honeypot
      const slotId = str(body.slotId)
      const name = str(body.name)
      const email = str(body.email)
      const phone = str(body.phone)
      const note = str(body.note)
      if (!slotId || !name || !email) {
        return json(
          { error: 'Please add your name and email so we can reach you.' },
          400,
        )
      }
      if (!EMAIL_RE.test(email)) {
        return json(
          { error: 'That email doesn’t look quite right — mind checking it?' },
          400,
        )
      }
      if (name.length > 100 || email.length > 200 || note.length > 500) {
        return json({ error: 'Invalid request.' }, 400)
      }
      const slotRows = rows(this.sql, 'SELECT * FROM slots WHERE id = ?', slotId)
      if (!slotRows.length) {
        return json({ error: 'That time is no longer available.' }, 404)
      }
      const slot = slotRows[0] as unknown as { task_id: string; capacity: number; starts_at: string }
      const taskRows = rows(this.sql, 'SELECT status, title FROM tasks WHERE id = ?', slot.task_id)
      if (!taskRows.length || taskRows[0]?.status !== 'open') {
        return json(
          { error: 'That task is no longer open for signups.' }, 400,
        )
      }
      if (count(this.sql, 'SELECT COUNT(*) AS n FROM signups WHERE slot_id = ?', slotId) >= slot.capacity) {
        return json(
          { error: 'That time just filled up — please pick another.' }, 409,
        )
      }
      if (count(this.sql, 'SELECT COUNT(*) AS n FROM signups WHERE slot_id = ? AND lower(email) = lower(?)', slotId, email) > 0) {
        return json(
          { error: 'You’re already signed up for this time — thank you!' },
          409,
        )
      }
      this.sql.exec(
        'INSERT INTO signups VALUES (?, ?, ?, ?, ?, ?, ?)',
        newId('signup'), slotId, name, email, phone, note,
        new Date().toISOString(),
      )
      const taskTitle = String(taskRows[0]?.title ?? 'Volunteer task')
      const lines = [
        'New volunteer signup on hues.flowers',
        '',
        `Task: ${taskTitle}`,
        `Time: ${formatSlotTime(slot.starts_at)} (Pacific)`,
        `Name: ${name}`,
        `Email: ${email}`,
      ]
      if (phone) lines.push(`Phone: ${phone}`)
      if (note) lines.push(`Note: ${note}`)
      lines.push('', `See all signups: ${ADMIN_URL}`)
      this.notify(`New volunteer signup — ${taskTitle}`, lines)
      this.confirm(email, `You're signed up — ${taskTitle} at Hues`, {
        image: VOLUNTEER_IMG,
        imageAlt: TRIO_ALT_VOLUNTEER,
        heading: 'Thank you for raising your hand',
        intro: [
          `Hello ${name} — thank you. We're so glad you're coming.`,
          `You've signed up to help with ${taskTitle}, and we'll be watching for you. Everything here grows by hand, and now yours are two of them.`,
        ],
        details: [
          ['Task', taskTitle],
          ['When', `${formatSlotTime(slot.starts_at)} (Pacific)`],
          ['Where', 'Hues Floral Park, 93485 River Road, Junction City, Oregon'],
        ],
        closing: [
          'What happens next is simple: come to the park a few minutes before your time, and Dusty will get you set up. Wear clothes that don’t mind a little honest dirt — gloves and tools are provided, and the flowers will do the rest.',
          'If your plans change, just reply to this email and let us know. No fuss at all.',
        ],
      })
      return json({ ok: true })
    }

    /* ---- this-or-that: entry is name + mobile, straight in (no
       codes, no texts — texting was removed 2026-11-12) ---- */

    if (path === '/thisorthat/enter' && request.method === 'POST') {
      if (str(body.website)) return json({ ok: true }) // honeypot
      const name = str(body.name)
      const phone = normalizeUSPhone(str(body.phone))
      if (!name || name.length > 100) return json({ error: 'Please tell us your name.' }, 400)
      if (!phone) return json({ error: 'That mobile number doesn’t look quite right — US numbers only, please.' }, 400)
      if (phone === PREVIEW_PHONE) {
        return json({ error: 'That number can’t be used to enter — please use your own mobile number.' }, 400)
      }
      const ip = request.headers.get('X-Forwarded-IP') ?? request.headers.get('CF-Connecting-IP') ?? 'unknown'
      const nowIso = new Date().toISOString()
      // Simple abuse caps for an unauthenticated endpoint: a player
      // re-entering is cheap, so allow plenty — 10 entries per number
      // and 50 per IP per day — and log each entry in entry_events.
      const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
      if (count(this.sql, 'SELECT COUNT(*) AS n FROM entry_events WHERE phone = ? AND created_at > ?', phone, dayAgo) >= 10) {
        return json({ error: 'That number has been entered a lot today — please try again tomorrow.' }, 429)
      }
      if (count(this.sql, 'SELECT COUNT(*) AS n FROM entry_events WHERE ip = ? AND created_at > ?', ip, dayAgo) >= 50) {
        return json({ error: 'Too many entries from here today — please try again tomorrow.' }, 429)
      }
      this.sql.exec(
        'INSERT INTO entry_events (id, phone, ip, created_at) VALUES (?, ?, ?, ?)',
        newId('entry'), phone, ip, nowIso,
      )

      // Upsert the non-preview voter by phone (voters.phone is
      // UNIQUE): a returning player keeps created_at and votes_cast;
      // only name + last_active move.
      const existing = rows(this.sql, 'SELECT id FROM voters WHERE phone = ? AND COALESCE(is_preview, 0) = 0', phone)
      let voterId: string
      if (existing.length) {
        voterId = String(existing[0]?.id)
        this.sql.exec('UPDATE voters SET name = ?, last_active = ? WHERE id = ?', name, nowIso, voterId)
      } else {
        voterId = newId('voter')
        this.sql.exec(
          'INSERT INTO voters (id, name, phone, votes_cast, opted_out, is_preview, created_at, last_active) VALUES (?, ?, ?, 0, 0, 0, ?, ?)',
          voterId, name, phone, nowIso, nowIso,
        )
      }
      const token = await createVoterToken(this.voterSecret(), voterId)
      return json({ ok: true, voterSessionToken: token })
    }

    /* ---- the old texted-code flow is retired ---- */
    if ((path === '/thisorthat/request-code' || path === '/thisorthat/verify-code') && request.method === 'POST') {
      return json({ error: 'Entry codes are no longer used — just enter your name and mobile number on the game page to play.' }, 410)
    }

    /* ---- owner preview: redeem a one-time preview link ---- */
    if (path === '/thisorthat/preview/redeem' && request.method === 'POST') {
      const token = str(body.token)
      if (!token) return json({ error: 'That preview link isn’t right.' }, 400)
      const hash = await sha256Hex(token)
      const linkRows = rows(this.sql, 'SELECT token_hash, expires_at, used_at FROM preview_links WHERE token_hash = ?', hash)
      if (!linkRows.length) return json({ error: 'That preview link isn’t right.' }, 404)
      const link = linkRows[0] as unknown as { expires_at: number; used_at: string | null }
      if (link.used_at) return json({ error: 'That preview link was already used.' }, 410)
      if (Date.now() > link.expires_at) return json({ error: 'That preview link has expired.' }, 410)
      this.sql.exec('UPDATE preview_links SET used_at = ? WHERE token_hash = ?', new Date().toISOString(), hash)

      // Create (or reuse) the single preview voter.
      let voterId = this.previewVoterId()
      const nowIso = new Date().toISOString()
      if (!voterId) {
        voterId = newId('voter')
        this.sql.exec(
          'INSERT INTO voters (id, name, phone, votes_cast, opted_out, is_preview, created_at, last_active) VALUES (?, ?, ?, 0, 0, 1, ?, ?)',
          voterId, 'Preview (owner)', PREVIEW_PHONE, nowIso, nowIso,
        )
      } else {
        this.sql.exec('UPDATE voters SET opted_out = 0, last_active = ? WHERE id = ?', nowIso, voterId)
      }
      const sessionToken = await createVoterToken(this.voterSecret(), voterId, true)
      return json({ ok: true, voterSessionToken: sessionToken, preview: true })
    }

    /* ---- blind photo proxy: /thisorthat/pair-photo/:token/:slot ----
       The pair token (128-bit random) is the bearer secret, so no
       session is required; the response is the cultivar's photo bytes
       with no name anywhere in URL or body. Works whether or not the
       pair has been decided, so in-flight image loads never break. */
    if (path.startsWith('/thisorthat/pair-photo/') && request.method === 'GET') {
      const parts = path.split('/')
      const pToken = parts[3] ?? ''
      const slot = parts[4] ?? ''
      if (slot !== 'a' && slot !== 'b' && slot !== 'c' && slot !== 'd') return json({ error: 'Not found.' }, 404)
      const pairRows = rows(this.sql, 'SELECT a_id, b_id, c_id, d_id FROM pairs WHERE token = ?', pToken)
      if (!pairRows.length) return json({ error: 'Not found.' }, 404)
      const prow = pairRows[0] as unknown as { a_id: string; b_id: string; c_id: string | null; d_id: string | null }
      const cid = slot === 'a' ? prow.a_id : slot === 'b' ? prow.b_id : slot === 'c' ? prow.c_id : prow.d_id
      if (!cid) return json({ error: 'Not found.' }, 404)
      const crows = rows(this.sql, 'SELECT photo_url FROM cultivars WHERE id = ?', cid)
      if (!crows.length) return json({ error: 'Not found.' }, 404)
      const photoUrl = String(crows[0]?.photo_url)
      try {
        const upstream = await this.fetcher(photoUrl, {
          headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36' },
        })
        if (!upstream.ok || !upstream.body) return json({ error: 'Photo unavailable.' }, 502)
        return new Response(upstream.body, {
          headers: {
            'Content-Type': upstream.headers.get('Content-Type') ?? 'image/jpeg',
            'Cache-Control': 'private, max-age=3600',
          },
        })
      } catch {
        return json({ error: 'Photo unavailable.' }, 502)
      }
    }

    /* ---- voter pair / vote / skip ---- */
    if (path === '/thisorthat/next-pair' && request.method === 'GET') {
      const session = await this.voterSession(request)
      if (!session) return json({ error: 'Not signed in.' }, 401)
      const pair = this.makeRound(session.id)
      if ('error' in pair) return json({ error: pair.error }, pair.status)
      return json({ ok: true, preview: session.preview, ...pair })
    }

    if ((path === '/thisorthat/vote' || path === '/thisorthat/skip') && request.method === 'POST') {
      const session = await this.voterSession(request)
      if (!session) return json({ error: 'Not signed in.' }, 401)
      const vid = session.id
      const token = str(body.token)
      const pairRows = rows(this.sql, 'SELECT * FROM pairs WHERE token = ? AND voter_id = ?', token, vid)
      if (!pairRows.length) return json({ error: 'That set is no longer available.' }, 404)
      const pair = pairRows[0] as unknown as { a_id: string; b_id: string; c_id: string | null; d_id: string | null; used: number }
      if (pair.used) return json({ error: 'That set was already decided.' }, 409)
      this.sql.exec('UPDATE pairs SET used = 1 WHERE token = ?', token)

      if (path === '/thisorthat/vote') {
        // Blind clients pick by slot ('a'..'d'); winnerId is still
        // accepted for compatibility but round payloads no longer
        // expose cultivar ids at all.
        const slotIds: Record<string, string | null> = { a: pair.a_id, b: pair.b_id, c: pair.c_id, d: pair.d_id }
        const slot = str(body.winnerSlot)
        const winnerId = (slot && slotIds[slot]) || str(body.winnerId)
        const memberIdList = [pair.a_id, pair.b_id, pair.c_id, pair.d_id].filter((x): x is string => !!x)
        if (!winnerId || !memberIdList.includes(winnerId)) return json({ error: 'Invalid pick.' }, 400)
        // One pick = the winner beating every other bloom in the
        // round (one rival in a pair round; three in a historical
        // four-bloom row, whose votes still replay the same way).
        const loserIds = memberIdList.filter((id) => id !== winnerId)
        const nowIso = new Date().toISOString()
        if (session.preview) {
          // Preview picks are logged for review only — they never touch
          // Elo, wins/losses/matchups, or any admin totals/exports.
          for (const loserId of loserIds) {
            this.sql.exec(
              'INSERT INTO votes (id, voter_id, winner_id, loser_id, preview, created_at) VALUES (?, ?, ?, ?, 1, ?)',
              newId('vote'), vid, winnerId, loserId, nowIso,
            )
          }
          this.sql.exec('UPDATE voters SET votes_cast = votes_cast + 1, last_active = ? WHERE id = ?', nowIso, vid)
        } else {
          // Applied one matchup at a time with live ratings, exactly
          // as the /my-list replay applies the vote rows in order.
          for (const loserId of loserIds) {
            const w = rows(this.sql, 'SELECT * FROM cultivars WHERE id = ?', winnerId)[0] as unknown as CultivarRow
            const l = rows(this.sql, 'SELECT * FROM cultivars WHERE id = ?', loserId)[0] as unknown as CultivarRow
            const ew = 1 / (1 + Math.pow(10, (l.elo - w.elo) / 400))
            const el = 1 / (1 + Math.pow(10, (w.elo - l.elo) / 400))
            const kw = w.matchups >= 30 ? 16 : 32
            const kl = l.matchups >= 30 ? 16 : 32
            const newW = Math.round((w.elo + kw * (1 - ew)) * 10) / 10
            const newL = Math.round((l.elo + kl * (0 - el)) * 10) / 10
            this.sql.exec('UPDATE cultivars SET elo = ?, wins = wins + 1, matchups = matchups + 1 WHERE id = ?', newW, winnerId)
            this.sql.exec('UPDATE cultivars SET elo = ?, losses = losses + 1, matchups = matchups + 1 WHERE id = ?', newL, loserId)
            this.sql.exec(
              'INSERT INTO votes (id, voter_id, winner_id, loser_id, preview, created_at) VALUES (?, ?, ?, ?, 0, ?)',
              newId('vote'), vid, winnerId, loserId, nowIso,
            )
          }
          this.sql.exec('UPDATE voters SET votes_cast = votes_cast + 1, last_active = ? WHERE id = ?', nowIso, vid)
        }
      }

      const next = this.makeRound(vid)
      if ('error' in next) return json({ ok: true, preview: session.preview, next: null })
      return json({ ok: true, preview: session.preview, next })
    }

    /* ---- start over: a signed-in player can reset their own picks
       and begin again. Their voter record — name, phone, session —
       survives; only their picks go. For a real voter their votes
       genuinely leave the big board: the rows are deleted and the
       whole board is recomputed from the remaining votes. */
    if (path === '/thisorthat/reset-me' && request.method === 'POST') {
      const session = await this.voterSession(request)
      if (!session) return json({ error: 'Not signed in.' }, 401)
      const vid = session.id
      const nowIso = new Date().toISOString()
      this.sql.exec('DELETE FROM votes WHERE voter_id = ?', vid)
      this.sql.exec('DELETE FROM pairs WHERE voter_id = ?', vid)
      this.sql.exec('UPDATE voters SET votes_cast = 0, last_active = ? WHERE id = ?', nowIso, vid)
      if (!session.preview) this.recomputeBoard()
      return json({ ok: true, picks: 0 })
    }

    if (path === '/thisorthat/me' && request.method === 'GET') {
      const session = await this.voterSession(request)
      if (!session) return json({ authed: false })
      const vrows = rows(this.sql, 'SELECT name, votes_cast FROM voters WHERE id = ?', session.id)
      const v = vrows[0] as unknown as { name: string; votes_cast: number }
      return json({ authed: true, name: v.name, picks: v.votes_cast, preview: session.preview })
    }

    /* ---- the voter's own personal sorted list ----
       Personal Elo replayed chronologically from ONLY this voter's
       votes (preview sessions use their preview votes only). Names ARE
       revealed here — this is where the blind picks get their names
       back. No price/vendor fields: this is a voter endpoint. */
    if (path === '/thisorthat/my-list' && request.method === 'GET') {
      const session = await this.voterSession(request)
      if (!session) return json({ error: 'Not signed in.' }, 401)
      const previewFlag = session.preview ? 1 : 0
      const voted = [...this.sql.exec<{ winner_id: string; loser_id: string }>(
        'SELECT winner_id, loser_id FROM votes WHERE voter_id = ? AND COALESCE(preview, 0) = ? ORDER BY created_at ASC, rowid ASC',
        session.id, previewFlag,
      )]
      const stats = new Map<string, { rating: number; wins: number; losses: number; matchups: number }>()
      const ensure = (id: string) => {
        let s = stats.get(id)
        if (!s) {
          s = { rating: 1500, wins: 0, losses: 0, matchups: 0 }
          stats.set(id, s)
        }
        return s
      }
      for (const v of voted) {
        const w = ensure(v.winner_id)
        const l = ensure(v.loser_id)
        const ew = 1 / (1 + Math.pow(10, (l.rating - w.rating) / 400))
        const el = 1 / (1 + Math.pow(10, (w.rating - l.rating) / 400))
        const kw = w.matchups >= 30 ? 16 : 32
        const kl = l.matchups >= 30 ? 16 : 32
        w.rating = Math.round((w.rating + kw * (1 - ew)) * 10) / 10
        l.rating = Math.round((l.rating + kl * (0 - el)) * 10) / 10
        w.wins += 1
        w.matchups += 1
        l.losses += 1
        l.matchups += 1
      }
      const entries = [...stats.entries()].map(([id, s]) => {
        const c = rows(this.sql, 'SELECT name, photo_url, bloom_size FROM cultivars WHERE id = ?', id)[0] as
          | { name: string; photo_url: string; bloom_size: string | null }
          | undefined
        return {
          id,
          name: c?.name ?? id,
          photo_url: c?.photo_url ?? '',
          bloom_size: c?.bloom_size ?? null,
          rating: Math.round(s.rating),
          wins: s.wins,
          losses: s.losses,
          seen: s.matchups,
        }
      })
      entries.sort((a, b) => b.rating - a.rating || b.wins - a.wins || b.seen - a.seen)
      const vrows = rows(this.sql, 'SELECT name FROM voters WHERE id = ?', session.id)
      return json({
        ok: true,
        preview: session.preview,
        voterName: vrows.length ? String(vrows[0]?.name) : null,
        totalPicks: voted.length,
        entries: entries.map((e, i) => ({ rank: i + 1, ...e })),
      })
    }

    /* ---- unified admin auth: one account for the whole dashboard.
       First-run setup takes the one-time code from the ADMIN_SETUP_CODE
       worker secret; the admin sets ONE password. ---- */

    if (path === '/admin/status' && request.method === 'GET') {
      return json({ setupDone: this.setupDone() })
    }

    // Pre-login probe: setup state + whether this request's session
    // is valid, without building the full admin state.
    if (path === '/admin/verify' && request.method === 'GET') {
      if (!this.setupDone()) return json({ setupDone: false, authed: false })
      if (!(await this.adminAuthed(request))) return json({ setupDone: true, authed: false })
      return json({ setupDone: true, authed: true })
    }

    if (path === '/admin/setup' && request.method === 'POST') {
      if (this.setupDone()) return json({ error: 'Setup is already complete.' }, 400)
      const code = str(body.code)
      const password = typeof body.password === 'string' ? body.password : ''
      if (!code || password.length < 8) {
        return json({ error: 'Enter the setup code and a password of 8+ characters.' }, 400)
      }
      if (!(await this.setupCodeMatches(code))) {
        return json({ error: 'That setup code isn’t right.' }, 403)
      }
      const salt = randomHex(16)
      this.setMeta('password_hash', await hashPassword(password, salt))
      this.setMeta('password_salt', salt)
      this.setMeta('session_secret', randomHex(32))
      this.setMeta('setup_done', '1')
      const secret = this.meta('session_secret') as string
      return json({ ok: true, sessionToken: await createAdminToken(secret) })
    }

    if (path === '/admin/login' && request.method === 'POST') {
      const password = typeof body.password === 'string' ? body.password : ''
      const hash = this.meta('password_hash')
      const salt = this.meta('password_salt')
      const secret = this.meta('session_secret')
      if (!this.setupDone() || !hash || !salt || !secret) {
        return json({ error: 'Setup hasn’t been completed yet.' }, 400)
      }
      if ((await hashPassword(password, salt)) !== hash) {
        return json({ error: 'That password isn’t right.' }, 403)
      }
      return json({ ok: true, sessionToken: await createAdminToken(secret) })
    }

    /* ---- maintenance gated by setup code ---- */

    if (path === '/admin/maintenance/purge' && request.method === 'POST') {
      // Pre-setup only. Disabled once setup completes.
      if (this.setupDone()) return json({ error: 'Setup is already complete.' }, 400)
      if (!(await this.setupCodeMatches(str(body.code)))) {
        return json({ error: 'That setup code isn’t right.' }, 403)
      }
      this.purgeAllActivity()
      return json({ ok: true })
    }

    if (path === '/admin/maintenance/reset-admin' && request.method === 'POST') {
      if (!(await this.setupCodeMatches(str(body.code)))) {
        return json({ error: 'That setup code isn’t right.' }, 403)
      }
      this.clearAdminCredentials()
      return json({ ok: true })
    }

    /* ---- unified admin data (Part 2 builds the /admin UI on this) ---- */

    if (path === '/admin/state' && request.method === 'GET') {
      if (!this.setupDone()) return json({ setupDone: false, authed: false })
      if (!(await this.adminAuthed(request))) return json({ setupDone: true, authed: false })
      return json(this.adminState())
    }

    if (path === '/admin/plaques.csv' && request.method === 'GET') {
      if (!(await this.adminAuthed(request))) return json({ error: 'Not signed in.' }, 401)
      const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
      const lines = ['item,plaque_type,plaque_text,pass_holder,email,paid,assigned,ordered_at']
      const itemNames: Record<string, string> = {}
      for (const r of rows(this.sql, 'SELECT id, name FROM items')) {
        itemNames[String(r.id)] = String(r.name)
      }
      for (const r of rows(this.sql, 'SELECT * FROM sponsor_orders ORDER BY created_at')) {
        lines.push(
          [
            itemNames[String(r.item_id)] ?? r.item_id,
            r.plaque_type, r.plaque_text, r.pass_holder, r.email,
            r.paid === 1 ? 'paid' : 'unpaid', r.assigned, r.created_at,
          ]
            .map(esc)
            .join(','),
        )
      }
      return new Response(lines.join('\n'), {
        headers: {
          'Content-Type': 'text/csv',
          'Content-Disposition': 'attachment; filename="hues-play-plaques.csv"',
        },
      })
    }

    if (path === '/admin/action' && request.method === 'POST') {
      if (!(await this.adminAuthed(request))) return json({ error: 'Not signed in.' }, 401)
      const action = str(body.action)

      /* ---- gatherings ---- */

      if (action === 'create_event' || action === 'update_event') {
        const e = (body.event ?? {}) as Record<string, unknown>
        const cap = Math.max(1, Math.min(500, Number(e.cap) || 10))
        const priceCents = Math.max(0, Math.round(Number(e.priceCents) || 0))
        const spotsPer = Math.max(1, Math.min(10, Number(e.spotsPer) || 1))
        if (action === 'create_event') {
          if (!str(e.title) || !str(e.date)) return json({ error: 'An event needs a title and a date.' }, 400)
          const ev = { id: newId('event') }
          this.sql.exec(
            'INSERT INTO events VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            ev.id, str(e.title), str(e.date), str(e.startTime), str(e.endTime),
            str(e.project), cap, priceCents, str(e.bring), str(e.confirmText),
            spotsPer, 'open', new Date().toISOString(),
          )
          return json({ ok: true, event: ev })
        }
        const id = str(e.id)
        if (count(this.sql, 'SELECT COUNT(*) AS n FROM events WHERE id = ?', id) === 0) {
          return json({ error: 'Event not found.' }, 404)
        }
        const ex = rows(this.sql, 'SELECT * FROM events WHERE id = ?', id)[0] as SqlRow
        // Partial update: absent fields keep their stored values. Request
        // keys are camelCase but columns are snake_case — map each one
        // explicitly so nothing falls back to undefined.
        const pick = (camel: string, column: string): string =>
          typeof e[camel] === 'string' ? (e[camel] as string).trim() : str(ex[column])
        const pickNum = (camel: string, column: string, fallback: number): number => {
          if (typeof e[camel] === 'number') return e[camel] as number
          const n = Number(ex[column])
          return Number.isFinite(n) ? n : fallback
        }
        this.sql.exec(
          'UPDATE events SET title = ?, date = ?, start_time = ?, end_time = ?, project = ?, cap = ?, price_cents = ?, bring = ?, confirm_text = ?, spots_per = ?, status = ? WHERE id = ?',
          pick('title', 'title'), pick('date', 'date'),
          pick('startTime', 'start_time'), pick('endTime', 'end_time'),
          pick('project', 'project'),
          Math.max(1, Math.min(500, Math.round(pickNum('cap', 'cap', cap)))),
          Math.max(0, Math.round(pickNum('priceCents', 'price_cents', priceCents))),
          pick('bring', 'bring'), pick('confirmText', 'confirm_text'),
          Math.max(1, Math.min(10, Math.round(pickNum('spotsPer', 'spots_per', spotsPer)))),
          pick('status', 'status'), id,
        )
        return json({ ok: true })
      }

      if (action === 'delete_event') {
        const id = str(body.eventId)
        this.sql.exec('DELETE FROM rsvps WHERE event_id = ?', id)
        this.sql.exec('DELETE FROM events WHERE id = ?', id)
        return json({ ok: true })
      }

      if (action === 'delete_rsvp') {
        this.sql.exec('DELETE FROM rsvps WHERE id = ?', str(body.rsvpId))
        return json({ ok: true })
      }

      if (action === 'set_rsvp_attended') {
        this.sql.exec('UPDATE rsvps SET attended = ? WHERE id = ?', body.attended ? 1 : 0, str(body.rsvpId))
        return json({ ok: true })
      }

      /* ---- sponsorship catalog + orders ---- */

      if (action === 'create_item' || action === 'update_item') {
        const it = (body.item ?? {}) as Record<string, unknown>
        if (action === 'create_item') {
          if (!str(it.name)) return json({ error: 'An item needs a name.' }, 400)
          const item = { id: newId('item') }
          this.sql.exec(
            'INSERT INTO items VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
            item.id, str(it.name), str(it.description),
            it.priceCents === null || it.priceCents === undefined ? null : Math.max(0, Math.round(Number(it.priceCents))),
            it.cap === null || it.cap === undefined || it.cap === '' ? null : Math.max(1, Math.round(Number(it.cap))),
            it.includesPass ? 1 : 0,
            ['active', 'coming_soon', 'hidden'].includes(str(it.status)) ? str(it.status) : 'coming_soon',
            Math.round(Number(it.sort) || 99), new Date().toISOString(),
          )
          return json({ ok: true, item })
        }
        const id = str(it.id)
        if (count(this.sql, 'SELECT COUNT(*) AS n FROM items WHERE id = ?', id) === 0) {
          return json({ error: 'Item not found.' }, 404)
        }
        const ex = rows(this.sql, 'SELECT * FROM items WHERE id = ?', id)[0] as SqlRow
        const pick = (k: string) => (typeof it[k] === 'string' ? (it[k] as string).trim() : ex[k])
        this.sql.exec(
          'UPDATE items SET name = ?, description = ?, price_cents = ?, cap = ?, includes_pass = ?, status = ?, sort = ? WHERE id = ?',
          String(pick('name')), String(pick('description')),
          it.priceCents === undefined
            ? (ex.price_cents as number | null)
            : it.priceCents === null || it.priceCents === ''
              ? null
              : Math.max(0, Math.round(Number(it.priceCents))),
          it.cap === undefined
            ? (ex.cap as number | null)
            : it.cap === null || it.cap === ''
              ? null
              : Math.max(1, Math.round(Number(it.cap))),
          it.includesPass === undefined ? Number(ex.includes_pass) : it.includesPass ? 1 : 0,
          String(pick('status')),
          it.sort === undefined ? Number(ex.sort) : Math.round(Number(it.sort) || 99),
          id,
        )
        return json({ ok: true })
      }

      if (action === 'delete_item') {
        const id = str(body.itemId)
        this.sql.exec('DELETE FROM sponsor_orders WHERE item_id = ?', id)
        this.sql.exec('DELETE FROM item_interest WHERE item_id = ?', id)
        this.sql.exec('DELETE FROM items WHERE id = ?', id)
        return json({ ok: true })
      }

      if (action === 'update_sponsor_order') {
        const o = (body.order ?? {}) as Record<string, unknown>
        const id = str(o.id)
        if (count(this.sql, 'SELECT COUNT(*) AS n FROM sponsor_orders WHERE id = ?', id) === 0) {
          return json({ error: 'Order not found.' }, 404)
        }
        const ex = rows(this.sql, 'SELECT * FROM sponsor_orders WHERE id = ?', id)[0] as SqlRow
        this.sql.exec(
          'UPDATE sponsor_orders SET paid = ?, assigned = ? WHERE id = ?',
          o.paid === undefined ? Number(ex.paid) : o.paid ? 1 : 0,
          typeof o.assigned === 'string' ? o.assigned.trim() : String(ex.assigned),
          id,
        )
        return json({ ok: true })
      }

      if (action === 'delete_sponsor_order') {
        this.sql.exec('DELETE FROM sponsor_orders WHERE id = ?', str(body.orderId))
        return json({ ok: true })
      }

      if (action === 'delete_item_interest') {
        this.sql.exec('DELETE FROM item_interest WHERE id = ?', str(body.interestId))
        return json({ ok: true })
      }

      /* ---- pavers ---- */

      if (action === 'create_paver_size' || action === 'update_paver_size') {
        const s = (body.size ?? {}) as Record<string, unknown>
        if (action === 'create_paver_size') {
          if (!str(s.name)) return json({ error: 'A size needs a name.' }, 400)
          const size = { id: newId('size') }
          this.sql.exec(
            'INSERT INTO paver_sizes VALUES (?, ?, ?, ?, ?, ?, ?)',
            size.id, str(s.name), str(s.dimensions),
            Math.max(0, Math.round(Number(s.priceCents) || 0)), str(s.fits),
            Math.round(Number(s.sort) || 99), new Date().toISOString(),
          )
          return json({ ok: true, size })
        }
        const id = str(s.id)
        if (count(this.sql, 'SELECT COUNT(*) AS n FROM paver_sizes WHERE id = ?', id) === 0) {
          return json({ error: 'Size not found.' }, 404)
        }
        const ex = rows(this.sql, 'SELECT * FROM paver_sizes WHERE id = ?', id)[0] as SqlRow
        const pick = (k: string) => (typeof s[k] === 'string' ? (s[k] as string).trim() : ex[k])
        this.sql.exec(
          'UPDATE paver_sizes SET name = ?, dimensions = ?, price_cents = ?, fits = ?, sort = ? WHERE id = ?',
          String(pick('name')), String(pick('dimensions')),
          s.priceCents === undefined ? Number(ex.price_cents) : Math.max(0, Math.round(Number(s.priceCents))),
          String(pick('fits')),
          s.sort === undefined ? Number(ex.sort) : Math.round(Number(s.sort) || 99),
          id,
        )
        return json({ ok: true })
      }

      if (action === 'delete_paver_size') {
        this.sql.exec('DELETE FROM paver_sizes WHERE id = ?', str(body.sizeId))
        return json({ ok: true })
      }

      if (action === 'update_paver_order') {
        const o = (body.order ?? {}) as Record<string, unknown>
        const id = str(o.id)
        if (count(this.sql, 'SELECT COUNT(*) AS n FROM paver_orders WHERE id = ?', id) === 0) {
          return json({ error: 'Order not found.' }, 404)
        }
        const ex = rows(this.sql, 'SELECT * FROM paver_orders WHERE id = ?', id)[0] as SqlRow
        const STATUSES = ['ordered', 'print_done', 'cast', 'cured', 'installed']
        this.sql.exec(
          'UPDATE paver_orders SET paid = ?, production_status = ?, location = ? WHERE id = ?',
          o.paid === undefined ? Number(ex.paid) : o.paid ? 1 : 0,
          typeof o.productionStatus === 'string' && STATUSES.includes(o.productionStatus)
            ? o.productionStatus
            : String(ex.production_status),
          typeof o.location === 'string' ? o.location.trim() : String(ex.location),
          id,
        )
        return json({ ok: true })
      }

      if (action === 'delete_paver_order') {
        this.sql.exec('DELETE FROM paver_orders WHERE id = ?', str(body.orderId))
        return json({ ok: true })
      }

      if (action === 'delete_paver_interest') {
        this.sql.exec('DELETE FROM paver_interest WHERE id = ?', str(body.interestId))
        return json({ ok: true })
      }

      /* ---- volunteer tasks + slots + signups ---- */

      if (action === 'create_task' || action === 'update_task') {
        const task = (body.task ?? {}) as Record<string, unknown>
        if (action === 'create_task') {
          if (!str(task.title)) {
            return json({ error: 'A task needs a title.' }, 400)
          }
          const t = {
            id: newId('task'),
            title: str(task.title),
            description: str(task.description),
            duration: str(task.duration),
            setting: str(task.setting),
            physical: str(task.physical),
            status: 'open',
            createdAt: new Date().toISOString(),
          }
          this.sql.exec(
            'INSERT INTO tasks VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            t.id, t.title, t.description, t.duration, t.setting, t.physical,
            t.status, t.createdAt,
          )
          return json({ ok: true, task: t })
        }
        const id = str(task.id)
        if (count(this.sql, 'SELECT COUNT(*) AS n FROM tasks WHERE id = ?', id) === 0) {
          return json({ error: 'Task not found.' }, 404)
        }
        const ex = rows(this.sql, 'SELECT * FROM tasks WHERE id = ?', id)[0] as SqlRow
        const pick = (k: string) =>
          typeof task[k] === 'string' ? (task[k] as string).trim() : ex[k]
        this.sql.exec(
          'UPDATE tasks SET title = ?, description = ?, duration = ?, setting = ?, physical = ?, status = ? WHERE id = ?',
          String(pick('title')), String(pick('description')), String(pick('duration')),
          String(pick('setting')), String(pick('physical')), String(pick('status')), id,
        )
        return json({ ok: true })
      }

      if (action === 'delete_task') {
        const id = str(body.taskId)
        this.sql.exec(
          'DELETE FROM signups WHERE slot_id IN (SELECT id FROM slots WHERE task_id = ?)',
          id,
        )
        this.sql.exec('DELETE FROM slots WHERE task_id = ?', id)
        this.sql.exec('DELETE FROM tasks WHERE id = ?', id)
        return json({ ok: true })
      }

      if (action === 'create_slot') {
        const slot = (body.slot ?? {}) as Record<string, unknown>
        const taskId = str(slot.taskId)
        const startsAt = str(slot.startsAt)
        if (!taskId || !startsAt) {
          return json(
            { error: 'A time needs a date and start time.' }, 400,
          )
        }
        const capacity = Math.max(1, Math.min(50, Number(slot.capacity) || 4))
        const s = { id: newId('slot'), taskId, startsAt, capacity }
        this.sql.exec(
          'INSERT INTO slots VALUES (?, ?, ?, ?)',
          s.id, s.taskId, s.startsAt, s.capacity,
        )
        return json({ ok: true, slot: s })
      }

      if (action === 'delete_slot') {
        const id = str(body.slotId)
        this.sql.exec('DELETE FROM signups WHERE slot_id = ?', id)
        this.sql.exec('DELETE FROM slots WHERE id = ?', id)
        return json({ ok: true })
      }

      if (action === 'delete_signup') {
        this.sql.exec(
          'DELETE FROM signups WHERE id = ? AND slot_id = ?',
          str(body.signupId), str(body.slotId),
        )
        return json({ ok: true })
      }

      /* ---- this-or-that ---- */

      if (action === 'set_paused') {
        this.setMeta('voting_paused', body.paused ? '1' : '0')
        return json({ ok: true })
      }

      if (action === 'set_excluded') {
        const id = str(body.cultivarId)
        this.sql.exec('UPDATE cultivars SET excluded = ? WHERE id = ?', body.excluded ? 1 : 0, id)
        return json({ ok: true })
      }

      if (action === 'purge_activity') {
        this.sql.exec('DELETE FROM votes')
        this.sql.exec('DELETE FROM pairs')
        this.sql.exec('DELETE FROM voters')
        this.sql.exec('DELETE FROM preview_links')
        this.sql.exec('UPDATE cultivars SET elo = 1500, wins = 0, losses = 0, matchups = 0')
        return json({ ok: true })
      }

      if (action === 'create_preview_link') {
        const minted = await this.mintPreviewLink()
        // The plaintext token leaves the board exactly once, here.
        return json({
          ok: true,
          previewToken: minted.token,
          previewUrl: minted.url,
          expiresAt: minted.expiresAt,
        })
      }

      if (action === 'clear_preview') {
        this.clearPreviewData()
        return json({ ok: true })
      }

      if (action === 'reset_admin') {
        if (!(await this.setupCodeMatches(str(body.code)))) {
          return json({ error: 'That setup code isn’t right.' }, 403)
        }
        this.clearAdminCredentials()
        return json({ ok: true })
      }

      return json({ error: 'Unknown action.' }, 400)
    }

    return json({ error: 'Not found.' }, 404)
  }
}

/*
  The Durable Object shell. Wrangler instantiates this with the
  worker's env (ADMIN_SETUP_CODE arrives as a worker secret); all
  domain logic lives in SiteBoardStore above. Exported from the
  worker entry (routes/+server.ts) so the binding resolves.
*/
export class SiteBoard {
  private store: SiteBoardStore

  constructor(ctx: SiteDurableObjectState, env: SiteBoardEnv) {
    this.store = new SiteBoardStore(ctx.storage.sql, {
      setupCode: env.ADMIN_SETUP_CODE ?? '',
      resendApiKey: env.RESEND_API_KEY,
      notifyTo: env.NOTIFY_TO,
      waitUntil: (promise) => ctx.waitUntil(promise),
    })
  }

  fetch(request: Request): Promise<Response> {
    return this.store.fetch(request)
  }
}

/** Session-cookie max age (30 days) for the unified admin cookie. */
export { ADMIN_SESSION_TTL_MS }
