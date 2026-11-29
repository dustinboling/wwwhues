# Parity P10e5b — final tail remainder: season headers, gather ending, hub catalog

Continuation of P10e5 (PR #135 landed items 1–4). These are items
5–7, unchanged. Every item is diagnosed from the lead-side parity
report's extracted-text diffs; production is the source of truth and
copy does not change.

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

## 8. d-home — directions heading levels

Production's home "From Eugene — about 20 minutes" and "From
Junction City — about 5 minutes" are **h3**; staging renders them
as h2. Match production's levels (desktop home; keep the phone
composition as is). This pair's remaining text/heading gap after
this fix is the "Over 120" wording alone — Dustin's Q2 ruling,
intentional, closes at cutover; do not touch the wording.

## Hard constraints

- **Never touch `.github/workflows/*`**.
- **Do NOT run `npm run test:app:parity`** and do not edit `tests/parity/` or
  the allowlist.
- **Foreground-only execution.**
- **Start implementing immediately** — every item is diagnosed above.
- Passing pairs must keep passing. Locked geometry untouched; axe
  gate stays green.

## Gate

`npm run verify:packages && npm run lint:app && npm run build:app:deps && npm run typecheck:app && npm run test:app && npm run build:app && npm run check:app:media && npm run check:app:axe && npm run test:app:deployed && npm run test:app:content && npm run test:app:visual && npm run build`
