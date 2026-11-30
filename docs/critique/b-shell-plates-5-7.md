# Critique B: shell, plates V–VII

Playtest on Set, 2026-11-30. Build: `pnpm build` of `main` at a335831, which also contained another
agent's uncommitted haptics work in `src/engine` (plates V–VII were unchanged). Drives used Playwright on the real GPU
(`--use-angle=vulkan`), with a **fake standard gamepad** (`navigator.getGamepads` stub), so the device was
`pad`, as it is for a real player. Play ran in real time with realistic input: sticks held 1–2 s, overshoots,
the wrong control first, idles of 20 s, and jumps back to beats. Screenshots are in the scratch dir
`/tmp/claude-1000/-home-deck-Dev/1e8fa9ab-2c08-52c1-9299-7ab9aafcf89d/scratchpad/critique-b/`. Contact sheets:
`docs/shots/sheet-shell.jpg`, `sheet-p5.jpg`, `sheet-p6.jpg`, `sheet-p7.jpg`.

No console errors or page errors in any run. Frame pacing was a median and p95 of 16.7 ms (max 16.8 ms) on the
title, in plate V and in VII with the 120-cell turning freely. The "burst" screenshots were not usable for timing:
each headless GPU screenshot takes about 1 s and the rAF loop keeps running between them. Smoothness is therefore
judged from the frame-time numbers, and motion looked continuous in every frame I took.

## Issues, ranked

### 1. Major: VI, beats 1–2: the look stick throws the figures off the page
- **Where:** in plate VI "spin" and "turn over", the left stick is live but not hinted. Once it is touched,
  the camera's beat goal is switched off (`g.active = false`) and never comes back.
- **Evidence:** in `p6-02` I tried the stick first (travel 97°). In `p6-06`, `p6-07` and `p6-08` the shape is cut off
  at the top of the frame, and the mirror-twin outline, then the turned-over shape, sit under the narration and the hint row
  and run off the bottom edge. The beat's main event, the shape settling into its twin, happens behind the text.
- **Fix:** turn look off in VI beats 1–2 (the hints already say so), or re-arm `goal.active` on every beat
  enter and after 2 s of an idle stick. Also clamp yaw and pitch so the page can't be viewed upside-down.

### 2. Major: VII's last image is broken (the ending)
- **Where:** VII beat 5 (Noll, free play) right after "Slice it". The triggers leave `w0` at ±1.05, beyond
  the 120-cell's radius.
- **Evidence:** in `p7-17-b4-idle20` and `p7b-01-kata-far` the 120-cell swells past the top of the frame and is
  entirely vermilion. The shape label "120-cell · a hundred and twenty dodecahedra" is printed over the Noll
  narration (and over "Slice it." in `p7b-01`), and the two lines garble each other. This is the last thing the player sees.
- **Fix:** on entering the Noll beat, ease `w0` to 0, turn the slice off and let go (a slow double turn), so the piece
  ends on the glowing 120-cell. Clamp `w0` to about ±0.95. Hide the shape label while narration runs longer
  than one line, or place it above the figure.

### 3. Major: the ending doesn't land, and the closing lines are missing
- **Where:** V, VI and VII have no `close` beat (I–IV do). "A sealed room is only sealed in the directions it
  knows" and "Somewhere ana of here your left hand is a right hand…" are never shown. After VII, A ("turn the page")
  goes to the contents (`s19`), not the colophon. The colophon (`s11`) is a thin two-column paragraph that splits
  *Traité élémentaire de géométrie à / quatre dimensions* across the columns and leaves two-thirds of the page
  empty. It also omits most of the script's sources (Abbott, Möbius, Kant, Schläfli, Zöllner, Noll, Coxeter,
  Banchoff, Turney) while naming Jouffret and Bragdon, who are never quoted.
- **Fix:** add `close` beats to V and VI. After VII's last beat, fade to the colophon. Set the colophon as one measure,
  listing the script's sources in the order the plates meet them, with a small figure (a 120-cell vignette) so it reads
  as the book's last page.

