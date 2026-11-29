# Parity P10e3 — phone chrome modes: Terms, Privacy, Working On, Floral Park

Package 3 of the tail. These four routes have **no /m version** —
production's own phone presentation IS its desktop page (the parity
harness loads production at /terms, /privacy, /working-on,
/floral-park with a phone UA; production does not redirect them).
Staging instead wraps them in the phone shell (TopBar + phone footer),
so staging runs SHORTER (0.80–0.83×) with the divergence concentrated
in the chrome: production's extracted text opens "Skip to content
Menu HUES FLORAL PARK · JUNCTION CITY, OREGON…" (desktop header) and
closes with the desktop footer composition; staging opens/closes with
phone chrome.

| Pair | Height | Text cov | Failing |
|---|---|---|---|
| m-terms | 2436 vs 3051 (0.80×) | 0.811 | height, text |
| m-privacy | 3085 vs 3807 (0.81×) | 0.862 | height, text |
| m-working-on | 5471 vs 6623 (0.83×) | 0.893 | height, text |
| m-floral-park | 6826 vs 8237 (0.83×) | 0.878 | height, text |

## The fix — the P10c nursery precedent

P10c solved this exact shape for /nursery (also no /m version): a
**route chrome mode** in `renderer/shell.tsx` + `app.css` — at phone
width these routes render the DESKTOP header and DESKTOP footer, the
phone footer is suppressed, and the body uses the desktop composition
(the tab bar stays, per the nursery precedent — m-nursery passes
fully with it). Extend that mode to /terms, /privacy, /working-on,
/floral-park.

Body copy is already the desktop port on these routes and does not
change; what changes is the chrome mode and any phone-width CSS that
currently restyles these routes as phone compositions (their desktop
composition at 390px is production's presentation — spacing included).

## Watch-outs

- m-floral-park's desktop pair (d-floral-park) PASSES today — the
  desktop rendering must not change; the mode switch is phone-width
  only.
- One banner/contentinfo landmark per breakpoint (the P10c rule the
  content tests pin).
- The shell-chrome tests (tests/html/shell-chrome.test.ts) gain the
  four routes' phone mode, following the nursery cases.

## Hard constraints

- **Never touch `.github/workflows/*`**.
- **Do NOT run `npm run test:app:parity`** and do not edit `tests/parity/` or
  the allowlist.
- **Foreground-only execution.**
- **Start implementing immediately** — diagnosis is above; if budget
  runs short, checkpoint partial progress in the order listed.
- Locked tab-bar geometry untouched; axe gate stays green.

## Gate

`npm run verify:packages && npm run lint:app && npm run build:app:deps && npm run typecheck:app && npm run test:app && npm run build:app && npm run check:app:media && npm run check:app:axe && npm run test:app:deployed && npm run test:app:content && npm run test:app:visual && npm run build`
