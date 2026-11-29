# Parity P10e5c — season pages at desktop width: height only

P10e5b put /season/* into the chrome-m shell (production has no
desktop season page — desktop visitors get the /m page), and the
text now matches production exactly (coverage 1.000 on all three
seasons). What remains is height at desktop width (1280px):

| Pair | Production | Staging | Ratio |
|---|---|---|---|
| d-season-spring | 7509 | 6236 | 0.83 |
| d-season-fall | 5753 | 4643 | 0.807 |
| d-season-summer | 3054 | 2762 | 0.904 (passes — do not break) |

Staging's chrome-m season pages run ~1,100–1,270px too SHORT on
the two long seasons. Production's reference is its /m season page
rendered at 1280px wide — diff the staging season composition
against that rendering section by section at desktop width (hero
band, flower-card grid rhythm, group spacing, sign-off spacing)
and restore production's spacing inside the ≥768px chrome-m
presentation. Phone widths (≤767px) already pass on all three
season pairs — do not change the phone composition.

## Hard constraints

- **Never touch `.github/workflows/*`**.
- **Do NOT run `npm run test:app:parity`** and do not edit `tests/parity/` or
  the allowlist.
- **Foreground-only execution.**
- **Start implementing immediately.**
- Copy does not change; text coverage is 1.000 and must stay there.
- Locked geometry untouched; axe gate stays green.

## Gate

`npm run verify:packages && npm run lint:app && npm run build:app:deps && npm run typecheck:app && npm run test:app && npm run build:app && npm run check:app:media && npm run check:app:axe && npm run test:app:deployed && npm run test:app:content && npm run test:app:visual && npm run build`
