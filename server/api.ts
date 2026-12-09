// The hues.flowers Worker app: Hono routes for canonicalization,
// legacy redirects, and the /api server (architecture-plan §1a.4, §2.1).
//
// Order inside +server.ts (vike(app) runs first, installing Vike's
// handler last, after these routes): scheme/host canonicalization →
// legacy 301/302s → /api → Vike fallthrough (SPA shells / 404,
// never the shell with 200 for an /api miss — those 404 as JSON here).
//
// One database: every /api route is served by the SiteBoard, the
// single Durable Object in this worker (server/site-board.ts). Pure
// factory: registerApp() takes an (optional) env + fetch + clock +
// board resolver so the whole server is unit-testable in Node;
// +server.ts only binds the worker bindings. Handlers merge injected
// env with c.env (worker bindings win), so tests inject and
// production reads wrangler bindings.

import { Hono } from 'hono'
import type { Context } from 'hono'
import { buildSecurityHeaders } from '@hues/ui'
import { checkCsrf } from './csrf'
import {
  ACCOUNT_COOKIE,
  ADMIN_COOKIE,
  GAME_VOTER_COOKIE,
  accountSessionCookie,
  adminSessionCookie,
  appendSetCookie,
  expireAccountCookie,
  expireAdminCookie,
  expireGameVoterCookie,
  expireHostAccountCookie,
  readCookie,
} from './cookies'
import { RATE_LIMITS, RATE_LIMIT_MESSAGE, clientIp, createRateLimiter, type Clock } from './rate-limit'
import { resolveRedirect } from './redirects'
import { TURNSTILE_MESSAGE, verifyTurnstile } from './turnstile'

/** Production hosts: everything else canonicalizes to the apex. */
const CANONICAL_HOST = 'hues.flowers'

const CANONICAL_HOSTS = new Set([
  'hues.flowers',
  'huesflowers.com',
  'www.huesflowers.com',
  'www.hues.flowers',
])

function isLocal(request: Request): boolean {
  const host = new URL(request.url).hostname
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]'
}

/** Minimal shape of the SITE_BOARD Durable Object binding. */
export interface SiteBoardBinding {
  idFromName(name: string): unknown
  get(id: unknown): { fetch(request: Request): Promise<Response> }
}

export interface AppEnv {
  SITE_BOARD?: SiteBoardBinding
  TURNSTILE_SECRET_KEY?: string
}

/** One board call: a Request to an internal /<domain>/* path. */
export type BoardFetch = (request: Request) => Promise<Response>

export interface AppDeps {
  env: AppEnv
  fetcher?: typeof fetch
  clock?: Clock
  /**
   * Board resolver by env. Tests inject an in-process SiteBoardStore
   * here; production (+server.ts) dispatches to the SITE_BOARD stub.
   */
  board?: (env: AppEnv) => BoardFetch
}

export function securityHeadersForWorker(): Record<string, string> {
  // Same suite as the static _headers file (generated from this same
  // module): one policy, two serving paths (SecOps #1). HSTS carries the
  // full one-year max-age since the 2026-12-01 production cutover (the
  // 300-second staging ramp is over), still without includeSubDomains;
  // Turnstile sources are allowlisted because every public write
  // carries its widget.
  return buildSecurityHeaders({
    mediaDomain: 'https://media.hues.flowers',
    allowTurnstile: true,
    // Google Analytics 4 (Dustin 2026-12-09): the tag loader + measurement
    // origins for the hues.flowers SPA.
    allowGoogleAnalytics: true,
    // React sets presentation through style props (progress fills,
    // swatches, focal points); script-src stays strict.
    allowInlineStyles: true,
  })
}

export const BOARD_UNREACHABLE_MESSAGE =
  'The park’s board didn’t answer — please try again in a moment.'

