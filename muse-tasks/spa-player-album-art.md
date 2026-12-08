# Player album art — the one Sound of Hues cover in the expanded player

## Dustin's ruling (2026-12-07, voice call)

The player shows **one shared album cover** for the whole current
website collection — NOT per-song art. As other types of music are
added later, each will get its own album cover; today there is one
collection and one cover.

## The art (already made and hosted — use exactly this)

- URL: `https://media.hues.flowers/music/covers/sound-of-hues-album.webp`
- Alt text: "The Sound of Hues album cover — watercolor dahlia beds at
  dusk under string lights, golden musical notes drifting"
- It is a self-hosted media-domain file (never hotlink anything else).
  No text is baked into the painting; titles stay real text.

## Sequencing (binding)

Dispatch happens only after the mobile header player
(`muse-tasks/spa-mobile-header-player.md`) has merged to main — this
task branches from the main that contains it, and the expanded mobile
player it creates is the primary surface below. If that merge has not
happened when you read this, stop and report.

## What to build

1. **Data:** in `content/music.ts`, add the album art as a per-set
   field (e.g. `coverUrl` / `coverAlt` on `MusicSet`), with BOTH
   current sets (vocals, instrumentals) pointing at the one cover
   above — one collection, one cover. The player reads the current
   set's cover. Do not add per-track art fields.
2. **Expanded mobile player:** when the header chip is expanded, show
   the current set's cover at a generous size beside/above the track
   title and controls (follow the expansion layout the mobile-player
   task established; art, title, set label, controls read as one
   polished panel in the packet-card dress — stitched card treatment
   included, per the Hues look).
3. **Sound of Hues homepage card:** while music is playing or paused,
   the card shows the cover as a thumbnail beside the track title.
   From idle the card keeps its clean invitation face (the cover may
   appear small beside the heading if it strengthens the design —
   dealer's choice, one treatment, consistent).
4. **Music page:** if the page has a now-playing presentation, it
   shows the same cover the same way. Do not add art to every track
   row — rows stay text.
5. **Desktop header player:** the compact one-line header row stays
   exactly as shipped (no art — no room, and its rendered-height
   proofs must keep passing). If the desktop player has an expanded
   state, the cover appears there; if it has none, desktop is out of
   scope for this task.

## Rules

- One shared player, one audio element — unchanged. This is artwork
  display only; no playback behavior changes.
- Print Edition tokens; the art renders with the site's image
  treatment (rounded corners per the card family, no distortion —
  the cover is square, keep it square wherever shown).
- The image must have its alt text everywhere it appears; decorative
  duplicates (if any) get empty alt. Axe stays green.
- Loading: the cover loads lazily and never blocks first paint of the
  header or the homepage card.

## Tests

- Expanded mobile player (390px) shows the cover image with the
  media-domain URL while a track plays.
- The Sound of Hues card shows the cover thumbnail in its
  playing/paused state.
- Desktop header row: unchanged geometry (existing height/placement
  assertions keep passing untouched).
- Regenerate baselines ONLY for views that actually change.

## Execution rules (binding)

Implement first, checkpoint as soon as typecheck passes, run gate
stages in order, fix failures stage-locally. Foreground-only. Never
touch .github/workflows/*, the parity harness, or the allowlist. Do
NOT run test:app:parity.

## Gate

The pinned verify command supplied with the dispatch (verify:packages,
lint:app, build:app:deps, typecheck:app, test:app, build:app,
check:app:media, check:app:axe, test:app:deployed, test:app:content,
test:app:visual, root build).
