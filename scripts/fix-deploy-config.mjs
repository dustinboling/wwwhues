// Post-build step of `npm run build:app`: repairs the generated
// deploy config dist/server/wrangler.json.
//
// 1. Strips the rejected `legacy_env` key. @cloudflare/vite-plugin
//    1.20.0 normalizes the input config with a bundled (older) wrangler
//    config lib whose defaults still include `"legacy_env": true`, and
//    copies the whole normalized object into dist/server/wrangler.json —
//    but wrangler ≥4.168 refuses any config that carries the key
//    ("The \"legacy_env\" field is no longer supported"). Removing the
//    key is behavior-preserving: legacy_env=true was the default, and
//    current wrangler always deploys that way.
// 2. Ensures the SiteBoard Durable Object binding + migration are
//    present. The generator may or may not copy `durable_objects` /
//    `migrations` from the input config; the deployed worker has no
//    database without them, so missing entries are injected here
//    rather than trusted to pass through.
//
// Everything else in the file is left untouched (key order preserved).
// Pinned by tests/html/deployed-shape.test.ts; the smoke test boots
// this file.

import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const configPath = join(root, 'dist', 'server', 'wrangler.json')

/** Must match `durable_objects` / `migrations` in wrangler-spa.jsonc. */
const REQUIRED_DO_BINDING = { name: 'SITE_BOARD', class_name: 'SiteBoard' }
const REQUIRED_MIGRATION = { tag: 'v1', new_sqlite_classes: ['SiteBoard'] }

let raw
try {
  raw = readFileSync(configPath, 'utf8')
} catch (error) {
  console.error(
    `fix-deploy-config: cannot read dist/server/wrangler.json (${error instanceof Error ? error.message : error}); run vike build first.`,
  )
  process.exit(1)
}

const config = JSON.parse(raw)
let changed = false

if (Object.hasOwn(config, 'legacy_env')) {
  delete config.legacy_env
  changed = true
  console.log('fix-deploy-config: removed legacy_env from dist/server/wrangler.json.')
} else {
  console.log('fix-deploy-config: no legacy_env key (newer plugin?); leaving that part untouched.')
}

function ensureDoBinding() {
  if (config.durable_objects === undefined) {
    config.durable_objects = { bindings: [REQUIRED_DO_BINDING] }
    return 'injected the SITE_BOARD binding'
  }
  const bindings = config.durable_objects?.bindings
  if (!Array.isArray(bindings)) {
    console.error('fix-deploy-config: dist/server/wrangler.json has a non-array "durable_objects.bindings" key; refusing to touch it.')
    process.exit(1)
  }
  const have = bindings.some(
    (entry) =>
      entry !== null &&
      typeof entry === 'object' &&
      entry.name === REQUIRED_DO_BINDING.name &&
      entry.class_name === REQUIRED_DO_BINDING.class_name,
  )
  if (have) return 'SITE_BOARD binding already present'
  bindings.push(REQUIRED_DO_BINDING)
  return 'injected the SITE_BOARD binding'
}

function ensureMigration() {
  if (config.migrations === undefined) {
    config.migrations = [REQUIRED_MIGRATION]
    return 'injected the v1 migration'
  }
  if (!Array.isArray(config.migrations)) {
    console.error('fix-deploy-config: dist/server/wrangler.json has a non-array "migrations" key; refusing to touch it.')
    process.exit(1)
  }
  const have = config.migrations.some(
    (entry) =>
      entry !== null &&
      typeof entry === 'object' &&
      Array.isArray(entry.new_sqlite_classes) &&
      entry.new_sqlite_classes.includes('SiteBoard'),
  )
  if (have) return 'SiteBoard migration already present'
  config.migrations.push(REQUIRED_MIGRATION)
  return 'injected the v1 migration'
}

const before = JSON.stringify(config)
const doNote = ensureDoBinding()
const migrationNote = ensureMigration()
if (JSON.stringify(config) !== before) changed = true
console.log(`fix-deploy-config: ${doNote}; ${migrationNote}.`)

if (changed) writeFileSync(configPath, JSON.stringify(config))
else console.log('fix-deploy-config: dist/server/wrangler.json untouched.')
console.log('fix-deploy-config: deploy with: npx wrangler deploy --config dist/server/wrangler.json')
