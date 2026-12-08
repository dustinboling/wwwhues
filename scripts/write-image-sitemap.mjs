// Writes the Google image sitemap (dist/client/sitemap-images.xml).
//
// Post-build step of `npm run build:app`, next to
// scripts/write-spa-redirects.mjs: Vike prerenders the pages first, then
// this script groups every media image the app references under the
// canonical page that references it. Both halves are derived, never
// hand-maintained:
//   pages  from dist/client/sitemap.xml (itself generated from
//          CANONICAL_ROUTES), so a route can never appear here without
//          being canonical;
//   images from each page's own prerendered HTML — the same media
//          references check:app:media enumerates, decoded through
//          scripts/media-map.mjs (mediaKeyFromUrl) and kept only when
//          the key resolves to a mapped original (resolveMediaOriginal),
//          so no invented key can ever be emitted.
// Image URLs are the canonical bare-key media URLs
// (https://media.hues.flowers/<key>); page URLs are the canonical
// https://hues.flowers URLs. Audio, fonts, and non-media hues/
// lookalikes (@hues/* imports, eslint rule names) are excluded by the
// image-extension filter plus the resolve check. Google's sitemap
// limits are not a concern at current scale (~156 keys): no sharding.
//
// Completeness is pinned at generation time: every image key the built
// client references (media-map's collectMediaKeys) must appear under at
// least one page, or the build fails naming the orphans.
//
// Pinned by tests/unit/image-sitemap.test.ts (structure + media-map
// conformance on fixtures) and tests/html/deployed-shape.test.ts
// (presence + conformance + completeness on the real bytes).

import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import {
  MEDIA_ORIGIN,
  collectMediaKeys,
  mediaKeyFromUrl,
  resolveMediaOriginal,
} from './media-map.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

/** Must match SITE_URL in content/site.ts (pinned by tests/html/deployed-shape.test.ts). */
export const IMAGE_SITEMAP_SITE_URL = 'https://hues.flowers'

const IMAGE_EXTENSIONS = new Set(['avif', 'gif', 'jpeg', 'jpg', 'png', 'svg', 'webp'])

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// Absolute media URLs: https://media.hues.flowers/<path>, where the
// path is a raw key or a cdn-cgi/image transform wrapping one. Same
// shape as scripts/check-media.mjs (one enumeration semantics).
const MEDIA_URL_PATTERN = new RegExp(
  `https://${escapeRegExp(MEDIA_ORIGIN.replace('https://', ''))}/[^\\s"'\\\`'<>()]+`,
  'g',
)

// Bare keys outside URLs. Same guard as check-media.mjs: the lookbehind
// excludes @hues/* package specifiers and eslint rule names; URL-
// embedded keys (preceded by /) are claimed by the URL pattern instead.
// Image extensions only — audio and fonts never enter the sitemap.
const BARE_KEY_PATTERN =
  /(?<![@\w/-])hues\/[A-Za-z0-9][A-Za-z0-9._/-]*\.(?:avif|gif|jpeg|jpg|png|svg|webp)/g

/** True when the key is a media-map image (mapped original + image extension). */
export function isImageSitemapKey(key) {
  if (!key.startsWith('hues/')) return false
  const dot = key.lastIndexOf('.')
  if (dot === -1 || !IMAGE_EXTENSIONS.has(key.slice(dot + 1).toLowerCase())) return false
  return resolveMediaOriginal(key) !== null
}

/**
 * Every image key one prerendered page references: full transform URLs
 * decoded to keys, plus bare hues/ tokens the bundles inline. Sorted,
 * deduplicated, media-map-conformant by construction.
 */
export function collectPageImageKeys(html) {
  const keys = new Set()
  for (const match of html.matchAll(MEDIA_URL_PATTERN)) {
    const key = mediaKeyFromUrl(match[0].replace(/[),;]+$/, ''))
    if (key !== null && isImageSitemapKey(key)) keys.add(key)
  }
  for (const match of html.matchAll(BARE_KEY_PATTERN)) {
    if (isImageSitemapKey(match[0])) keys.add(match[0])
  }
  return [...keys].sort()
}

/** XML-escape the five predefined entities in URL text. */
export function escapeXml(value) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

/**
 * Serialize page→image entries to a Google image sitemap. Pure: the
 * unit tests pin the contract without a build. Pages are emitted in
 * the given order with their keys sorted; pages with no images are
 * omitted (a <url> without images contributes nothing).
 *
 * @param {{ path: string, keys: string[] }[]} entries
 */
