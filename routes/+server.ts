import { Hono } from 'hono'
import vike from '@vikejs/hono'
import type { Server } from 'vike/types'
import { registerApp } from '../server/api'
import type { AppEnv } from '../server/api'
import { SiteBoard } from '../server/site-board'

// The Durable Object class must be exported from the worker entry so
// the SITE_BOARD binding (wrangler-spa.jsonc) resolves.
export { SiteBoard }

// Worker entry (architecture-plan §1a.4, §2.1): vike(app) first — it
// installs Vike's page handler last, after our routes — then the Hues
// app (canonicalization → legacy redirects → /api, served by the
// SiteBoard in this worker). Worker bindings (SITE_BOARD,
// TURNSTILE_SECRET_KEY) arrive as c.env at request time; registerApp
// merges them over the empty base.
const app = new Hono<{ Bindings: AppEnv }>()
vike(app)
registerApp(app, { env: {} })

export default {
  fetch: app.fetch,
} satisfies Server
