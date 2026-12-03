# New page: /team — the specialist team, organized by hierarchy

Owner direction (Dustin, 2026-12-02): "Add a team page to the main
website with our full team and a very nice organized hierarchy." The
team is the SPECIALIST team (Dustin's ruling on the same call: "The
specialist team — Hue, Quinn, Elena, Nadia and the rest, with the
hierarchy"). He also asked whether the UI gallery holds anything
usable: it does — the gallery's Team Sections set (Tailwind Plus
marketing team layouts, designed variants at
public/designed/marketing/team-sections/1–9 in the gallery app). This
page adapts the "Grid with round images" pattern (team-sections/3) to
the site's own system: tiered groups, each person a card with a round
medallion (initials, enamel-disc dress in the spirit of the site's
MenuBadges — no portraits exist for most seats and none are to be
invented or generated for this page), name, role, and a one-line remit.

## The page

- New prerendered route `/team` in the hues.flowers app, following
  the Slice B content-route pattern (complete primary content in the
  prerender, JS-disabled content test coverage, CANONICAL_ROUTES,
  sitemap.xml, llms.txt). Title: "The team" — page heading and intro
  copy in the site voice (gentle, matter-of-fact, no hype): the page
  presents the studio team that builds and runs everything behind
  Hues, organized the way it actually works. Wren-lane copy rules
  apply (US spelling; vocabulary rules: hazelnut trees, snips, bucket;
  no Bridgerton; brand sign-off line only where the site pattern
  calls for it).
- Reachable by: a link from the About page (both variants — an onward
  link in the same pattern as About's existing "Plan your visit"
  onward link, reading "Meet the team"), plus the sitemap/llms
  entries. Do NOT touch the footer, header nav, tab bar, or More
  sheet (their text is parity-pinned against the old site; this page
  is new surface, not a chrome change).
- Both width variants composed properly (phone is NOT the desktop
  page restacked): phone = single column of tier groups; ≥768px =
  card grids per group (2–3 across), leadership tier centered.

## Hierarchy (exactly this structure and order)

Tier 0 — **Dusty** — Founder. (One card, top. Remit: the park, the
flowers, and the final word on everything.)
Tier 1 — **Hue** — Project Manager & Lead. (Remit: runs the team day
to day — briefs, sequences, verifies, and delivers every project.)

Then these groups, in this order. Each entry: name — role. Write a
one-line remit per person from the role (plain, factual, no
superlatives, no invented biography); the four seats marked (role
seat) have no personal name — present them by role title alone,
medallion showing the role's initials.

**Standards & the gate** (this group is independent by design — say
so in the group intro line):
- Quinn — Quality Assurance (remit: the independent gate — nothing
  ships until it passes her hands-on check)
- Athene Coldread — Second Rating (cold-reads finished work and
  rates it blind)
- Ada — Accessibility (owns the WCAG 2.2 AA floor for every surface)
- Greta — AI Security
- Ariadne — Formal Verification
- Tally — Agent Evaluation

**Design & visual craft:**
- Nadia — UX Design
- Mina — UI Design
- Elena — Art Direction & Illustration
- Iris — Color Theory
- Thea — Typography
- Odette Bower — Brand Identity & Guidelines
- Renata Landmark — Brand Strategy
- Juno Lantern — Creative Direction
- Ines Brightwork — Marketing Design
- Character Design (role seat)
- Floral Design (role seat)

**Words & story:**
- Wren — Copywriting & Storytelling
- Tessa Almanac — Content Strategy
- Mavis — Kids Series Development
- Marlowe — Head of Story
- Sloane — Story Editing
- Amara Heart — Staff Writer, Heart & Character
- Tamsin Plot — Staff Writer, Adventure & Structure
- Chessa Banter — Staff Writer, Comedy & Gags
- Stella — Storyboarding

**Web, data & discovery:**
- Bea Discovery — SEO & Discovery
- Research (role seat)
- Catalog & Data (role seat)
- Octavia Harvest — Data Acquisition

**Marketing & outreach:**
- Poppy Gatehouse — Social Media & Community
- Clara Postmark — Email & Lifecycle Marketing
- Della Newswire — Public Relations & Earned Media
- Ingrid Truecount — Marketing Analytics & Measurement
- Petra Storehouse — Media Planning & Buying
- Tobias Bidwell — Paid Search
- Mira Murmur — Paid Social
- Mabel Testwell — Conversion Rate Optimization
- Sana Matchwell — Creator & Influencer Partnerships

**Music, sound & podcast:**
- Aria — Composition
- Cadence — Music Editing & Supervision
- Calla — Podcast Production

**Operations:**
- Margot Ledger — Project Operations

**The animation crew** (a department of its own; group intro notes
it makes the park's animated pieces):
- Tessa Direction — Director
- Juno Co-Direction — Co-Director
- Mira — Animation Direction
- Opal — Production Design
- Tansy — Visual Development
- Alba — Background Art
- Briar — Set & Environment Design
- Nixie — Prop & Vehicle Design
- Vesper — Matte Painting
- Petra — Modeling
- Sanna — Modeling Supervision
- Kit — Rigging
- Fern — Grooming
- Mica — Surfacing
- Tilda — Layout
- Noor — Layout Supervision
- Nova — Previsualization
- Lottie — Animation
- Poppy Crowds — Crowd Animation
- Ines Inbetweening — Key Animation, Inbetweening & Clean-up
- Wisp — Simulation & Character Effects
- Suki — Effects
- Aura — Effects Supervision
- Celia — Lighting
- Lux — Lighting Supervision
- Venn — Compositing
- Tinta — Color & Finishing
- Romy — Editing
- Dessa — Assistant Editing
- Echo — Dialogue & ADR Editing
- Sonnet — Sound Design
- Patter — Sound Editing & Foley
- Maren — Re-Recording Mixing
- Vera — Post-Production Supervision
- Pippa — Production Coordination
- Rune — Pipeline Technical Direction
- Tova — Render & Data Wrangling
- Paloma — Localization & Versioning
- Vivi — Casting

That is 85 cards in total (Dusty, Hue, and 83 specialist seats).
Every name and role above is canonical — do not rename, merge, or
drop anyone, and do not add anyone.

## Design & build notes

- Build from the site's existing kit (@hues/ui components, tokens,
  packet-card dress where it fits); the medallion is a new small
  component in the page's own CSS unless an existing avatar/disc
  primitive fits. Medallion fills may rotate through the brand
  palette per group; text colors must keep Ada's contrast floor
  (gold-ink/sage-ink rules; no gold text on paper-2 wells).
- Semantic structure: one h1 (page title, data-route-title), group
  headings as h2, names as h3. Lists for the card groups. The page
  must pass the axe gate at 390 and 1280 with zero serious/critical,
  and the JS-disabled content test must find every name.
- Anchor ids per group (standards, design, words, web-data,
  marketing, music, operations, animation) so the page can be linked
  into sections later.
- Add visual baselines for /team at phone and desktop widths, and
  content tests pinning the full roster count (85) and a sample of
  names per group so a future edit cannot silently drop a seat.

## Gate

Standard pinned stage list (verify:packages, lint:app,
build:app:deps, typecheck:app, test:app, build:app,
check:app:media, check:app:axe, test:app:deployed, test:app:content,
test:app:visual, root build). Do NOT run test:app:parity in the bench
(Hue runs it lead-side). Never touch .github/workflows/*.
Foreground-only execution: never background a command and end the
turn awaiting it.