export function buildImageSitemapXml(entries) {
  const urls = entries
    .filter((entry) => entry.keys.length > 0)
    .map((entry) => {
      const page = entry.path === '/' ? '/' : entry.path
      const images = [...entry.keys]
        .sort()
        .map(
          (key) =>
            `    <image:image>\n      <image:loc>${escapeXml(`${MEDIA_ORIGIN}/${key}`)}</image:loc>\n    </image:image>`,
        )
        .join('\n')
      return `  <url>\n    <loc>${escapeXml(`${IMAGE_SITEMAP_SITE_URL}${page}`)}</loc>\n${images}\n  </url>`
    })
    .join('\n')
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<!-- GENERATED by scripts/write-image-sitemap.mjs — do not hand-edit. -->\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n` +
    `${urls}\n</urlset>\n`
  )
}

/** Canonical page paths from the generated main sitemap, in order. */
export function canonicalPathsFromSitemap(sitemapXml) {
  const prefix = `${IMAGE_SITEMAP_SITE_URL}/`
  const paths = []
  for (const match of sitemapXml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
    const loc = match[1]
    if (loc === IMAGE_SITEMAP_SITE_URL || loc === `${IMAGE_SITEMAP_SITE_URL}/`) {
      paths.push('/')
    } else if (loc.startsWith(prefix)) {
      paths.push(loc.slice(IMAGE_SITEMAP_SITE_URL.length))
    }
  }
  return paths
}

function htmlFileForPath(clientDir, path) {
  return path === '/' ? join(clientDir, 'index.html') : join(clientDir, `${path.slice(1)}/index.html`)
}

/**
 * Derive the page→image entries from a built client dir. Throws naming
 * the problem (missing sitemap, missing page HTML, orphaned image
 * keys); the CLI wrapper turns throws into build failures.
 */
export function collectImageSitemapEntries(clientDir) {
  let sitemapXml
  try {
    sitemapXml = readFileSync(join(clientDir, 'sitemap.xml'), 'utf8')
  } catch {
    throw new Error('write-image-sitemap: dist/client/sitemap.xml is missing — run vike build first.')
  }
  const paths = canonicalPathsFromSitemap(sitemapXml)
  if (paths.length === 0) {
    throw new Error('write-image-sitemap: sitemap.xml lists no pages; refusing to write an empty map.')
  }
  const entries = []
  for (const path of paths) {
    let html
    try {
      html = readFileSync(htmlFileForPath(clientDir, path), 'utf8')
    } catch {
      throw new Error(
        `write-image-sitemap: canonical page ${path} has no prerendered HTML — run vike build first.`,
      )
    }
    entries.push({ path, keys: collectPageImageKeys(html) })
  }
  // Completeness: every image key the built client references must
  // appear under at least one page. An orphan is referenced by the app
  // (JS chunk, non-canonical shell) but visible to no canonical page —
  // failing names it so the attribution stays honest.
  const covered = new Set(entries.flatMap((entry) => entry.keys))
  const orphans = collectMediaKeys(clientDir).filter((key) => isImageSitemapKey(key) && !covered.has(key))
  if (orphans.length > 0) {
    throw new Error(
      `write-image-sitemap: ${orphans.length} image key(s) are referenced by the app but appear in no canonical page's HTML: ${orphans.join(', ')}.`,
    )
  }
  return entries
}

function main() {
  const clientDir = join(root, 'dist', 'client')
  let entries
  try {
    entries = collectImageSitemapEntries(clientDir)
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  }
  const pages = entries.filter((entry) => entry.keys.length > 0).length
  if (pages === 0) {
    console.error('write-image-sitemap: no canonical page references any image; refusing to write an empty map.')
    process.exit(1)
  }
  // Write-then-readback: the file on disk is byte-identical to the
  // serializer output (never hand-touched between builds).
  const xml = buildImageSitemapXml(entries)
  const outPath = join(clientDir, 'sitemap-images.xml')
  writeFileSync(outPath, xml)
  const roundTrip = readFileSync(outPath, 'utf8')
  if (roundTrip !== xml) {
    console.error('write-image-sitemap: readback mismatch after writing sitemap-images.xml.')
    process.exit(1)
  }
  const images = entries.reduce((sum, entry) => sum + entry.keys.length, 0)
  console.log(`write-image-sitemap: wrote dist/client/sitemap-images.xml (${pages} pages, ${images} images)`)
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main()
}
