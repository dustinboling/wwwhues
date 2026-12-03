# Dahlias filter card: fit the rail at iPad-landscape widths

Field report (Dustin, 2026-12-02, on his iPad in landscape): on
/dahlias, the filter card — the search field plus the three-option
photo selector ("All varieties" / "With photos" / "No photo yet") —
"does not fit well."

## Measured defect (lead-side, local build of current main, Playwright)

At every width ≥1024px, `.dahlias-browse` switches to the two-column
layout with a fixed 16rem (256px) rail, and `.dahlias-filters` lives
in that rail. The card's contents do not fit 256px:

- The three segments measure 85px / 75px / 68px wide and 53px tall:
  every label wraps — "All / varieties" and "With / photos" onto two
  lines, "No / photo / yet" onto three. A segmented control whose
  labels wrap reads as broken.
- The search input overflows the card: at viewport 1024 the input's
  border box runs x=57→291 while the card's border box ends at x=288
  and its content box ends near x=263 — the field visibly crosses the
  card's stitched right border. The card reports scrollWidth 258
  against clientWidth 254. (Grid items' automatic minimum size: the
  field cannot shrink below its intrinsic width.)
- Identical geometry at 1024, 1080, and 1180 (the rail is fixed-width,
  so this is every desktop width, not just iPad — Dustin met it on
  iPad landscape, where 1024–1194px viewports also squeeze the grid
  beside the rail).

## Fix

Make the filter card fit its rail at every width ≥1024px:

1. The search field stays inside the card's padding box at all
   widths (the grid/field children may shrink: `min-width: 0` where
   that is the mechanism). No element inside `.dahlias-filters` may
   cross the card's border box; the card's scrollWidth must equal its
   clientWidth.
2. The photo selector's three labels each render on ONE line. The
   expected treatment in a 256px rail is a vertical stack — each
   segment full-width, single-line, same selected/hover/focus
   treatment as the horizontal control. An alternative treatment is
   acceptable only if it meets the same measured criteria (one line
   per label, nothing overflowing, segments still clearly one
   control) at 1024px and up. Below 1024px the current horizontal
   control is unchanged.
3. Nothing else changes: no copy changes (labels stay exactly "All
   varieties" / "With photos" / "No photo yet", the search label and
   placeholder stay), no behavior changes (same state, same URL
   mirroring, same counts), the phone composition (<1024px) is
   untouched, the counted 111 and the ItemList JSON-LD are untouched.

## Tests

Add a visual spec (tests/visual/) that opens /dahlias at iPad
landscape widths — 1024×768 and 1180×820 at minimum — and pins:

- every `.dahlias-filters` descendant's border box lies within the
  card's border box (allow 1px rounding);
- each segment's label renders on a single line (the segment's
  height equals the single-line height the control uses below
  1024px, or an equivalent line-count check);
- the card's scrollWidth equals its clientWidth.

Keep the existing visual baselines green; regenerate a baseline only
where this change intentionally alters the rendering, and name it in
the PR body.

## Rules

- Foreground-only execution: never background a command and end the
  turn waiting on it.
- Do NOT touch `.github/workflows/*`.
- Do NOT run test:app:parity (the parity harness runs lead-side).
- Gate (all must pass): npm run verify:packages && npm run lint:app
  && npm run build:app:deps && npm run typecheck:app && npm run
  test:app && npm run build:app && npm run check:app:media && npm
  run check:app:axe && npm run test:app:deployed && npm run
  test:app:content && npm run test:app:visual && npm run build
