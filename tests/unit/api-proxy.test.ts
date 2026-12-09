import { describe, expect, it } from 'vitest'
import { createApp } from '../../server/api'
import { CSRF_HEADER, CSRF_VALUE } from '../../server/csrf'
import { resolveRedirect } from '../../server/redirects'
import {
  adminAction,
  boardPost,
  createTestBoard,
  setupAdmin,
  type TestBoard,
} from './test-board'

// Endpoint-shape contract through app.request() against a real
// SiteBoard: same public paths, same responses, cookies byte-identical,
// guards enforced. Every converted public route is covered here.

const JSON_HEADERS = { 'Content-Type': 'application/json' }

function postInit(body: Record<string, unknown>, extra: Record<string, string> = {}): RequestInit {
  return {
    method: 'POST',
    headers: { ...JSON_HEADERS, [CSRF_HEADER]: CSRF_VALUE, ...extra },
    body: JSON.stringify(body),
  }
}

function setCookies(res: Response): string[] {
  const splitter = (res.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie
  if (typeof splitter === 'function') return splitter.call(res.headers)
  const single = res.headers.get('Set-Cookie')
  return single === null ? [] : [single]
}

function adminCookie(res: Response): string | null {
  for (const cookie of setCookies(res)) {
    const match = cookie.match(/^hues_admin=([^;]+)/)
    if (match?.[1]) return match[1]
  }
  return null
}

async function setupViaApi(board: TestBoard): Promise<string> {
  const token = await setupAdmin(board)
  return token
}

describe('account routes', () => {
  it('signup sets the SSO cookie, expires the legacy duplicate, and clears the voter session', async () => {
    const board = createTestBoard()
    const app = createApp({ env: {}, board: () => (request) => board.store.fetch(request) })
    const res = await app.request(
      'https://hues.flowers/api/account/signup',
      postInit({ name: 'Ada', email: 'ada@example.com', phone: '(541) 555-0123' }),
    )
    expect(res.status).toBe(200)
    const data = (await res.json()) as { ok: boolean; visitor: Record<string, string> }
    expect(data.ok).toBe(true)
    expect(data.visitor).toMatchObject({
      name: 'Ada',
      email: 'ada@example.com',
      phone: '+15415550123',
    })
    const cookies = setCookies(res)
    expect(cookies).toHaveLength(3)
    expect(cookies[0]).toContain('hues_account=')
    expect(cookies[0]).toContain('Domain=.hues.flowers')
    expect(cookies[0]).toContain('HttpOnly')
    expect(cookies[0]).toContain('Secure')
    expect(cookies[0]).toContain('SameSite=Lax')
    expect(cookies[0]).toContain(`Max-Age=${90 * 24 * 60 * 60}`)
    expect(cookies[1]).toBe('hues_account=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax')
    expect(cookies[2]).toContain('tot_voter=; Path=/; Domain=.hues.flowers; Max-Age=0')
  })

  it('passes the 409 split-pair case through untouched (status + body, no cookies)', async () => {
    const board = createTestBoard()
    await boardPost(board, '/account/signup', {
      name: 'Ada',
      email: 'ada@example.com',
      phone: '(541) 555-0123',
    })
    await boardPost(board, '/account/signup', {
      name: 'Bo',
      email: 'bo@example.com',
      phone: '(541) 555-0456',
    })
    const app = createApp({ env: {}, board: () => (request) => board.store.fetch(request) })
    const res = await app.request(
      'https://hues.flowers/api/account/signup',
      postInit({ name: 'Ada', email: 'ada@example.com', phone: '(541) 555-0456' }),
    )
    expect(res.status).toBe(409)
    const data = (await res.json()) as { error: string }
    expect(data.error).toContain('two different accounts')
    expect(setCookies(res)).toHaveLength(0)
  })

  it('signin with the matching pair signs in; the wrong pair 401s', async () => {
    const board = createTestBoard()
    await boardPost(board, '/account/signup', {
      name: 'Ada',
      email: 'ada@example.com',
      phone: '(541) 555-0123',
    })
    const app = createApp({ env: {}, board: () => (request) => board.store.fetch(request) })
    const bad = await app.request(
      'https://hues.flowers/api/account/signin',
      postInit({ email: 'ada@example.com', phone: '(541) 555-9999' }),
    )
    expect(bad.status).toBe(401)
    const good = await app.request(
      'https://hues.flowers/api/account/signin',
      postInit({ email: 'ada@example.com', phone: '(541) 555-0123' }),
    )
    expect(good.status).toBe(200)
    expect(setCookies(good)).toHaveLength(3)
  })

  it('signout revokes server-side and clears every session cookie', async () => {
    const board = createTestBoard()
    const app = createApp({ env: {}, board: () => (request) => board.store.fetch(request) })
    const signup = await app.request(
      'https://hues.flowers/api/account/signup',
      postInit({ name: 'Ada', email: 'ada@example.com', phone: '(541) 555-0123' }),
    )
    const token = setCookies(signup)[0]?.match(/^hues_account=([^;]+)/)?.[1] ?? ''
    expect(token).not.toBe('')
    const res = await app.request('https://hues.flowers/api/account/signout', {
      method: 'POST',
      headers: { [CSRF_HEADER]: CSRF_VALUE, Cookie: `hues_account=${token}` },
    })
    expect(res.status).toBe(200)
    const cookies = setCookies(res)
    expect(cookies).toHaveLength(3)
    expect(cookies.some((c) => c.startsWith('hues_account=; Path=/; Domain=.hues.flowers; Max-Age=0'))).toBe(true)
    expect(cookies.some((c) => c.startsWith('hues_account=; Path=/; Max-Age=0'))).toBe(true)
    expect(cookies.some((c) => c.startsWith('tot_voter='))).toBe(true)
    // Revoked: the token no longer identifies anyone.
    const me = await app.request('https://hues.flowers/api/account/me', {
      headers: { Cookie: `hues_account=${token}` },
    })
    expect(me.status).toBe(401)
  })

  it('me maps the cookie to the session and answers 401 without one', async () => {
    const board = createTestBoard()
    const app = createApp({ env: {}, board: () => (request) => board.store.fetch(request) })
    const signup = await app.request(
      'https://hues.flowers/api/account/signup',
      postInit({ name: 'Ada', email: 'ada@example.com', phone: '(541) 555-0123' }),
    )
    const token = setCookies(signup)[0]?.match(/^hues_account=([^;]+)/)?.[1] ?? ''
    const authed = await app.request('https://hues.flowers/api/account/me', {
      headers: { Cookie: `hues_account=${token}` },
    })
    expect(authed.status).toBe(200)
    expect(((await authed.json()) as { visitor: { name: string } }).visitor.name).toBe('Ada')
    expect(authed.headers.get('Cache-Control')).toBe('private, no-cache')
    const anon = await app.request('https://hues.flowers/api/account/me')
    expect(anon.status).toBe(401)
  })

  it('update edits the signed-in visitor and 401s without a session', async () => {
    const board = createTestBoard()
    const app = createApp({ env: {}, board: () => (request) => board.store.fetch(request) })
    const anon = await app.request(
      'https://hues.flowers/api/account/update',
      postInit({ name: 'Nobody' }),
    )
    expect(anon.status).toBe(401)
    const signup = await app.request(
      'https://hues.flowers/api/account/signup',
      postInit({ name: 'Ada', email: 'ada@example.com', phone: '(541) 555-0123' }),
    )
    const token = setCookies(signup)[0]?.match(/^hues_account=([^;]+)/)?.[1] ?? ''
    const res = await app.request(
      'https://hues.flowers/api/account/update',
      postInit({ name: 'Ada L.' }, { Cookie: `hues_account=${token}` }),
    )
    expect(res.status).toBe(200)
    expect(((await res.json()) as { visitor: { name: string } }).visitor.name).toBe('Ada L.')
  })
})

describe('public writes', () => {
  const signupBody = { slotId: 'slot-tuber-1', name: 'Bo', email: 'bo@x.com' }

  it('volunteer signup lands when no Turnstile secret is configured (dev path)', async () => {
    const board = createTestBoard()
    const app = createApp({ env: {}, board: () => (request) => board.store.fetch(request) })
    const res = await app.request(
      'https://hues.flowers/api/volunteer/signup',
      postInit(signupBody),
    )
    expect(res.status).toBe(200)
    const state = await app.request('https://hues.flowers/api/volunteer/public-state')
    expect(((await state.json()) as { counts: Record<string, number> }).counts['slot-tuber-1']).toBe(1)
  })

  it('enforces Siteverify before the write when the secret is set', async () => {
    const board = createTestBoard()
    const fetcher = (async (input: string | URL | Request) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      if (url.includes('challenges.cloudflare.com')) {
        return new Response(JSON.stringify({ success: false }), {
          headers: { 'Content-Type': 'application/json' },
        })
      }
      throw new Error('test bug: unexpected fetch')
    }) as typeof fetch
    const app = createApp({
      env: { TURNSTILE_SECRET_KEY: 'secret' },
      fetcher,
      board: () => (request) => board.store.fetch(request),
    })
    const res = await app.request(
      'https://hues.flowers/api/volunteer/signup',
      postInit({ ...signupBody, turnstileToken: 'bad-token' }),
    )
    expect(res.status).toBe(403)
    const state = await app.request('https://hues.flowers/api/volunteer/public-state')
    expect(((await state.json()) as { counts: Record<string, number> }).counts['slot-tuber-1'] ?? 0).toBe(0)
  })

  it('accepts the write when Siteverify succeeds', async () => {
    const board = createTestBoard()
    const fetcher = (async (input: string | URL | Request) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      if (url.includes('challenges.cloudflare.com')) {
        return new Response(JSON.stringify({ success: true }), {
          headers: { 'Content-Type': 'application/json' },
        })
      }
      throw new Error('test bug: unexpected fetch')
    }) as typeof fetch
    const app = createApp({
      env: { TURNSTILE_SECRET_KEY: 'secret' },
      fetcher,
      board: () => (request) => board.store.fetch(request),
    })
    const res = await app.request(
      'https://hues.flowers/api/play/sponsor',
      postInit({
        itemId: 'item-dahlia-bed',
        plaqueType: 'dedication',
        plaqueText: 'For June',
        passHolder: 'June Appleseed',
        email: 'june@example.com',
        turnstileToken: 'good',
      }),
    )
    expect(res.status).toBe(200)
  })

  it('serves every play write through the same gate', async () => {
    const board = createTestBoard()
    const token = await setupViaApi(board)
    const created = await adminAction(board, token, {
      action: 'create_event',
      event: { title: 'Bulb Day', date: '2027-04-10' },
    })
    const eventId = (created.data.event as { id: string }).id
    const size = await adminAction(board, token, {
      action: 'create_paver_size',
      size: { name: 'Large' },
    })
    const sizeId = (size.data.size as { id: string }).id
    const app = createApp({ env: {}, board: () => (request) => board.store.fetch(request) })
    const writes: Array<[string, Record<string, unknown>]> = [
      ['/api/play/rsvp', { eventId, name: 'Bo', email: 'bo@x.com' }],
      [
        '/api/play/sponsor',
        {
          itemId: 'item-dahlia-bed',
          plaqueType: 'own name',
          plaqueText: 'Bo',
          passHolder: 'Bo Baxter',
          email: 'bo@x.com',
        },
      ],
      ['/api/play/item-interest', { itemId: 'item-fruit-tree', name: 'Bo', email: 'bo@x.com' }],
      [
        '/api/play/paver-order',
        { sizeId, choice: 'text', printName: 'Bo', contactName: 'Bo', email: 'bo@x.com' },
      ],
      ['/api/play/paver-interest', { name: 'Bo', email: 'bo@x.com', interest: 'text' }],
    ]
    for (const [route, body] of writes) {
      const res = await app.request(`https://hues.flowers${route}`, postInit(body))
      expect(res.status, route).toBe(200)
    }
  })

  it('rejects invalid JSON with 400', async () => {
    const board = createTestBoard()
    const app = createApp({ env: {}, board: () => (request) => board.store.fetch(request) })
    const res = await app.request('https://hues.flowers/api/play/rsvp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', [CSRF_HEADER]: CSRF_VALUE },
      body: 'not-json{{{',
    })
    expect(res.status).toBe(400)
  })

  it('serves public-state with the edge freshness TTLs', async () => {
    const board = createTestBoard()
    const app = createApp({ env: {}, board: () => (request) => board.store.fetch(request) })
    for (const route of ['/api/play/public-state', '/api/volunteer/public-state']) {
      const res = await app.request(`https://hues.flowers${route}`)
      expect(res.status, route).toBe(200)
      expect(res.headers.get('Cache-Control')).toBe('public, max-age=60, stale-while-revalidate=300')
    }
    const play = (await (
      await app.request('https://hues.flowers/api/play/public-state')
    ).json()) as { items: unknown[]; events: unknown[]; paverSizes: unknown[] }
    expect(play.items).toHaveLength(4)
    expect(play.events).toHaveLength(0)
    expect(play.paverSizes).toHaveLength(0)
  })

  it('maps a failing board to 502 with retry semantics', async () => {
    const app = createApp({
      env: {},
      board: () => () => Promise.reject(new Error('down')),
    })
    const res = await app.request('https://hues.flowers/api/play/public-state')
    expect(res.status).toBe(502)
    const data = (await res.json()) as { error: string }
    expect(data.error).toContain('try again')
  })
})

