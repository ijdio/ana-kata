# R2: pedagogy critique of the teaching sequence (draft 1 of `docs/script.md`)

Scope: the seven plates as written in `docs/design.md` and `docs/script.md`, checked against `research/r1-games-art.md` and `research/r1-visualization.md` section 6.

## 0. How strong is the evidence

Be careful with the word "evidence" below. I searched for systematic studies of 4D misconceptions and **found none**. What exists falls into five groups.

- **Small VR and navigation studies.** Three to twelve participants each, with caveats (Frontiers 2019 mini-review, Ambinder et al. 2009, Aflalo & Graziano 2008, Miwa et al. 2018). These are summarised in r1-visualization section 6. Takeaway: hours of interactive exploration with redundant cues help some people. Brief passive exposure does not clearly help. A minority never improve.
- **Teaching writings and practitioner accounts.** Banchoff's "retreat to 2D/3D and keep the analogy intact" strategy and his history-of-analogy framing, plus student reaction papers from his Brown course. Marc ten Bosch's notes on how Miegakure players learn.
- **Interaction-design writing.** Nicky Case (design patterns for explorables) and Bret Victor (Explorable Explanations).
- **Maths facts about rotations.** For example, that a 4D rotation has no axis.
- **Plain inference.** Where a point below is my inference from the script and the maths, with no source, it is marked **[inference]**. Items from my memory that I did not re-check this session are marked **[memory]**. Treat both as hypotheses to playtest, not findings.

Sources actually opened or returned by search this session:

