# Central admin part 2 — CONTINUATION: the missing tests and redirects

## Where the work stands

PR #178 (branch `muse/47972083243`) holds the Catalyst dashboard UI
from muse-tasks/spa-central-admin-ui.md, and its build is in scope —
but two items from that task file were never delivered. This dispatch
is ONLY those two items, plus the merge with current main:

1. **The old-admin redirects (task §5).** /arcade/admin and
   /volunteer/admin must answer with a one-hop 301 to /admin, in the
   server redirect table (server/redirects.ts) with its tests updated
   to pin them. Confirmed missing: production answers 404 there today
   and no redirect-table change is in PR #178's diff.
2. **The test coverage (task §6).** PR #178 added no test files at
   all. Add: deployed-shape tests pinning the admin shell (serves at
   /admin and its section routes, no visitor chrome, noindex, absent
   from the sitemap) and the two redirects above; unit coverage for
   the admin client's API mapping following the codebase's existing
   patterns; visual specs for the sign-in screen, the first-run setup
   screen, and the signed-in dashboard shell at iPad (1180×820) and
   phone (390×844) using a fixture admin session against the test
   board. Axe stays clean on the admin screens.

## Start point (binding)

Branch from `origin/muse/47972083243` (PR #178's head), merged with
current origin/main (snapshot conflicts resolve by taking either
side — they regenerate on build). Your PR supersedes #178; it closes
when yours merges. Do not change the dashboard's UI, sections, or API
usage except where a test or redirect proves a defect — if one does,
fix the defect minimally and say so in the PR body.

## Execution rules (binding)

Implement first, checkpoint as soon as typecheck passes, run gate
stages in order, fix failures stage-locally. Foreground-only: never
background a command and end the turn awaiting it. Never touch
.github/workflows/*, the parity harness, or the allowlist. Never
commit any real setup-code or password value — test fixtures use
obviously fake strings.

## Gate

The pinned verify command supplied with the dispatch (verify:packages,
lint:app, build:app:deps, typecheck:app, test:app, build:app,
check:app:media, check:app:axe, test:app:deployed, test:app:content,
test:app:visual, root build). Do NOT run test:app:parity.
