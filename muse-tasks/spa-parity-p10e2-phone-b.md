# Parity P10e2 — phone tail B: Arcade, Music, Sponsor, Season hub, Season Summer, Home

Package 2 of the phone tail. Evidence from the lead-side parity report
(production = /m source of truth). Method: **read the production file
before writing the staging file; copy does not change.**

## Cross-cutting culprit: the snapshot-provenance note

Staging renders a visible "Status snapshot from…" / "Sponsorship
snapshot from…" note mid-page at phone width where production has
section content. It breaks text runs AND adds height on m-home
("What's in season **Status snapshot from**…" where production reads
"What's in season **RIGHT NOW**…"), m-season-hub (same junction), and
m-sponsor. P10e1 hid this note at phone width on gather/volunteer —
apply the same treatment on **every phone route that renders it**
(search the codebase for the note; home, whats-in-season, sponsor at
minimum). Desktop rendering is out of scope here.

## Pairs in scope

| Pair | Height | Text cov | Failing |
|---|---|---|---|
| m-arcade | 3404 vs 2691 (1.27×) | 0.972 | height, text |
| m-music | 5384 vs 4300 (1.25×) | 0.979 | height, text, heading |
| m-sponsor | 2939 vs 2440 (1.21×) | 0.954 | height, text |
| m-season-summer | 4080 vs 3421 (1.19×) | 0.975 | height, text |
| m-season-hub | 4411 vs 3778 (1.17×) | 0.968 | height, text |
| m-home | 5882 vs 5608 (1.05×) | 0.906 | text, heading |

## Specifics

- **m-arcade text:** the game badge reads "Match-3" on staging;
  production reads "**MATCH-3**". Match production's case exactly.
  Height: diff the hub composition against /m/arcade section by section.
- **m-music heading:** production's closing h2 is "**Stay tuned!**"
  (lowercase t); staging renders "Stay Tuned!". Fix the heading text
  (the body runs then align). Height 1.25×: diff the phone composition
  against /m/music (hero band, set-list spacing).
- **m-home heading:** production's phone h1 is the status headline
  "The park is open — the picking is done"; the masthead ("FLORAL
  PARK") is NOT a heading on /m. Staging promotes the masthead to h1
  and demotes the status to h2. Restore production's outline at phone
  width (desktop keeps its own h1 — the dual-variant precedent).
  Also compare the phone Right Now block against production's: its
  heading is "RIGHT NOW…" — see the snapshot-note item above.
- **m-season-summer text:** the page ENDING diverges — production
  closes "…Hues Floral Park, A little world apart" directly before
  the tab labels; staging repeats the "Hues Floral Park" colophon
  text. Match production's season-page ending (the P10c /about
  precedent: the page carries its own closing).
- **Heights generally:** diff section by section against the /m page —
  order, sections present, padding/margins, card padding, hero height.
  Production's spacing is the spec; never shrink type to hit a number.

## Explicitly OUT of scope (do not "fix")

- **"Over 120" vs the counted 111:** production's /m home and /m
  dahlias still claim "Over 120 varieties"; staging says 111 per
  Dustin's counted-truth ruling (Q2). Do NOT restore the 120 claim.
  m-dahlias (text-runs only, cov 0.964) and the residual m-home text
  gap from this wording stay allowlisted until cutover by design.

## Hard constraints

- **Never touch `.github/workflows/*`**.
- **Do NOT run `npm run test:app:parity`** and do not edit `tests/parity/` or
  the allowlist.
- **Foreground-only execution.**
- **Start implementing immediately** — diagnosis is above.
- Locked tab-bar geometry untouched; axe gate stays green.

## Gate

`npm run verify:packages && npm run lint:app && npm run build:app:deps && npm run typecheck:app && npm run test:app && npm run build:app && npm run check:app:media && npm run check:app:axe && npm run test:app:deployed && npm run test:app:content && npm run test:app:visual && npm run build`
