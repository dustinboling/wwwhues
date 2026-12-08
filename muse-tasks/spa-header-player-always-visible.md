# Task: the music player lives in the header at all times (idle = music-note circle)

Dustin's ruling (voice call, 2026-12-07, verbatim substance): the music player needs to be in the header at all times. By default, when nothing is playing, it is a music note icon in a circle. When they tap it, it opens up the full player, and they can click the play button there. Once music is playing, the music note changes to the small player with a pause button.

## Current state (verify against the code before changing it)

- At ≥768px the header shows the MiniPlayer only while music plays; idle shows nothing.
- On phones the PlayerChip appears only while music plays; idle shows nothing.
- The expanded player panel (under the header) exists on phones via the chip.
- The shared album cover is already hosted: https://media.hues.flowers/music/covers/sound-of-hues-album.webp — the expanded player does not show it yet. This task adds it.

## Build

1. **Idle state, every width:** the header's right cluster always renders a circular music-note button when no track has started. Same height as the user account icon button — bind to the existing token expression the header player already uses (`calc(var(--button-icon-round-size) − 2 × var(--space-050))`); do not hardcode a pixel value. The glyph is an SVG music note in the site's icon style (never an emoji). Accessible name along the lines of "Open the music player", with aria-expanded reflecting the panel state.
2. **Tap the idle button → the full player opens in place under the header** (the existing expanded panel, at every width — not just phones). The panel carries the play button; pressing play starts the park music (the default website collection). Escape and outside-click close the panel, matching the phone chip's existing behavior. Opening the panel never navigates anywhere.
3. **Playing state:** once music is playing, that header spot becomes the small player with a pause button — the existing ≥768px header MiniPlayer dress on larger screens, the existing phone chip on phones. Tapping it (phone) still expands the panel; the panel in the playing state shows the shared album cover (below).
4. **Album cover in the expanded player:** the expanded/full player shows the ONE shared album cover for the website collection — https://media.hues.flowers/music/covers/sound-of-hues-album.webp — self-hosted on media.hues.flowers (never hotlink anything else). No per-song art. No text baked into the image; track titles remain real text in the player. (When other music types are added later, each will get its own cover — structure the cover as a property of the collection, not a hardcoded one-off in the component, if the codebase makes that natural; do not build a general system beyond that.)
5. **Invariants:** header height is IDENTICAL in idle, panel-open-collapsed-header, and playing states at phone, iPad, and desktop widths (the panel hangs below the header; it never grows the header bar itself). No floating corner card at any width. No bottom overlay. The homepage "The Sound of Hues" card keeps working against the same single shared player. The Music page is unchanged.

## Tests

- Rendered assertions: the idle music-note button is present in the header with no playback at 390, 768, 1180, and 1280 widths; its height equals the account button's height in idle, and the header height is equal across idle and playing states (extend the existing height tests rather than duplicating them).
- Interaction: tapping the idle button opens the panel (aria-expanded flips); the panel's play button starts playback (mock audio as existing player tests do); once playing, the header shows the pause-bearing small player; the expanded player contains the album-cover image pointing at the media.hues.flowers URL above.
- Update the visual baselines the idle state legitimately changes (the shell miniplayer-idle family at minimum) and eyeball each regenerated baseline before committing it. Follow the repo convention: never regenerate a baseline to hide a real regression.

## Execution rules (binding)

- Run every verify/gate command IN THE FOREGROUND inside your turn. NEVER background a command and end the turn waiting for it — a prior run died at the 3-hour wall doing exactly that and lost all its work.
- Checkpoint-push to your WIP branch as soon as typecheck passes, then continue.
- Do not touch `.github/workflows/*`.
- Gate, in order: `npm run verify:packages && npm run lint:app && npm run build:app:deps && npm run typecheck:app && npm run test:app && npm run build:app && npm run check:app:media && npm run check:app:axe && npm run test:app:deployed && npm run test:app:content && npm run test:app:visual && npm run build` — pin this as the dispatch verify_command.
