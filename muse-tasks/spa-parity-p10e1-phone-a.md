# Parity P10e1 — phone tail A: Gather, Help, Account, Volunteer, 404, Visit

The final parity tail, package 1 of the phone set. Evidence below is from
the lead-side parity report on current main (production = /m source of
truth; staging heights/copy measured, not guessed). Method per package
rules: **read the production file (`src/app/m/**` in huesflowers-live)
before writing the staging file; copy does not change.**

## Pairs in scope (staging vs production)

| Pair | Height | Text cov | Failing |
|---|---|---|---|
| m-gather | 1846 vs 1013 (1.82×) | 0.853 | height, text |
| m-help | 1766 vs 1185 (1.49×) | 0.940 | height, text |
| m-account | 1694 vs 1136 (1.49×) | 0.809 | height, text |
| m-volunteer | 2088 vs 1503 (1.39×) | 0.902 | height, text |
| m-404 | 1132 vs 844 (1.34×) | 0.821 | height, text |
| m-visit | 3950 vs 3109 (1.27×) | 0.982 | height, heading |

## Evidence (first missing 8-word production runs per pair)

- **m-gather:** production carries "…another pair of hands — or twenty."
  immediately before the "Nothing scheduled just yet" empty state;
  staging drops or displaces it. Page is 833px too tall — the phone
  composition's spacing/sections diverge from /m/gather throughout.
- **m-volunteer:** production: "…the tools, the gloves, and the coffee."
  precedes "No volunteer times are…" — staging's intro copy drops it.
  (B6 behavior itself is correct and stays.)
- **m-account:** production's panel explains "…mobile number are your
  sign-in." followed by the field sequence "Your name / Email / Mobile
  number / Create…" — staging's account copy and field order diverge
  (cov 0.809, the worst phone text gap in this package).
- **m-help / m-404 / m-visit:** the missing runs cluster at the page
  END: production's phone pages close with their final line immediately
  before the tab-label sequence (m-help: "Hues Floral Park, A little
  world apart."; m-404: "…right here, though."; m-visit: "— look for
  the green Hues icon"). Staging ends these pages differently (extra
  trailing composition and/or the closing line displaced) — match
  production's endings exactly.
- **m-visit heading-outline:** staging renders FOURTEEN EMPTY `<h3>`
  elements production does not have (the visible h1/h2 outline matches
  exactly). Find them (likely a card/icon component emitting empty
  headings) and remove them — empty headings are also an a11y defect.

## General direction for the heights

These phone compositions were built in P7/P9c from the primitives; they
run 1.27–1.82× production. Diff section by section against the /m page:
section order, which sections exist at all, vertical padding/margins,
card padding, and hero band height. Production's tighter spacing is the
spec — do not invent a new composition, and do not shrink type below
production's sizes to hit the number.

## Hard constraints

- **Never touch `.github/workflows/*`**.
- **Do NOT run `npm run test:app:parity`** and do not edit `tests/parity/` or
  the allowlist. (Parity is measured lead-side after landing; your gate
  is the stage list below.)
- **Foreground-only execution:** never background a shell command and end
  your turn waiting for it.
- **Start implementing immediately** — diagnosis is above.
- Copy is production's, verbatim. Locked tab-bar geometry untouched.
  WCAG 2.2 AA stays green (axe gate) — the empty-h3 fix helps it.

## Gate

`npm run verify:packages && npm run lint:app && npm run build:app:deps && npm run typecheck:app && npm run test:app && npm run build:app && npm run check:app:media && npm run check:app:axe && npm run test:app:deployed && npm run test:app:content && npm run test:app:visual && npm run build`