### 4. Major: V, "glass": the beat completes before it is read
- **Where:** V beat 3 ("A bead in a sealed glass box… Try them.").
- **Evidence:** I was still holding the stick from "carry it over" when the scene changed. The bead was re-placed at
  the centre and pushed into the glass wall, so `pushT` reached 0.92 and the beat completed at its 2.5 s minimum.
  At `p5-11` the next beat's text is already showing. The glass box's own "try the walls" moment, which sets up the
  miracle, went by unnoticed.
- **Fix:** count wall pushes only after the stick has returned to neutral following `enter` (the same applies to every beat
  that follows a beat using the same stick), and raise `minTime` for text-carrying beats to roughly reading time (about 0.06 s per character).

### 5. Major: VI beat 5: the margin note lies on top of the hand
- **Where:** "Nothing was reflected. It was only turned." with the Möbius/Kant margin.
- **Evidence:** in `p6-19` and `s21-p6-turn-0.3s` the italic margin text runs across the gold right-hand outline's fingers
  and, once turned, across the solid glove itself. The miracle (the glove sitting in the right-hand outline) is
  covered by prose.
- **Fix:** move `GOAL_B`'s target so both hands sit left of the margin column (the engine doc reserves the right
  ~360 px from 30 % down), or shrink the pair.

### 6. Major: VI "through w": no detent at the half turn
- **Where:** VI beats 4–5, right stick.
- **Evidence:** a 2 s hold at 0.6 deflection overshoots to 1.43π. On release the settle only acts within 0.4π
  of a multiple of π, so the glove hangs edge-on and half-turned (`p6-17`). A second nudge carries it on to 2π,
  a left hand again. It took me 4 pushes to finish the beat. The "left becomes right" moment is easy to miss.
- **Fix:** always settle to the nearest multiple of π (0.5π window), and add a soft resistance or a haptic tick
  at π. Consider stopping a single push at π (as VI-2 does with its flip snap).

### 7. Major: V: the glass box doesn't read as glass, and the bead's depth is lost
- **Where:** V beats 3–5.
- **Evidence:** every face has a tan wash and a dense diagonal crosshatch (`p5-12`), so the box reads as a
  cardboard crate and flips like a Necker cube between beats (`p5-16` vs `p5-12`). Pale horizontal streaks
  shimmer across the floor (`zoom-p5-glass-floor.png`): a hatch artefact. The bead is a fixed-size screen dot,
  so at the back wall it looks perched on the top rim (`p5-25-idle20`). The ana/kata ghost overlaps the box
  edges and is only about 50 px.
- **Fix:** draw glass as edges only (back edges ink-soft dashed), with at most a faint wash on the far faces and hatching
  only in the bead's contact shadow. Draw the bead as a world-sized shaded sphere that the front faces occlude.
  Make the ghost larger, and give it a faint trail while w ≠ 0.

### 8. Minor: keyboard glyphs shown to a gamepad player
- **Where:** the title on every launch or reload (`s01`, `s15`: "SPACE begin"), and the first beat after a URL
  jump (`p7-02`: `[ ]` and `W A S D`).
- **Evidence:** `input.device` defaults to `'keys'` until the first input, and the title footer is static HTML.
- **Fix:** start as `'pad'` when `navigator.getGamepads()` reports a connected pad (always true on Set), and re-render
  page footers when the device changes.

### 9. Minor: resume is plate-level only
- **Where:** reload mid-plate.
- **Evidence:** reloading at V beat 2 returns to the title, then the contents (cursor correctly on V, `s16`), then V
  from its title card at beat 0 (`s17`). `save` stores only `{visited, finished, last}`.
- **Fix:** save `{plate, beat}`. On reload, go to that beat without a card (or show the card, then jump).