describe('admin API (one sign-in)', () => {
  it('reports setup/login states on the status probe', async () => {
    const board = createTestBoard()
    const app = createApp({ env: {}, board: () => (request) => board.store.fetch(request) })
    const fresh = await app.request('https://hues.flowers/api/admin/status')
    expect(await fresh.json()).toEqual({ setupDone: false, authed: false })
    const setup = await app.request(
      'https://hues.flowers/api/admin/setup',
      postInit({ code: 'fixture-setup-code-for-tests', password: 'one-password-123' }),
    )
    expect(setup.status).toBe(200)
    const cookie = adminCookie(setup)
    expect(cookie).not.toBe(null)
    const anon = await app.request('https://hues.flowers/api/admin/status')
    expect(await anon.json()).toEqual({ setupDone: true, authed: false })
    const authed = await app.request('https://hues.flowers/api/admin/status', {
      headers: { Cookie: `hues_admin=${cookie}` },
    })
    expect(await authed.json()).toEqual({ setupDone: true, authed: true })
  })

  it('setup rejects bad codes; login sets the host-only admin cookie; logout clears it', async () => {
    const board = createTestBoard()
    const app = createApp({ env: {}, board: () => (request) => board.store.fetch(request) })
    const badSetup = await app.request(
      'https://hues.flowers/api/admin/setup',
      postInit({ code: 'wrong', password: 'one-password-123' }),
    )
    expect(badSetup.status).toBe(403)
    expect(setCookies(badSetup)).toHaveLength(0)
    await app.request(
      'https://hues.flowers/api/admin/setup',
      postInit({ code: 'fixture-setup-code-for-tests', password: 'one-password-123' }),
    )
    const badLogin = await app.request(
      'https://hues.flowers/api/admin/login',
      postInit({ password: 'wrong-password-123' }),
    )
    expect(badLogin.status).toBe(403)
    const login = await app.request(
      'https://hues.flowers/api/admin/login',
      postInit({ password: 'one-password-123' }),
    )
    expect(login.status).toBe(200)
    const cookies = setCookies(login)
    expect(cookies).toHaveLength(1)
    expect(cookies[0]).toContain('hues_admin=')
    expect(cookies[0]).toContain('HttpOnly')
    expect(cookies[0]).not.toContain('Domain=')
    const logout = await app.request('https://hues.flowers/api/admin/logout', postInit({}))
    expect(setCookies(logout)[0]).toContain('hues_admin=; Path=/; Max-Age=0')
  })

  it('serves the unified state and actions behind the session only', async () => {
    const board = createTestBoard()
    const app = createApp({ env: {}, board: () => (request) => board.store.fetch(request) })
    const anonState = await app.request('https://hues.flowers/api/admin/state')
    expect(anonState.status).toBe(401)
    const anonAction = await app.request(
      'https://hues.flowers/api/admin/action',
      postInit({ action: 'create_event', event: { title: 'x', date: '2027-01-01' } }),
    )
    expect(anonAction.status).toBe(401)
    const setup = await app.request(
      'https://hues.flowers/api/admin/setup',
      postInit({ code: 'fixture-setup-code-for-tests', password: 'one-password-123' }),
    )
    const cookie = `hues_admin=${adminCookie(setup)}`
    const state = await app.request('https://hues.flowers/api/admin/state', {
      headers: { Cookie: cookie },
    })
    expect(state.status).toBe(200)
    const data = (await state.json()) as {
      overview: Record<string, number>
      play: object
      volunteer: object
      thisorthat: object
      visitors: unknown[]
    }
    expect(data.overview.volunteerTasks).toBe(4)
    expect(data.visitors).toEqual([])
    const created = await app.request(
      'https://hues.flowers/api/admin/action',
      postInit({ action: 'create_event', event: { title: 'Bulb Day', date: '2027-04-10' } }, { Cookie: cookie }),
    )
    expect(created.status).toBe(200)
  })

  it('maintenance reset-admin recovers a lost password without a session', async () => {
    const board = createTestBoard()
    const app = createApp({ env: {}, board: () => (request) => board.store.fetch(request) })
    await app.request(
      'https://hues.flowers/api/admin/setup',
      postInit({ code: 'fixture-setup-code-for-tests', password: 'one-password-123' }),
    )
    // Wrong code: the board's 403 passes through verbatim.
    const bad = await app.request(
      'https://hues.flowers/api/admin/maintenance/reset-admin',
      postInit({ code: 'wrong' }),
    )
    expect(bad.status).toBe(403)
    expect((await bad.json()) as unknown).toEqual({ error: 'That setup code isn’t right.' })
    // Correct code post-setup: no session needed, credentials clear.
    const reset = await app.request(
      'https://hues.flowers/api/admin/maintenance/reset-admin',
      postInit({ code: 'fixture-setup-code-for-tests' }),
    )
    expect(reset.status).toBe(200)
    expect((await reset.json()) as unknown).toEqual({ ok: true })
    const status = await app.request('https://hues.flowers/api/admin/status')
    expect(await status.json()).toEqual({ setupDone: false, authed: false })
    // The recovery path is real: setup works again with a new password.
    const again = await app.request(
      'https://hues.flowers/api/admin/setup',
      postInit({ code: 'fixture-setup-code-for-tests', password: 'new-password-123' }),
    )
    expect(again.status).toBe(200)
  })

  it('maintenance purge clears activity pre-setup only', async () => {
    const board = createTestBoard()
    await boardPost(board, '/account/signup', {
      name: 'Ada',
      email: 'ada@example.com',
      phone: '(541) 555-0123',
    })
    const app = createApp({ env: {}, board: () => (request) => board.store.fetch(request) })
    // Wrong code: the board's 403 passes through verbatim.
    const bad = await app.request(
      'https://hues.flowers/api/admin/maintenance/purge',
      postInit({ code: 'wrong' }),
    )
    expect(bad.status).toBe(403)
    expect((await bad.json()) as unknown).toEqual({ error: 'That setup code isn’t right.' })
    // Correct code pre-setup: activity clears, seeds come back.
    const purge = await app.request(
      'https://hues.flowers/api/admin/maintenance/purge',
      postInit({ code: 'fixture-setup-code-for-tests' }),
    )
    expect(purge.status).toBe(200)
    expect((await purge.json()) as unknown).toEqual({ ok: true })
    const setup = await app.request(
      'https://hues.flowers/api/admin/setup',
      postInit({ code: 'fixture-setup-code-for-tests', password: 'one-password-123' }),
    )
    const cookie = `hues_admin=${adminCookie(setup)}`
    const state = await app.request('https://hues.flowers/api/admin/state', {
      headers: { Cookie: cookie },
    })
    expect((await state.json()) as { overview: { visitors: number } }).toMatchObject({
      overview: { visitors: 0 },
    })
    // Post-setup the board refuses; the 400 passes through verbatim.
    const refused = await app.request(
      'https://hues.flowers/api/admin/maintenance/purge',
      postInit({ code: 'fixture-setup-code-for-tests' }),
    )
    expect(refused.status).toBe(400)
    expect((await refused.json()) as unknown).toEqual({ error: 'Setup is already complete.' })
  })

  it('maintenance routes are POST-only and forward the body verbatim', async () => {
    const board = createTestBoard()
    const app = createApp({ env: {}, board: () => (request) => board.store.fetch(request) })
    for (const route of ['/api/admin/maintenance/reset-admin', '/api/admin/maintenance/purge']) {
      const get = await app.request(`https://hues.flowers${route}`)
      expect(get.status, route).toBe(404)
      expect((await get.json()) as unknown).toEqual({ error: 'Not found.' })
    }
    // Stub board: whatever status/body it returns, the proxy repeats.
    for (const route of ['/api/admin/maintenance/reset-admin', '/api/admin/maintenance/purge']) {
      const seen: { path: string; body: unknown }[] = []
      const stub = createApp({
        env: {},
        board: () => async (request) => {
          seen.push({ path: new URL(request.url).pathname, body: await request.json() })
          return new Response(JSON.stringify({ echoed: true }), {
            status: 418,
            headers: { 'Content-Type': 'application/json' },
          })
        },
      })
      const sent = { code: 'fixture-setup-code-for-tests', extra: 'kept' }
      const res = await stub.request(`https://hues.flowers${route}`, postInit(sent))
      expect(res.status, route).toBe(418)
      expect((await res.json()) as unknown).toEqual({ echoed: true })
      expect(seen[0]?.path).toBe(route.slice('/api'.length))
      expect(seen[0]?.body).toEqual(sent)
    }
  })

  it('maintenance routes keep the CSRF gate', async () => {
    const app = createApp({
      env: {},
      board: () => (request) => createTestBoard().store.fetch(request),
    })
    for (const route of ['/api/admin/maintenance/reset-admin', '/api/admin/maintenance/purge']) {
      const res = await app.request(`https://hues.flowers${route}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: 'fixture-setup-code-for-tests' }),
      })
      expect(res.status, route).toBe(403)
    }
  })

  it('plaques CSV needs auth and keeps its download headers', async () => {
    const board = createTestBoard()
    const app = createApp({ env: {}, board: () => (request) => board.store.fetch(request) })
    const anon = await app.request('https://hues.flowers/api/admin/plaques.csv')
    expect(anon.status).toBe(401)
    const setup = await app.request(
      'https://hues.flowers/api/admin/setup',
      postInit({ code: 'fixture-setup-code-for-tests', password: 'one-password-123' }),
    )
    const authed = await app.request('https://hues.flowers/api/admin/plaques.csv', {
      headers: { Cookie: `hues_admin=${adminCookie(setup)}` },
    })
    expect(authed.status).toBe(200)
    expect(authed.headers.get('Content-Type')).toContain('text/csv')
    expect(authed.headers.get('Content-Disposition')).toContain('hues-play-plaques.csv')
  })
})

describe('this-or-that routes', () => {
  it('enters, pairs, and votes through the worker paths', async () => {
    const board = createTestBoard()
    const app = createApp({ env: {}, board: () => (request) => board.store.fetch(request) })
    const enter = await app.request(
      'https://hues.flowers/api/thisorthat/enter',
      postInit({ name: 'Vi', phone: '(541) 555-0100' }),
    )
    expect(enter.status).toBe(200)
    const voter = ((await enter.json()) as { voterSessionToken: string }).voterSessionToken
    const pair = await app.request('https://hues.flowers/api/thisorthat/next-pair', {
      headers: { 'X-Voter-Session': voter },
    })
    expect(pair.status).toBe(200)
    expect((await pair.clone().json()) as object).toHaveProperty('token')
    const pairToken = ((await pair.json()) as { token: string }).token
    const vote = await app.request(
      'https://hues.flowers/api/thisorthat/vote',
      postInit({ token: pairToken, winnerSlot: 'a' }, { 'X-Voter-Session': voter }),
    )
    expect(vote.status).toBe(200)
    const mine = await app.request('https://hues.flowers/api/thisorthat/my-list', {
      headers: { 'X-Voter-Session': voter },
    })
    expect(((await mine.json()) as { totalPicks: number }).totalPicks).toBe(1)
  })

  it('accepts the voter session from the parent-domain cookie too', async () => {
    const board = createTestBoard()
    const app = createApp({ env: {}, board: () => (request) => board.store.fetch(request) })
    const enter = await app.request(
      'https://hues.flowers/api/thisorthat/enter',
      postInit({ name: 'Vi', phone: '(541) 555-0100' }),
    )
    const voter = ((await enter.json()) as { voterSessionToken: string }).voterSessionToken
    const me = await app.request('https://hues.flowers/api/thisorthat/me', {
      headers: { Cookie: `tot_voter=${voter}` },
    })
    expect(((await me.json()) as { authed: boolean }).authed).toBe(true)
  })

  it('serves pair photos as bytes and 404s unknown pairs', async () => {
    const board = createTestBoard()
    const app = createApp({ env: {}, board: () => (request) => board.store.fetch(request) })
    const missing = await app.request('https://hues.flowers/api/thisorthat/pair-photo/nope/a')
    expect(missing.status).toBe(404)
    const enter = await app.request(
      'https://hues.flowers/api/thisorthat/enter',
      postInit({ name: 'Vi', phone: '(541) 555-0100' }),
    )
    const voter = ((await enter.json()) as { voterSessionToken: string }).voterSessionToken
    const pair = await app.request('https://hues.flowers/api/thisorthat/next-pair', {
      headers: { 'X-Voter-Session': voter },
    })
    const pairToken = ((await pair.json()) as { token: string }).token
    const photo = await app.request(`https://hues.flowers/api/thisorthat/pair-photo/${pairToken}/a`)
    expect(photo.status).toBe(200)
    expect(photo.headers.get('Content-Type')).toContain('image/')
    expect(board.photos).toHaveLength(1)
  })
})

describe('guards + routing', () => {
  function testApp(board: TestBoard) {
    return createApp({ env: {}, board: () => (request) => board.store.fetch(request) })
  }

  it('rejects writes without the CSRF header (403)', async () => {
    const app = testApp(createTestBoard())
    const res = await app.request('https://hues.flowers/api/account/signout', { method: 'POST' })
    expect(res.status).toBe(403)
  })

  it('rejects forged origins and cross-site fetch metadata', async () => {
    const app = testApp(createTestBoard())
    const badOrigin = await app.request(
      'https://hues.flowers/api/account/signout',
      postInit({}, { Origin: 'https://evil.example' }),
    )
    expect(badOrigin.status).toBe(403)
    const badSite = await app.request(
      'https://hues.flowers/api/account/signout',
      postInit({}, { 'Sec-Fetch-Site': 'cross-site' }),
    )
    expect(badSite.status).toBe(403)
    const sameOrigin = await app.request(
      'https://hues.flowers/api/account/signout',
      postInit({}, { Origin: 'https://hues.flowers', 'Sec-Fetch-Site': 'same-origin' }),
    )
    expect(sameOrigin.status).toBe(200)
  })

  it('rate-limits admin auth hardest: 5 per 15 minutes, then 429 + Retry-After', async () => {
    let now = 1_000_000
    const board = createTestBoard()
    await setupViaApi(board)
    const app = createApp({
      env: {},
      clock: () => now,
      board: () => (request) => board.store.fetch(request),
    })
    for (let i = 0; i < 5; i += 1) {
      const res = await app.request(
        'https://hues.flowers/api/admin/login',
        postInit({ password: 'wrong' }, { 'CF-Connecting-IP': '9.9.9.9' }),
      )
      expect(res.status).toBe(403)
    }
    const limited = await app.request(
      'https://hues.flowers/api/admin/login',
      postInit({ password: 'wrong' }, { 'CF-Connecting-IP': '9.9.9.9' }),
    )
    expect(limited.status).toBe(429)
    expect(limited.headers.get('Retry-After')).toBe('900')
    const data = (await limited.json()) as { error: string }
    expect(data.error).toContain('Too many attempts')
    // Another IP is unaffected; the window reset re-admits the first.
    const other = await app.request(
      'https://hues.flowers/api/admin/login',
      postInit({ password: 'wrong' }, { 'CF-Connecting-IP': '8.8.8.8' }),
    )
    expect(other.status).toBe(403)
    now += 901_000
    const reset = await app.request(
      'https://hues.flowers/api/admin/login',
      postInit({ password: 'wrong' }, { 'CF-Connecting-IP': '9.9.9.9' }),
    )
    expect(reset.status).toBe(403)
  })

  it('serves legacy redirects in one hop with the query dropped', async () => {
    const app = testApp(createTestBoard())
    const res = await app.request('https://hues.flowers/m/visit?full=1')
    expect(res.status).toBe(301)
    expect(res.headers.get('Location')).toBe('/visit')
    const cross = await app.request('https://hues.flowers/m/arcade/match')
    expect(cross.status).toBe(302)
    expect(cross.headers.get('Location')).toBe('https://dahliamatch.hues.flowers')
    const retired = await app.request('https://hues.flowers/play/admin')
    expect(retired.status).toBe(301)
    expect(retired.headers.get('Location')).toBe('/admin')
  })

  it('sends the retired per-board admin pages to /admin in one hop', async () => {
    // Task §5: old /arcade/admin and /volunteer/admin bookmarks land on
    // the dashboard. One hop — the Location is the final /admin, never
    // an intermediate — with the query dropped.
    const app = testApp(createTestBoard())
    for (const path of ['/arcade/admin', '/volunteer/admin']) {
      const res = await app.request(`https://hues.flowers${path}?full=1`)
      expect(res.status).toBe(301)
      expect(res.headers.get('Location')).toBe('/admin')
    }
    // The dashboard itself is not a redirect.
    expect(resolveRedirect('/admin')).toBeNull()
  })

  it('canonicalizes scheme and host in one hop', async () => {
    const app = testApp(createTestBoard())
    const scheme = await app.request('http://hues.flowers/visit')
    expect(scheme.status).toBe(301)
    expect(scheme.headers.get('Location')).toBe('https://hues.flowers/visit')
    const host = await app.request('https://www.hues.flowers/visit')
    expect(host.status).toBe(301)
    expect(host.headers.get('Location')).toBe('https://hues.flowers/visit')
  })

  it('404s /api misses as JSON, never the shell', async () => {
    const app = testApp(createTestBoard())
    const res = await app.request('https://hues.flowers/api/nope')
    expect(res.status).toBe(404)
    expect((await res.json()) as unknown).toEqual({ error: 'Not found.' })
  })

  it('sets the security suite on worker responses', async () => {
    const app = testApp(createTestBoard())
    const res = await app.request('https://hues.flowers/api/play/public-state')
    const csp = res.headers.get('Content-Security-Policy') ?? ''
    expect(csp).toContain("default-src 'self'")
    expect(csp).toContain('https://challenges.cloudflare.com')
    // X1: the Worker path agrees with _headers — connect-src carries the
    // media origin so the worker's own fetch() calls are allowed it.
    expect(csp).toContain("connect-src 'self' https://media.hues.flowers")
    // GA4 (Dustin 2026-12-09): the tag loader + measurement origins.
    expect(csp).toContain('https://www.googletagmanager.com')
    expect(csp).toContain('https://www.google-analytics.com')
    expect(csp).toContain('https://region1.google-analytics.com')
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(res.headers.get('X-Frame-Options')).toBe('DENY')
    expect(res.headers.get('Strict-Transport-Security')).toContain('max-age=31536000')
  })
})
