# Ana Kata: design brief

Seven interactive "plates" on seeing the fourth dimension. A quiet, artsy, 20–30 minute piece for a
gamepad on a Legion Go 2 (1920×1200), in Game Mode. Original work; it clones no existing game.
Research behind it: `research/` (read the file for your area before building).

## Art direction: "Plate"
An engraved plate from an 1880s treatise that has come alive. Cream paper, ink wireframes, sparing colour.

| Role | Hex | Use |
|---|---|---|
| paper | `#F1E9D8` | ground (subtle grain and vignette toward `#E3D8C0`) |
| ink | `#1C1A17` | 3D shape, text |
| ink-soft | `#5B5448` | far/hidden lines, secondary text |
| ana | `#D55E00` | toward +w (vermilion). Always **solid** |
| kata | `#0072B2` | toward −w (blue). Always **dashed** |
| gold | `#C99A2E` | reward, the thing to attend to. Sparing |
| wash | `#8A7D63` @ 25% | shadows, translucent faces |

- Ink carries 3D shape; colour carries only w. Line weight thins with 3D distance (no depth buffer for lines).
  Lines have a slight hand-pulled quality (round caps, tiny width variation), never neon. Solids (slices) are
  shaded with **screen-space hatching**, not smooth gradients.
- The last plate is the one **night plate**: the palette inverts (ground `#14161C`, lines cream, ana/kata kept),
  and only there lines glow softly.
- Type: **Newsreader** (titles, narration; italic for marginalia) and **IBM Plex Mono** (labels, hints).
  Bundled locally via `@fontsource`; no network at runtime. Narration ≥ 30 px at 1920×1200.
- Motion: slow, eased, nothing snaps without an ease (≥ 250 ms). No timers, no score, no fail state.
- Sound: procedural Web Audio only. Just-intoned D drone (1/1, 9/8, 5/4, 3/2, 5/3), four voices for four
  axes; turning detunes a voice by up to 6 cents (alignment = beating goes still); ana/kata opens/closes a
  filter. Drone attacks ≥ 1.5 s, sustained sound under ~3 kHz, at most one beat chime per 4 s; short quiet tick/thud/print sounds and gentle rumble mark touches. Every cue has a visual twin.

## Controls (same meaning in every plate)
| Input | Meaning | Keyboard |
|---|---|---|
| Left stick | look: orbit the ordinary 3D view | W A S D |
| RT / LT | **ana / kata**: the one new direction (move or turn along w) | E / Q |
| Right stick | turn through the fourth dimension (x↔w, y↔w); introduced in plate II | arrows |
| D-pad | discrete steps where a plate needs them (rolling, moving) | I J K L |
| A | continue / act | Space, Enter |
| B | back | Backspace |
| Y | reset the object to rest | R |
| LB / RB | previous / next thing (shape) | [ ] |
| Start | contents | Esc, Tab |

Hints at the bottom show only the controls live in the current beat (one new control at a time).

## Structure
Title → contents (seven plates, visited ones inked) → plate → … → colophon (sources).
Each plate is a list of **beats**. A beat = one or two short sentences of narration + the controls it
needs + a condition the player fulfils by playing (never by reading). When the condition holds, a soft
chime, and the next beat's text fades in. After the last beat the plate stays playable; A turns the page.
Progress saves silently (localStorage).

| # | Plate | Idea | The miracle |
|---|---|---|---|
| I | The Flat Country | slices: a solid passing through a plane; then a 4D solid passing through our space | a sphere arrives from nowhere |
| II | The Shadow | projection and turning: cube-in-cube; the turn that swaps inside and outside | the inner cube comes out |
| III | Hinton's Cubes | the eight cells, each a colour; bring each into our space | holding a cube you could not see |
| IV | The Unfolding | roll the tesseract across space; each cell it rests on prints: a net | the cross |
| V | The Sealed Box | move a bead kata, past the wall, and ana again | out of a closed box |
| VI | The Glove | a half-turn through w mirrors a solid | left becomes right |
| VII | The Six | night plate: the six regular polychora, double rotation, free play | the 120-cell |

## Code layout and contracts
```
src/main.ts                boot, loop, router, save
src/engine/math4.ts        vectors, 4D rotations, projection          (pure)
src/engine/polytopes.ts    the six regular polychora, 3D solids       (pure)
src/engine/slice.ts        hyperplane/plane sections                  (pure)
src/engine/net.ts          unfolding and rolling                      (pure)
src/engine/render.ts       WebGL2 renderer (paper, ink lines, hatched solids, washes, night)
src/engine/input.ts        gamepad + keyboard → one state
src/engine/audio.ts        procedural sound
src/engine/ui.ts           DOM overlay: titles, narration, marginalia, hints, labels
src/engine/plate.ts        Plate/Beat types and the beat runner
src/plates/p1-flat.ts … p7-six.ts
test/*.test.ts             vitest for the pure modules
```

