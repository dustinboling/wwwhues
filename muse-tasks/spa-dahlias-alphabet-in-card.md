# Dahlias: alphabet into the filter card + stacked selector ring fix

Owner direction (Dustin, 2026-12-02, from his iPad landscape screenshot
of the live page after PR #153): (1) "Move the alphabet to the filter
card." (2) "Check the border around all three of those chips — is that
supposed to be there like that?" — it is not: the border is the
segmented control's horizontal track ring (`.hues-segmented` carries
`border: … solid var(--segmented-track-ring)` + a pill radius in
packages/ui actions.css). In the horizontal layout that ring is the
control's intended dress; since PR #153 stacked the control vertically
in the ≥1024px rail, the pill-radius ring renders as a tall stray oval
around all three options. Fix both in this package.

## Current structure (routes/dahlias/+Page.tsx, dahlias.css)

- `CollectionFilters` (shared by both variants) renders the filter card
  (`<form class="dahlias-filters hues-packet-card" role="search">`):
  search TextField, photo SegmentedControl, count line, conditional
  Clear filters button.
- Desktop variant: `.dahlias-browse` grid = the card in a 16rem rail +
  `.dahlias-results`, whose first child is the alphabet nav
  (`<nav class="dahlias-letters" aria-label="Jump to a letter">` with
  `.dahlias-letters__chip` anchors to `#letter-<L>`).
- Phone variant: the card sits in `.dahl-m__filters`, then the alphabet
  nav (`.dahl-m__letters`, `.dahl-m__chip` anchors to `#m-letter-<L>`)
  in flow, then the groups.
- The card is sticky at BOTH widths today (below 1024px:
  `top: var(--shell-top-clearance)`; at ≥1024px the rail sticks).

## Changes

1. **Alphabet inside the card, both variants.** Render the letters nav
   as the card's last block — after the count line and the conditional
   Clear filters button — inside the same packet card. The results
   column (desktop) and the phone flow lose their standalone navs.
   - Letters remain exactly the letters that have groups, same order,
     same chip dress per variant (`.dahlias-letters__chip` on desktop,
     `.dahl-m__chip` on phone), same anchor targets (`#letter-<L>` /
     `#m-letter-<L>`), same `aria-label="Jump to a letter"`.
   - `CollectionFilters` is shared: pass what it needs (the group
     letters and the variant's anchor prefix / chip class) as props —
     or an equivalent structure — without duplicating the card. Keep
     the `<form role="search">` semantics sane: the nav is not a form
     control; if it must sit outside the `<form>` element, restructure
     the card so the packet-card wrapper holds form + nav as siblings
     while the visible card, its sticky behavior, and the
     `dahlias-filter-rail` containment guarantees from PR #153 are
     unchanged.
   - When a filter/search empties the groups, the nav disappears with
     them, exactly as today (it renders only when groups exist). When
     a search narrows the groups, the nav shows the surviving letters,
     as today.
2. **Phone stickiness trade-off (decided, do not improvise):** with
   the alphabet inside, the phone card is too tall to stay pinned.
   Below 1024px the card is NO LONGER sticky (remove the
   `position: sticky` rule for that range — this also matches
   production /m, which had no sticky filter). At ≥1024px the rail
   card stays sticky as it is today.
3. **Stacked selector ring fix (≥1024px only, dahlias-scoped).** In
   the rail's stacked presentation, the segmented track loses its
   ring: scope to `.dahlias-filters .hues-segmented` inside the
   existing `@media (min-width: 1024px)` block — no border, no track
   padding, no pill radius on the track. The segments keep everything
   else: the selected segment's filled pill, hover/focus dress, and
   forced-colors behavior are untouched. Do NOT change the shared
   `.hues-segmented` component styles in packages/ui — other surfaces
   use the horizontal control, where the ring belongs. Below 1024px
   the dahlias control is horizontal and keeps its ring unchanged.

## Copy and behavior

No copy changes. Search, photo filtering, counts, Clear filters, URL
query behavior, letter jump targets, and the counted 111 all behave
exactly as today. The A–Z section headings and group rendering do not
change.

## Tests

- Extend the dahlias visual specs: at 1024×768 and 1180×820 the
  letters nav is INSIDE the filter card's border box, no letters nav
  exists in the results column, every chip is fully inside the card,
  and the segmented track's computed border is none/0 at ≥1024px while
  the selected segment still renders its filled background.
- At 390×844: the letters nav is inside the card, the card's computed
  position is static (not sticky), and the horizontal segmented track
  still carries its ring.
- Existing content/unit/visual suites updated where they pin the old
  structure (letters outside the card, phone stickiness); the
  PR #153 rail-fit assertions (containment, single-line labels,
  scrollWidth == clientWidth) must still pass.

## Gate

Standard pinned stage list (verify:packages, lint:app,
build:app:deps, typecheck:app, test:app, build:app,
check:app:media, check:app:axe, test:app:deployed, test:app:content,
test:app:visual, root build). Do NOT run test:app:parity in the bench
(Hue runs it lead-side). Never touch .github/workflows/*.
Foreground-only execution: never background a command and end the turn
awaiting it.
