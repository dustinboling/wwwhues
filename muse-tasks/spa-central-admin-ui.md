# Central admin, part 2 — the Catalyst dashboard at /admin

## Context

Part 1 (PR #173, merged) replaced the four backend boards with one
SiteBoard Durable Object behind the site worker. It already serves a
complete admin API under `/api/admin/*` behind ONE sign-in: first-run
setup takes the `ADMIN_SETUP_CODE` env value, the admin sets one
password, and one session cookie covers every admin route. The old
/arcade/admin and /volunteer/admin page routes were removed in part 1.
This task builds the dashboard UI on that API — nothing else.

Dustin's standing conditions: one sign-in for the entire dashboard;
the scattered per-section admins go away; Tailwind Plus (Catalyst kit)
for ALL admin areas, iPad-first, on latest Tailwind mapped onto the
@hues design tokens (AGENTS.md standing rules). Do not change visitor
pages, the visitor account flow, or the backend API.

## Build

1. **Routes.** `/admin` (dashboard home) with section routes beneath
   it (e.g. /admin/sponsorships, /admin/gatherings, /admin/volunteers,
   /admin/this-or-that, /admin/visitors) — client-routed inside the
   admin shell, prerendered shell, no visitor chrome (no site header,
   tab bar, or footer inside the admin), excluded from the sitemap
   and noindexed.
2. **Sign-in + first-run.** An admin who is not signed in gets the
   sign-in screen. When the board reports setup is not complete, the
   same screen offers first-run setup: enter the setup code (the
   ADMIN_SETUP_CODE env value — read server-side only, never shipped
   to the client or hardcoded; tests use a fixture), set the one
   password, land signed-in on the dashboard. Sign-out clears the
   session. Every state (loading, signed-out, setup, error) is a
   designed Catalyst screen, not a bare form.
3. **Shell.** Catalyst application layout: left sidebar with the
   section nav (Overview, Sponsorships, Gatherings & RSVPs,
   Volunteers, This or That, Visitors), content area right, Hues
   tokens for color/type so it reads as ours. iPad-first (the primary
   admin device), fully usable at desktop and phone widths.
4. **Sections on the part-1 API.** Each section does the real work
   the old per-board admins did, against `/api/admin/*` only:
   - Overview: the counts/summary the API exposes.
   - Sponsorships: items, their state, and interest signups.
   - Gatherings & RSVPs: create/edit/delete gatherings, see RSVPs.
   - Volunteers: signups, shifts/tasks, the board's admin actions.
   - This or That: catalog/state the API exposes for the game.
   - Visitors: the visitor accounts list the API exposes.
   Match each section to the API's actual endpoints and payloads —
   read server/api.ts and the site-board code first; do not invent
   endpoints. Where the old admins had an action the API kept, the
   dashboard has it too.
5. **Redirects.** /arcade/admin and /volunteer/admin answer with a
   one-hop 301 to /admin (server redirect table + its tests), so old
   bookmarks land on the dashboard.
6. **Tests.** Extend the suites that pin this surface: deployed-shape
   (admin shell serves, noindex, old-admin redirects), unit coverage
   for the admin client's API mapping where the codebase's patterns
   call for it, visual specs for the sign-in/setup screens and the
   dashboard shell at iPad (1180×820) and phone (390×844) with a
   signed-in fixture session, axe clean on the admin screens. No
   changes to existing baselines outside the admin surface.

## Execution rules (binding)

Implement first, checkpoint as soon as typecheck passes, run gate
stages in order, fix failures stage-locally. Foreground-only: never
background a command and end the turn awaiting it. Never touch
.github/workflows/*, the parity harness, or the allowlist. Never
commit any setup-code or password value — fixture strings in tests
must be obviously fake.

## Gate

The pinned verify command supplied with the dispatch (verify:packages,
lint:app, build:app:deps, typecheck:app, test:app, build:app,
check:app:media, check:app:axe, test:app:deployed, test:app:content,
test:app:visual, root build). Do NOT run test:app:parity.
