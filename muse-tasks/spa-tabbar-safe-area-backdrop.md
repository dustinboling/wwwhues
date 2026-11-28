# Tab bar — paint the safe-area strip beneath the plate (production does)

## Field report (Dustin, 2026-11-28, Safari screenshots, production vs staging)

Production: below the tab bar's labels, clean paper runs to the bottom of
the screen — nothing shows under the bar.
Staging: page content is visible BELOW the bar (the season heading and
body text show through under the labels, behind Safari's toolbar). The
bar looks like it floats above the page instead of closing it.

## Root cause (source-verified both sides)

Production (`src/app/m/TabBar.tsx`): the bar's container is fixed at
bottom:0 with `padding-bottom: env(safe-area-inset-bottom)`, and its
paper backdrop is absolutely positioned `top: 47px; bottom: 0` — bottom:0
of the container's padding box, so the paper paints THROUGH the
safe-area strip to the screen's bottom edge, full width, at every width.

Staging (`packages/ui/src/styles/tabbar.css`): `.hues-tabbar` has the
same fixed position and safe-area padding, but **nothing paints the
strip**: `.hues-tabbar__plate` is positioned `bottom:
env(safe-area-inset-bottom)` (the painted plate ends at the top of the
strip), the container has no background, and the paper `::after` panel
only exists ≥391px wide AND only fills inside the plate box. On a
home-indicator iPhone the bottom ~34px under the plate is transparent —
content scrolls visibly beneath the bar. Every automated environment has
a 0px safe-area inset, which is why no test ever saw the strip.

## Scope

1. Add production's backdrop to the staging tab bar: a layer behind the
   plate art painting `var(--color-bg)` from the panel top (47px within
   the bar, `var(--tabbar-panel-top)`) to the container's bottom edge —
   through the safe-area strip — full width, at ALL phone widths (retire
   or subsume the ≥391px-only `::after` accordingly).
2. Locked geometry does not move: plate 390×112, disc 74×74 at +10,
   medallions 32×32 at +55, labels at +92, plate art unchanged. The
   backdrop sits UNDER the plate art (the plate's own paper blends with
   it, as production's does).
3. Test: pin the structure — with an emulated safe-area inset
   (CDP safe-area override if the harness browser supports it, else a
   CSS-level assertion on the built stylesheet + a forced-inset test
   page), the painted backdrop covers from the panel top to the
   viewport's bottom edge and the strip's background computes to the
   paper token. State in the PR which verification route was used.

## Hard constraints

- **Never touch `.github/workflows/*`**.
- **Do NOT run `npm run test:app:parity`** and do not edit `tests/parity/` or
  the allowlist.
- **Foreground-only execution:** never background a shell command and end
  your turn waiting for it.
- **Start implementing immediately** — diagnosis is complete.
- Desktop shell unchanged; WCAG 2.2 AA stays green (axe gate).

## Gate

`npm run verify:packages && npm run lint:app && npm run build:app:deps && npm run typecheck:app && npm run test:app && npm run build:app && npm run check:app:media && npm run check:app:axe && npm run test:app:deployed && npm run test:app:content && npm run test:app:visual && npm run build`
