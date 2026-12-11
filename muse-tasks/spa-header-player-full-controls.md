# Header player — wider on larger screens, full transport (Dustin, 2026-12-10)

Dustin, looking at the site on a larger screen: "The header player on larger
screens should be wider. Add all buttons that a player should have." The
current ≥768px header pill truncates the track title to a few characters
("Pe…") and carries only next, play/pause, and stop. Widen it and give it the
complete standard transport. The engine already supports almost everything —
this is a shell/UI build plus one small engine addition (volume).

## What to build

At ≥768px (the in-header MiniPlayer presentation), the playing-state player
becomes a wider pill carrying, in one row:

- Status dot (existing) and the track title + set label (existing) — the
  title gets the room it needs: full title at desktop widths, truncating
  gracefully only when the header genuinely runs out of room.
- **Previous track** button (new in the header player; the engine's
  `previousTrack()` in renderer/player.ts already exists — wire it through
  renderer/shell.tsx into the kit component).
- Play/pause (existing), **Next track** (existing), Stop (existing).
- **Seek bar with elapsed and total time**: a real slider the visitor can
  drag or keyboard-step to move through the song, fed by the engine's
  `useAudioProgress` + `seekTo` + `formatTime` (all exist). Slim, in-row —
  see the height rule below.
- **Volume control with mute**: new. Add volume/mute to the shared engine
  (renderer/player.ts): a volume value applied to the one shared audio
  element, a mute toggle, and state the shell can render. Update the
  player.ts header comment that currently says the player has no volume
  controls — that was old-site parity, and Dustin's ruling supersedes it.
  Persisting volume alongside the existing restored-playback storage is
  welcome if it fits cleanly; session-only is acceptable, do not let
  persistence block the build.

Icons: the kit set (packages/ui/src/media/Icon.tsx) has `next` but no
previous/volume glyphs. Add `previous` (the next glyph's mirror), `volume`,
and `volume-muted` in the same stroke style and sizing conventions.

## Binding constraints (standing rules — do not trade these away)

- **Height rule (Dustin, 2026-12-07): the header player stays exactly the
  account button's height** — the existing token binding
  (`calc(var(--button-icon-round-size) − 2 × var(--space-050))`) stands.
  Wider, never taller: one row, the seek bar slim inside it. The existing
  rendered height-equality assertions (phone 390, desktop 1280, iPad
  1180×820) must keep passing against the new layout.
- **Header only.** No bottom overlay, no floating corner card, at any width.
- **One shared player.** The header player, the home Sound of Hues card, and
  the Music page all ride the one engine and the one audio element; starting
  or controlling playback anywhere stays in sync everywhere. The home card
  and Music page keep their current anatomy — this task changes the header
  presentation (and the engine only by adding volume).
- **Idle state unchanged**: the circular beamed double-note button at every
  width when nothing has started.
- **Phone (<768px) unchanged**: the header chip and its expand-in-place
  panel keep their current behavior and baselines. If the shared kit
  component makes some fallout unavoidable, keep it minimal, regenerate
  the affected baselines, and flag it in the PR body.
- **Header fit**: verify the wider player coexists with the logo block, the
  desktop nav pill, the account button, and the Menu button at 768, 1024,
  1180×820, 1280, and a wide desktop width — no overlap, no wrap, no
  clipped controls. Where 768–1023 genuinely cannot fit everything, the
  title yields first (truncation), never a control.
- **Accessibility**: every control has an accessible label; the seek and
  volume controls are true sliders (native range input or equivalent
  slider semantics) with accessible names, keyboard operation, and visible
  focus; track-change announcements keep working; WCAG 2.2 AA floor.
- The Hues look: stitched packet dress, soft shadow, polished native-app
  feel — the wider pill should look like it was always this width.

## Tests and gate

- Kit/unit tests for the new MiniPlayer anatomy and the engine volume
  behavior, in the suites that already cover them.
- Visual specs: pin the wider full-transport header player at desktop and
  iPad widths (visible previous/seek/volume controls, title no longer
  truncated to a stub at desktop width), extend the height-equality
  coverage to the new layout, regenerate baselines for the changed shots
  and eyeball them before committing.
- The standard gate is the dispatch's verify_command; run it in the
  foreground, stage by stage, fixing failures where they surface.

## Execution rules

- Approval: Dustin's standing auto-approval covers running this repo's own
  code for gates, builds, and tests — proceed without waiting on approval
  prompts (the run is headless regardless).
- Implement first; checkpoint-push as soon as typecheck passes; never end
  a turn waiting on a backgrounded command.
- Never touch `.github/workflows/*`.
- The @hues packages are the in-repo `file:packages/...` lift — never route
  them to a registry, never pin registry versions.
