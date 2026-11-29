# REMOVE the Petal Unfold prototype entirely (Dustin's ruling, 2026-11-28)

Dustin reviewed the prototype on his phone and ruled: "Scrap it
entirely." Remove everything PR #113 added — no integration, no
remnants, no replacement effect. Page navigation returns to exactly
what it was before the prototype: instant route commits, no transition
coordinator.

## Remove

- Routes `/preview/petal-a` and `/preview/petal-b` (their whole route
  directories and content).
- The transition coordinator: `renderer/petal-transition.ts`,
  `renderer/petal-transition.css`, and its wiring in
  `routes/+onRenderClient.ts` (restore that file's prior behavior for
  all other routes — focus management etc. untouched).
- Prototype-only tests: `tests/unit/petal-transition.test.ts` and the
  petal assertions added to the HTML/content tests; prerendered-document
  counts return to 30.
- Any prototype-only CSS/tokens/assets that nothing else references.

## Verify nothing else changed

- The two `/preview/petal-*` URLs return the app's 404 after removal.
- No other route's rendering, navigation, or focus behavior differs
  from main before PR #113 (except the tab-bar backdrop from PR #112,
  which stays).
- Full gate green.

## Hard constraints

- **Never touch `.github/workflows/*`**.
- **Do NOT run `npm run test:app:parity`** and do not edit `tests/parity/` or
  the allowlist.
- **Foreground-only execution:** never background a shell command and end
  your turn waiting for it.
- **Start implementing immediately.**

## Gate

`npm run verify:packages && npm run lint:app && npm run build:app:deps && npm run typecheck:app && npm run test:app && npm run build:app && npm run check:app:media && npm run check:app:axe && npm run test:app:deployed && npm run test:app:content && npm run test:app:visual && npm run build`
