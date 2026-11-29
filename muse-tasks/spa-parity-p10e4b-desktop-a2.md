# Parity P10e4b — desktop tail A, items 2–5 + home note completion

Continuation of P10e4 (PR #127 landed item 1 only: the snapshot note
hidden globally via `.c-snapshot` / `.vol-snapshot`). **Start
implementing immediately** — diagnosis is complete; checkpoint partial
progress in the order below if budget runs short.

## Item 0 — finish the note on home (evidence-settled)

Home's note uses a distinct class, `.home-status__snapshot`, hidden
only at phone width since P10e2b. Lead-side parity evidence:
production's DESKTOP home text contains NO snapshot note; staging's
desktop home renders "Status snapshot from November 29, 2026 — hours
and picking change w…". Hide `.home-status__snapshot` at ALL widths,
same treatment as item 1 (element stays in the HTML; refresh logic
untouched). This is part of d-home's text gap.

## Item 2 — desktop header brand text

Production's desktop header extracts as "Skip to content Plan a
visit **HUES FLORAL PARK**…"; staging's extracts as "…**FLORAL PARK a
little world apart**…". The opening runs of d-help and d-arcade fail
on exactly this. Match production's desktop header brand
composition/text (production `src/components/SiteHeader` in
huesflowers-live) WITHOUT breaking the currently-passing desktop
pairs that share the header (d-visit, d-privacy, d-terms, d-about,
d-nursery, d-floral-park, d-music, d-season-spring,
d-how-u-cut-works pass today). If production's header text differs by
page family, mirror that; the content/visual suites are the
regression net.

## Item 3 — d-whats-in-season heading + eyebrow

Production's hub title is an **h1** ("What's in Season"); staging
renders h2. Restore h1 with data-route-title at desktop width
(dual-variant precedent; phone outline unchanged). Eyebrow:
production reads "Season status ·" (title case), staging renders
"SEASON STATUS ·" — the DOM text must be production's (CSS
letterspacing for looks is fine; extracted text is what's checked).

## Item 4 — d-help height (1726 vs production 937, 1.84×)

Diff the desktop composition against production
`src/app/help/page.tsx` — section order, card layout, spacing.
Production's desktop Help is compact; staging's port stacks tall.

## Item 5 — remaining heights

- d-sponsor 3175 vs 2440 (1.30×), d-arcade 3561 vs 2888 (1.23×):
  section-by-section spacing diffs against production.
- d-working-on 3294 vs 3948 (0.83×, text perfect): staging's desktop
  spacing is TIGHTER than production's — restore production's
  section spacing.

## Hard constraints

- **Never touch `.github/workflows/*`**.
- **Do NOT run `npm run test:app:parity`** and do not edit `tests/parity/` or
  the allowlist.
- **Foreground-only execution.**
- **Start implementing immediately.**
- Locked geometry untouched; axe gate stays green; passing pairs
  keep passing.

## Gate

`npm run verify:packages && npm run lint:app && npm run build:app:deps && npm run typecheck:app && npm run test:app && npm run build:app && npm run check:app:media && npm run check:app:axe && npm run test:app:deployed && npm run test:app:content && npm run test:app:visual && npm run build`