### 10. Minor: contents page polish
- **Evidence:** the rotating backdrop tesseract sometimes swings over the list (`p7-18`, about 1.5 s after Start)
  and its bottom vertex leaves the frame (`s09`). Visited and unvisited plates look the same (the design wants visited
  ones "inked"). The selected row's numeral shifts about 14 px right, so the numeral column jitters as you scroll (`s03`, `s04`).
  Returning from VII fades through a muddy grey-beige for about 2 s (`s19`).
- **Fix:** keep the backdrop's projected bounds inside the right half (smaller scale, or clamp the w rotations). Use ink
  for visited and ink-soft for unvisited. Mark the selection with the diamond only, without shifting the row. Use a
  faster night-to-paper fade on leaving VII.

### 11. Minor: VII colour discipline at night
- **Evidence:** kata dashed edges read almost white under the glow (`p7-02`, `p7-05`), so blue survives only in the
  vertex glows. Pressing LT (kata) in the slice beat turns the whole figure vermilion (`p7b-01`): correct
  relative to the slicing hyperplane, but it reads as "I pressed kata and it went ana". The `w = +0.64` readout
  and "it fits" (VI) use gold for information rather than reward.
- **Fix:** keep the kata hue saturated in the night remap (glow tinted, not whitened). In the slice beat, colour by w
  relative to the room and say so with a one-word label ("the room moves kata"). Use ink-soft or cream for readouts.

### 12. Minor: VI "turn over" is over before it is seen
- **Evidence:** a 0.7 s push already flips the slab past 0.7π, and it snaps the rest of the way. By `p6-burst-flip-0` it
  already fits, and "it fits" is shown. Lifting one edge off the page is the 2D rehearsal of the miracle and deserves
  to be watched.
- **Fix:** slow the snap (ek 1.5 instead of 3.2) and require the stick for the first ~0.85π.

### 13. Polish
- **V:** the bead's lifted shadow is a world-sized disc about 3× the screen-sized bead (`p5-06`). Scale the bead in world units.
  The "what the page sees" inset duplicates the main view in beat 1, since the main view is almost top-down.
- **V:** "ana" (beat 4) never needs a dwell hint. Returning to the room outside requires 1.4 s of stillness, and
  players who keep moving don't trigger it. A softer 0.8 s dwell would be enough.
- **VI:** after the turn, the "left hand" label floats over empty paper where the glove used to stand (`s21`).
  Fade it, or rename it "it stood here". "turning through w" sticks while the glove hangs mid-turn.
- **VII:** in the slice beat, `sweptHi` is credited as soon as the slice is switched on, if the triggers moved `w0` first.
- **Title:** an edge of the tesseract strikes through "dimension" in the subtitle (`s01`, `s15`). Lift the subtitle or lower the figure.
- **Contents:** V's idea line says "moved kata, past the wall, and ana again", but the plate teaches ana first.

## Best things (protect these)
1. **The night plate.** The 24-, 120- and 600-cells in cream line with soft glow and vermilion/blue
   depth (`p7-06-shape-2-120cell`, `p7-06-shape-3-600cell`) are the most beautiful frames in the piece. The 120-cell
   slice, hatched in cream with gold dodecagon edges and the "from the side: w is up" inset (`p7-11`, `p7-14`), is
   exactly the "engraved plate come alive" brief.
2. **The glove turning through w.** The fingertips tint kata blue and the thumb ana vermilion as the hand thins
   edge-on (`p6-14`, `p6-15`). It is the clearest single image of a 4D rotation in the plates. VI beat 3's
   composition (solid left hand, gold right-hand outline, generous paper, `p6-10`) is calm and legible.
3. **Typography and the shell's cards.** The title cards (spaced mono "PLATE V", large Newsreader, gold diamond
   rule, italic epigraph, small-caps attribution, `p5-00`, `p5c-06-turn-0.5`) and the italic margin notes (Zöllner/Slade)
   are handsome and consistent. Plate V's side inset ("the room / the box / ana / kata" with the bead stepping past the slab's end)
   is a model diagram: it makes the miracle legible where the main view does not.
