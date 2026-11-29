# More sheet fidelity — title, badges, label color, social row (field report 2026-11-29)

Dustin compared the More sheet on staging against production
(hues.flowers) side by side. Production's sheet is a designed
object; staging's is a plain bulleted list with gold labels. The
parity harness never sees the sheet (it opens only on a tap), so
this is field evidence, and production's source is the spec:
`src/app/m/TabBar.tsx` (MoreSheet) + `src/components/MenuBadge.tsx`
in huesflowers-live. Port it exactly:

## The differences to close

1. **Title:** production's sheet title is "**More at Hues**"
   (display face, 22px/26, semibold, deep green #23362b). Staging
   renders "More".
2. **Row badges:** every row carries a **MenuBadge** — an enamel
   disc (gold ring, cream line glyph ~19px) with per-item fills:
   account #23362b, dahlias #9e3d34, gather #a8842f, story
   #54707f, sponsor/give #54707f, volunteer #5f7052. Glyphs are
   production's line SVGs (person, six-petal flower, calendar,
   open book, gift, sprout) — copy them from MenuBadge.tsx; do not
   redraw. Staging renders a bullet dot instead.
3. **Label color/weight:** labels are the display face at 18px/22
   in INK (#2e4438, medium); the current page's label is semibold
   deep (#23362b) with a gold underline (decoration #b08d37, 2px,
   offset 4). Staging's labels render GOLD — the `.hues-link`
   cascade leak reaching the sheet rows (same family as B3/P4F;
   fix with the compound-selector pattern, scoped to the sheet).
4. **Row rhythm:** flex, gap 14px, 11px vertical padding; the list
   has hairline gold/35 dividers AND gold/35 top/bottom borders.
   Notes sit ml-auto, right-aligned, 12.5px/16, sage-ink #4e5d47.
5. **Account row note:** production shows "Signed in as {first
   name}" on the account row when a visitor is signed in (fetched
   on open), nothing when signed out. Match it using the shell's
   existing account state.
6. **Social row (entirely missing on staging):** below the list,
   mt-5, flex gap 12px: a **Share** round button (navigator.share,
   production's ShareButton) plus four 44px round paper-white
   buttons with gold ring and 20px ink icons — Instagram
   https://instagram.com/huesflowers, Facebook
   https://www.facebook.com/HuesFlowerFarm, TikTok
   https://www.tiktok.com/@www.hues.flowers, Email
   mailto:hello@hues.flowers (external ones target _blank
   rel noreferrer; aria-labels "Hues on Instagram" etc., "Email
   Hues"). Production's class for these: SHEET_ROUND_LINK in
   TabBar.tsx — port its values.
7. **Sheet frame:** production's panel is max-width 390px centred,
   rounded top 26px, 2px gold top border, paper background, 20px
   side padding, 16px top padding, bottom padding =
   safe-area-inset + 20px, backdrop deep-green at 45%. Close
   button: 36px round, gold/70 border, × at 18px, ink. Verify
   staging's frame against each value and correct what differs.

## Tests

Add a visual spec that OPENS the sheet at 390px (the harness gap
that let this through) and pins: the title text "More at Hues",
six badge discs present with the production fill colors, label
computed color = ink token (not gold), the current-page underline
treatment, and five round buttons in the social row (share + 4).
Update the shell-chrome content tests for the title.

## Hard constraints

- **Never touch `.github/workflows/*`**.
- **Do NOT run `npm run test:app:parity`** and do not edit `tests/parity/` or
  the allowlist.
- **Foreground-only execution.**
- **Start implementing immediately.**
- Copy does not change beyond the title correction above (it
  restores production's words). Locked tab-bar geometry untouched;
  axe gate stays green (sheet included).

## Gate

`npm run verify:packages && npm run lint:app && npm run build:app:deps && npm run typecheck:app && npm run test:app && npm run build:app && npm run check:app:media && npm run check:app:axe && npm run test:app:deployed && npm run test:app:content && npm run test:app:visual && npm run build`
