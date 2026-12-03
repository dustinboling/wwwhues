# Header player — REPAIR: the in-header player must be one compact line

## Where the work stands

Run 47050791111 implemented the header player (spec:
`muse-tasks/spa-header-player.md`) and checkpointed it to branch
`muse/47050791111` — PR #160 is open from that branch. The
implementation's structure is right (SiteHeader player slot, one
instance placed by matchMedia in renderer/shell.tsx, engine untouched)
but its in-header layout is wrong, proven by the watchdog's rendered
screenshot, not by token arithmetic:

- The rendered in-header player is a ~133×117px TALL STACKED CARD
  inside the header: track title and set label wrap onto their own
  lines and clip behind the controls.
- The header grows from 94.375px (idle) to 145.59px (playing) — a
  direct violation of the original task's requirement 5: the header
  must not change height or shift its contents when the player
  appears; the title truncates with an ellipsis; the row stays one
  line.

## Start point (binding)

Base your work on the existing implementation, do not restart it:
fetch `origin/muse/47050791111` and branch from it. Your PR supersedes
#160 (say so in the PR body); #160 will be closed when yours merges.

## The repair

Rework the `.hues-player--header` dress (and only what it needs in the
MiniPlayer's header-variant markup) into a true one-line compact row
that fits INSIDE the header's existing content height:

- Status dot, track title (single line, ellipsis truncation), set
  label (single line, may hide before the title truncates if space is
  tight — title wins), next, play/pause, stop — all on ONE line,
  vertically centered in the header bar.
- Rendered player height must not exceed the header's content height,
  and the header's total height must measure IDENTICAL with the player
  idle (absent) and playing. Prove it with rendered measurements in a
  visual spec (bounding boxes), not token arithmetic.
- The phone floating player and the ≥768px placement rules from the
  original task are unchanged: one instance only, no corner card at
  ≥768px, idle absent everywhere.
- Regenerate ONLY the desktop miniplayer-playing baseline, from the
  FIXED layout, after the height assertions pass. No other baseline
  moves; mobile baselines must not change.

## Execution rules (binding, from the recovery dispatch)

Implement first, checkpoint as soon as typecheck passes, run gate
stages in order and fix failures stage-locally. Foreground-only: never
background a command and end the turn awaiting it. Never touch
.github/workflows/*, the parity harness, or the allowlist.

## Gate

The pinned verify command supplied with the dispatch (verify:packages,
lint:app, build:app:deps, typecheck:app, test:app, build:app,
check:app:media, check:app:axe, test:app:deployed, test:app:content,
test:app:visual, root build). Do NOT run test:app:parity.
