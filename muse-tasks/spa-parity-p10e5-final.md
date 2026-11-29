# Parity P10e5 — FINAL tail package: Dahlias cards, Account labels, 404, Home cards, Season headers, Gather ending, Hub catalog

Every item below is diagnosed from the lead-side parity report's
extracted-text diffs (production = source of truth; copy does not
change). Work in the order listed; checkpoint partial progress.

## 1. d-dahlias — card text order (cov 0.465, the worst remaining gap)

Production's extracted sequence per no-photo cultivar is:
`Name → NO PHOTO YET → See photos ↗`. Staging's is:
`Name → NO PHOTO YET → Name → See photos ↗` — the cultivar name is
extracted TWICE, with NO PHOTO YET between the copies. That single
duplication phase-shifts every 8-word window across the grid (563
missing runs). P10b put `aria-hidden` on the plate name, but the
harness extraction (innerText) still reads it — aria-hidden does not
remove text from innerText. Make the desktop card's extracted text
match production's exactly: the name ONCE (the body name), the plate
purely visual. Use whatever technique production's own card uses
(check huesflowers-live's cultivar card markup) — the plate artwork
and its visible painted name stay as they are visually; only the
extracted text sequence changes. Photo cultivars follow the same
principle (name once). The hero "Over 120" wording stays untouched
(Dustin's Q2 counted-111 ruling) — after this fix the pair should
land ≈0.99 coverage on the card fix alone.

## 2. d-account — "(required)" in extracted labels (cov 0.944)

Staging's account form labels extract as "Your name **(required)**",
"Email **(required)**"…; production's account form shows no such
visible markers. Remove the visible "(required)" text from the
ACCOUNT form's labels (the `required` attributes stay; the P10d
admin precedent). Do not touch the admin forms (already correct).

## 3. d-404 — eyebrow order + DOM case (cov 0.874)

Production's desktop 404 extracts: header → "**404 · OFF THE PATH**"
→ "This path doesn't lead anywhere…". Staging extracts the body
first, then "404 · Off the path" (title case in the DOM, uppercased
by CSS). Match production: eyebrow before the body text, DOM text
in production's case.

## 4. d-home — packet-card eyebrow order + season card word (cov 0.915)

On production's desktop home, the three packet cards extract as
"…→ **GATHER** Project gatherings", "**SPONSOR** Help the park
grow", "**VOLUNTEER** Lend a hand…" — eyebrow BEFORE the heading.
Staging extracts heading first, eyebrow after. Flip staging's
desktop card order to production's. Separately, production's
What's-in-Season card carries a word staging lacks ("What's in
season **GOLDEN**…" — diff the card against production's home
source and restore the exact card text). The "Over 120" runs stay
(Q2) — they are a small minority of this pair's 64 missing runs.

## 5. d-season-fall + d-season-summer — page header composition (cov 0.977 / 0.960)

Production's desktop season pages open "Plan a visit **WHAT'S IN
SEASON ·** …" — the season pages carry their own masthead/eyebrow
composition. Staging opens with the standard "FLORAL PARK a little
world apart" header text. Diff production's /season/[slug] header
against staging's per season and match it (d-season-spring passes
today — do not break it; if spring's staging header already matches
production's spring header, mirror that pattern for summer/fall).

## 6. d-gather — page ending (cov 0.960, 7 missing runs)

Production's desktop gather ends "…See volunteer days → **FLORAL
PARK** Hues…" — the closing composition/footer opening differs from
staging's "…→ **Hues Floral Park,** …". Diff the page ending +
footer opening for this route against production and match it
(other desktop pairs pass with the shared footer — if production's
gather page carries a distinct closing block, port exactly that).

## 7. d-whats-in-season — catalog group headings + height (1.28×)

Mid-catalog, production reads "…iris & giant alliums in May **The
First Flowers**" (a group heading); staging reads "…in May **Meet
the flowers**". Staging's hub catalog group headings diverge from
production's desktop hub. Diff the whole catalog group structure
(names + order) against production's desktop /whats-in-season and
match it; the height gap (14538 vs 11319) should close with the
correct group composition — verify section spacing too.

## Hard constraints

- **Never touch `.github/workflows/*`**.
- **Do NOT run `npm run test:app:parity`** and do not edit `tests/parity/` or
  the allowlist.
- **Foreground-only execution.**
- **Start implementing immediately** — every item is diagnosed above.
- Passing pairs must keep passing (the content/visual suites are
  the net). Locked geometry untouched; axe gate stays green.

## Gate

`npm run verify:packages && npm run lint:app && npm run build:app:deps && npm run typecheck:app && npm run test:app && npm run build:app && npm run check:app:media && npm run check:app:axe && npm run test:app:deployed && npm run test:app:content && npm run test:app:visual && npm run build`
