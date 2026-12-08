# One central admin at /admin (Tailwind Plus Catalyst)

## Dustin's direction (2026-12-07)

One central admin for the whole main website at **hues.flowers/admin**,
holding the admin for everything on the site. Today the admins are
scattered: the Play board's admin sits at /arcade/admin (sponsorships,
gatherings/events, RSVPs, interest lists) and the volunteers' admin at
/volunteer/admin — Dustin found the events under "arcade" and asked,
reasonably, why. This task gives the site one admin home.

## The UI (standing rule — Dustin, 2026-11-25)

Admin surfaces are built with **Tailwind Plus (Application UI blocks +
Catalyst UI kit) on the latest Tailwind**, mapped onto the @hues
design tokens. This is that build:

- Wire Tailwind v4 into the app scoped to the admin section only
  (admin stylesheet entry; `@theme inline` mapping the @hues token
  variables). **Visitor-facing CSS must not change** — the visual
  suite is the proof.
- Layout: the Catalyst sidebar application layout — left sidebar nav,
  content area, iPad-first (admin device priority), fully usable on
  phone and desktop. Sections:
  - **Overview** — live counts/status from each board (sponsorships
    taken, gatherings, RSVPs, volunteer signups, This or That pairs),
    each linking into its section.
  - **Play board** — the existing Play admin client (sponsorships,
    gatherings/events, RSVPs, item + paver interests) moved here
    whole; no functional changes to the board or its API.
  - **Volunteers** — the existing volunteer admin (overview, signups,
    tasks) moved here whole.
  - **This or That** — if an admin UI for the board exists in the
    codebase, move it here the same way; if none exists, an Overview
    panel with live pair/vote counts and a note that pair management
    is API-only today. Do not invent new This or That admin features.
- Page routes move: /arcade/admin → **301 to /admin/play**;
  /volunteer/admin → **301 to /admin/volunteers**. The API paths do
  NOT move (server adminRoutes and the boards' endpoints stay exactly
  as they are — this is a page-location change, not a backend change).
- Auth for v1: each section keeps its own board login exactly as
  today (same cookies, same setup flows — the Play board's setup was
  completed 2026-12-07). The hub shows each section's lock state.
  A single shared admin password across boards is phase 2 and is
  OUT of scope here.
- /admin and everything under it: noindex, excluded from the sitemap
  and llms.txt, not linked from visitor navigation. The tab bar,
  header, footer and More sheet do not change.

## Execution rules (binding)

Implement first, checkpoint as soon as typecheck passes, run gate
stages in order, fix stage-locally. Foreground-only: never background
a command and end the turn awaiting it. Never touch
.github/workflows/*, the parity harness, or the allowlist.

## Gate

The pinned verify command supplied with the dispatch (verify:packages,
lint:app, build:app:deps, typecheck:app, test:app, build:app,
check:app:media, check:app:axe, test:app:deployed, test:app:content,
test:app:visual, root build). Add unit/content coverage for the /admin
routes and the two redirects. Do NOT run test:app:parity.
