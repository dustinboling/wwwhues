# Season pages — real tablet/desktop presentation (Dustin, 2026-12-11)

Dustin, on his iPad in landscape: "https://www.hues.flowers/season/spring —
this page has issues on ipad landscape."

## What is wrong (measured on the current build, not guessed)

The season detail routes (/season/spring, /season/summer, /season/fall,
/season/winter) are `chrome-m` routes (shell.tsx, P10e5b): they wear the
PHONE shell at every width — the phone TopBar and the phone tab bar — and
render the single phone composition stretched to the full viewport width.
Measured at 1180×820 (iPad landscape) and 1280×900 (desktop):

- `.hues-site-header` is `display:none` on /season/spring at both sizes —
  no site header, no nav, no Menu. The homepage at the same sizes wears
  the full SiteHeader. Same device, two different websites.
- The phone tab bar renders across the bottom of the 1180px screen.
- Content: one column of 1140px-wide cards; the group art band is 190px
  tall stretched over 1140px wide (a thin ribbon of the painting); flower
  art 170px over ~1138px. Page height ~7,400px of stretched phone cards.

This was deliberate parity with the old production site, which served the
/m season page at every width. Parity is not a defense: on a tablet or
desktop the page reads as a blown-up phone page. Dustin's report retires
that parity for the season routes. (The old-site behavior of /help and
/arcade is out of scope — this task touches /season/* only.)

## What to build

1. **Unified shell for /season/\***: season detail routes leave chrome-m
   and wear the standard shell — TopBar + tab bar below 768px (phone
   presentation byte-for-byte as today), SiteHeader + desktop footer at
   ≥768px, like the other content routes. Header player, account, and
   Menu all present and working at tablet/desktop widths.
2. **A real ≥768px composition for the season detail**, same content, same
   order, same words:
   - Flower cards in a grid: 2 columns at 768–1023px, 3 columns at
     ≥1024px (the design may refine counts, but a single stretched column
     at ≥768 is the defect being fixed, not an option).
   - The group art band stops being a 190px ribbon at wide widths: give
     it a proportion that suits the container (taller band and/or the
     standard content container), paintings still cropped edge-to-edge
     per Q6.
   - Group headers, chips, tags, and the closing nav/sign-off keep their
     dress; the fall dahlias catalog card spans sensibly in the grid
     layout.
   - Below 768px nothing changes: the phone composition, its baselines,
     and its rhythm stay exactly as they are.
3. All four seasons share the composition — the fix lands on all four
   detail pages at once. Spring is the reported page; verify all four.

## Tests and gate

- Visual specs pin /season/spring at the SOP sizes — phone 390×844, iPad
  768×1024, iPad landscape 1180×820, desktop 1280 — asserting the
  SiteHeader (not the TopBar/tab bar) at ≥768, the grid column counts,
  and no horizontal overflow; phone assertions unchanged.
- Regenerate the affected baselines and eyeball the rendered shots at
  every size before committing them: spacing, proportions, nothing
  clipped, covered, or stretched. A visual defect fails this task the
  same as a functional one.
- Content/HTML suites updated where they pin the old chrome or layout;
  copy and content data untouched.
- The standard gate is the dispatch's verify_command; run it in the
  foreground, stage by stage, fixing failures where they surface.

## Execution rules

- Approval: Dustin's standing auto-approval covers running this repo's
  own code for gates, builds, and tests — proceed without waiting on
  approval prompts (the run is headless regardless).
- Implement first; checkpoint-push as soon as typecheck passes; never end
  a turn waiting on a backgrounded command.
- Never touch `.github/workflows/*`.
- The @hues packages are the in-repo `file:packages/...` lift — never
  route them to a registry, never pin registry versions.
