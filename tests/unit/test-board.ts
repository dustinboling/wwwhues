import { DatabaseSync } from 'node:sqlite'
import { SiteBoardStore, type BoardOptions, type SiteSql } from '../../server/site-board'

/** Fixture ADMIN_SETUP_CODE value for tests (never a real secret). */
export const FIXTURE_SETUP_CODE = 'fixture-setup-code-for-tests'

/** In-memory SQLite behind the SiteSql interface the store expects. */
export function createTestSql(): SiteSql {
  const db = new DatabaseSync(':memory:')
  return {
    exec<T>(query: string, ...params: Array<string | number | null>): Iterable<T> {
      const head = query.trim().slice(0, 6).toUpperCase()
      if (head === 'SELECT' || head === 'PRAGMA' || head === 'WITH') {
        return db.prepare(query).all(...params) as T[]
      }
      db.prepare(query).run(...params)
      return []
    },
  }
}

export interface TestBoard {
  store: SiteBoardStore
  /** Resend-bound mail the board attempted (via the stub fetcher). */
  mail: Array<{ url: string; body: Record<string, unknown> }>
  /** Photo-proxy upstream hits (pair-photo tests assert these). */
  photos: string[]
  /** Background promises the board scheduled (mail sends). */
  background: Array<Promise<unknown>>
}

/**
 * Fresh seeded board for tests: mail + photo traffic captured, never
 * sent. Photo upstream answers 200 bytes when the URL looks like a
 * cultivar photo, 404 otherwise.
 */
export function createTestBoard(overrides: Partial<BoardOptions> = {}): TestBoard {
  const mail: TestBoard['mail'] = []
  const photos: string[] = []
  const background: Array<Promise<unknown>> = []
  const stubFetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (url.includes('api.resend.com')) {
      mail.push({ url, body: JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown> })
      return new Response(JSON.stringify({ id: `mail-${mail.length}` }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }
    photos.push(url)
    if (url.includes('/cultivar-photos/')) {
      return new Response('fake-bytes', { status: 200, headers: { 'Content-Type': 'image/webp' } })
    }
    return new Response('nope', { status: 404 })
  }) as typeof fetch
  const store = new SiteBoardStore(createTestSql(), {
    setupCode: FIXTURE_SETUP_CODE,
    resendApiKey: 'test-key',
    notifyTo: 'park@example.com',
    fetcher: stubFetch,
    waitUntil: (promise) => {
      background.push(promise)
    },
    ...overrides,
  })
  return { store, mail, photos, background }
}

export async function settle(board: TestBoard): Promise<void> {
  await Promise.all(board.background.splice(0))
}

export interface BoardResponse {
  status: number
  data: Record<string, unknown>
}

export async function boardPost(
  board: TestBoard,
  path: string,
  body: Record<string, unknown>,
  headers: Record<string, string> = {},
): Promise<BoardResponse> {
  const res = await board.store.fetch(
    new Request(`https://board.test${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
    }),
  )
  return { status: res.status, data: (await res.json()) as Record<string, unknown> }
}

export async function boardGet(
  board: TestBoard,
  path: string,
  headers: Record<string, string> = {},
): Promise<BoardResponse> {
  const res = await board.store.fetch(new Request(`https://board.test${path}`, { headers }))
  return { status: res.status, data: (await res.json()) as Record<string, unknown> }
}

/** Run admin setup on a fresh board; returns the session token. */
export async function setupAdmin(
  board: TestBoard,
  password = 'correct-horse-123',
): Promise<string> {
  const res = await boardPost(board, '/admin/setup', {
    code: FIXTURE_SETUP_CODE,
    password,
  })
  if (res.status !== 200 || typeof res.data.sessionToken !== 'string') {
    throw new Error(`test setup failed: ${res.status} ${JSON.stringify(res.data)}`)
  }
  return res.data.sessionToken
}

/** Authed admin action shorthand. */
export function adminAction(
  board: TestBoard,
  token: string,
  body: Record<string, unknown>,
): Promise<BoardResponse> {
  return boardPost(board, '/admin/action', body, { 'X-Session': token })
}
