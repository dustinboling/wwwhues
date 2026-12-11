# Header player — less text, larger buttons (Dustin, 2026-12-11)

Dustin, after the full-transport header player shipped (PR #201):
"Less text on the player, larger buttons."

## Current state (measured in the code)

The header variant (`packages/ui/src/styles/overlays.css`,
`.hues-player--header`) currently shows, depending on width:

- the track title (13px) — always;
- the set label (10px) — visible below 1280px;
- the elapsed and total time readouts beside the seek slider — visible
  from 1024px to 1279px, which is exactly the iPad landscape band
  Dustin is looking at (1180px): title + set label + two time readouts
  is the clutter he means.

And the transport buttons are small: `--player-header-transport-size`
is 24px with 16px icons, inside a pill whose border box is the
`--button-icon-round-size` token (40px) with `--space-050` vertical
padding — the buttons use barely more than half the pill's height.

## What to build (header variant only)

1. **Text: the song title is the only visible text.**
   - The set label no longer displays in the header player at ANY width
     (today's ≥1280px hide becomes the rule at every header width).
   - The elapsed/total time readouts no longer display in the header
     player at ANY width (remove the 1024px show rule). The seek slider
     stays. The times remain available to assistive technology through
     the slider's existing `aria-valuetext` — only the visible spans go.
   - The freed width goes to the title (less truncation) and a longer
     seek slider.
2. **Buttons: as large as the pill allows.**
   - `--player-header-transport-size` grows from 24px to fill the pill's
     content box — derive it from the shared tokens (the pill height
     term minus its vertical padding), never a copied pixel value, so
     it cannot drift from the height rule.
   - `--player-header-icon-size` grows with the buttons (16px → roughly
     two-thirds of the new button size; the design may tune ±2px for
     optical balance).
   - This covers previous, play/pause, next, stop, and mute alike.
   - The pill's own height does NOT change: Dustin's rule stands — the
     header player stays exactly the account button's height, and the
     existing height-equality assertions keep passing untouched.
3. **Unchanged:** the idle double-note button; the phone chip and phone
   expanded panel (this task is the header player only); the Music page
   and home Sound card; the engine and control wiring from PR #201.

## Tests and gate

- Update the specs that pin the old text visibility (set label / times
  at 1024–1279px) and the old transport size; add assertions that at
  1180×820 the header player shows the title and NO visible set label
  and NO visible time readouts, and that the transport buttons render
  at the new size.
- Regenerate the playing-header-player baselines (iPad portrait,
  iPad landscape, desktop) and eyeball the rendered shots before
  committing them: buttons visibly larger, one clean line of text,
  nothing clipped or crowded. A visual defect fails this task the same
  as a functional one.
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
- Commit hygiene: add files by explicit path. A previous run swept
  sandbox-residue dotfiles (.claude, .envrc, .mcp.json, .tbh-sandbox
  markers) into its commit — stage only the files this task changes.
