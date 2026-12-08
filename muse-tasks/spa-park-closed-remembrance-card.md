# The park is closed — homepage remembrance card and the closure sweep

## Dustin's direction (voice call, 2026-12-07)

The park is closed because of the loss of the birds. This supersedes
the standing "park is open, only the picking is done" status. The
homepage season-status card becomes a remembrance card in the same
spot (directly under The Sound of Hues card), and nothing anywhere on
the site may keep inviting people to come wander, visit, or feed the
animals.

## Copy discipline (binding)

The card speaks in the Remembrance page's own voice — gentle,
past-tense, restrained. It says the park is closed and that we lost
our birds, and it links to the Remembrance page. It does NOT name a
cause, a disease, an agency, a date, or any official detail (the
Remembrance page deliberately carries none), and it promises no
reopening date. Substance, in Dustin's words: "we're closed due to
the birds." A faithful rendering:

- Title: "The park is closed"
- Line: "We lost our ducks and chickens this fall, and the park is
  closed while we hold them in our hearts."
- Link: "Remember them with us" → /remembrance

Light polish of that wording is acceptable; new claims are not.

## Build

1. **Homepage.** The season-status packet (the card that today says
   the park is open and the picking is done) becomes the remembrance
   card above: same slot under The Sound of Hues card, same card
   family and dress. The season-status headline "The park is open —
   the picking is done." is retired wherever it appears (homepage
   hero/status line included) and replaced by the closure message —
   no surface may still claim the park is open.
2. **The sweep.** Find every visitor-facing statement that invites a
   visit or states the park is open, and bring it into line:
   - /visit: open-hours lines ("open every day, 9:30 to sunset" and
     variants), invitations to wander or feed the animals, and any
     plan-your-visit framing become a quiet closed notice pointing to
     /remembrance. Practical facts that remain true (where the park
     is) may stay; nothing may read as an invitation.
   - Footer, fact cards, llms.txt, structured data, and any other
     surface stating hours or open status — same treatment.
   - The U-pick/season pages keep their season-over framing (the
     picking being done is still true) but must not claim the park
     itself is open for wandering.
   Do not touch the Remembrance page itself (it lives on the old
   site; /remembrance already routes there), the Music page, the
   games, or the admin surface.
3. **Tests.** Content tests pin the closure: the remembrance card's
   title/line/link on the homepage, and the ABSENCE of the retired
   open-status claims on home and /visit (pin the specific retired
   strings). Update the home and visit visual baselines only where
   the recomposition requires it; extend the home/visit visual specs
   where their assertions referenced the old status card.

## Execution rules (binding)

Implement first, checkpoint as soon as typecheck passes, run gate
stages in order, fix failures stage-locally. Foreground-only: never
background a command and end the turn awaiting it. Never touch
.github/workflows/*, the parity harness, or the allowlist.

## Gate

The pinned verify command supplied with the dispatch (verify:packages,
lint:app, build:app:deps, typecheck:app, test:app, build:app,
check:app:media, check:app:axe, test:app:deployed, test:app:content,
test:app:visual, root build). Do NOT run test:app:parity.
