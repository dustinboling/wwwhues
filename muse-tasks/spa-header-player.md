# Header music player on desktop and iPad landscape (Dustin, 2026-12-02)

Dustin's instruction, verbatim: "On desktop and iPad landscape put a music
player in the header."

## What exists today

- One audio engine (`renderer/player.ts`) — do not change its behavior.
- One `MiniPlayer` (`packages/ui/src/shell/MiniPlayer.tsx`), rendered by
  `renderer/shell.tsx` into the shell's `player` slot. It renders only when
  a track is loaded (idle = absent). Its CSS (`packages/ui/src/styles/
  overlays.css`) floats it above the tab bar on phone and docks it as a
  bottom-right corner card at desktop widths.

## The change

At the widths where the desktop header shows (≥768px — this covers desktop
and iPad landscape, the two cases Dustin named), the player lives **in the
header** instead of the bottom-right corner:

1. When a track is loaded, the player renders inside the site header bar
   (right-hand cluster, alongside the Plan a visit pill and the account
   button), with the same anatomy as today: status dot, track title
   (linking to /music), set label, next, play/pause, stop.
2. The bottom-right corner card no longer appears at ≥768px.
3. Phone (<768px) is unchanged in every respect: the player floats above
   the tab bar exactly as today.
4. Idle is still absent: no track loaded, no player anywhere. Do not add
   an always-visible start control — this task is placement only.
5. The header must not change height or shift its other contents when the
   player appears or disappears. The track title truncates with an
   ellipsis rather than pushing the nav; the header row stays one line.
6. At ≥768px the player must not reserve shell space: the
   `--shell-player-height` reservation the MiniPlayer maintains is a
   phone concern (content clearance above the tab bar); the in-header
   player needs no page-space reservation at any width.
7. Player controls keep their accessible names and visible focus; the
   axe gate stays at zero serious/critical at 390 and 1280.

## Implementation notes

- Prefer rendering the player into a header slot over repositioning the
  floating card with CSS: the shell composition owns placement. The
  SiteHeader in `packages/ui` may gain an optional slot; the app shell
  passes the same `MiniPlayer` element (a header modifier class for its
  in-header layout is fine).
- One player instance only — never render both the header player and the
  floating/corner player at the same width.
- Do not touch `.github/workflows/*`, the parity harness, or the
  allowlist. Production source for everything else stays the spec; copy
  and locked tab-bar geometry do not change.

## Tests

- Update or add visual specs: at 1280 the playing-state player is inside
  the header (assert its bounding box is within the header's box) and no
  corner card exists; at 390 the floating player is unchanged.
- Regenerate only the baselines this change actually moves (the desktop
  mini-player shots); mobile baselines must not change.
- Unit/content tests for the shell updated where they pin the player's
  placement.

## Gate

The pinned verify command supplied with the dispatch is the gate. Run it
foreground-only; never background a command and end the turn.