function jsonError(message: string, status: number, extra?: Record<string, string>): Response {
  const headers = new Headers({ 'Content-Type': 'application/json' })
  for (const [name, value] of Object.entries(securityHeadersForWorker())) {
    headers.set(name, value)
  }
  headers.set('Cache-Control', 'no-store')
  if (extra !== undefined) {
    for (const [name, value] of Object.entries(extra)) headers.set(name, value)
  }
  return new Response(JSON.stringify({ error: message }), { status, headers })
}

function boardJsonResponse(status: number, data: Record<string, unknown>, cache: string): Response {
  const headers = new Headers({ 'Content-Type': 'application/json' })
  for (const [name, value] of Object.entries(securityHeadersForWorker())) {
    headers.set(name, value)
  }
  headers.set('Cache-Control', cache)
  return new Response(JSON.stringify(data), { status, headers })
}

type App = Hono<{ Bindings: AppEnv }>

type ApiContext = Context<{ Bindings: AppEnv }>

export function registerApp(app: App, deps: AppDeps): App {
  const fetcher = deps.fetcher ?? fetch
  const limiter = createRateLimiter(deps.clock)

  /** Worker bindings win over injected env (tests inject, prod binds). */
  function effEnv(c: ApiContext): AppEnv {
    return { ...deps.env, ...c.env }
  }

  /** Production board dispatch: the SITE_BOARD stub in this worker. */
  function stubBoard(env: AppEnv): BoardFetch {
    const binding = env.SITE_BOARD
    if (binding === undefined) {
      return () => Promise.reject(new Error('SITE_BOARD binding is missing'))
    }
    const stub = binding.get(binding.idFromName('site'))
    return (request) => stub.fetch(request)
  }

  function boardFor(c: ApiContext): BoardFetch {
    const resolve = deps.board ?? stubBoard
    return resolve(effEnv(c))
  }

  function boardRequest(
    path: string,
    method: string,
    headers: Record<string, string>,
    body?: Record<string, unknown>,
  ): Request {
    const init: RequestInit = { method, headers: { ...headers } }
    if (body !== undefined) {
      ;(init.headers as Record<string, string>)['Content-Type'] = 'application/json'
      init.body = JSON.stringify(body)
    }
    // Host is a placeholder — the DO stub routes by binding, not URL.
    return new Request(`https://siteboard.internal${path}`, init)
  }

  interface BoardJson {
    status: number
    data: Record<string, unknown>
  }

  async function boardJson(
    c: ApiContext,
    path: string,
    method: string,
    headers: Record<string, string>,
    body?: Record<string, unknown>,
  ): Promise<BoardJson> {
    let res: Response
    try {
      res = await boardFor(c)(boardRequest(path, method, headers, body))
    } catch {
      return { status: 502, data: { error: BOARD_UNREACHABLE_MESSAGE } }
    }
    let data: Record<string, unknown>
    try {
      data = (await res.json()) as Record<string, unknown>
    } catch {
      return { status: 502, data: { error: BOARD_UNREACHABLE_MESSAGE } }
    }
    if (typeof data !== 'object' || data === null || Array.isArray(data)) {
      return { status: 502, data: { error: BOARD_UNREACHABLE_MESSAGE } }
    }
    return { status: res.status, data }
  }

  /** Raw board passthrough (pair photos, CSV exports). */
  async function boardRaw(
    c: ApiContext,
    path: string,
    method: string,
    headers: Record<string, string>,
    body?: Record<string, unknown>,
  ): Promise<Response> {
    try {
      return await boardFor(c)(boardRequest(path, method, headers, body))
    } catch {
      return jsonError(BOARD_UNREACHABLE_MESSAGE, 502)
    }
  }

  // Every Worker response carries the security suite + no-store unless
  // a route sets its own Cache-Control (public-state GETs below).
  app.use('*', async (c, next) => {
    await next()
    const headers = securityHeadersForWorker()
    for (const [name, value] of Object.entries(headers)) {
      c.res.headers.set(name, value)
    }
    if (!c.res.headers.has('Cache-Control')) {
      c.res.headers.set('Cache-Control', 'no-store')
    }
  })

  // Scheme/host canonicalization first (Bea §2: one hop at the edge).
  app.use('*', async (c, next) => {
    const url = new URL(c.req.url)
    if (!isLocal(c.req.raw)) {
      if (url.protocol === 'http:') {
        url.protocol = 'https:'
        return c.redirect(url.toString(), 301)
      }
      if (CANONICAL_HOSTS.has(url.hostname) && url.hostname !== CANONICAL_HOST) {
        url.hostname = CANONICAL_HOST
        return c.redirect(url.toString(), 301)
      }
    }
    await next()
  })

  // Legacy map as explicit Hono 301/302s (E1: never Vike +redirects).
  // Query strings drop (?… swallowed into the canonical target).
  app.use('*', async (c, next) => {
    if (c.req.method !== 'GET' && c.req.method !== 'HEAD') {
      await next()
      return
    }
    const resolved = resolveRedirect(new URL(c.req.url).pathname)
    if (resolved === null) {
      await next()
      return
    }
    if (resolved.status === 301) return c.redirect(resolved.to, 301)
    return c.redirect(resolved.to, 302)
  })

  const api = new Hono<{ Bindings: AppEnv }>()

  // CSRF required custom header + Origin/Sec-Fetch-Site second layer.
  api.use('*', async (c, next) => {
    const check = checkCsrf(c.req.raw)
    if (!check.ok) {
      return c.json({ error: 'That request didn’t come from hues.flowers — please try again.' }, 403)
    }
    await next()
  })

  /** 429 response when the rule is spent, else null (request proceeds). */
  function checkLimit(c: ApiContext, rule: string): Response | null {
    const allowed = RATE_LIMITS[rule]
    if (allowed === undefined) return null
    const verdict = limiter.check(`${rule}:${clientIp(c.req.raw)}`, allowed)
    if (!verdict.allowed) {
      return jsonError(RATE_LIMIT_MESSAGE, 429, {
        'Retry-After': String(verdict.retryAfter),
      })
    }
    return null
  }

  async function readBody(c: ApiContext): Promise<Record<string, unknown> | null> {
    try {
      const data = (await c.req.raw.json()) as unknown
      if (typeof data !== 'object' || data === null || Array.isArray(data)) return null
      return data as Record<string, unknown>
    } catch {
      return null
    }
  }

  function turnstileToken(body: Record<string, unknown>): string | null {
    const token = body.turnstileToken
    return typeof token === 'string' && token !== '' ? token : null
  }

  async function turnstileGate(c: ApiContext, body: Record<string, unknown>): Promise<Response | null> {
    const verdict = await verifyTurnstile(
      turnstileToken(body),
      effEnv(c).TURNSTILE_SECRET_KEY ?? null,
      clientIp(c.req.raw),
      fetcher,
    )
    if (!verdict.ok) return jsonError(TURNSTILE_MESSAGE, 403)
    return null
  }

  // ---- account (signup/signin/me/update/signout) ----

  async function accountWrite(c: ApiContext, path: '/account/signup' | '/account/signin', rule: string): Promise<Response> {
    const limited = checkLimit(c, rule)
    if (limited !== null) return limited
    const body = await readBody(c)
    if (body === null) return jsonError('Invalid request.', 400)
    const gated = await turnstileGate(c, body)
    if (gated !== null) return gated
    const { status, data } = await boardJson(c, path, 'POST', {}, body)
    if (status !== 200 || typeof data.sessionToken !== 'string') {
      return boardJsonResponse(status, data, 'no-store')
    }
    // Same responses as today's routes: SSO cookie on the parent domain,
    // legacy host-only duplicate expired, game voter session cleared so
    // picks follow the account (Nadia §4.1).
    const headers = new Headers({ 'Content-Type': 'application/json' })
    for (const [name, value] of Object.entries(securityHeadersForWorker())) {
      headers.set(name, value)
    }
    headers.set('Cache-Control', 'no-store')
    appendSetCookie(headers, accountSessionCookie(data.sessionToken))
    appendSetCookie(headers, expireHostAccountCookie())
    appendSetCookie(headers, expireGameVoterCookie())
    return new Response(JSON.stringify({ ok: true, visitor: data.visitor }), {
      status: 200,
      headers,
    })
  }

  api.post('/account/signup', (c) => accountWrite(c, '/account/signup', 'account-public'))
  api.post('/account/signin', (c) => accountWrite(c, '/account/signin', 'account-signin'))

  api.post('/account/signout', async (c) => {
    const limited = checkLimit(c, 'account-authed')
    if (limited !== null) return limited
    const session = readCookie(c.req.raw.headers.get('Cookie'), ACCOUNT_COOKIE)
    if (session !== null) {
      await boardJson(c, '/account/signout', 'POST', { 'X-Account-Session': session }, {})
    }
    const headers = new Headers({ 'Content-Type': 'application/json' })
    for (const [name, value] of Object.entries(securityHeadersForWorker())) {
      headers.set(name, value)
    }
    headers.set('Cache-Control', 'no-store')
    appendSetCookie(headers, expireAccountCookie())
    appendSetCookie(headers, expireHostAccountCookie())
    appendSetCookie(headers, expireGameVoterCookie())
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers })
  })

  api.get('/account/me', async (c) => {
    const limited = checkLimit(c, 'account-authed')
    if (limited !== null) return limited
    const session = readCookie(c.req.raw.headers.get('Cookie'), ACCOUNT_COOKIE)
    if (session === null) return jsonError('Not signed in.', 401)
    const { status, data } = await boardJson(
      c,
      '/account/me',
      'GET',
      { 'X-Account-Session': session },
    )
    // Per-user read: private, no-cache (§1a.4).
    return boardJsonResponse(status, data, 'private, no-cache')
  })

  api.post('/account/update', async (c) => {
    const limited = checkLimit(c, 'account-authed')
    if (limited !== null) return limited
    const session = readCookie(c.req.raw.headers.get('Cookie'), ACCOUNT_COOKIE)
    if (session === null) return jsonError('Not signed in.', 401)
    const body = await readBody(c)
    if (body === null) return jsonError('Invalid request.', 400)
    const { status, data } = await boardJson(
      c,
      '/account/update',
      'POST',
      { 'X-Account-Session': session },
      body,
    )
    return boardJsonResponse(status, data, 'no-store')
  })

  // ---- volunteer ----

  api.post('/volunteer/signup', async (c) => {
    const limited = checkLimit(c, 'public-write')
    if (limited !== null) return limited
    const body = await readBody(c)
    if (body === null) return jsonError('Invalid request.', 400)
    const gated = await turnstileGate(c, body)
    if (gated !== null) return gated
    const { status, data } = await boardJson(c, '/volunteer/signup', 'POST', {}, body)
    return boardJsonResponse(status, data, 'no-store')
  })

  api.get('/volunteer/public-state', async (c) => {
    const limited = checkLimit(c, 'public-state')
    if (limited !== null) return limited
    const { status, data } = await boardJson(c, '/volunteer/public-state', 'GET', {})
    // Public unauthenticated GET: edge TTLs are the freshness contract
    // (§1a.4 / Data #2.2).
    return boardJsonResponse(status, data, 'public, max-age=60, stale-while-revalidate=300')
  })

  // ---- play (sponsor, rsvp, interests) ----

  const PLAY_WRITES: Record<string, string> = {
    '/play/sponsor': '/play/sponsor',
    '/play/rsvp': '/play/rsvp',
    '/play/item-interest': '/play/item-interest',
    '/play/paver-interest': '/play/paver-interest',
    '/play/paver-order': '/play/paver-order',
  }

  for (const [route, boardPath] of Object.entries(PLAY_WRITES)) {
    api.post(route, async (c) => {
      const limited = checkLimit(c, 'public-write')
      if (limited !== null) return limited
      const body = await readBody(c)
      if (body === null) return jsonError('Invalid request.', 400)
      const gated = await turnstileGate(c, body)
      if (gated !== null) return gated
      const { status, data } = await boardJson(c, boardPath, 'POST', {}, body)
      return boardJsonResponse(status, data, 'no-store')
    })
  }

  api.get('/play/public-state', async (c) => {
    const limited = checkLimit(c, 'public-state')
    if (limited !== null) return limited
    const { status, data } = await boardJson(c, '/play/public-state', 'GET', {})
    return boardJsonResponse(status, data, 'public, max-age=60, stale-while-revalidate=300')
  })

  // ---- admin: one sign-in for the whole dashboard ----

  function adminSession(c: ApiContext): string | null {
    return readCookie(c.req.raw.headers.get('Cookie'), ADMIN_COOKIE)
  }

  function adminHeaders(): Headers {
    const headers = new Headers({ 'Content-Type': 'application/json' })
    for (const [name, value] of Object.entries(securityHeadersForWorker())) {
      headers.set(name, value)
    }
    headers.set('Cache-Control', 'no-store')
    return headers
  }

  // Pre-login probe: setup vs login vs signed in.
  api.get('/admin/status', async (c) => {
    const limited = checkLimit(c, 'admin-authed')
    if (limited !== null) return limited
    const session = adminSession(c)
    const { status, data } = await boardJson(
      c,
      '/admin/verify',
      'GET',
      session === null ? {} : { 'X-Session': session },
    )
    return boardJsonResponse(status, data, 'no-store')
  })

  async function adminAuth(c: ApiContext, path: '/admin/setup' | '/admin/login'): Promise<Response> {
    const limited = checkLimit(c, 'admin-auth')
    if (limited !== null) return limited
    const body = await readBody(c)
    if (body === null) return jsonError('Invalid request.', 400)
    const { status, data } = await boardJson(
      c,
      path,
      'POST',
      {},
      { code: body.code, password: body.password },
    )
    if (status !== 200 || typeof data.sessionToken !== 'string') {
      return boardJsonResponse(status, data, 'no-store')
    }
    const headers = adminHeaders()
    appendSetCookie(headers, adminSessionCookie(ADMIN_COOKIE, data.sessionToken))
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers })
  }

  api.post('/admin/setup', (c) => adminAuth(c, '/admin/setup'))
  api.post('/admin/login', (c) => adminAuth(c, '/admin/login'))

  api.post('/admin/logout', async (c) => {
    const headers = adminHeaders()
    appendSetCookie(headers, expireAdminCookie(ADMIN_COOKIE))
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers })
  })

  api.get('/admin/state', async (c) => {
    const limited = checkLimit(c, 'admin-authed')
    if (limited !== null) return limited
    const session = adminSession(c)
    if (session === null) return jsonError('Not signed in.', 401)
    const { status, data } = await boardJson(c, '/admin/state', 'GET', { 'X-Session': session })
    return boardJsonResponse(status, data, 'no-store')
  })

  api.post('/admin/action', async (c) => {
    const limited = checkLimit(c, 'admin-authed')
    if (limited !== null) return limited
    const session = adminSession(c)
    if (session === null) return jsonError('Not signed in.', 401)
    const body = await readBody(c)
    if (body === null) return jsonError('Invalid request.', 400)
    const { status, data } = await boardJson(c, '/admin/action', 'POST', { 'X-Session': session }, body)
    return boardJsonResponse(status, data, 'no-store')
  })

  // ---- admin maintenance (setup-code gated, never session gated) ----
  // The board's own setup-code check is the gate: reset-admin exists
  // precisely for when the password is unavailable, so no session is
  // required here. CSRF still applies via the api-wide middleware.
  const ADMIN_MAINTENANCE: Record<string, string> = {
    '/admin/maintenance/reset-admin': '/admin/maintenance/reset-admin',
    '/admin/maintenance/purge': '/admin/maintenance/purge',
  }

  for (const [route, boardPath] of Object.entries(ADMIN_MAINTENANCE)) {
    api.post(route, async (c) => {
      const limited = checkLimit(c, 'admin-auth')
      if (limited !== null) return limited
      const body = await readBody(c)
      if (body === null) return jsonError('Invalid request.', 400)
      const { status, data } = await boardJson(c, boardPath, 'POST', {}, body)
      return boardJsonResponse(status, data, 'no-store')
    })
  }

  // Plaque CSV export (authed, same contract as today's route).
  api.get('/admin/plaques.csv', async (c) => {
    const limited = checkLimit(c, 'admin-authed')
    if (limited !== null) return limited
    const session = adminSession(c)
    if (session === null) return jsonError('Not signed in.', 401)
    const res = await boardRaw(c, '/admin/plaques.csv', 'GET', { 'X-Session': session })
    if (res.status !== 200) return jsonError('Not signed in.', res.status)
    const headers = new Headers({
      'Content-Type': res.headers.get('Content-Type') ?? 'text/plain',
      'Content-Disposition': 'attachment; filename="hues-play-plaques.csv"',
    })
    for (const [name, value] of Object.entries(securityHeadersForWorker())) {
      headers.set(name, value)
    }
    headers.set('Cache-Control', 'no-store')
    return new Response(await res.text(), { status: 200, headers })
  })

  // ---- thisorthat (game reads + writes; same guards, same paths) ----

  function voterSessionHeaders(c: ApiContext): Record<string, string> {
    // The game client authenticates with the X-Voter-Session header;
    // the parent-domain tot_voter cookie carries the same token for
    // cookie-based clients. The board reads the header either way.
    const direct = c.req.raw.headers.get('X-Voter-Session')
    if (direct !== null && direct !== '') return { 'X-Voter-Session': direct }
    const cookie = readCookie(c.req.raw.headers.get('Cookie'), GAME_VOTER_COOKIE)
    if (cookie !== null) return { 'X-Voter-Session': cookie }
    return {}
  }

  api.all('/thisorthat/*', async (c) => {
    const limited = checkLimit(c, c.req.method === 'GET' ? 'public-state' : 'public-write')
    if (limited !== null) return limited
    const suffix = new URL(c.req.url).pathname.slice('/api/thisorthat'.length) || '/'
    if (c.req.method === 'GET' || c.req.method === 'HEAD') {
      // Blind photo bytes pass through untouched (never JSON-parsed).
      if (suffix.startsWith('/pair-photo/')) {
        return boardRaw(c, `/thisorthat${suffix}`, c.req.method, {})
      }
      const { status, data } = await boardJson(c, `/thisorthat${suffix}`, 'GET', voterSessionHeaders(c))
      return boardJsonResponse(status, data, 'private, no-cache')
    }
    const body = await readBody(c)
    if (body === null) return jsonError('Invalid request.', 400)
    const { status, data } = await boardJson(
      c,
      `/thisorthat${suffix}`,
      'POST',
      { ...voterSessionHeaders(c), 'X-Forwarded-IP': clientIp(c.req.raw) },
      body,
    )
    return boardJsonResponse(status, data, 'no-store')
  })

  // /api misses 404 as JSON — never the app shell with 200 (§5).
  // An explicit catch-all route (not sub-app notFound, which the parent
  // swallows when mounted): non-/api misses still fall through to Vike.
  api.all('/*', (c) => c.json({ error: 'Not found.' }, 404))

  app.route('/api', api)
  return app
}

/** Standalone app for tests (production binds via +server.ts instead). */
export function createApp(deps: AppDeps): App {
  return registerApp(new Hono<{ Bindings: AppEnv }>(), deps)
}