### Pure maths (`math4`, `polytopes`, `slice`, `net`)
```ts
export type V3 = [number, number, number];
export type V4 = [number, number, number, number];
export type M4 = Float64Array;            // 16 numbers, row-major, an orthogonal 4×4 acting on V4
export const X = 0, Y = 1, Z = 2, W = 3;
identity(): M4
rotPlane(i: number, j: number, theta: number): M4   // turns axis i toward axis j by theta
mul(a: M4, b: M4): M4                               // b first, then a
apply(m: M4, v: V4): V4
transpose(m: M4): M4
orthonormalize(m: M4): M4                           // Gram–Schmidt, call now and then against drift
rotToward(m: M4, target: M4, t: number): M4         // eased interpolation between two rotations (0..1)
project(v: V4, mode: 'persp' | 'ortho' | 'stereo', d?: number): V3   // persp: xyz·d/(d−w), default d = 3

export interface Polytope {
  name: string;
  verts: V4[];                 // circumradius 1 (tesseract = (±½)⁴, edge 1)
  edges: [number, number][];
  faces: number[][];           // each an ordered loop of vertex indices
  cells: number[][];           // each a list of face indices
  cellVerts: number[][];       // each a list of vertex indices
}
tesseract(), cell5(), cell16(), cell24(), cell120(), cell600(): Polytope   // cache the big ones
export interface Solid { name: string; verts: V3[]; edges: [number, number][]; faces: number[][] }
cube(), tetrahedron(), octahedron(), icosahedron(), dodecahedron(): Solid   // circumradius 1
embed(s: Solid, w?: number): Polytope-like { verts: V4[], edges, faces }    // a 3D solid lying in the w = const space

// Section of a rotated polytope with the hyperplane w = w0, as a renderable 3D mesh.
sliceW(p: Polytope, rot: M4, w0: number): {
  positions: Float32Array;     // triangles, xyz
  normals: Float32Array;       // flat, outward
  edges: Float32Array;         // outline segments, xyz pairs
  cell: Uint16Array;           // per triangle: index of the cell it was cut from
}
// Section of a rotated 3D solid with the plane y = h (the "paper"): closed polygon(s) in x,z.
slicePlane(s: Solid, rot3: M4 /* acts on x,y,z; w untouched */, h: number): { loops: [number, number][][] }

// net.ts
// Tesseract net (the "cross") folding: t = 0 flat in w = 0, t = 1 closed. Per cell: its 8 vertices in 4D.
foldTesseract(t: number): { cells: V4[][]; hinges: ... }
foldCube(t: number): { faces: V3[][] }               // same one dimension down, flat in y = 0
// Rolling: a tesseract resting on the hyperplane w = 0 with one cell in it; roll over one of that cell's 6 faces.
// State = which cell is down, its orientation, and its integer position; roll(dir) returns the next state and the
// rotation to animate (plane, pivot). Same for a cube rolling on a plane (dir ∈ 4).
```

### Renderer (`render.ts`), immediate mode, called every frame
```ts
r.begin(dt)                                   // clear to paper (or night), advance grain
r.camera({ yaw, pitch, dist, target?, fov?, viewport? })   // viewport in 0..1 screen fractions, for split layouts
r.line(a: V3, b: V3, s: LineStyle)            // LineStyle = { color: RGBA, width: px, dash?: px, glow?: 0..1 }
r.lines(xyzPairs: Float32Array | number[], s: LineStyle, perVertexColor?: Float32Array)
r.mesh(positions, normals, { color: RGBA, hatch?: boolean, wash?: boolean })   // hatched solid or flat translucent wash
r.dot(p: V3, radiusPx: number, color: RGBA)
r.ground(y: number, size: number)             // the "paper within the paper": a faint ruled plane
r.end()
r.toScreen(p: V3): [number, number] | null    // CSS px, to place DOM labels next to things
r.night(t: number)                            // 0 = paper, 1 = night plate
palette: { paper, ink, inkSoft, ana, kata, gold, wash } as RGBA; wColor(w: number): RGBA  // ink → ana/kata by w
```
Helpers on top (in `render.ts` or `draw4.ts`): `drawPolytope(r, p, rot, opts)` projects and draws edges with
`wColor`, kata dashed, weight by depth; `drawGizmo(r, rot)` the small axis gizmo with a coloured W arm.

### Input (`input.ts`)
`input.lx, ly, rx, ry` (−1..1, deadzone applied), `input.lt, rt` (0..1), `input.down(name)`, `input.pressed(name)`
(true for one frame), names `a b x y lb rb start select up down left right l3 r3`. `input.device`: `'pad' | 'keys'`
(for hint glyphs). `input.inject(partial)` for automated drives.

### UI (`ui.ts`)
`ui.title(numeral, title, epigraph?)`, `ui.say(text)` (narration, bottom centre, crossfades),
`ui.margin(text, by?)` (small italic historical note in the right margin), `ui.hints([{ key, label }])`,
`ui.label(id, text, xy | null)` (a label that follows a thing), `ui.clear()`.

### Plates (`plate.ts`)
```ts
export interface Ctx { r: Renderer; input: Input; audio: Audio; ui: UI; time: number; dt: number }
export interface Beat<S> {
  id: string;
  say: string;                                  // ≤ 2 short sentences
  margin?: { text: string; by?: string };       // optional history in the margin
  hints: { key: string; label: string }[];      // controls live in this beat
  enter?(s: S, c: Ctx): void;                   // must set every piece of state this beat needs (beats can be jumped to)
  done(s: S, c: Ctx): boolean;                  // fulfilled by playing
  minTime?: number;                             // seconds before done() is honoured (default 2.5)
}
export interface Plate<S> {
  id: string; numeral: string; title: string; epigraph?: { text: string; by: string };
  night?: boolean;
  init(c: Ctx): S;
  beats: Beat<S>[];
  update(s: S, c: Ctx): void;
  draw(s: S, c: Ctx): void;
}
```
The runner owns beat progression, the title card, the "turn the page" prompt and saving.

### Testing and drives
- URL: `?plate=3&beat=2` jumps there; `?mute=1`; `?still=1` freezes idle motion for stable screenshots.
- `window.__ak`: `{ state(): {plate, beat, beatCount, done, …plate debug}, goto(plate, beat), inject(input), step(seconds) }`.
- `node tools/shoot.cjs "plate=3&beat=2" out.png` takes a 1920×1200 screenshot and fails on console errors.
