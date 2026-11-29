# Parity P10e4c — desktop heights remainder: Sponsor, Working On

Final item of the desktop-A package (P10e4 item 5 remainder; P10e4b
landed the rest). Two pairs, heights only:

| Pair | Height | Text cov | Failing |
|---|---|---|---|
| d-sponsor | 3175 vs 2440 (1.30×) | 0.964 | height, text |
| d-working-on | 3294 vs 3948 (0.83×) | 1.000 | height |

- **d-sponsor:** staging runs 735px too tall. Diff the desktop
  composition section by section against production
  `src/app/sponsor/page.tsx` — section order, which blocks exist,
  padding/margins, card spacing, form block spacing. (Its text gap is
  the same sections' wording order; the composition diff should
  surface it. Copy itself does not change.)
- **d-working-on:** staging runs 654px too SHORT with perfect text —
  staging's desktop spacing is tighter than production's. Restore
  production's section spacing from `src/app/working-on/page.tsx`
  (padding, gaps, band heights) without touching copy or order.

## Hard constraints

- **Never touch `.github/workflows/*`**.
- **Do NOT run `npm run test:app:parity`** and do not edit `tests/parity/` or
  the allowlist.
- **Foreground-only execution.**
- **Start implementing immediately.**
- Phone compositions of both routes pass or are separately tracked —
  desktop-width changes only; keep every passing pair passing.
- Locked geometry untouched; axe gate stays green.

## Gate

`npm run verify:packages && npm run lint:app && npm run build:app:deps && npm run typecheck:app && npm run test:app && npm run build:app && npm run check:app:media && npm run check:app:axe && npm run test:app:deployed && npm run test:app:content && npm run test:app:visual && npm run build`
