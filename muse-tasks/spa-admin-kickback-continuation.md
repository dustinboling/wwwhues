# Task: admin dashboard — finish the two leftover review items

A Wonder kickback round on the merged admin UI (PR #178) fixed four items in its transcript but died at the job time wall before publishing (it backgrounded its verify and ended the turn awaiting it — its work was lost). Two of its items already reached main by other routes (the purge dialog close via PR #191; the content/admin.ts helper tests via the admin continuation). This task lands ONLY the two remainders, plus one small extra from the same review. Do not redo anything already in main — check first.

## Items

1. **aria-describedby wiring (accessibility):** in `routes/admin/catalyst.tsx`, `AdFieldShell` renders hint and error elements with ids, but the rendered form controls do not reference them. Wire `aria-describedby` onto each rendered control so it names its hint id and, when present, its error id (error also keeps its existing `aria-invalid`/role wiring if present — do not regress it). Cover every control type AdFieldShell wraps.
2. **Comment reconciliation:** `content/admin.ts` (and `renderer/admin.tsx` if it carries the same wording) describes the dashboard's data access as reading/writing state and actions "and nothing else". The dashboard also downloads plaques via `GET /api/admin/plaques.csv` (served by server/api.ts → the board). Update the comment(s) to name that route explicitly so the comment matches the real contract. Comment-only change; no behavior change.
3. **Purge stale errors:** in the This or That purge flow (`BoardCard.purge()` or its equivalent in the admin board code), a successful purge closes the confirmation dialog (already in main) but leaves any stale error message from a previous failed attempt in place. Clear the stale error on success.

## Tests

- Unit/render tests: a control rendered through AdFieldShell carries aria-describedby naming the hint id, and the error id when an error is shown; purge success clears a previously set error (extend the existing admin board tests).
- No visual baseline changes expected; if the aria wiring changes any rendered attribute a snapshot pins, update only that snapshot and say why in the PR body.

## Execution rules (binding)

- Run every verify/gate command IN THE FOREGROUND inside your turn. NEVER background a command and end the turn waiting for it.
- Checkpoint-push to your WIP branch as soon as typecheck passes, then continue.
- Do not touch `.github/workflows/*`.
- Gate, in order: `npm run verify:packages && npm run lint:app && npm run build:app:deps && npm run typecheck:app && npm run test:app && npm run build:app && npm run check:app:media && npm run check:app:axe && npm run test:app:deployed && npm run test:app:content && npm run test:app:visual && npm run build` — pin this as the dispatch verify_command.
