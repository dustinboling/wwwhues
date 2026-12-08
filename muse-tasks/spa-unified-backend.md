# One database, one sign-in — unified site backend (central admin, part 1)

## Dustin's direction (2026-12-07, his words in substance)

One central admin at hues.flowers/admin with **one sign-in for the
entire dashboard**; **one single database** for the main website —
"we don't need a bunch of different databases"; the existing data is
not worth keeping — "I don't care about the data. I don't think we
have anything. I haven't been getting people signing up for anything"
— so **start fresh, no migration**; "do it the best way. Don't try to
fit old stuff together. Do it the right way"; and **just convert the
forms** — the site's pages and forms keep working exactly as they do
for visitors, pointed at the new single backend.

## Current state (verified live 2026-12-07)

Four separate backend workers, each a Durable Object with its own
SQLite store and its own admin password: accounts (hues-accounts-api),
play (hues-play-api — sponsorships, gatherings, RSVPs, item/paver
interests, paver orders), the volunteers board, and this-or-that
(hues-thisorthat-api — pairs, entries, votes). Live inventory: 0
gatherings, 0 sponsorships taken, the sponsorship catalog and
volunteer tasks are seed content, and the only accounts are Dustin's
own two plus inert test accounts. Nothing migrates; seed content is
re-seeded from the repo's content/data files.

## Build — one worker, one database, one sign-in

1. **One database.** A single Durable Object class in the SPA worker
   itself (worker `huesflowers-spa`) with SQLite storage — the
   SiteBoard — holding every table the site needs: admin credentials
   + admin sessions; visitors + visitor sessions; sponsorship items +
   sponsorships; item interests; paver interests + paver orders;
   gatherings + RSVPs; volunteer tasks + signups; this-or-that pairs,
   entries + votes. The four service bindings (ACCOUNTS_API, PLAY_API,
   VOLUNTEER_API, THISORTHAT_API) and their proxy routes come out of
   the worker config and server code. Seed content loads on first
   run from the repo's existing data: the sponsorship catalog
   (Dahlia Bed $100 active with season pass, the three coming-soon
   items, paver sizes), the volunteer task list, and the this-or-that
   pair catalog (photo URLs are the cdn.hues.flowers ones).
2. **One sign-in.** A single admin account for the whole dashboard:
   first-run setup takes a one-time code from the worker secret
   `ADMIN_SETUP_CODE` (read from env, never hardcoded; tests use a
   fixture value), the admin sets ONE password, and one session
   cookie covers every `/api/admin/*` route. All per-board admin
   passwords, cookies, and setup flows are removed.
3. **Convert the forms.** Every public read/write the SPA serves
   keeps its exact public shape (paths + request/response JSON) but
   is served by the SiteBoard: account signup/signin/me/update/
   signout (semantics unchanged — name+email+mobile, no password,
   matching pair signs in, split pair 409, 90-day token sessions),
   sponsor, rsvp, item-interest, paver-interest, paver-order,
   volunteer public-state + signup, and the this-or-that state /
   entry / vote endpoints routed through this worker. Turnstile
   gating on public writes is unchanged. Visitor pages do not change
   — the visual suite is the proof.
4. **Admin API.** `/api/admin/*` serves the whole site's admin data
   behind the one sign-in: overview counts, sponsorships + interests
   + paver orders, gatherings + RSVPs (create/edit/delete events),
   volunteer tasks + signups, this-or-that pairs + vote totals,
   visitor accounts. (Part 2 builds the Catalyst /admin UI on this
   API; the old /arcade/admin and /volunteer/admin page routes are
   removed in this part — the new dashboard replaces them.)
5. **Tests.** Unit coverage for the board: admin setup/login/session,
   account conflict rules, sponsorship caps, gathering RSVP, volunteer
   signup, vote counting; endpoint-shape tests for every converted
   public route. Update any content/deployed tests that pinned the
   old backends or admin page routes.

## Execution rules (binding)

Implement first, checkpoint as soon as typecheck passes, run gate
stages in order, fix stage-locally. Foreground-only: never background
a command and end the turn awaiting it. Never touch
.github/workflows/*, the parity harness, or the allowlist.

## Gate

The pinned verify command supplied with the dispatch (verify:packages,
lint:app, build:app:deps, typecheck:app, test:app, build:app,
check:app:media, check:app:axe, test:app:deployed, test:app:content,
test:app:visual, root build). Do NOT run test:app:parity.
