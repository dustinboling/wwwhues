# Music page: two set columns side by side on desktop and iPad landscape (Dustin, 2026-12-02)

Dustin's instruction, in his words: on the music page on desktop and iPad
landscape, put the vocal songs and the instrumental songs in two columns
side by side instead of stretching across the screen.

## What exists today

`routes/music/+Page.tsx` renders both sets (`MUSIC_SETS`: "With Vocals"
and the instrumental set, 19 tracks each) inside `.music-sets`, a
single-column grid in `routes/music/music.css`. Each set is a
`.music-set` packet card listing its songs top to bottom, so on a wide
screen the two cards stack and each stretches the full content width.
(There is an existing media-query block adjusting `.music-sets` further
down the same file — read it before changing anything.)

## The change

1. At the widths where the desktop composition shows (≥768px — covers
   desktop and iPad landscape, the cases Dustin named), `.music-sets`
   lays the two set cards out as **two equal columns side by side**,
   tops aligned, with the grid gap the file already uses between rows
   becoming the column gap.
2. Below 768px nothing changes: the sets stack exactly as today, and
   the phone composition (including its hero band) is untouched.
3. Inside each card nothing changes: set title, note, and the song rows
   keep their current order, spacing, and behavior. Playing state,
   current-track highlighting, and the shell player are untouched.
4. Copy does not change. Both set lists stay complete in the served
   HTML (19 + 19 tracks) — the content tests must still pass.
5. The two cards size to their content; do not force equal heights if
   the current card treatment doesn't already. No horizontal overflow
   at 768, 1024, or 1280.

## Tests

- Add or extend a visual spec: at 1280 (and/or 1024) the two `.music-set`
  cards sit side by side (second card's left edge right of the first
  card's right edge, tops aligned within a few px); at 390 they stack.
- Regenerate only the desktop music visual baselines this change moves;
  mobile baselines must not change.
- Do not touch `.github/workflows/*`, the parity harness, or the
  allowlist.

## Gate

The pinned verify command supplied with the dispatch is the gate. Run it
foreground-only; never background a command and end the turn.
