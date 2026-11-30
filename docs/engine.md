# Engine API (as built)

Contract: `docs/design.md`. Maths: `docs/maths.md`. Worked example: `src/plates/p0-proof.ts` (`?plate=0`).

## Writing a plate
1. Create `src/plates/pN-name.ts` (N = 1..7) that does `export default plate`. That is the registration:
   `src/plates/index.ts` finds it by filename number (`import.meta.glob`), and the contents page inks it.
   Titles and one-line ideas for the contents page live in the `SLOTS` table there.
2. Keep all state in one plain object `S`. `init(c)` builds it; each beat's `enter(s, c)` sets every field that
   beat needs (beats can be jumped to with `?beat=`).
3. `update(s, c)`: input → state, eased (`dt`). `draw(s, c)`: renderer calls and `ui.label`s. No DOM elsewhere.
4. Beats: `{ id, say, margin?, hints, enter?, done, minTime?, free? }`. `done` must be fulfilled by playing.
   Runner timing: `minTime` defaults to 1.5 + 0.25 s x words of `say` (max 9). When `done` holds the chime sounds
   at once; the next beat (text, margin, scene) arrives at the later of 1.8 s after that and 1 + 0.45 s x words of
   the current line (max 14 s) after it appeared (up to 2 s more while a stick or trigger is deflected). The
   margin note follows its line by 1.5 s. Title card: max(4, 1.5 + 0.35 x epigraph words) s, max 9. At 35 s in a beat
   the hints pulse once (only those marked `main: true`, else all); at 90 s "A: go on" appears.
   **Every beat, card and plate change calls `input.latch()`** (see Input): held sticks, triggers and buttons stay
   silent until released, so nothing carries into the next beat.
