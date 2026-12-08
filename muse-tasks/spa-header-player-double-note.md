# Task: the idle header player button gets a double music note

Dustin's ruling (voice call, 2026-12-08): the single music note on the header's idle player button is not noticeable enough as a music note. Make it a double music note — the beamed pair of eighth notes, the classic "music" glyph.

## Change (only this)

- In the idle header player button (the `hues-player-idle` control shipped in PR #194), replace the single-note SVG glyph with a beamed double eighth-note glyph, drawn in the same stroke weight, style, and optical size family as the current single note and the site's other header icons. The button itself does not change: same circle, same size, same height binding to the account button, same aria-label ("Open the music player"), same behavior (tap opens the full player in place).
- Scope is the header idle button ONLY. Do not touch the tab bar's Music medallion, the More sheet, the Music page, or any playing-state control.

## Tests

- Existing assertions keep passing (the idle button's presence/label/height tests do not depend on the glyph path).
- Regenerate the visual baselines the glyph legitimately changes (desktop header, desktop + mobile miniplayer-idle, and any other shot where the idle button appears) and eyeball each one before committing: the double note must read clearly at header size and sit optically centered in the circle. Follow the repo convention: never regenerate a baseline to hide a real regression.

## Execution rules (binding)

- Run every verify/gate command IN THE FOREGROUND inside your turn. NEVER background a command and end the turn waiting for it.
- Checkpoint-push to your WIP branch as soon as typecheck passes, then continue.
- Do not touch `.github/workflows/*`.
- Gate, in order: `npm run verify:packages && npm run lint:app && npm run build:app:deps && npm run typecheck:app && npm run test:app && npm run build:app && npm run check:app:media && npm run check:app:axe && npm run test:app:deployed && npm run test:app:content && npm run test:app:visual && npm run build` — pin this as the dispatch verify_command.
