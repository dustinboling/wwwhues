# Task: Install Google Analytics 4 on the hues.flowers SPA

Dustin's direction (2026-12-09): "Set up Google Analytics — everything you can."
The Google-side setup is DONE: GA4 property "Hues Floral Park" (property ID
568700954) with a web data stream for https://hues.flowers. This task is only
the website side: load the tag, count SPA page views correctly, and open the
CSP exactly as far as GA needs — no further.

## Facts

- Measurement ID: `G-6MGRH9H92F` (single source of truth — put it in ONE
  config/constants place and reference it; do not scatter the literal).
- gtag.js URL: `https://www.googletagmanager.com/gtag/js?id=G-6MGRH9H92F`
- The site is a Vike + React SPA: the initial HTML load is one page view and
  every later navigation is a client-side route change with no reload.

## What to build

1. **Tag load.** In the document head shell (the Vike head/html layer every
   page shares), load gtag.js once, `async`, and run the standard bootstrap:
   `window.dataLayer` init, `gtag('js', new Date())`,
   `gtag('config', 'G-6MGRH9H92F')`. The tag must be present on every route.
2. **SPA page views — exactly one per navigation.** Configure so the initial
   load counts once and each client-side route change sends exactly one
   `page_view` with the new path and page title (use the Vike client-router
   hook the app already exposes, or add one in the client entry). No double
   counting on first load, no missed views on back/forward navigation.
3. **CSP — extend through the existing options pattern.**
   `packages/ui/src/security/headers.ts` builds the policy from options
   (see `allowTurnstile`). Add an equivalent opt-in (e.g.
   `allowGoogleAnalytics`) that adds:
   - script-src: `https://www.googletagmanager.com`
   - connect-src: `https://www.google-analytics.com`,
     `https://region1.google-analytics.com`
   Nothing else changes in the policy; every other directive and source
   stays exactly as it is. Enable the option for this site's headers (both
   the `_headers` generation and the Worker-set headers, wherever the site
   currently passes its options). Update/extend
   `packages/ui/test/security-headers.test.ts` to pin the new sources when
   the option is on and their absence when it is off.
4. **Service worker.** Confirm the service worker does not intercept or
   cache requests to `googletagmanager.com` / `google-analytics.com`; if its
   fetch handling would touch cross-origin requests, exclude those hosts
   explicitly.
5. **Privacy page.** On the Privacy page, add one short, plain, factual
   statement in the page's existing structure and voice: the site uses
   Google Analytics to understand how people visit and use the site. No
   legal drafting beyond that plain statement, no new page, no banner.
6. **No visible UI change.** No cookie banner, no new elements; visual
   baselines must pass UNCHANGED. If a visual baseline moves, that is a
   defect in this change, not a re-baseline opportunity.

## Tests

- Add or extend tests that pin: the measurement ID appears in the served
  head/bootstrap exactly once; the CSP carries the GA sources for this site;
  a route change emits one page_view (unit level, mock gtag).
- Every existing suite must pass as-is apart from the CSP test extensions
  above.

## Execution rules (binding)

- Implement first; checkpoint-push as soon as typecheck passes. Run every
  verify command in the FOREGROUND and wait for it — never background a
  verify command and end the turn awaiting it.
- Do NOT touch `.github/workflows/*`.
- Standing approval (Dustin, 2026-12-04): running this repo's own code for
  builds, tests and gates is pre-approved; do not wait for human approval.

## Gate

`npm run verify:packages && npm run lint:app && npm run build:app:deps && npm run typecheck:app && npm run test:app && npm run build:app && npm run check:app:media && npm run check:app:axe && npm run test:app:deployed && npm run test:app:content && npm run test:app:visual && npm run build`
