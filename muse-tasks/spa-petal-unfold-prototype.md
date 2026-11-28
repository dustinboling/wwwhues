# Petal Unfold — isolated two-route prototype (brief step 1)

Full brief: `docs/` copy lives with the goal; the task author has it —
"Hues | Petal Unfold" (Dustin, 2026-11-28). Build ONLY the brief's
delivery-plan step 1: an isolated prototype to win Dustin's motion
approval. **Do NOT integrate the effect into real routes.**

## Build

1. **Two prototype routes** in the app (real routes, so the Vike router
   lifecycle is genuine): `/preview/petal-a` and `/preview/petal-b`,
   each a simple, clearly distinct sample page (different palette block,
   a heading, a paragraph, a link to the other prototype page, and links
   that switch variants — see 3). Both routes: unlinked from all nav,
   `noindex`, excluded from the sitemap and from CANONICAL_ROUTES;
   prerendered like other content routes.
2. **A prototype transition coordinator** scoped ONLY to navigations
   between the two prototype routes (any other navigation in the app
   behaves exactly as today). Per the brief:
   - Same-document View Transition API where supported, coordinated
     with Vike's client router lifecycle (do not assume React Router).
   - The incoming page unfolds through asymmetric botanical petal masks
     (SVG/CSS clip-path, matching path topology, single composite mask
     preferred — not radial wedges, not literal flower shapes), origin
     at the tapped/clicked element (clamped to the viewport), default
     lower-center.
   - The outgoing view gets the curl illusion on its snapshot layer:
     gradient edge shading + soft shadow, subtle perspective — never
     distort live DOM.
   - A restrained color wash echoing the outgoing page (brand palette
     acceptable), 5–12% opacity, gone by ~750ms.
   - Incoming heading/key content settles from 8px below, no bounce.
   - Choreography per the brief's table; total 650–750ms for `full`,
     250–350ms for `short`.
   - Back navigation reverses the reveal direction where practical.
   - Fallbacks: no View Transition API → 150–200ms crossfade;
     `prefers-reduced-motion` → opacity-only/immediate, no spatial
     motion. Decorative layers aria-hidden, pointer-events:none.
   - Latest navigation wins: rapid A→B→A taps never strand an overlay;
     cleanup on completion, cancellation, and route error.
3. **Variant switches on the prototype pages themselves** (links are
   fine): `petals=3` vs `petals=5`, and `dur=full` vs `dur=short`, so
   Dustin can compare all four combinations on his phone in one visit.
4. **Preserve the platform behaviors** on these routes: route focus
   still lands on the incoming title (existing focus management), scroll
   restoration, document titles, SR announcements. The shell (top bar,
   tab bar, mini-player) does NOT transition — route content only.

## Tests

- Unit/visual: coordinator engages only between the prototype routes;
  reduced-motion path commits without spatial animation; rapid
  navigation leaves no overlay in the DOM; fallback path exists when
  `document.startViewTransition` is undefined (stub it out).
- Content tests updated for the two new prerendered documents
  (noindex asserted).

## Hard constraints

- **Never touch `.github/workflows/*`**.
- **Do NOT run `npm run test:app:parity`** and do not edit `tests/parity/` or
  the allowlist.
- **Foreground-only execution:** never background a shell command and end
  your turn waiting for it.
- **Start implementing immediately.**
- No new runtime dependencies without flagging them in the PR body
  (the brief makes Motion optional — prefer CSS/WAAPI).
- Real routes, real copy, the tab bar's locked geometry: untouched.

## Gate

`npm run verify:packages && npm run lint:app && npm run build:app:deps && npm run typecheck:app && npm run test:app && npm run build:app && npm run check:app:media && npm run check:app:axe && npm run test:app:deployed && npm run test:app:content && npm run test:app:visual && npm run build`
