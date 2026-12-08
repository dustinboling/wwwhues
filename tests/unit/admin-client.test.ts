import { afterEach, describe, expect, it, vi } from 'vitest'
import { CSRF_HEADER, CSRF_VALUE } from '../../server/csrf'
import {
  adminAction,
  fetchAdminState,
  fetchAdminStatus,
  loginAdminAccount,
  logoutAdminAccount,
  setupAdminAccount,
} from '../../renderer/admin'
import { ApiError, RateLimitError } from '../../renderer/api-client'

// Admin client API mapping (Part 2): renderer/admin.tsx speaks to the
// worker's /api/admin/* routes only — status probe, setup/login,
// logout, full state, and the one action endpoint for every board
// write. fetch is stubbed; each test pins the request (method, URL,
// body, CSRF on writes) and the client's error mapping (server prose
// as-is, transport failures generic, mutations never throw).

const FAKE_CODE = 'FAKE-SETUP-CODE'
const FAKE_PASSWORD = 'fake-admin-password-123'

interface CapturedCall {
  url: string
  init: RequestInit
}

let calls: CapturedCall[] = []

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  })
}

function stubFetch(queue: Array<Response | Error>): void {
  calls = []
  const pending = [...queue]
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: unknown, init?: RequestInit): Promise<Response> => {
      calls.push({ url: String(url), init: init ?? {} })
      const item = pending.shift()
      if (item === undefined) throw new Error('fetch stub exhausted')
      if (item instanceof Error) throw item
      return item
    }),
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
})

function lastCall(): CapturedCall {
  const call = calls[calls.length - 1]
  if (call === undefined) throw new Error('fetch was never called')
  return call
}

function headersOf(call: CapturedCall): Record<string, string> {
  return (call.init.headers ?? {}) as Record<string, string>
}

describe('fetchAdminStatus', () => {
  it('GETs the pre-login probe with no CSRF header', async () => {
    stubFetch([jsonResponse({ setupDone: true, authed: false })])
    await expect(fetchAdminStatus()).resolves.toEqual({ setupDone: true, authed: false })
    const call = lastCall()
    expect(call.url).toBe('/api/admin/status')
    expect(call.init.method ?? 'GET').toBe('GET')
    expect(headersOf(call)[CSRF_HEADER]).toBeUndefined()
  })

  it('surfaces transport failure as an ApiError', async () => {
    stubFetch([new TypeError('network down')])
    const error = await fetchAdminStatus().catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(0)
  })
})

describe('setupAdminAccount', () => {
  it('POSTs the code + password with the CSRF header', async () => {
    stubFetch([jsonResponse({ ok: true })])
    await setupAdminAccount(FAKE_CODE, FAKE_PASSWORD)
    const call = lastCall()
    expect(call.url).toBe('/api/admin/setup')
    expect(call.init.method).toBe('POST')
    expect(headersOf(call)[CSRF_HEADER]).toBe(CSRF_VALUE)
    expect(JSON.parse(String(call.init.body))).toEqual({ code: FAKE_CODE, password: FAKE_PASSWORD })
  })

  it('throws the server prose on a bad code', async () => {
    stubFetch([jsonResponse({ error: 'That setup code isn’t right.' }, 403)])
    const error = await setupAdminAccount('WRONG-CODE', FAKE_PASSWORD).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).message).toBe('That setup code isn’t right.')
    expect((error as ApiError).status).toBe(403)
  })
})

describe('loginAdminAccount', () => {
  it('POSTs the one password only', async () => {
    stubFetch([jsonResponse({ ok: true })])
    await loginAdminAccount(FAKE_PASSWORD)
    const call = lastCall()
    expect(call.url).toBe('/api/admin/login')
    expect(call.init.method).toBe('POST')
    expect(headersOf(call)[CSRF_HEADER]).toBe(CSRF_VALUE)
    expect(JSON.parse(String(call.init.body))).toEqual({ password: FAKE_PASSWORD })
  })

  it('throws the server prose on a wrong password', async () => {
    stubFetch([jsonResponse({ error: 'That password isn’t right.' }, 401)])
    const error = await loginAdminAccount('wrong-password-123').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).message).toBe('That password isn’t right.')
    expect((error as ApiError).status).toBe(401)
  })
})