- ten Bosch, "A Toy Ball – Will Miegakure make me understand the fourth dimension?" https://marctenbosch.com/news/?p=549. Players split into intuitive (try, fail, adjust, pattern-match without knowing why) and reasoned (stop, form a theory, test it). One player finished nearly the whole game on intuition but could not initially explain the *rotate* button. Understanding can arrive after play ("epiphany"). Levels revisitable so players can test theories.
- Banchoff, *Beyond the Third Dimension*, https://www.math.brown.edu/tbanchof/Beyond3d/index.html: analogy as the dominant idea; "retreat" to the lower dimension to keep the analogy intact (lecture transcript, attribution loose). Student reaction paper: https://www.math.brown.edu/tbanchof/STG/ma8/papers/amiller/w3.html ("what direction is perpendicular to every edge of a cube?" and "can a 4D object be accurately visualised at all?"). Banchoff's own account of years of frustration: Education Week essay, https://www.edweek.org/education/opinion-the-fourth-dimension/2019/06. A 1990s review judged that computer-generated 4D movies did not give readers insight (search summary only; I did not read the review).
- Time versus space: Fechner (first to develop the dimensional analogy, per search summary) suggested time as a flat being's third dimension; a Brown page on Flatland has a character calling a cube "a square for a while" (https://www.math.brown.edu/tbanchof/abbott/Flatland/ISR/ISR201.html, per search summary). Physicists use time as a fourth coordinate, which feeds the confusion.
- Ambinder et al. 2009, https://link.springer.com/article/10.3758%2FPBR.16.5.818 (judgments of 4D lengths and angles from VR slices, no feedback, "visual imagery, primitive and short lived").
- Rotation planes: Wikipedia "Plane of rotation" (a general 4D rotation has one fixed point, the origin, so no axis; planes work). The av8n note that rotation vectors and the right-hand rule are a perennial confusion (https://www.av8n.com/physics/rotviz.htm). A Hacker News comment (informal) that 2D projections of 3D cross-sections add to the confusion.
- Nicky Case, "Explorable Explanations: 4 more design patterns", https://blog.ncase.me/explorable-explanations-4-more-design-patterns/ (shallow end first, then deeper; end with a sandbox). Victor, https://worrydream.com/ExplorableExplanations/.
- Chertoff et al., UCF poster, radial versus linear menus with a 3D pointing device (faster, fewer errors, preferred; muscle memory because the same motion picks the same item): https://www.eecs.ucf.edu/~jjl/pubs/chertoff.pdf. Not a gamepad study. A Last Epoch forum thread reports stick radial menus jumping to neighbouring sectors, with fixes of dead zones and per-sector snapping. Anecdotal.
- Not opened or verified: Hinton's own teaching accounts, Noll 1967, Schläfli publication history, any Möbius translation. The script already tags these `[verify]`.

## 1. Misconceptions per idea, and the smallest guard

Format: misconception, why it is likely, source or status, smallest change.

### 1a. Slices

1. **"The solid is being created, grown, then destroyed."** The Flatlander sees a point swell and vanish, so the thing seems to *change*. Abbott's own Square reads it as a changing circle. **[inference, plus Flatland itself]**
   Guard: in the inset, draw the *ghost of the whole solid* faintly (the player is the visitor) and, in the 4D scene, show a thin gold tick on a side scale for how far through the solid the slice sits. The slice is a position, not a state.
2. **"Time is the fourth dimension."** Moving the hypersphere ana/kata is animated, so a section that changes over player time reads as "a movie", not as "a place". This is the best-documented trap in the history (Fechner, "a square for a while"; physics usage). Source: Brown pages above, via search summary.
   Guard: let the player *stop and hold* mid-slice (they do, since the triggers are velocity, see section 4). Add a **trail**: the last few sections stay as faint stacked contours, ordered by ana/kata colour (vermilion above, blue below). The shape the stack makes (a lens, a stack of discs) is the w extent laid out in space. Say once: "Stop it. This is where it stands, not when."
3. **"A slice is the shape."** The plate already guards this with the hexagon and octahedron labels and the close line. Good. Keep them.
4. **"The slice moves because the object spins."** If the same widget moves the object (RT/LT) and, elsewhere, tips it (A), the player cannot tell *which* thing changed the section. Guard: tipping (A) must be an animated rotation with the previous section fading, not a snap.

### 1b. Perspective projection, "cube in a cube"

1. **"The inner cube is a smaller cube inside a bigger one, nested like boxes."** This is the standard first reading of a Schlegel-style picture. The script addresses it in II.2 and II.4 ("not smaller, farther"), which is right, but only by assertion.
   Guard: the *interaction* must prove it. In II.4 let the inner cube grow to outer size as it comes toward the lamp (ana) with no turn at all, using the triggers as pure translation of the whole tesseract ana/kata: it grows and shrinks like any object moved toward the lamp. The player then owns "bigger = nearer the lamp". Turn comes after.
2. **"Perspective is the thing; the cube really is two sizes."** The shadow adds a second projection: 4D to 3D (lamp) and 3D to screen. In the 2D warm-up the player sees *one*: 3D to the page, viewed from outside. **[inference]**
   Guard: in II.3 keep the room's wireframe cube (the 3D shadow) lit and draw the *lamp's rays* as a few faint dashed lines to the near-cell corners.
3. **"Half turn looks like nothing happened."** A tesseract is symmetric, so after a 180 degree turn in x-w the picture matches the start, only the near/far roles swapped. Without a marker the player sees no change and the "miracle" fails. **[inference from the geometry]**
   Guard: tint or gold-outline one cell (the original outer cube) so the player *follows* it inward. Colour already carries w, so vermilion edges swap with blue edges at the half turn. Make that swap the cue and keep a small gizmo (already in design) with a labelled W arm.
4. **"It's turning inside out like a sock; things are bending."** The narration says "nothing bends", correct. But the picture does stretch in perspective. ten Bosch's report that even a player who finished the game could not explain the rotate button (https://marctenbosch.com/news/?p=549) tells us rotation is the hard part, and reasoning came after play.
   Guard: an on/off *ortho* toggle (Y or X: "no lamp") that shows the same turn without perspective, as a rotation of a flattened shape with shearing, then back. Cheap, since `project` already has `'ortho'`.

### 1c. Rotation about a plane

1. **"Which axis?"** A 4D rotation turns *about a plane*, not an axis; a general rotation has one fixed point only (Wikipedia, Plane of rotation; av8n note). Any narration saying "turn it about the w axis" or "about the x axis" teaches something false. The script says "turn it through the fourth direction" and "x to w", which is accurate. **Keep that, never say axis in 4D.**
   Guard: during a w-turn, draw the **fixed plane** as a faint wash disc (for x-w the fixed plane is y-z). In the 2D to 3D warm-up draw the fixed **axis** as a thin gold line. The pair "a line stays still / a plane stays still" is the one-to-one mapping and nobody has to read it.
2. **"A trigger turns it" vs "a trigger moves it."** See section 4. The design table says RT/LT are "ana/kata: move *or turn* along w". Turning along a direction is not a thing; the turn is between two directions. **Fix the sentence in the design table.**
3. **Order matters.** Two sequential 4D turns do not commute (3D too, but players feel it more in 4D). With only x-w and y-w on the stick, plus camera orbit, reaching a z-w turn requires combining them. **[inference]** Y reset is the safety; also let LB/RB or a shoulder pair offer z-w while held, or make the right stick screen-relative, see section 4.

### 1d. Cells as boundary

1. **"A tesseract is eight cubes stacked, 2x2x2."** Probably the strongest confusion in this plate: cells as pieces of a solid rather than faces of a boundary. The cube's 6 squares are the boundary; a square is 4 segments. **[inference]** Banchoff-style retreat: the plate should *do the cube first*.
   Guard: III.1 should read "A cube is skinned in six squares. A tesseract is skinned in eight cubes." and the swatches should draw each cell as an **empty box** (wire plus faint wash), never a filled block. In III/IV, a cell that is "down" is *hatched solid* in the room; make clear it's the inside of that cube, and the other cells attach by faces. Do not call cells "inside".
2. **"The cube in the middle of the shadow is the middle of the tesseract."** The inner cube is a cell like the other seven. Fine once 1b is handled.
3. **Plate title mismatch.** Hinton's cubes were mostly sets of small cubes (a 3x3x3x3 block of 81 cubes, each named and coloured), not the eight cells. The plate teaches the eight cells with a Hinton-style naming. **[memory; the script flags verify]** Retitle ("The Eight") or state the link in the margin so it does not claim his method.

### 1e. Nets and rolling

1. **"Unfolding is peeling or cutting."** A net is a set of cells joined by faces that can swing open at hinges. Guard: IV.5 should show the **hinge** (a gold line on each shared square) and the fold angle, and say "hinged".
2. **"Rolling makes the print of where I am."** In the die warm-up the roll prints the bottom face on the page. In 4D the rolling cube pivots about a **face** (a plane), not an edge, and the cell down goes from one cube to its neighbour. The mapping is good: edge in 2D to 3D becomes face in 3D to 4D. The risk is **perceptual**: the player sees a cube tilt and shrink while a new one grows, which looks like a slice again, not a roll.
   Guard: during the roll, draw the *pivot face* in gold and the arc swept by the opposite vertex, the same as in the die roll.
3. **"Any arrangement of 8 cubes is a net."** Only 261 of the polycube arrangements fold up. Validate against the 261 (and 11) in `net.ts`, and make "refused" explain itself (see section 3).
4. **"Folding makes the cubes squash."** In projection, a rigid fold of hinged cubes is stretched by perspective. Same as 1b.4: offer the ortho toggle.
5. The closing line "every face of your net meets another" is ambiguous. In 3D, the loose *squares* meet; "face" here is not the cell. Rewrite: "Folded, every free square meets its partner."

### 1f. Moving "around" a wall through w

1. **"It phases through the wall / teleports."** The warm-up (lift the bead over the line) fits this: the bead appears elsewhere with no travel. Guard: the **ghost** is right. Keep the ghost as a visible thing at w, moving with the stick, so the whole path is shown; only the *room* loses sight of it. Never let the bead vanish and reappear without the ghost.
2. **"The wall must be somewhere there, thin."** The box is a hollow shell at w = 0 and has no thickness in w; ana of it, nothing stands. The plate should show the box as a **slab with finite w** (a thin transparent ghost box at w = 0), so "past the wall" is "off the slab".
3. **"Why is there an open side?"** The line "There is no wall ana. There never was." sounds as if there's a hole in the box. Rewrite, see section 6.
4. **Input gap.** The glass-box bead needs x, y, z and w. The sticks and triggers give left stick (2), right stick (2, but used for look here), triggers (1). Gravity could take y: the bead sits on the box floor and rolls on the floor under the left stick, and triggers move it in w. Then 2D lifts-off-the-page in the warm-up (lift = up) and the box (ana) have different meanings for the same trigger, so draw the lift as **vertical** in 2D (it's up) and let the 3D beat's colour code do the rest, as the design already does.

### 1g. Chirality reversal

1. **"A reflection happened" vs "it only turned."** The script says it right. The danger is that the shadow thinning to edge-on then opening looks exactly like a mirror, and the player concludes the hand was mirrored (a different object). Guard: **w-depth tags** on the fingertips (vermilion/blue by w) so the player sees fingers pass ana and kata, i.e. it *travels*. The 2D warm-up should show the same in 3D: the lifted edge shown with the page's side colouring: the sheet has two inked faces.
2. **"Flipping needs the shape to be squashed"** (the thin edge-on moment looks like zero thickness). Say nothing about thickness; keep the pause at the edge-on position visible for a beat (ease, not a snap).
3. **"The hand in the room is left, so it's left everywhere."** True in 3D. The warm-up must have the player do the *same* flip in 3D first (VI.2), then the 4D version. Good order. But VI.2 uses the right stick and VI.4 the triggers: fix (section 4).
4. Möbius (1827) margin line: keep but see section 6 for claims.

### 1h. Regular polychora

1. **"More cells means closer to a sphere, like the polygons."** True in the limit, but newcomers also take the 120-cell to be "much bigger" or "120 cubes". Give each solid its cell *type* and count together (as the plan says) and let one cell be **picked out** (gold, hatched) so "120 dodecahedra" is seen once.
2. **"Why only six?"** The line "There are six" is fine. Add the 3D parallel: "In this room there are five." The cube-in-room count (five Platonic solids) is the analogy, never stated. One word in the caption, not a beat. **[inference]**
3. **"The projection shows all the cells."** In the 600-cell and 120-cell projections, most cells overlap into a tangle; a player may believe the count is wrong. Guard: highlight a single cell and let LB/RB step to the next cell within a polytope in the slice beat, not just shape to shape.
4. **"Double rotation is two rotations one after the other."** Correct fact: two orthogonal planes turning at once, with no fixed axis, only a fixed point. "As nothing in this room can" is accurate **[checked against Wikipedia, Plane of rotation]**. The risk is the control (see section 4).

## 2. Does each 2D to 3D warm-up map one-to-one onto the 3D to 4D beat?

| Plate | Warm-up | 4D beat | Maps | Where it leaks |
|---|---|---|---|---|
| I | Ball and cube through a page, section on the page, you above | Hypersphere and tesseract through the room, you in the room | Section sequence: point, disc, point to point, ball, point; flat face to square, cube; corner to triangle, hexagon, triangle to tetrahedron, truncated tetrahedron, octahedron, back. All correct. | (a) **Perspective shift.** In the warm-up you stand *outside* the page and see both the solid and its section; in the 4D beat you are *inside* the room: no outside to look from. (b) In the warm-up the escape direction is up, drawn as up. W has no screen direction. (c) The warm-up cube passes through *in time* under your control; this feeds the time confusion (1a.2). |
| II | Lamp over a wire cube, square in square on the page | Lamp ana, tesseract shadow in the room: cube in cube | Near is large, far is small; turning swaps them; vertices ordered by distance from the lamp. Correct. | (a) Double projection (1b.2). (b) 2D turn is a 3D rotation about an *axis*; the 4D turn is about a *plane*; the control table treats both as "turn". (c) In the 2D case you may have turned the cube about an arbitrary axis and nothing swapped; the 4D swap needs the *x-w* plane, so the first turn shown must be that one. |
| III | Die resting on a table | Tesseract resting in the room on one cell | One face down in the table plane, five up, one opposite; one cell in the room, six adjacent, one opposite. | A die rests by gravity; the tesseract "rests" by convention (the room is the hyperplane). Say "lies in the room", not "rests". Also cells share faces; the die's faces share edges. The analogy is exact once cells are drawn as boundary (1d). |
| IV | Roll a die, each face prints | Roll the tesseract over a face; each cell prints | Edge pivot to face pivot; 11 to 261 nets; folding closes squares into cubes vs cubes into a tesseract. Correct. | (a) A die rolls in 4 directions, the tesseract in 6; the control for six is awkward (section 4). (b) The die print is on a *flat page you look down on*; the tesseract print is a 3D polycube you look into from outside, so the cells overlap in view. Add a see-through "exploded" camera or slight transparency. (c) Roll path to net validity (1e.3). |
| V | Bead in a square, lift it over the line | Bead in a closed box, move it ana and out | Escape direction is the one the boundary does not have. | (a) Gravity: the warm-up lifts "up" while the 3D box also has an up. (b) The box wall's thickness in w (1f.2). (c) The 2D bead is visible *during* the lift as a 3D thing; in 4D it leaves the room's view, so only the ghost can show it, and the ghost is a different kind of rendering from the page's flat view. |
| VI | Flat shape on the page, flip it over in 3D | Left hand, half turn in x-w | A 2D shape flips by a 3D turn (about a line); a 3D shape by a 4D turn (about a plane). | (a) Warm-up flips with the right stick, the 4D beat with triggers. (b) Edge-on in the warm-up means zero thickness in z; in the 4D beat the hand is edge-on in x. Good, but the cue for it, thinning along x, may look like a scale change under perspective. Use ortho for this plate. |
| VII | None (free) | Polychora; double rotation; slice | A polygon has regular families in 2D (infinite), 3D (five), 4D (six); never stated | The plate has no warm-up and its double-rotation beat has no 3D parallel. Add the one-liner "In this room nothing turns two ways at once" and *show* the 3D case: a cube turning about one axis, then about two at once collapses to one axis, nothing new. |

## 3. "Done" conditions

Observations first. The runner honours `done()` after `minTime` (default 2.5 s), no timers, no fail state. Two failure modes follow from that: a condition that a *stick brush* satisfies, and a condition that needs knowledge the player lacks and gives no way out.

Likely fulfilled by accident, or hollow:

- **I.1, II.1, II.3, III.1, VI.3 ("orbited").** Brushing the stick passes it. Require at least 90 degrees of cumulative yaw plus a visible pitch change, or better, give the orbit a **purpose**: I.1 "find a view where the page is a line" (done when the camera is within a few degrees of edge-on, a 1D page); II.1 "find the view where the shadow is a single square" (done at the face-on view); VI.3 "find the view from which the thumb is on the other side" (done at 180 degrees of yaw). Each teaches the idea the warm-up needs (a lower-dimensional viewpoint hides a dimension).
- **I.2 ("ball touches the page")**, **I.3 ("passed through")**. Fine; physical, not accidental. Add a *hold* affordance (see I.6).
- **II.5 ("a full half turn")**. Reached by holding one input; teaches nothing the player did not already do in II.4. Fold II.4 and II.5 into one beat, with done = "half turn reached, then returned past a quarter turn once" (to show it is reversible). Reversibility matters: it is what proves "nothing bends".
- **II.6 ("both stick axes used, then rested")**: accidental by design (any stick wobble then Y). Drop as a beat; hints appear and Y is present anyway.
- **V.5, VII.5**: "free play" has no condition; fine, but give V.5 a second *optional* goal (put the bead in a box, then in the next, etc.) or none at all; do not say "done".

Unclear to the player:

- **III.3 "all eight cells have been in the room".** The player does not know a count; swatches fill in, but it is a collection quest with no hint. The swatch strip must be on screen from III.2.
- **III.4 "three named cells fetched in turn (the swatch asked for glows gold)".** Asking by *name* requires memorising names, which reads like a quiz; the gold swatch carries it. Drop the *names* from the narration (keep the colour swatch glowing). One or two cells are enough.
- **IV.2 "all six faces printed"** and **IV.4 "all eight cells printed".** The printed-face rule is not visible until you hit it (a roll that would re-land a face elsewhere is "gently refused").
- **V.2 "the bead rests on the page outside the square".** Clear. V.4 same. Good.
- **VII.3 "double rotation held for a few seconds".** The player does not know which plane the sticks drive (left stick is the camera). See section 4.
- **VII.4 "slice has travelled through the 120-cell".** Clear, but a player who leaves the slice parked never gets there; see nudge.

Stall risks (a player who does not understand):

- **IV.1-2** dead end: after a few rolls on the die with refusals, all four directions may be refused. Give **B = undo one roll** and, after 20 s with no change in the printed set, **pulse the one roll that would print a new face** with a faint gold arrow. The die has at most two such moves.
- **IV.3-4** with six directions and eight cells, same dead ends. Nudge after 25 s: auto-highlight the face whose roll would print a new cell. If still nothing after 60 s, **offer** (A) to play the next roll for the player.
- **V.4** a player who never touches the triggers: nudge after 20 s: the ghost of the bead *breathes* slightly toward ana (it leans vermilion) while the hint "RT" lights. Do not narrate "press RT".
- **I.6** same: after 20 s a slow vermilion shimmer from the direction where the hypersphere hangs.
- **II.4** nudge after 25 s: the inner cube pulses once.
- **VI.4** nudge after 20 s: the gold right-hand outline pulses once.
- General: any beat whose done() has not fired after **45 s** gets a single soft line below the narration with the one control still unused, and after **90 s** a second option "A: go on" (skip). The design says "no timers"; that rule is for the *player*, not for the engine. A nudge is not a score or fail state. **[inference]**

Principle: **make done() observable, forgiving, and symmetric.** Each beat says what it wants with a *visible goal state* (a gold target, a glow, a gap) rather than a text instruction.

## 4. Control scheme

| Risk | Detail | Fix |
|---|---|---|
| **Triggers mean two different things** | RT/LT are ana/kata *translation* in I, V; *turn* in II.2, II.4, VI.1, VI.4; and the design table says "move or turn along w". | One rule per input. Triggers = move the object along w (velocity). Turning = right stick only. II.2 and VI.1 (2D warm-ups for turning) use the right stick's x axis, and II.4 uses the right stick x-w. Then I.6, II.4-5, V.4, VI.4 differ only in *object* and *scene*, not input. |
| **Right stick for w-turns vs camera convention** | Nearly every 3D gamepad game puts the camera on the right stick. Here the left stick is camera and the right stick turns. Muscle memory will fight this in the first minute. **[inference]** | Offer a swap in the Start menu (default as designed, since the left thumb is also a mover in V). In V.1-V.3 left stick moves the bead, which breaks "same meaning in every plate". Show the swap clearly or keep V's bead on the right stick and camera on the left. |
| **Which planes the stick reaches** | Only x-w and y-w. z-w needs composition, and rotations do not commute. | Make the right stick **screen-relative** (stick right turns the screen-horizontal axis toward w; stick up the vertical one), as a trackball does. Then any view reaches any w-turn because the camera orbit chooses the frame, and the player never needs the words x or z. Keep the gizmo showing the fixed plane (1c.1). |
| **Trigger = position or velocity?** | A trigger that springs back reads as "peek, then return", which is the wrong lesson for "set it down on the other side". | Velocity control, with a gentle deadzone and ease; position holds on release. Both triggers pressed = stop. Show the w value as a thin slider with vermilion/blue ends so "where am I in w" is always visible. |
| **Six roll directions** | D-pad (4) plus LB/RB (2): which four are the D-pad, relative to *what*? After orbiting the camera, "left" is no longer -x. A mixed mapping (horizontal on pad, vertical on bumpers) is easy to remember but fails once the camera has been orbited. **[inference]** | Prefer **face-select, then commit**. Left stick (or D-pad, snapped) moves a gold highlight over the six faces of the resting cube; the face nearest the stick's direction in screen space is highlighted; A rolls. Camera-relative snapping, with a deadzone and hysteresis so a stick wobble does not jump sectors (the Last Epoch forum thread reports exactly that jumping with radial selection). Radial selection with the same motion for the same item was preferred and faster than linear menus in a 3D-device poster study (Chertoff et al.), so a radial/directional pick is reasonable; no six-direction gamepad evidence exists, so playtest. Provide LB/RB as *cycle through the six* as a fallback. |
| **Proven alternatives** | Camera-snap rotation by trigger (Fez: LT/RT rotate the world 90 degrees) **[memory]**; preview then confirm; a ghost of the target position before the roll commits (the next roll's destination cube drawn as a faint wash). | Use ghost preview: the target cube appears faint on press and the roll commits on release or A. This doubles as the teaching: the player *sees* the face they will turn over. |
| **Double rotation** | Left stick is the camera, so "both sticks at once" gives one object turn plus a camera move, not two rotations. | A "let it turn" mode: while a bumper is held, each stick axis sets an *angular rate* in one plane (x-y and z-w, say), with two small dials showing the rates. Release holds the spin. Done = both rates non-zero for 5 s. |
| **Fatigue and thumbs** | Holding a trigger for I.3-I.6 for many seconds. | Velocity control means a tap and hold are the same; auto-ease to a stop on release. |
| **Colour-blind** | Vermilion/blue are the Okabe-Ito pair and ana is solid, kata dashed. | Already redundant. Keep the dashes at the edge-on moments; make the W slider labelled "ana"/"kata". |

## 5. Pacing and length

Estimate for a first-time player, text read at about 200 words per minute, including play and some fumbling. Minutes:

| Plate | Estimate | Note |
|---|---|---|
| Title + contents | 0.5 | |
| I | 5.0 | 8 beats; I.6 to I.8 are the real teaching. |
| II | 5.0 | Seven beats. 3 are redundant. |
| III | 3.5 | The weakest in "miracle". |
| IV | 5.0 | Dead-end risk (section 3). |
| V | 3.0 | |
| VI | 3.0 | |
| VII | 4.5 | Free play can stretch. |
| **Total** | **~29.5** | Over budget for a slow player. A careless player finishes in 15. |

What to cut or merge if long:

1. **Merge III into IV.** Rolling *is* how a cell comes into the room, and the printed colours can carry Hinton's names. This removes "turn another cube into the room", "find all eight" and the three-name fetch. Saves about 3 minutes and the 6-direction control gets one introduction, not two.
2. **I.3 and I.4** (ball, then cube) merge into one beat with the ball first and the cube offered with LB/RB. Keep the ball: point, disc, point is the key picture. Keep the **corner** beat (I.5) and the 4D corner beat (I.8): they are the best-aimed leak catchers (hexagon, octahedron).
3. **II.4 and II.5** merge; **II.6** and **II.7** drop into free play at the end of the plate.
4. **VII.5** is a pure-text beat; keep it as the closing line, not a beat.

Where pure play without text helps (two or three moments, no narration, hints dimmed, the drone only):

- After II (merged) 4-5: 60 s of turning the tesseract in x-w and y-w with the fixed-plane wash on. The "miracle" needs idle time to land. (ten Bosch: understanding often arrives after play.)
- After V.4: 60 s with the bead and the box, no prompts. Case's "end with a sandbox" pattern and "go too far, fail, step back" both argue for a playground after the point is made.
- VII throughout: after the first two beats leave the room to the player; narration only on request.

The plates are pitched at the right depth for "shallow end first, then deeper" (Case). The rhythm should be: one beat of warm-up, one beat of 4D, one beat of *no text*.

## 6. Narration: flags and tighter alternatives

Voice: plain, quiet, second person, present tense.

| Beat | Line | Problem | Alternative |
|---|---|---|---|
| I.3 | "To the page, a point has arrived from nowhere. Keep going." | "From nowhere" sets up "created". | "To the page, a point appears where there was nothing. Keep going." |
| I.6 | "...something hangs beside it, in a direction you cannot point to." | OK, though "beside" suggests a sideways direction. | "...something hangs there, in a direction you cannot point to." |
| I.6 margin | "Hinton called the two ways along it *ana* and *kata*" | `[verify]`. Unsure of date and wording (Hinton's *The Fourth Dimension*, 1904 **[memory]**). | Keep once verified, else drop the date. |
| I.8 label | "No part of a tesseract is an octahedron." | A section is not a *part*. Slight overclaim. | "No cell of a tesseract is an octahedron." |
| I close | "A slice is true. It is never the whole thing." | Telling; nice though. | Keep; consider ending on the picture and leaving the line as marginalia. |
| II.2 | "The small square is not smaller. It is farther from the lamp." | Reads as paradox; it also *asserts*. | "The small square is not a smaller square. It is a farther one. Turn the cube and watch them trade." |
| II.4 | "The inner cube is not smaller. It is farther kata. Vermilion is nearer the lamp, ana; blue is farther, kata." | Packs three ideas and a code. | Split: "The inner cube is farther, not smaller." (hint line on the W slider names ana/kata). |
| II.5 | "Nothing bends. It is only turning." | Tells; the player may see stretching. | "It looks like it bends. It does not: only the picture does." (and the ortho toggle proves it) |
| II.7 | "The shadow keeps every edge and lies about size. The slice is honest and forgets almost everything." | Lovely but an overclaim: a slice also lies about distances. | "The shadow keeps every edge and misleads about size. The slice is exact and keeps almost nothing." |
| III.1 | "...Seven are not." | Reads as "seven are inside". | "...The other seven are around it, out of the room." |
| III.3 | "It was there all along, edge-on to everything you know." | Close; it is plain only if the cell was visible as edge-on. | Keep once the cell is shown as a thin sliver at the start of the turn. |
| IV.2 | "There are eleven ways to do it." | Tells the number; the player cannot check. | Drop to margin, or: "There are eleven ways. Find another." |
| IV.4 | "two hundred and sixty-one ways" | Same; and 261 is for the tesseract net (Turney 1984 **[memory]**). | Margin only. |
| IV close | "every face of your net meets another" | Ambiguous (1e.5). | "Folded, every free square meets its partner. In this room they cannot reach. Ana, they can." |
| V.4 | "There is no wall ana. There never was." | Sounds like a hole. Also "never" overclaims. | "The box is only as wide as the room. Ana of it, nothing stands." |
| V.5 | "From ana the inside of the box lies open, as the inside of the square lies open to you." | Good, and the one-to-one statement. Keep. | Keep. |
| V margin | "...The geometry was sound." | Overclaims. What is true is that a closed loop of cord can be knotted or unknotted without cutting in four dimensions; the séance proved nothing. `[verify]` all details of Zöllner/Slade. | "In four dimensions a closed cord can be knotted without cutting it. Slade, a conjurer, tied his by hand." |
| VI.4 | "Turn it through the fourth direction." | "Through" implies translation. | "Turn it toward ana." |
| VI.5 | "Nothing was reflected. It was only turned." | Good. Keep. | Keep. |
| VI margin | "...such a space cannot be thought." | `[verify]` translation and context; plainly Möbius meant it as a limit, not a claim of impossibility. | If kept, add "He added a caveat." |
| VII.1 | "Almost nobody reads it for decades." | `[verify]`; the long-delayed publication is the fact, the "almost nobody" is colour. | "It lay unread for decades." |
| VII.3 | "...as nothing in this room can." | True (no fixed axis in 4D double rotation). | Keep. |
| VII.5 | "no profound feeling or insight... was obtained." ... "But he was only watching." | Quotes `[verify]`; the second sentence tells and is slightly smug about a person who was working with 1967 hardware. | "In 1967 a man at Bell Labs filmed a hypercube by computer and was not moved. Here you hold it." |

General: the script is short and quiet. Keep the margin for history. Move every quoted number to the margin or to the swatch labels; the narration should say what the player is *about to do*, or nothing.

## 7. Twelve highest-value changes (summary)

See the chat reply; ordered by value, each as plate.beat: change.
