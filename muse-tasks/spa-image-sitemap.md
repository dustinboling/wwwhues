# Image sitemap for the SPA (media image-SEO remainder)

The media layer plan (§1d) owed two items: media-subdomain Search
Console verification (covered — the sc-domain:hues.flowers Domain
property already spans subdomains) and image sitemaps. This task is
the sitemap.

## The change

1. Emit **`/sitemap-images.xml`** at build time: a valid Google image
   sitemap (urlset with the image extension namespace) listing the
   site's pages with their images — every image the app itself
   references from media.hues.flowers, grouped under the page that
   references it. Source the page→image mapping from the app's own
   media references (the same data `scripts/media-map.mjs` /
   check:app:media already enumerates — do not hand-maintain a second
   list that can drift). Image URLs are the canonical
   media.hues.flowers URLs; page URLs are the canonical
   https://hues.flowers URLs.
2. Reference it: add a `Sitemap: https://hues.flowers/sitemap-images.xml`
   line to the served robots.txt alongside the existing sitemap line.
   The main /sitemap.xml does not change.
3. The file is generated during build:app like the other public
   artifacts (prepare-spa-public or its sibling step), never committed
   as a static hand-written file, and the deployed-shape tests pin its
   presence in dist/client.

## Constraints

- Well-formed XML, correct namespaces (`image:image`, `image:loc`),
  XML-escaped URLs. A unit test parses the generated file and asserts
  structure + that every image URL returns from the media map (no
  invented keys).
- No copy, layout, or behavior changes anywhere. No workflow files.
- Google's limits are not a concern at current scale (~156 keys) —
  do not build sharding.

## Gate

The pinned verify command supplied with the dispatch (verify:packages,
lint:app, build:app:deps, typecheck:app, test:app, build:app,
check:app:media, check:app:axe, test:app:deployed, test:app:content,
test:app:visual, root build). Foreground-only execution; checkpoint
as soon as typecheck passes. Do NOT run test:app:parity.
