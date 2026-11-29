# Parity P10e2b — phone tail B, IMPLEMENTATION pass (continuation)

The first P10e2 run (46243951822) completed the full inspection and
stopped on step budget with zero files changed. **Inspection is DONE —
do not re-inspect. Start implementing item 1 immediately.** The plan
below is that run's own preserved diagnosis, carried verbatim.

Scope (unchanged from P10e2): m-arcade, m-music, m-sponsor,
m-season-summer, m-season-hub, m-home. Production = /m source of truth;
copy does not change; the "Over 120" vs counted-111 wording stays
untouched (Dustin's Q2 ruling).

## The plan (implement in this order)

1. **Snapshot note** — hide at phone width via `display:none` (HTML
   kept) in `routes/index/home.css`, `routes/whats-in-season/whats-in-season.css`,
   `routes/sponsor/sponsor.css` (home `.home-status__snapshot`, hub
   `.seash-m .c-snapshot`, sponsor `.spon-m .c-snapshot`).
2. **Footer chrome** — extend `chrome-nofoot` in `renderer/shell.tsx`
   to /arcade, /music, /sponsor, /whats-in-season, /season/*
   (production /m shell has no footer on these; home keeps its footer).
3. **Arcade** — CSS `text-transform: uppercase` on `.arcade .c-badge`
   ("MATCH-3"); phone bottom pad to 0; hero/card rhythm to production.
4. **Music** — dual-text single h2 ("Stay tuned!" phone / "Stay Tuned!"
   desktop — d-music passes today and must keep passing); plain phone
   signoff variant; phone-scoped spacing.
5. **Home** — masthead h1→p; status headline becomes the dual h1
   (phone) / h2 (desktop), matching production's phone outline.
6. **Season-summer/hub, sponsor** — nofoot + bottom pad to 0 (plus the
   hub snapshot hide from item 1).
7. **Specs** — update home-phone, music-phone, seasons-phone,
   sponsor-phone visual specs + the content-html "Stay Tuned"
   assertion; regenerate the mobile miniplayer-idle baseline.
8. **Gate** — the full chain below.

## Hard constraints

- **Never touch `.github/workflows/*`**.
- **Do NOT run `npm run test:app:parity`** and do not edit `tests/parity/` or
  the allowlist.
- **Foreground-only execution:** never background a shell command and end
  your turn waiting for it.
- **Start implementing immediately.** If budget runs short, implement
  in the order above and checkpoint what is done — partial, committed
  progress beats a complete plan with no code.

## Gate

`npm run verify:packages && npm run lint:app && npm run build:app:deps && npm run typecheck:app && npm run test:app && npm run build:app && npm run check:app:media && npm run check:app:axe && npm run test:app:deployed && npm run test:app:content && npm run test:app:visual && npm run build`
