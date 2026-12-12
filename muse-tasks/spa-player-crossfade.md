# Website music player — 5-second crossfade between songs (Dustin, 2026-12-11)

Dustin: "Music player needs to crossfade songs, 5 seconds."

## Current state

`renderer/player.ts` is the site's one audio engine (header player, phone
panel, Music page, home Sound card all ride it). It uses a SINGLE
`<audio>` element: when a track ends, the `ended` handler steps to the
next track — a hard cut, with a loading gap. There is no crossfade
anywhere. Volume/mute (PR #201) apply to that one element.

## What to build

A true two-deck crossfade in the engine, 5 seconds:

1. **Two decks.** Alternate two audio elements. The outgoing track fades
   from the visitor's current volume to 0 over 5 seconds while the
   incoming track fades from 0 to the visitor's volume over the same
   5 seconds. The visitor's volume/mute is the ceiling at every moment:
   moving the volume slider mid-fade re-targets both decks, and mute
   silences both.
2. **Automatic advance:** the crossfade begins when the playing track
   has 5 seconds remaining (preload the incoming track early enough
   that it is ready), not on `ended`. If the incoming track cannot be
   loaded in time or errors, fall back to today's `ended` step for that
   transition — the outgoing song is never cut short by a failed fade.
3. **Manual next/previous:** crossfade immediately over the same
   5 seconds.
4. **State coherence:**
   - The displayed track (header pill, panel, Music page, announcements)
     switches to the incoming track when its fade begins; progress and
     the seek slider follow the incoming (primary) deck from then on.
   - Pause during a crossfade leaves no deck playing and no fade stuck:
     on resume the transition completes cleanly (finish or unwind the
     fade deterministically — never two tracks audible at full volume,
     never a silent primary).
   - Stop during a crossfade halts both decks and clears playback state.
   - Seeking during a crossfade cancels the fade cleanly: the incoming
     track becomes primary at the visitor's volume, the outgoing deck
     stops.
   - Seeking the primary deck re-arms the end-of-track crossfade
     correctly (seeking back from the end must not strand the trigger;
     seeking into the last 5 seconds starts the fade).
   - Fade length guards: never longer than the material supports —
     `min(5s, remaining time)` on the way out and sane behavior for a
     track whose duration is unknown (fall back to the `ended` step).
   - Crossfade state is runtime-only; the restored-playback persistence
     keeps working as today and never restores a half-finished fade.
5. **No UI changes.** Same controls, same anatomy, same visuals — the
   visual baselines should not move. If a baseline does move, that is a
   defect to explain in the PR body, not a regeneration to sneak in.

## Tests and gate

- Engine unit tests (fake audio elements + fake timers, following the
  existing player test patterns) covering: automatic crossfade timing
  and deck volumes over the fade; manual skip crossfade; the volume
  ceiling and mute mid-fade; pause/resume mid-fade; stop mid-fade;
  seek-during-fade cancel; the failed-incoming fallback.
- Existing player/shell/music suites keep passing (deck-aware updates
  where the single-element assumption was baked in).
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
