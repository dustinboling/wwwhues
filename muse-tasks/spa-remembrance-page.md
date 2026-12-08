# Task: the Remembrance page lives in the SPA — end the og.hues.flowers forward

Dustin's ruling (2026-12-08): the remembrance link must NOT go to the og site; the og site should not be public. At the cutover, /remembrance was 302-forwarded to og.hues.flowers because the page only existed on the old site. This task builds the page natively in the SPA and removes the forward. (A locked rule in an earlier task said the page stays on the old site — that rule is superseded by Dustin's ruling tonight.)

## The page

A new route `/remembrance` in the SPA, built the way this site's other quiet single-column pages are built (follow the existing content-module + route patterns; one content source serves phone and desktop — the words are identical at every width, as they were on the old site).

### Copy — WORD FOR WORD, no edits, no additions

Title (h1): **For the Flock at Hues**

Body paragraphs, exactly:

1. "Our flock is gone, and I wanted a page that remembers them properly. Our chickens and our ducks, our male and female guinea fowl, and our female turkey — they were as much a part of Hues as the flower beds, and the park is quieter without them."
2. "If you walked here, you knew them in the small ways. Ducks turning across the pond at feeding time. Chickens coming along the path, quick and hopeful, when the bucket rattled. The guinea fowl calling from somewhere you could never quite see. Our turkey hen, keeping watch over all of it. A bright, noisy company, out and about the place from early in the day."
3. "Hue and Cocoa, our rabbits, are still here with us, and you will find them in the park as always."
4. "I do not know how to picture the pond with no ducks on it. I know I am grateful to everyone who fed them, watched for them, and was glad to see them here — and that I will miss every one of them."

Closing line, set apart as on the old page: "Hues Floral Park, A little world apart"

Copy discipline (binding): gentle, past-tense remembrance. NO cause, disease, agency, date, or official detail anywhere on the page — the words avian, influenza, HPAI, quarantine, ODA, depopulate, euthanize (and their variants) must not appear. No reopening promise. No new copy of any kind beyond what is above (chrome/labels the site shell already provides are fine).

### The painting

The remembrance illustration v4, already self-hosted: https://media.hues.flowers/hues/remembrance/flock-remembrance-v4.webp (1920×1280). Alt text, exactly: "The Hues flock — ducks, hens, guinea fowl and our turkey hen — in procession along the pond path". Present it as the page's head plate, framed the way the site's other plates are framed. Never hotlink anything; this URL is our own media host.

### Metadata (parity with the old page)

- Title: "For the Flock at Hues"
- Description: "For the flock at Hues — a remembrance for our chickens, our ducks, our male and female guinea fowl, and our female turkey."
- Canonical: /remembrance
- OG title: "For the Flock at Hues — Hues Floral Park"; OG description: same as description; OG image: https://media.hues.flowers/hues/remembrance/og-remembrance-v4.jpg (1200×630, same alt text as the painting); Twitter card summary_large_image with the same fields — follow the site's existing metadata machinery rather than hand-rolling tags.

## Remove the forward

- Delete the `/remembrance` and `/m/remembrance` 302 redirects to og.hues.flowers from the worker's redirect table. The other three redirects (/preview/*, /music-server, /music-server/*) stay exactly as they are.
- Update tests/unit/redirects.test.ts accordingly: the remembrance paths now serve the SPA page (no redirect), the remaining redirects still pin.
- Add /remembrance to the sitemap (and to the image sitemap via the page's painting if the generator derives page images the usual way). If public/llms.txt lists pages, add the page there in the same style as its neighbours.
- The homepage remembrance card and the Visit page already link to /remembrance — they need no changes; they resolve natively once the route exists.

## Tests

- Content/HTML tests pinning: the h1, all four paragraphs (by their opening words), the closing line, the painting's media URL and alt text, and the metadata above.
- A copy-discipline test: the page's rendered text contains none of the forbidden words listed in the copy-discipline paragraph.
- Redirect tests updated as above.
- Visual baselines for the new page at phone and desktop widths; eyeball each regenerated baseline before committing (the painting must be visibly the flock procession plate — in the visual harness unmapped media renders as the paper placeholder, so judge layout, headline, and text, and say so in the PR body).

## Execution rules (binding)

- Run every verify/gate command IN THE FOREGROUND inside your turn. NEVER background a command and end the turn waiting for it — a prior run died at the 3-hour wall doing exactly that and lost all its work.
- Checkpoint-push to your WIP branch as soon as typecheck passes, then continue.
- Do not touch `.github/workflows/*`.
- Gate, in order: `npm run verify:packages && npm run lint:app && npm run build:app:deps && npm run typecheck:app && npm run test:app && npm run build:app && npm run check:app:media && npm run check:app:axe && npm run test:app:deployed && npm run test:app:content && npm run test:app:visual && npm run build` — pin this as the dispatch verify_command.
