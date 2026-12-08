# Mobile header player — miniature chip in the header, tap expands the full player in place

## Dustin's direction (voice call, 2026-12-07)

The desktop/iPad header player (PR #165) stays exactly as it is. On
PHONE widths the player must ALSO live in the header — but as something
miniature: a small chip in the header, not the full player. Tapping the
chip opens up the full player right there. It must NOT navigate to the
Music page — no link behaviour anywhere in the mobile variant.

## Behaviour (binding)

1. **Visibility rule unchanged:** the player appears only when a track
   is loaded (playing or paused) — nothing shows when idle, at any
   width. One player instance only, ever.
2. **Below 768px — the chip:** the header's right-hand cluster carries
   a miniature chip: status dot + play/pause button + the track title
   hard-truncated to fit. The chip fits inside the existing phone
   header: header height is IDENTICAL in idle, playing-collapsed, and
   playing-expanded states (rendered assertions, as with the desktop
   repair), nothing spills past the viewport edge, and the brand,
   Plan pill, and account button keep their anatomy (flex shrink rules
   in the spirit of the desktop :has(.hues-player) fitting, tightened
   for phone widths — test at 390px and 360px).
3. **Tap expands in place:** tapping the chip anywhere except its
   play/pause button (which just toggles play) opens the FULL player
   as a panel anchored directly under the header, overlaying the page
   (the page does not shift or reflow under it). The panel carries:
   full track title (wrapping allowed here), set label, previous
   controls as in the standard player — next, play/pause, stop — and
   a close/collapse control. Tapping the chip again, the close
   control, pressing Escape, or tapping outside the panel collapses
   it back to the chip. The title in chip and panel is TEXT, never a
   link; nothing in the mobile variant navigates anywhere.
4. **The floating corner card below 768px is removed** — the chip +
   panel replace it. Any corner-card-only styles/tests retire with it.
5. **≥768px untouched:** the one-line header player from PR #165,
   including its title link to /music, its baselines, and its specs.
6. **Accessibility:** the chip is a real button with `aria-expanded`
   and `aria-controls`; the panel is labelled; Escape closes; focus
   returns to the chip on close; axe stays green.

## Tests

Extend the shell visual/unit specs: at 390px (and a 360px case for
the fit assertions) — chip present when playing, absent when idle;
header height identical across idle / playing-collapsed /
playing-expanded; chip + pill + account bounding boxes inside the
viewport in the playing state; panel opens on chip tap, closes on
chip tap again / close control / outside tap; play/pause on the chip
does not open the panel; no corner card exists below 768px. Regenerate
ONLY the phone baselines this change legitimately moves; desktop and
iPad baselines must not change. Content snapshots' fetchedAt churn is
the only other tolerated diff.

## Execution rules (binding)

Implement first, checkpoint to the run branch as soon as typecheck
passes, run gate stages in order, fix failures stage-locally.
Foreground-only: never background a command and end the turn awaiting
it. Never touch .github/workflows/*, the parity harness, or the
allowlist. Do NOT run test:app:parity.

## Gate

The pinned verify command supplied with the dispatch (verify:packages,
lint:app, build:app:deps, typecheck:app, test:app, build:app,
check:app:media, check:app:axe, test:app:deployed, test:app:content,
test:app:visual, root build).
