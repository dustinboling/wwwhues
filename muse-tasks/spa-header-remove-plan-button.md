# Remove the "Plan a visit" button from the site header (returns in spring)

## Dustin's direction (2026-12-07)

Remove the "Plan a visit" button from the site header — with the
park in its winter state there is nothing to plan a visit for right
now; it comes back in the spring. This is a header change only.

## Scope

1. **Remove the pill from the header at every width** — the "Plan a
   visit" button in the site header's right-hand cluster (desktop /
   iPad header, and the phone header if it renders there too). The
   header keeps everything else exactly as it is: brand, nav, the
   music player (header row at ≥768px, chip below it on phone), and
   the account button.
2. **Nothing else changes.** The /visit page and its route stay live;
   footer links and in-page links to /visit stay; the More sheet and
   tab bar are untouched. Only the header button goes.
3. **Leave the header layout sound.** The right cluster's spacing and
   alignment must read as designed without the pill — no gap where it
   sat. The header-player fit rules that referenced the pill (the
   plan-player floor tokens and the :has(.hues-player) shrink rules
   from the header-player continuation) are removed or retuned so
   nothing reserves space for an element that no longer exists, and
   the playing-state header still fits at 1280px with the player
   present.
4. **Tests follow the change.** Update the assertions that pin the
   pill's presence in the header (shell/overlays specs, the 1280px
   no-overflow assertion set, unit/content/deployed pins) and
   regenerate ONLY the header-affected visual baselines (desktop
   header states incl. miniplayer-playing; phone header baselines if
   the pill rendered there). No other baselines move.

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
