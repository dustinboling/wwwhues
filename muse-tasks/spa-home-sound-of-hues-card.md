# Homepage — "The Sound of Hues" card with a player

## What Dustin asked for (2026-12-07, voice call)

On the homepage, directly **under the Procession card and above the
season-status card**, add a card titled **"The Sound of Hues"** with a
short line about the music that plays in the park and a small player in
it — a play button and, while music is playing, the live track with its
controls. The point: a visitor can start the park's music right from
the homepage, and once it is playing it lives in the header as they
browse (the desktop header player already shipped; the mobile header
chip is a separate in-flight task) — **never as an overlay floating
over page content**.

## Placement (exact)

In `routes/index/+Page.tsx` the home composition runs: masthead,
Procession figure (`home-procession`), then the season-status packet
(`home-status hues-packet-card`). Insert the new card between the
Procession figure and the status packet, in the same composition so
both the phone and desktop variants get it in that position. Follow
the existing content pattern: copy lives in `content/home.ts`, styles
in `routes/index/home.css`, and the card wears the site's packet-card
dress (the same family as the status card).

Copy:
- Heading: **The Sound of Hues**
- One short line in the site's voice about the music that plays in the
  park — gentle, factual, no hype, no promises about specific songs,
  and never a list of coming songs (the no-sample rule). Draft line to
  refine in place: "Music drifts through the park from open to
  close — press play and hear what the beds hear."

## The player (binding behavior)

- The card is a **control surface on the one shared player** — the same
  playback state and single audio element the Music page, the desktop
  header player, and the mobile header chip use. Never a second audio
  element, never a second player instance, never its own queue.
- From idle (nothing started yet), the card shows a clear play
  affordance that **starts the park music**: mirror whatever the Music
  page's primary play control starts by default (investigate and use
  the same entry point / default set — do not invent a new default).
- While playing or paused, the card shows the current track title and
  the standard controls (play/pause, next) drawn from the shared
  state, staying in sync with the header presentations.
- Starting playback from the card must produce exactly the same
  site-wide result as starting it on the Music page: on other pages
  the header player (desktop) / header chip (mobile) is the visible
  surface. This card introduces **no fixed or overlay player of its
  own**, and must not reintroduce the mobile floating corner card that
  the in-flight mobile-header-player task is removing.
- Consume the player's existing API. Do not restructure the player,
  the shell, or header placement logic — the mobile header player task
  is in flight on its own branch; stay out of its files
  (shell/header/miniplayer placement) entirely.

## Craft bar (Dustin's words: "very polished, upscale, quality UI/UX")

- Print Edition tokens only — no hard-coded colors or off-system type.
  Fraunces for the heading, the packet-card border/rule treatment,
  flat-gold accents used sparingly, spacing that matches the status
  card's rhythm so the card feels native to the page, not bolted on.
- The play control is a real button with an accessible label; visible
  focus; axe stays green. Reduced-motion respected for any transition.
- It must look finished at 390px and at desktop widths alike.

## Tests

Extend the home visual/content specs to pin:
1. The card renders between the Procession figure and the status
   packet in the DOM and visually, at phone (390) and desktop (1280)
   widths.
2. From idle, activating the card's play control starts playback
   through the shared player: exactly one `audio` element exists in
   the document, and the card then shows the playing track's title.
3. No fixed-position player overlay is introduced by the card.
Regenerate baselines ONLY for home views that actually change.

## Execution rules (binding)

Implement first, checkpoint as soon as typecheck passes, run gate
stages in order, fix failures stage-locally. Foreground-only: never
background a command and end the turn awaiting it. Never touch
.github/workflows/*, the parity harness, or the allowlist. Do NOT run
test:app:parity.

## Gate

The pinned verify command supplied with the dispatch (verify:packages,
lint:app, build:app:deps, typecheck:app, test:app, build:app,
check:app:media, check:app:axe, test:app:deployed, test:app:content,
test:app:visual, root build).
