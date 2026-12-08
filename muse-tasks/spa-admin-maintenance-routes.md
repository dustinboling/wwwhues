# Expose the admin maintenance endpoints through the API layer

## The gap

The SiteBoard implements two maintenance endpoints, both gated by
the ADMIN_SETUP_CODE secret:

- POST /admin/maintenance/reset-admin — clears the admin credentials
  back to the un-setup state (the password-recovery path).
- POST /admin/maintenance/purge — pre-setup only; clears board
  activity.

But server/api.ts never routes them: a request to
/api/admin/maintenance/reset-admin answers 404 today. Without the
reset route there is NO way to recover the dashboard if the admin
password is ever lost — setup is one-way. The unified backend (PR
#173) and the dashboard UI (PR #185) are merged and live; this is
the missing wire.

## Build

1. In server/api.ts, route POST /api/admin/maintenance/reset-admin
   and POST /api/admin/maintenance/purge to the board, following the
   exact pattern of the existing admin routes (boardJson, body
   pass-through). The board's own setup-code check is the gate — do
   not add a session requirement (reset exists precisely for when
   the password is unavailable) and do not weaken the existing CSRF
   layer, which already covers every /api route.
2. Tests: unit coverage pinning both routes (registered, POST-only,
   body forwarded, board's status/body returned verbatim — including
   the 403 for a wrong code and reset-admin's post-setup
   availability vs purge's pre-setup-only refusal, as the board
   implements them). Follow the existing api test patterns
   (tests/unit/api-proxy.test.ts and neighbors).
3. Nothing else changes: no UI work, no board behavior changes, no
   new endpoints beyond these two.

## Execution rules (binding)

Implement first, checkpoint as soon as typecheck passes, run gate
stages in order, fix failures stage-locally. Foreground-only: never
background a command and end the turn awaiting it. Never touch
.github/workflows/*, the parity harness, or the allowlist. Never
commit any real setup-code or password value. Do NOT run
test:app:parity.

## Gate

The pinned verify command supplied with the dispatch (verify:packages,
lint:app, build:app:deps, typecheck:app, test:app, build:app,
check:app:media, check:app:axe, test:app:deployed, test:app:content,
test:app:visual, root build).