5. Endings. `Plate.close?: string`: when the last non-free beat completes, the runner shows this line alone,
   centred, then after ~5 s offers "A: turn the page" (A is the runner's only in this phase). Trailing free beats
   are not entered when `close` is set; do not also keep a free `close` beat. If the last beat is `free` and its id is
   not `'close'` (plate VII, free play) the runner leaves A to the plate; **Start** turns the page (its hint appears
   after 12 s). A plate with neither: A turns the page after the last goal. Legacy: a last free beat with id `'close'`
   still makes A turn the page. After the last plate, turning the page goes to the **colophon** (night fades back to
   paper in ~1 s), whose A ("Begin again") goes to the contents.

```ts
const plate: Plate<S> = {
  id: 'p2-shadow', numeral: 'II', title: 'The Shadow', epigraph: { text: '…', by: '…' },
  init: () => ({ rot: identity(), cam: new OrbitCam({ dist: 8, target: [0, -0.45, 0] }), w0: 0 }),
  beats: [{ id: 'look', say: 'Look around it.', hints: [{ key: 'ls', label: 'look' }],
            enter: (s) => s.cam.resetTravel(), done: (s) => s.cam.travel >= 90 }],
  update(s, c) { s.cam.update(c.input, c.dt, c.still ? 0 : 0.03); /* triggers, right stick … */ },
  draw(s, c) { s.cam.apply(c.r); c.r.ground(-0.9, 3.4); drawPolytope(c.r, tesseract(), s.rot); },
};
export default plate;
```
Layout: narration occupies the bottom ~250 px and the margin note the right ~360 px from 30 % down; keep
figures above and left of those (a camera `target` below the centre lifts them). `Ctx = { r, input, audio, haptics, ui,
time, dt, still }`: `time` is the idle clock (frozen by `?still=1`), `dt` real frame time; pass 0 idle spin when `still`.

## Renderer (`engine/render.ts`)
`begin/end` are called by the loop; plates only draw. `r.camera({ yaw, pitch, dist, target?, fov? = 30,
viewport? (fractions, top-left), inset?, overlay? })` starts a view; `r.cameraOpts` is the last one, `r.eye` its eye.
- **Views.** Each view clears its own depth in its rectangle, so geometry in one view never hides or clips
  another; later views paint over earlier ones where they overlap. Calling `camera()` again with the same
  camera and viewport as an earlier plain view (as `inset()` and `drawGizmo` do to restore) continues that view.
  `inset: true` blanks its rectangle to paper and is composed last; `overlay: true` is composed last with its
  own depth but does not blank (a strip of swatches over the main figure). Viewport edges are rounded per edge,
  so adjacent viewports neither overlap nor gap.
- **Lines.** `r.line(a, b, style)`, `r.lines(xyzPairs, style, perVertexRGBA?)`. `LineStyle = { color, width (CSS px
  at the target distance), dash?, glow?, occlude? (hidden by this view's hatched solids), flat? (no depth falloff),
  halo?, underlay? }`. Lines thin and fade toward paper with distance, have round caps, AA and a slight hand
  wobble. Dashes are never shorter than 3× the width (kata stays readable without colour). `halo` (0..1): a
  paper band under the line that cuts farther lines (the engraver's gap); consecutive halo calls form a run that
  is drawn far to near, and such edges also recede toward paper with depth and fade when foreshortened to a few
  px. `underlay` (0..1): a soft wider band of the line's colour, default 1 for `palette.gold` lines, so a
  highlighted outline keeps its weight edge-on. `occlude` lines sit a hair in front of their faces (no z-fight).
- **Solids.** `r.mesh(positions, normals | null, { color, hatch?, wash?, anchor? })`. Hatching is engraved on the
  surface, not the screen: `anchor: 'face'` (default) gives each planar face (consecutive coplanar triangles) a
  frame from its first triangle, so lines ride a rigid solid as it turns and moves, and neighbouring faces take
  different directions; `anchor: 'world'` takes the direction from the face normal and positions in world space
  (sections that grow or change shape; `drawSlice` uses it). Meshes with smooth per-vertex normals are hatched
  by fixed world planes. Pitch stays 4-6 px at any distance (nested line levels, fwidth AA); tone is line weight,
  a second set across in shade, a third in the deepest. Outlines come from an RGBA16F normal + linear-depth
  buffer (exact texel reads; normal difference and a second difference of 1/z, so oblique faces near the camera
  draw no false contours). Keep triangle order stable between frames, or face anchoring jumps.
  Washes multiply, are depth-tested against hatched solids only and order-free; at night they fade to 40 %.
- **Ground.** `r.ground(y, size)`: drawn first, never writes depth, so it hides nothing: washes, solids and
  `occlude` lines below it still show (a shadow that dips under the floor is whole).
- `r.dot(p, radiusPx, color)`, `r.toScreen(p)` → CSS px or null, `r.night(t)` (the loop sets it from `plate.night`).
- **Palette.** `palette { paper, paperDeep, ink, inkSoft, ana #C45500, kata #0072B2, gold #A78026, wash, night,
  anaText #AD4D00, kataText #006EAC, goldText #83651E }` (line colours pass 3:1 on paper; the `*Text` variants
  4.5:1 for small text). `wColor(w)` (±0.6 = full colour), `mix`, `withAlpha`. Draw everything in paper colours.
- **Night.** One remap at the end: each pixel is read as paper + ink + one of ana/kata/gold and each part
  replaced by its night ink (ink → cream, ana → vermilion `#F47548`, kata → blue `#6FBBF4`, gold → `#E8C56C`), so
  hues survive blends and glow. Bloom is capped and screen-blended (halation, not neon), only when night > 0.
- **Paper.** Fibres, tooth and vignette are static (no grain flicker).
Cost (Radeon 890M, 1920×1200, `GPU=1`): the 120-cell and 600-cell night views hold 60 fps (vsync); uncapped,
the 120-cell renders at several hundred fps.

## Helpers (`engine/draw4.ts`, `engine/helpers.ts`)
- `drawPolytope(r, p, rot, { mode, d, scale, offset, width, color, dash, wFull, alpha, glow, occlude, halo, underlay })`:
  edges split at w = 0, coloured by w, kata dashed, drawn far to near with a paper halo (`halo` default 1 for
  more than 100 edges, 0.6 otherwise; 0 = off). Returns projected `V3[]` (for dots and labels).
- `drawSlice(r, sliceW(...), { color, wash, outline, width, offset, scale })`: hatched section (world-anchored
  hatching) + occluded outline.
- `drawOutline(r, loop: V3[], style)`: a closed planar outline (a highlighted face) whose width grows with
  obliquity (up to 2.4× edge-on); gold gets its underlay. Use it for "this face" outlines.
- `drawGizmo(r, rot, { viewport?, size? })`: axis inset with ana/kata w arm; returns tip screen points for labels.
- `OrbitCam`: `update(input, dt, idleSpin)`, `travel` (degrees), `resetTravel()`, `apply(r, extra?)`, `opts()`.
- `pickDirection(r, sx, sy, origin, candidates: V3[], prev)`: index of the world direction whose on-screen
  projection best matches the stick (hysteresis 0.2), -1 at rest. Call after `r.camera`.
- `inset(r, ui, id, viewport, caption, cam, draw)`: opaque framed sub-view with an italic caption; insets
  are composed last. Restores the camera.

## Input (`engine/input.ts`)
`lx ly rx ry` (−1..1, radial deadzone; **ly/ry are +1 for stick up**), `lt rt` (0..1), `down(b)`,
`pressed(b)` (one frame), `released(b)`, `any()`, `device: 'pad' | 'keys'` (starts 'pad'; 'keys' only after two
real key presses within 5 s; back to 'pad' on any pad input; `?device=keys` for development).
`latch()`: every axis and trigger reads 0 until it has returned to rest (< 0.1), every button held now is ignored
until released. The runner calls it at each scene change; call it yourself at your own scene changes inside a beat. Buttons
`a b x y lb rb start select up down left right l3 r3`. Keys: WASD left stick, arrows right stick, Q/E LT/RT,
IJKL d-pad, Space/Enter A, Backspace B, X X, R Y, [ ] LB/RB, Esc/Tab Start. Start is taken by the router
(contents); A only while the runner shows a card, "go on" or "turn the page". X, B, Y, LB, RB reach plates.
`inject({ lx, ly, rx, ry, lt, rt, down: [...], press: [...], clear })`: axes hold until changed.

## UI (`engine/ui.ts`)
`ui.say(text)`, `ui.margin(text, by?, delayMs?)`, `ui.hints([{ key, label, main? }])` (`main: true` = the control that
matters in the beat: the 35 s nudge pulses only it; a hint whose control has been used recedes to 38 % until the next beat
or nudge) with keys
`a b x y lb rb lb/rb lt rt lt/rt ls rs dpad updown start select` (drawn glyphs follow `input.device`),
`ui.label(id, text, xy | null, tone?: 'ink'|'soft'|'ana'|'kata'|'gold')` (set it every frame; unset labels
fade), `ui.frame(id, viewport | null, caption)`, `ui.title(numeral | null, title, epigraph?)`, `ui.corner(html)`,
`ui.clear()`, `ui.closing(text | null)`. Labels that would print over narration, the margin note or the hints fade
automatically. Text is typeset: "quotes", 'apostrophes', -- en, --- em, ... ellipsis, `*italic*`, and the words
ana / kata coloured and underlined (solid / dotted).

## Audio (`engine/audio.ts`)
Started on the first key, click, touch or pad input (every later input retries `resume()` until it runs; a
`statechange` listener does too; `latencyHint: 'playback'`). Tuned for small speakers: the drone is harmonics 2-5
of D2 (D2 itself is a faint sine), four axis voices at 4:6:8:10 above D2 (294/440/587/734 Hz), each with a quiet
pure reference partner so a detuned voice beats against it. Slow incommensurate LFOs (23-67 s) on partials, voices
and cutoff; every 90-180 s the tonal centre moves to another just-intoned ratio (never the same twice).
Chain: master → highpass 80 Hz → compressor → limiter. Lowpass is exponential and floored (450 Hz to 3 kHz).
`audio.mood({ level, voices, root, bright })` (glides), `audio.axis(i, cents)` (±6: beating = misalignment),
`audio.ana(v)` (−1..1: filter, w voice bent toward a pure fifth, pan). `axis` and `ana` only store targets and are
smoothed in JS, so call them every frame. `audio.chime(degree)` (struck glass, inharmonic partials with their own
decays, ≥ 4 s apart, never the same degree twice; the runner chimes each beat). New, free to call, each rate-limited
to ~80 ms and quiet: `audio.tick()` (a quarter turn landing), `audio.thud(intensity = 1)` (touching a wall),
`audio.print(n)` (ink landing; pitch rises gently with n, pentatonic, capped at n = 9). `audio.night(t)`,
`audio.mute(b)`. No-ops without Web Audio or with `?mute=1`. Check levels with `node tools/audiocheck.cjs`.

## Haptics (`engine/haptics.ts`)
`c.haptics.thud()` (90 ms low pat), `c.haptics.tick()` (35 ms light click), `c.haptics.swell()` (~420 ms rise and
fall; the runner plays it when a plate finishes). Gamepad API `vibrationActuator.playEffect('dual-rumble')`,
feature-detected, rate-limited (120 ms), silent on failure, turns itself off after 3 rejections; `?haptics=0`
disables. Magnitudes are starting values from `research/r3-sound-haptics.md`; untested on the device.

## Pages, save, params
Title → contents (plates I–VII by numeral; unbuilt faint and skipped, visited inked, finished with a gold
dot; Colophon last) → plate → A turns to the next built plate; after VII the colophon. Visited plates are inked,
unvisited pale; the selected row only gets the gold diamond. Save: localStorage `ana-kata/v1`
`{ visited, finished, last, at? }`; `at = { plate, beat }` while a plate is being played: a reload resumes there (no card). Params: `?plate=0..7|title|contents|colophon`, `&beat=k`, `&mute=1`, `&haptics=0`,
`&device=keys|pad`, `&fresh=1` (ignore the saved place), `&close=text` (give the opened plate that closing line, to test),
`&still=1` (no idle motion, no title card, instant fades), `&night=1` (dev: night palette anywhere).

## Driving and screenshots
`node tools/shoot.cjs "plate=0&beat=1&mute=1&still=1" out.png [waitMs]` (`GPU=1` for the real GPU;
SwiftShader otherwise, so do not judge speed from it). `window.__ak`:
`state()` → `{ page, plate, beat, beatCount, done, beatT, lineT, finished, phase ('card'|'play'|'close'), night, audio, device, save, …plate.debug(s) }`,
`goto(plate, beat)`, `inject(input)`, `step(seconds)` (synchronous 1/60 s frames, renders the last).
Example: `__ak.goto(0,0); __ak.inject({ lx: 1 }); __ak.step(2); __ak.state().beat // → 1`.
DOM fades use real-time timers, so check overlay text after a short real wait, not just after `step`.

## Fonts
Newsreader (variable, optical size; Production Type) and IBM Plex Mono 400/500 (IBM), bundled from
`@fontsource-variable/newsreader` and `@fontsource/ibm-plex-mono`; both SIL Open Font License 1.1
(see each package's LICENSE). No network at runtime.
