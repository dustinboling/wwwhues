# Header player height = account button height

## The ask (Dustin, 2026-12-07)

The header player must be the same height as the user account icon
button in the header — the round button sized by
`--button-icon-round-size` (`.hues-account-button` in
packages/ui/src/styles/actions.css). Today the header player's height
is whatever its contents make it; Dustin wants the two sitting at
exactly the same height in the header row.

## Scope

- Applies to BOTH header placements of the player: the ≥768px header
  row (`.hues-player--header` in packages/ui/src/styles/overlays.css)
  and the phone header chip (PlayerChip, shipped in PR #176). Each
  must render at exactly the account button's height.
- Implement it by binding the player/chip height to the same token
  the account button uses (`--button-icon-round-size`) — one source
  of truth, so the two can never drift apart again — with the inner
  row (status dot, titles, controls) centered inside that height.
  Do not hardcode a pixel value copied from the token.
- The account button itself does not change. The header's total
  height does not change, idle vs playing stays identical, the
  one-line title ellipsis and the 1280px no-overflow behavior from
  the earlier header-player work all stay intact, and the phone
  chip still expands its panel in place under the header.
- Nothing else moves: no width changes beyond what the height
  binding forces, no changes to the floating player (it no longer
  exists on phone; the desktop corner card is gone), no Music page
  changes.

## Tests

Extend the shell visual spec with rendered assertions, in the same
playing-state setups the header-player specs already use: at desktop
(1280) and iPad (1180×820) the header player's bounding-box height
equals the account button's bounding-box height (exact equality on
the rendered rects); at phone width (390×844) the chip's height
equals the account button's height in the same header. Regenerate
only the baselines this height change actually moves; no unrelated
baseline churn.

## Execution rules (binding)

Implement first, checkpoint as soon as typecheck passes, run gate
stages in order, fix failures stage-locally. Foreground-only: never
background a command and end the turn awaiting it. Never touch
.github/workflows/*, the parity harness, or the allowlist.

## Gate

The pinned verify command supplied with the dispatch (verify:packages,
lint:app, build:app:deps, typecheck:app, test:app, build:app,
check:app:media, check:app:axe, test:app:deployed, test:app:content,
test:app:visual, root build). Do NOT run test:app:parity.
