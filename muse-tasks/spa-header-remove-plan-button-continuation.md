# Plan-button removal — CONTINUATION: merge main, regenerate the shell baselines

## Where the work stands

PR #184 (branch `muse/47977393029`) removed the header's "Plan a
visit" pill at every width, exactly per
muse-tasks/spa-header-remove-plan-button.md, and its workflow gate
passed. It now conflicts with current main — and not only in the
usual snapshot files. After this branch was cut, main landed the
header player height work (PR #181) and the player chip fixes
(PR #183), which regenerated five shell baseline PNGs (desktop
footer, desktop miniplayer-idle, desktop miniplayer-playing, mobile
miniplayer-idle, mobile miniplayer-playing). Neither side's copies
of those five are right for the combined tree: main's still show the
Plan pill; this branch's still show the old player height.

## This dispatch (only this)

1. Branch from `origin/muse/47977393029` (PR #184's head) and merge
   current origin/main. Snapshot conflicts resolve by taking either
   side — they regenerate on build.
2. Regenerate ONLY the five conflicted shell baselines on the merged
   tree (tests/visual/baselines/{desktop,mobile}/shell.visual…), so
   the rendered shots carry BOTH changes: no Plan pill anywhere, and
   the player/chip at the account-button height. Do not regenerate
   any other baseline; if another baseline fails, report it in the
   PR body rather than regenerating it.
3. Eyeball the regenerated shots before committing: the header row
   must show the player and the account button with no pill and no
   gap where the pill was, at phone and desktop widths.
4. Run the full gate. Your PR supersedes #184; it closes when yours
   merges.

## Execution rules (binding)

Implement first, checkpoint as soon as typecheck passes, run gate
stages in order, fix failures stage-locally. Foreground-only: never
background a command and end the turn awaiting it. Never touch
.github/workflows/*, the parity harness, or the allowlist. Do NOT
run test:app:parity.

## Gate

The pinned verify command supplied with the dispatch (verify:packages,
lint:app, build:app:deps, typecheck:app, test:app, build:app,
check:app:media, check:app:axe, test:app:deployed, test:app:content,
test:app:visual, root build).
