# Sprinkle real Google reviews into the site (Dustin, 2026-12-15)

Dustin: "Grab Google reviews that fit well into context of website
content and tastefully sprinkle them in."

The listing (Google Maps, "Hues Flower Farm & Nursery", 93485 River Rd)
stands at 5.0 stars from 19 reviews, all five stars. Six reviews were
readable; the five excerpts below are the ones that fit the site's
pages. They are verbatim excerpts from the named reviewers' public
Google reviews (ellipses mark omissions). Use them EXACTLY as written
here — do not reword, do not invent further reviews, do not add any
review text beyond these five.

## Binding exclusions

- NO mention of ducks, chickens, poultry, turkeys, or feeding animals
  anywhere in this work. The flock is gone and the park is closed; the
  full reviews lean heavily on the ducks and those parts stay out.
- NO prices. The reviews mention the old bucket prices; 2027 pricing
  is not set and old prices never appear on the site.
- No review may read as an invitation to visit right now (no hours, no
  "come see us") — the park is closed for the season of remembrance.

## The five placements

1. **Home page** (`routes/index`), low on the page — below the status /
   remembrance / Sound of Hues content, never in or above the hero:
   > "Such a beautiful experience... Beautiful flowers, animals, area,
   > view of sunset! Wasn't crowded at all and everyone was nice."
   — Summer · Google review

2. **Dahlias page** (`routes/dahlias`):
   > "So many flower varieties... it's just you and nature in your own
   > little world."
   — Maricsa P. · Google review

3. **How U-Cut Works page** (`routes/how-u-cut-works`):
   > "I got the large bouquet and it's like two big ones and I still
   > had more room in my bucket to keep adding more. Highly
   > recommend!!"
   — Maricsa P. · Google review

4. **Floral Park page** (`routes/floral-park`):
   > "The owners are lovely, they have music, seating areas... Very
   > cute vibe, we will be coming back for sure!"
   — Sara M. · Google review

5. **Music page** (`routes/music`):
   > "The music playing really added to the vibe"
   — Melissa L. · Google review

## Presentation — one shared element, in the Hues dress

- A single shared quote component used by all five placements (follow
  the repo's existing patterns for shared pieces and content files —
  quote data lives in a content module, typed, keyed by page).
- Dress: a quiet stitched-edge card (the site's handmade card
  language), the quote in Newsreader italic, five small gold stars
  above it, and a small attribution line under it in the form
  "— Summer · Google review". Poppy stays quarantined to the player;
  stars use the flat gold. If the kit has no star glyph, add one to
  the kit's icon set in the same style as the existing glyphs.
- Tasteful means sparse: exactly one quote per page above, sized as a
  supporting element, never a hero, never a carousel or wall of
  reviews. Nothing else on those pages changes — same copy, same
  order, same layout around the insertion point. Choose each insertion
  point to sit beside the content the quote speaks to (the dahlias
  quote near the variety material, the bucket quote near the
  how-it-works steps, the music quote near the listening content).

## Tests and gate

- Content tests pin: the five quotes' exact text and attributions;
  the reviews content contains no "duck", "chicken", "poultry",
  "turkey", "$", or price figures (case-insensitive); exactly one
  quote renders per placed page.
- HTML/visual coverage for the five pages updated for the new element,
  with rendered assertions (quote text + attribution present) at phone
  and desktop widths for the home page and at least one width for each
  other page. Snapshot updates are expected for these five pages only;
  any other baseline moving is a defect to explain in the PR body.
- The standard gate is the dispatch's verify_command; run it in the
  foreground, stage by stage, fixing failures where they surface.

## Execution rules

- Approval: Dustin's standing auto-approval covers running this repo's
  own code for gates, builds, and tests — proceed without waiting on
  approval prompts (the run is headless regardless).
- Implement first; checkpoint-push as soon as typecheck passes; never
  end a turn waiting on a backgrounded command.
- Never touch `.github/workflows/*`.
- The @hues packages are the in-repo `file:packages/...` lift — never
  route them to a registry, never pin registry versions.
- Commit hygiene: stage files by explicit path only. Recent runs swept
  sandbox-residue dotfiles (.claude, .envrc, .gemini, .mcp.json,
  .tbh-sandbox-mountpoint markers) into their commits — that residue
  must not appear in this PR's diff.
