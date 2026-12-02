# Butterflies + home rise — port the two missing effects (audit 2026-11-30, Dustin's go 2026-12-01)

The animation audit (hidden_files/animation-audit-2026-11-30.md in
the goal workspace) found two production effects that never made it
into the SPA. Dustin approved fixing both. Production source is the
spec in both cases: `~/workspace/huesflowers-live/src/app/m/`.

## 1. The butterfly burst (wire onSeasonsPress)

Production: `src/app/m/Butterflies.tsx` + its mount in the /m shell.
On every Seasons-disc press, a burst of **16 painted butterflies**
flies up the screen:

- Each flyer: palette from production's PALETTES (species-coloured
  painted wing pairs, mirrored SVG), size 23–36px, horizontal offset
  ±80px, start delay 0–420ms, WAAPI flight duration 3.6–5.4s rising
  the viewport height with drift ±100px and sway 24–72px, wing flap
  via the `hues-butterfly-flap` keyframes (scaleX 1 → 0.46) at
  0.19–0.35s.
- Batches accumulate but cap: keep the last 28, add 16 (≈44 alive
  max); each batch is removed after 6.4s.
- The layer is `aria-hidden`, `pointer-events: none`, fixed,
  z-index above content below the sheet.
- **Reduced motion: no burst at all** (production checks
  matchMedia and returns). The disc flourish already stands down
  separately — keep both behaviours.

Port it faithfully (same numbers, same palettes, same wing art) as
an app-side component (renderer/), hold the burst counter in
renderer/shell.tsx, pass the incrementer as the TabBar's existing
`onSeasonsPress` prop (its comment already calls it the "butterfly
burst host"), and render the layer in the shell. Do not move it
into packages/ui — production keeps it app-side too.

## 2. The home entrance rise (use the kit classes)

Production's phone home staggers its opening in with `p-rise`
(p.css): fade + 16px rise, 0.9s cubic-bezier(0.22, 0.9, 0.3, 1),
stagger delays 0.1s / 0.22s / 0.36s across the masthead elements.
The kit already carries the equivalent — `.hues-reveal` (700ms) and
`.hues-rise` (900ms) in packages/ui motion.css — referenced nowhere.

Apply them to the SPA's PHONE home opening only (production's rise
is /m-only; desktop home has none): the masthead block, the framed
Procession figure, and the season-status block, staggered with
production's delays (0 / 100 / 220 / 360ms across the sequence —
map the four production steps onto the SPA's opening elements in
order). Implement the gate motion.css's own comment specifies —
"First-visit grace treatments; never on a tab return (apps gate on
revealed)": the rise plays on the first home mount of the session
only; later returns render settled. Keep the delays scoped to the
home phone styles; do not add global delay utilities. Under
reduced motion the kit already converts reveal/rise to a plain
fade — verify that still holds with the gate in place.

## Tests

- A visual/unit test that pressing Seasons spawns exactly one batch
  of 16 butterfly elements in an aria-hidden, pointer-events-none
  layer, and that a reduced-motion press spawns none.
- A test that the phone home's opening elements carry the rise on
  first mount and not on a subsequent mount in the same session.
- Existing shell/tabbar tests keep passing; the locked tab-bar
  geometry is untouched; axe stays green.

## Hard constraints

- **Never touch `.github/workflows/*`**.
- **Do NOT run `npm run test:app:parity`** and do not edit `tests/parity/` or
  the allowlist.
- **Foreground-only execution.**
- **Start implementing immediately.**
- Copy does not change. No new keyframes beyond production's flap;
  reuse the kit's motion tokens/easing.

## Gate

`npm run verify:packages && npm run lint:app && npm run build:app:deps && npm run typecheck:app && npm run test:app && npm run build:app && npm run check:app:media && npm run check:app:axe && npm run test:app:deployed && npm run test:app:content && npm run test:app:visual && npm run build`