describe('logoutAdminAccount', () => {
  it('POSTs logout, and resolves even when the clear fails', async () => {
    stubFetch([jsonResponse({ ok: true })])
    await expect(logoutAdminAccount()).resolves.toBeUndefined()
    expect(lastCall().url).toBe('/api/admin/logout')
    expect(JSON.parse(String(lastCall().init.body))).toEqual({})

    // Best-effort: the screen flips either way.
    stubFetch([new TypeError('network down')])
    await expect(logoutAdminAccount()).resolves.toBeUndefined()
    stubFetch([jsonResponse({ error: 'boom' }, 500)])
    await expect(logoutAdminAccount()).resolves.toBeUndefined()
  })
})

describe('fetchAdminState', () => {
  it('GETs the full dashboard state', async () => {
    const probe = { setupDone: true, authed: true, overview: { visitors: 1 } }
    stubFetch([jsonResponse(probe)])
    await expect(fetchAdminState()).resolves.toEqual(probe)
    expect(lastCall().url).toBe('/api/admin/state')
  })

  it('surfaces the 401 mid-session shape untouched', async () => {
    stubFetch([jsonResponse({ error: 'Not signed in.' }, 401)])
    const error = await fetchAdminState().catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(401)
    expect((error as ApiError).message).toBe('Not signed in.')
  })
})

describe('adminAction', () => {
  it('POSTs the action body and returns the response extras', async () => {
    stubFetch([jsonResponse({ ok: true, id: 'event-9' })])
    const body = { action: 'save_event', event: { title: 'Bed Build Day' } }
    await expect(adminAction(body)).resolves.toEqual({ ok: true, data: { ok: true, id: 'event-9' } })
    const call = lastCall()
    expect(call.url).toBe('/api/admin/action')
    expect(call.init.method).toBe('POST')
    expect(headersOf(call)[CSRF_HEADER]).toBe(CSRF_VALUE)
    expect(JSON.parse(String(call.init.body))).toEqual(body)
  })

  it('returns the server prose on a rejected write, never throws', async () => {
    stubFetch([jsonResponse({ error: 'That gathering is full.' }, 400)])
    await expect(adminAction({ action: 'save_event' })).resolves.toEqual({
      ok: false,
      error: 'That gathering is full.',
    })
  })

  it('keeps the rate-limit message so the form can show the wait', async () => {
    stubFetch([jsonResponse({ error: 'Too many attempts — try again in a minute.' }, 429, { 'Retry-After': '60' })])
    const result = await adminAction({ action: 'save_event' })
    expect(result).toEqual({ ok: false, error: 'Too many attempts — try again in a minute.' })
    // The typed error still exists beneath the mapping (form layer parity).
    stubFetch([jsonResponse({ error: 'Slow down.' }, 429, { 'Retry-After': '30' })])
    const error = await fetchAdminState().catch((e: unknown) => e)
    expect(error).toBeInstanceOf(RateLimitError)
    expect((error as RateLimitError).retryAfter).toBe(30)
  })

  it('maps transport failure to the generic line', async () => {
    stubFetch([new TypeError('network down')])
    await expect(adminAction({ action: 'save_event' })).resolves.toEqual({
      ok: false,
      error: 'Can’t reach Hues right now — check your connection and try again.',
    })
  })

  it('maps an unreadable success body to the generic line, never throws', async () => {
    stubFetch([new Response('not json{{{', { status: 200, headers: { 'Content-Type': 'application/json' } })])
    await expect(adminAction({ action: 'save_event' })).resolves.toEqual({
      ok: false,
      error: 'Something went wrong — please try again.',
    })
  })
})
