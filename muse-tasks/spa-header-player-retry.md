# Header music player — RECOVERY dispatch (supersedes run 47025282948)

The original task is `muse-tasks/spa-header-player.md` — read it first;
its spec is unchanged and complete. This file exists because the first
run (47025282948) consumed the entire 180-minute job timeout inside its
initial agent turn and was cancelled with NO checkpoint and NO PR. The
work itself is a placement change to one component — it does not need
three hours of inspection.

## Execution rules for this run (binding)

1. **Implement immediately.** The original task file already contains
   the full map (engine, MiniPlayer, shell slot, CSS home). Spend no
   more than a handful of reads confirming those paths, then write the
   change: player into the header at ≥768px, corner card gone at
   ≥768px, phone untouched, idle still absent, header height stable.
2. **Checkpoint early.** As soon as the implementation compiles
   (typecheck passes), commit and push to your WIP branch BEFORE
   running the full gate. A checkpointed partial run is recoverable; an
   un-checkpointed perfect run is not.
3. **Gate discipline.** Run the pinned verify stages in order. On a
   failure, fix that failure and re-run that stage — do not restart
   the whole chain per iteration, and do not re-inspect the codebase
   between fixes.
4. **Baselines.** Regenerate only the desktop mini-player baselines
   this change actually moves. Known environment fact (Quinn's
   standing ruling): the two full-viewport miniplayer-idle shots vary
   by a few hundred pixels between the GitHub runner and local
   machines on text antialiasing alone; the per-assertion
   maxDiffPixels: 600 on those two shots already accounts for it. Do
   not loop on baseline regeneration — regenerate once, run once, move
   on.
5. Foreground-only execution: never background a command and end the
   turn awaiting it. Never touch .github/workflows/*.

## Gate

The pinned verify command supplied with the dispatch is the gate
(verify:packages, lint:app, build:app:deps, typecheck:app, test:app,
build:app, check:app:media, check:app:axe, test:app:deployed,
test:app:content, test:app:visual, root build). Do NOT run
test:app:parity (Hue runs it lead-side).
