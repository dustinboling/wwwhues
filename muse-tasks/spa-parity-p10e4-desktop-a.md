# Parity P10e4 — desktop tail A: Help, Sponsor, In Season hub, Arcade, Gather, Working On

Desktop package 1. Evidence from the lead-side parity report
(production desktop source is the spec; copy does not change).

| Pair | Height | Text cov | Failing |
|---|---|---|---|
| d-help | 1726 vs 937 (1.84×) | 0.914 | height, text |
| d-sponsor | 3175 vs 2440 (1.30×) | 0.964 | height, text |
| d-whats-in-season | 14538 vs 11319 (1.28×) | 0.987 | height, heading |
| d-arcade | 3561 vs 2888 (1.23×) | 0.961 | height, text |
| d-gather | 1722 vs 1460 (1.13×) | 0.921 | text |
| d-working-on | 3294 vs 3948 (0.83×) | 1.000 | height |

## Root items (fix these, in this order)

1. **The snapshot-provenance note renders as visible body text on
   desktop too.** On d-gather it splits the intro from the empty state
   ("…another pair of hands — or twenty. **Gatherings snapshot from…**"
   where production flows straight to "Nothing scheduled"); same on
   d-sponsor ("**Sponsorship snapshot from…**" before "Sponsor a
   Dahlia Bed"). The note is build provenance, not page copy: it must
   not appear in the rendered text flow at ANY width on any route
   (the phone-width hides in P10e1/P10e2b were partial). Keep the data
   available to the app (snapshot refresh logic unchanged); remove the
   visible note element or render it visually-hidden. Check every
   route that renders it (home, hub, gather, sponsor, volunteer…).
2. **Desktop header brand text.** Production's desktop header extracts
   as "Skip to content Plan a visit **HUES FLORAL PARK**…"; staging's
   extracts as "…**FLORAL PARK a little world apart**…". The opening
   runs of d-help and d-arcade fail on exactly this. Match production's
   desktop header brand composition/text (see production
   `src/components/SiteHeader` / header markup in huesflowers-live) —
   WITHOUT changing the passing desktop pairs that share the header
   (d-visit, d-privacy, d-terms pass today; their opening runs match
   because their production pages carry the same header — verify your
   change keeps every currently-passing desktop pair's header runs
   intact; if production headers differ per page family, mirror that).
3. **d-whats-in-season heading:** production's page title is an
   **h1** ("What's in Season"); staging renders it as h2. Restore h1
   with data-route-title at desktop width (dual-variant precedent;
   the phone outline is unchanged). Also the status eyebrow:
   production reads "Season status ·" (title case), staging renders
   "SEASON STATUS ·" (uppercase) — match production's case in the
   rendered text (visual styling may keep its letterspaced look via
   CSS only if the extracted text matches; extracted text is what the
   check reads, so the DOM text must be production's).
4. **d-help height (1.84×):** diff the desktop composition against
   production `src/app/help/page.tsx` — section order, card layout,
   spacing. Production's desktop Help is compact (937px); staging's
   port stacks at 1726px.
5. **Heights:** d-sponsor 1.30×, d-arcade 1.23× — section-by-section
   spacing diffs against production. d-working-on is the reverse
   (0.83×, text perfect): staging's desktop spacing is TIGHTER than
   production's — restore production's section spacing.

## Hard constraints

- **Never touch `.github/workflows/*`**.
- **Do NOT run `npm run test:app:parity`** and do not edit `tests/parity/` or
  the allowlist.
- **Foreground-only execution.**
- **Start implementing immediately** — diagnosis is above; checkpoint
  partial progress in the order listed if budget runs short.
- Passing pairs must keep passing — the header and note changes are
  shell-wide; the content/visual suites are your regression net.
- Locked geometry untouched; axe gate stays green.

## Gate

`npm run verify:packages && npm run lint:app && npm run build:app:deps && npm run typecheck:app && npm run test:app && npm run build:app && npm run check:app:media && npm run check:app:axe && npm run test:app:deployed && npm run test:app:content && npm run test:app:visual && npm run build`
