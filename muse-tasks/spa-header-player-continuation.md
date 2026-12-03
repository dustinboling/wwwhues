# Header player — CONTINUATION: fit the header row, regenerate one baseline

## Where the work stands

PR #163 (branch `muse/47056306243`) holds the header player with the
one-line compact row repair: header height is identical idle and
playing (94.375px), the player is one line inside the header, and every
gate stage except visual has verified green on that head (packages,
lint, typecheck, unit 167, build:app, media, axe, deployed smoke,
content, root build). Two items remain — this dispatch is only these:

1. **Playing-state horizontal overflow at 1280px.** With the player
   present, total header content measures ~1296px against ~1200px
   available, so the Plan pill and account button spill past the
   viewport edge. Fix the flex layout so everything fits inside the
   header at 1280px: the brand block and the right-hand cluster must
   be able to shrink (flex min-width / basis / shrink on the brand
   and pill as needed); the player title already ellipsizes — the
   player cluster may also narrow before anything spills. Nothing may
   render outside the header's box at 1280px in idle OR playing
   states; at wider widths the layout breathes as today. Do not change
   the header's height, the brand artwork, or the pill/account
   anatomy — this is flex fitting only.
2. **Regenerate ONLY the desktop miniplayer-playing baseline** from
   the fixed layout (the current baseline is the old tall stacked
   card; the fixed player is a 163×39px one-line row — the watchdog's
   run confirmed every rendered assertion passes and only the
   screenshot comparison fails against that stale baseline). No other
   baseline moves; mobile baselines must not change.

## Start point (binding)

Branch from `origin/muse/47056306243` (PR #163's head). Your PR
supersedes #163 and #160; both close when yours merges. Keep the
diff to these two items plus the tests that pin them: extend the
shell visual spec with a playing-state no-overflow assertion at
1280px (scrollWidth == clientWidth on the header, and the pill +
account bounding boxes inside the viewport).

## Execution rules (binding)

Implement first, checkpoint as soon as typecheck passes (the
no-changes guard is fixed on main — committed checkpoints are safe),
run gate stages in order, fix failures stage-locally. Foreground-only:
never background a command and end the turn awaiting it. Never touch
.github/workflows/*, the parity harness, or the allowlist.

## Gate

The pinned verify command supplied with the dispatch (verify:packages,
lint:app, build:app:deps, typecheck:app, test:app, build:app,
check:app:media, check:app:axe, test:app:deployed, test:app:content,
test:app:visual, root build) — the full visual suite included, not
just the shell spec. Do NOT run test:app:parity.
