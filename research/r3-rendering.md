# R3: rendering research for the Plate look (hatching, depth stair-steps, dense wireframes, ink, paper)

Written 2026-11-30. Tags: **[V]** a page or search result I read this session; **[R]** recalled from background
knowledge, not re-checked (verify before relying); **[code]** read from `src/engine/render.ts` as built.
Nothing in the repo was edited. All GLSL below is untested sketch code written for this document.

Facts about the renderer that the advice depends on [code]:
- Scene pass (RGBA8 `col` + RGBA8 `aux`, one shared `DEPTH_COMPONENT24` renderbuffer). `aux.rgb` = view-space normal
  * .5 + .5, `aux.a` = `clamp(vZ/uFar, .004, 1)` with `uFar = dist*3`. Both are 8 bit.
- Composite pass: 8 directions x 2 radii of bilinear taps (`r = 1.1 px`), `edge()` = normal difference
  (`smoothstep(.22,.42)`) or **relative** depth difference (`smoothstep(.06,.14)`), mixed to ink.
- Lines: instanced quads, analytic round caps, per-segment `vSeed` wobble, dash phase measured in screen px from
  endpoint A, optional glow term. Lines are not sorted and not depth-tested unless `occlude: true`.
- Hatch: three screen-space stripe sets at fixed angles (45, -45, 0 deg), 5 px / 5 px / 4 px pitch, indexed by
  `gl_FragCoord`. The ink FBO reuses the scene depth renderbuffer for `occlude` lines.
- Final pass: value-noise fibres, per-pixel hash grain re-seeded 12x/s (`uSeed`), vignette, night remap, additive bloom.

---------------------------------------------------------------------------------------------------------------

## 1. Stable hatching on flat-faced polyhedra (problem a)

### Why it swims
The stripes are a function of `gl_FragCoord`, so the pattern is nailed to the glass and the surface slides under
it. The literature calls the screen-space family "shower door" (hatch fixed to screen, surface moves) and
notes the object-space family has the opposite trade: stable, but density follows the surface (foreshortening,
zoom) instead of staying even. The survey sentence in a Szecsi et al. paper puts it as: screen space gives even
density but cannot express surface features; object-space methods slide strokes only when the parametrisation is
poor. [V, via search snippet of the Szecsi paper at dspace5.zcu.cz; I did not read the full text.]

### The menu
| Approach | Stops swim? | Cost here | Verdict |
|---|---|---|---|
| Praun/Hoppe tonal art maps (TAM), mip-chained stroke textures per tone, blended by tone and mip level | yes | needs UV parametrisation + texture generation + 6-tone blending | right idea, too heavy; flat faces do not need lapped textures |
| Webb et al. NPAR 2002 "fine tone control": volume texture / per-pixel threshold | yes | a 3D texture | same idea, finer tone control. Its per-pixel threshold is what we do analytically below |
| Triplanar / planar projection | partly | shader only | stripes jump where the dominant axis changes; unnecessary when each face has its own plane |
| Screen-space anchored to a per-object origin | translation only | one uniform | cheap fallback; rotation and zoom still slide the lines |
| **Per-face planar coordinates, computed on the CPU, nested-stripe LOD in the shader** | **yes** | **2 to 3 extra floats per vertex** | **recommended** |
| Screen-space strokes placed evenly then advected with the object (Lengyel/Szecsi style, uses object-id buffer) | yes | extra buffers | overkill for planar faces |

Sources: Praun, Hoppe, Webb, Finkelstein, "Real-Time Hatching", SIGGRAPH 2001
([project](https://gfx.cs.princeton.edu/proj/hatching), [pdf](https://gfx.cs.princeton.edu/proj/hatching/hatching.pdf)) [V];
Webb, Praun, Finkelstein, Hoppe, "Fine Tone Control in Hardware Hatching", NPAR 2002
([page](https://hhoppe.com/proj/finetone/), [pdf](https://www.hhoppe.com/finetone.pdf)) [V];
Hertzmann and Zorin, "Illustrating Smooth Surfaces", SIGGRAPH 2000 ([pdf](https://cs.nyu.edu/~dzorin/papers/hertzmann2000iss.pdf)),
for direction fields on curved surfaces (not needed for planar faces) [V].

### Recommended recipe: face-anchored coordinates + nested stripes
A planar face has an exact affine parametrisation. So compute the hatch coordinates **on the CPU per vertex** and
let the rasteriser interpolate them (affine function of position on a plane stays exact under perspective-correct
interpolation).

CPU, per face (object space, once per polyhedron, cached):
```
t  = unit direction of hatching, in the face plane        // rule below
t2 = rotate t about the face normal by 60 deg            // cross-hatch set
t3 = rotate t about the face normal by -60 deg  (or 90)   // third set, only deepest shadow
for each vertex P (object space; for rigid solids NOT world space):
   u = [dot(P,t)/s0, dot(P,t2)/s0, dot(P,t3)/s0]          // s0 = 1/128 (power of two, see LOD)
```
`mesh()` gains an optional `hatchUV: Float32Array` (3 floats per vertex, stride 10 -> 13) or a helper
`hatchCoords(positionsObj, faceIds)` that returns it. The caller has object-space positions anyway (the solid
before it is transformed).

Which anchor for which object:
- Rigid solids (cube, octahedron, icosahedron, dodecahedron, the net faces in plate IV, the 3D shadow solids):
  **object space**. The hatching rides on the faces as the solid turns; light is fixed in the world, so tone
  changes and lines thicken/thin while staying put. This is exactly how an engraving of a turned object would differ.
- Slices from `sliceW` (shapes that appear, grow and change topology): there is no rigid object. Anchor in
  **world space** with the per-face frame derived from the world normal, so a new face starts with a stable pattern
  and lines only slide where the real cross-section moves. A face of a 4D cell can be anchored better by using the
  4D coordinates of the cell face (the cell's own frame) pushed through the slice, but that is an enhancement.

Line direction per face. Choose per face, once, in object space, and make adjacent faces differ (that is what
separates planes in an engraving, see below). Cheap deterministic rule: take the face's longest edge direction,
then rotate it about the normal by `{0, +30, -30} deg` according to `faceIndex % 3`. Faces sharing an edge then
almost never share a direction. Keep a few faces unhatched (lit side) rather than hatching everything.

Shader (nested stripes, constant pixel pitch, no popping; this is the TAM mip idea done analytically).
Line set at level k has spacing 2^k in u. The pitch in px is `2^k / fwidth(u)`. Pick the two levels bracketing the
target pitch and cross-fade only the finer one, because every coarse line coincides with a fine line (nested).
```glsl
float lineSet(float u, float k, float wu, float fw){          // wu: line thickness in u units
  float sp = exp2(k);
  float d  = abs(fract(u/sp + .5) - .5)*sp;                    // u-distance to the nearest line of level k
  return 1. - smoothstep(.5*wu - .5*fw, .5*wu + .5*fw, d);
}
float hatchLOD(float u, float tonePx, float P0){               // P0: target pitch in px (5 * dpr); tonePx: thickness px
  float fw = max(fwidth(u), 1e-6);                             // u per screen px
  float kx = log2(P0*fw), k0 = floor(kx), f = kx - k0;
  float wu = max(tonePx*fw, .8*fw);                            // never thinner than ~0.8 px
  float thin = tonePx < .8 ? tonePx/.8 : 1.;                   // sub-pixel lines fade instead of aliasing
  return thin*max(lineSet(u,k0+1.,wu,fw), (1.-f)*lineSet(u,k0,wu,fw));
}
```
Tone to ink, as in an engraving: **pitch stays constant, thickness swells with tone, more sets are added
in shadow**, with no thresholds that pop:
```glsl
float tone = clamp((1.-lam)*.9, 0., 1.);
float w1 = mix(0., .55*P0, smoothstep(.04, .60, tone));        // set 1: 0 .. 55% coverage
float w2 = mix(0., .45*P0, smoothstep(.45, .85, tone));        // set 2 (60 deg) fades in, thin first
float w3 = mix(0., .35*P0, smoothstep(.80, 1.0, tone));        // set 3 only in the darkest
u1 += .05*sin(u2*.35);                                         // burin tremble, anchored to the face (not to the screen)
float h = max(max(hatchLOD(u1,w1,P0), hatchLOD(u2,w2,P0)), hatchLOD(u3,w3,P0));
```
Replace the existing `hatch()` calls and `tone > .06 ? ... : 0.` thresholds with this.
Fallback if the CPU change is not wanted (kills translation swim only): pass the object's projected centre `uOrigin`
(px) and angle per mesh, use `p = rot(angle) * (gl_FragCoord.xy/uDpr - uOrigin)` in the existing `hatch()`.
It still slides under rotation and zoom, so treat it as a stop-gap.

Extra polish: hatching lines stop a hair short of the face outline (the classic white margin between hatch and
contour) by multiplying `h` with `1. - .6*edgeNear` where `edgeNear` is the composite outline signal sampled
about 3 px away (needs hatch coverage in a separate channel, or compute on the CPU an inset face polygon).
Optional, not needed for the first version.

### How real engravers hatch planar faces (so the result reads as engraving)
Sources found were general (no engraver's manual); the specifics below are standard practice I am confident of
but rate [R] unless noted.
- Lines follow the plane they describe; direction changes at a change of plane, and curvature bends lines
  gradually. [V: Wikipedia "Hatching"; a 1900s architectural drawing guide at chestofbooks.com "Directions of
  shade lines"]
- Tone comes from line count, thickness and spacing: darker = thicker or closer lines, and cross-hatching adds a second
  set laid across the first (90 deg is the simple case; slight angles can make moire). [V: same sources]
- In line engraving the burin cuts wider and deeper with pressure, which holds more ink; lines swell and taper;
  only linear marks exist, so all tone is hatching, cross-hatching, or dots. [V: Met Museum "Engraving" materials and
  techniques page; Britannica "engraving"]
- Technical/geometric plates (solids in treatises, 1880s) used machine-ruled parallel lines: constant pitch per plate,
  each plane given its own direction, lit planes left white or with a single faint set, mid planes one set, shadow
  planes a second set at 60 to 75 deg (a 90 deg grid reads as graph paper), the deepest cast shadow a third.
  Light conventionally from the upper left, shade lines at 45 deg. [R; the 45 deg upper-left convention is in
  the chestofbooks page, V]
- Fix **one** pitch for the whole plate (4 to 6 px at 1920x1200 on the 8.8 in panel is about 0.4 mm, in the range of
  a fine engraving) and vary only line thickness and number of sets. Varying pitch per face looks like a texture bug.
- Digital engraving of tone by line modulation: Ostromoukhov, "Digital Facial Engraving", SIGGRAPH 1999
  ([pdf](https://www.cs.princeton.edu/courses/archive/fall00/cs597b/papers/SIGGRAPH99_FacialEngraving_1200dpi.pdf)) [V:
  appears in results, not read]. Salisbury et al. "Orientable textures for image-based pen-and-ink illustration"
  (SIGGRAPH 1997) [R] for direction fields and tone-to-stroke selection.

---------------------------------------------------------------------------------------------------------------

## 2. Diagnosis of the stair-stepping near the camera (problem b)

### Most likely cause: 8-bit relative-depth edge test [code]
`aux.a = clamp(vZ/uFar, .004, 1)` is stored in an RGBA8 channel (256 levels), and `edge()` tests
`abs(a.a - b.a)/max(a.a, b.a)` against `smoothstep(.06, .14)`.
- A **relative** difference makes the quantisation step grow as the surface gets closer. With `uFar = 3*dist`, an object
  at the orbit distance sits at about 0.33 (about 85 levels): one level = 1.2 percent, harmless. Something at
  0.3*dist is 0.10 (about 25 levels): one level = 3.9 percent; at 0.15*dist it is 12 levels: one level = 8 percent,
  which is already past the 6 percent threshold at which `dd` turns on.
- A tilted plane's depth is linear in screen space, so the stored value climbs in **steps**; between two neighbouring taps
  you see either 0 or 1 (or 2) levels. Every step boundary becomes an ink "contour line", giving stair-stepped lines that
  follow iso-depth curves of the surface and get denser the closer and more oblique the face. That matches
  "hatched surfaces near the camera show stair-step contour lines".
- The 16 taps per pixel (8 directions at 1.1 px plus 8 at half that) all add into `e`, and the sum is divided by 5, so a
  single weak response from several taps still reaches visible strength.
- The taps use **bilinear** sampling (`TEXTURE_MIN/MAG_FILTER = LINEAR` in `mk()`), at fractional offsets (1.1 px, 0.55 px).
  Bilinear blends depth/normal across face boundaries, so it manufactures intermediate values, which makes some edges thick
  and others missing.
- Secondary: the clamp floor `.004` is exactly one level, so anything closer than `0.012*dist` saturates.

Not the cause: the depth renderbuffer (`DEPTH_COMPONENT24` is fine; and the aux depth is a separate linear value,
not hardware depth). Not the hatch stripes themselves (`hatch()` has a proper `fwidth` AA).

### Fixes, in order of effort
1. **Make aux float and read it exactly.** Allocate `aux` as `RGBA16F` (needs `gl.getExtension('EXT_color_buffer_float')`;
   in WebGL2 this is the extension that makes float formats renderable, "widely available since 2024-03-20" per the
   web-features data [V: MDN / Khronos registry]. `EXT_color_buffer_half_float` also exposes RGBA16F on devices without
   32 bit float targets [V]). `RGB16F` is not renderable, use `RGBA16F`.
   Keep `texStorage2D(..., gl.RGBA16F, ...)` and set aux filtering to `NEAREST`, and read it with `texelFetch(uAux, ivec2(gl_FragCoord.xy) + off, 0)`.
   Store **linear view depth in world units** (not divided by far) in a. Half floats keep about 3 significant digits.
   If float targets were ever missing, fall back to packing: normal as 2 octahedral components in RG (8 bit is plenty
   for flat normals), depth as 16 bit in BA via `vec2(floor(d*255.)/255., fract(d*255.))`.
2. **Use a plane-aware depth test** so oblique faces never register as edges, whatever the slope. Compare the second difference:
   ```glsl
   // z0 centre, zl/zr/zu/zd the four neighbours at +-1 px (texelFetch, NEAREST)
   float lap = abs(zl + zr - 2.*z0) + abs(zu + zd - 2.*z0);       // ~0 on any plane, spikes at a depth jump
   float dd  = smoothstep(.015, .04, lap/z0);                       // tune on a close-up of the cube
   ```
   Keep the normal test as is (flat normals are exact in 16F). This is the classic Saito and Takahashi G-buffer edge idea
   with a Laplacian instead of a gradient [R].
3. **Even better for flat solids: edge by id.** Write a per-face or per-object id (a float in a spare channel; 16F holds
   integers to 2048) and mark an edge where the id differs; add the normal test for creases inside one object. Same-face
   neighbours never differ, so there is no threshold to tune and no depth precision issue at all. Overlap of two objects
   is caught because their ids differ. (The per-face id doubles as the hatch `faceIndex`.)
4. Reduce the tap count: 4 axis taps plus 4 diagonal taps at 1 px is enough once the test is exact; it also makes
   outlines a clean 1 px (current: 8 x 2 taps blur them to about 1.5 px).
5. **Occluded lines on faces** (`occlude: true`, lines that lie on a face they should sit on): the line quad has the depth of its
   endpoints, the face has interpolated depth, and `LEQUAL` with no bias gives speckled z-fighting that also looks like stair
   steps. Subtract a small bias in `LINE_VS`: `gl_Position.z -= 2e-4*gl_Position.w` (or `ndcZ - 1e-4`). Same fix for
   edge lines drawn on top of washes.
6. A one-line experiment that separates the hypotheses: change `.004`, `.06`, `.14` and `LINEAR` to `NEAREST` + a 1-level
   threshold and look at a close-up of the cube; if the stairs vanish with float aux, cause confirmed.

---------------------------------------------------------------------------------------------------------------

## 3. Dense wireframes (600-cell, 120-cell): legibility (problem c)

### What good visualisations do
- **Jenn3d** (Fritz Obermeyer) shows 120-cell and bitruncated variants as stereographic projections with only vertices and edges
  visible and faces hidden. [V: [jenn3d.org](https://jenn3d.org/), [CMU mirror](https://www.math.cmu.edu/~fho/jenn); the
  results confirm "vertices and edges shown, faces not", I did not read about its line styles]
- **Stella4D** can hide cells to show only edges/vertices and shrink cells so the interior opens up. [V, search snippet
  only]
- Physical models of the 120-cell make **outer edges thicker and inner edges thinner**, so the inner structure reads. [V,
  search snippet from a 120-cell print listing; same idea as a line-weight hierarchy]
- The film *Dimensions* (Ghys, Leys, Alvarez, dimensions-math.org) uses stereographic projection and shades/colours by Hopf
  ring and shows one cell or ring at a time. [R: not checked this session]
- Common to all: they **never show everything at equal weight**. They pick a cell-first or vertex-first orientation so
  that the projection has an outer shell and nested layers (the 120-cell is 1, 12, 20, 12, 30, 12, 20, 12, 1 cells from one
  cell to its antipode [R]), they dim or hide the far half, and they emphasise one chosen cell.

### Recipe, ordered by cost and effect
1. **Hierarchy by weight and tone, from several depth cues, not just 3D distance.** Width and tone currently depend on camera depth
   only. Add the **4D depth** `w` of the edge midpoint (after the 4D rotation, before projection): `front = smoothstep(-1, 1, w/R)`.
   Final weight `wt = mix(.55, 1.15, front) * depthScale3D`, tone `mix(inkSoft@.55, ink, front)`. Rotation then reads as lines
   swelling as they come toward us in w, which is the thing the game teaches.
2. **Dim the back-facing cells (4D back-face culling).** For a viewer at `w = d`, a cell is "front" if
   `dot(n_cell, eye4 - c_cell) > 0` (120 dot products per frame). An edge is front if any adjacent cell is front (precompute
   edge to cells once). Draw back edges at 30 to 40 percent weight and no halo; this removes roughly half of the visual
   tangle and does it with a physical meaning.
3. **Trim the ends.** Shorten every edge by 6 to 10 percent at each end (or by a fixed 3 to 4 px, whichever is larger) so
   vertices become small gaps. At a 600-cell vertex 12 edges meet; without trimming it is an ink blob. Drawing the vertex dot
   separately (`r.dot`) at 1 to 2 px for front vertices only gives a clean junction. Trim in `LINE_VS`: `pa += dir*trim; pb -= dir*trim`.
4. **Foreshortened edges fade.** An edge whose projected length is tiny is a clump. In the VS compute `L` (already there) and
   multiply alpha by `smoothstep(2.*dpr, 14.*dpr, L)` (pass as a flat varying). This costs two lines and removes most speckle
   in the middle of the 600-cell.
5. **Appel/Elber halos, painter version (recommended).** Sort `v.lines` far to near (CPU, once per view; 1200 records sort in well
   under a millisecond) and draw each line with a paper-coloured halo band underneath its ink. A near line then cuts a gap in the
   far lines behind it, which is the Appel hidden-line trick and the way copperplate engravers leave the white gap where a line
   passes in front of another. [R: Appel 1967; Elber, "Line art illustrations of parametric and implicit forms" 1998]
   ```glsl
   // line FS, after cov and a are computed; halo width hw in px grows with nearness (0.8 .. 2.2 px)
   float hw  = vHalo*(0.8 + 1.4*near)*uDpr;                      // vHalo 0 disables (back edges, dashed ana/kata optional)
   float ha  = vHalo*(1. - smoothstep(r, r + hw, d))*.92*(1.-a);  // paper only where ink is not
   o = vec4(rgb*a + uPaper*ha, a + ha);                           // premultiplied OVER, paper space (night remap handles the colour)
   ```
   The VS quad must grow by `hw` (`R += hw`). Because the night plate is a **colour remap of paper space**, the halo becomes dark
   automatically: it is a dark gap in a bright line there, the right look. Caveats: halos of lines at the **same** depth cut
   each other at shared vertices, depending on draw order; mitigate with (a) trimming (item 3), (b) no halo on the nearest
   neighbour distance (< 2 px from an endpoint, fade `ha` by distance to the endpoints).
6. **Everts et al., depth-dependent halos (upgrade if 5 shows artefacts).** Render lines with a depth buffer; for halo
   fragments write `gl_FragDepth = z + delta` where delta grows with the distance from the line centre, so a halo only hides
   lines farther than `delta` behind and **lines at the same depth never cut each other**. They also thin lines with distance and
   reported the halos emphasise tight bundles while loosely spread lines stay lighter. [V: Everts, Bekker, Roerdink, Isenberg,
   IEEE TVCG 15(6) 2009,
   [pdf](https://www.cg.tuwien.ac.at/courses/CA/material/papers/DepthHalos.pdf),
   [author page](https://tobias.isenberg.cc/p/Everts2009DDH); a TU Wien student write-up notes the screen-space displacement only
   holds at one camera distance and moves it to view space: [html](https://cg.tuwien.ac.at/courses/Visualisierung2/HallOfFame/2017/Everts2009/html/index.html)].
   Needs a dedicated cleared depth buffer for lines (the ink FBO currently shares the scene one), see (e) below, and write depth in the line FS
   (this disables early-z, irrelevant for 1200 quads).
7. **Highlight one cell or ring.** Draw the highlighted edges last (so they sit on top after the sort), at 1.6x width and full
   ink (or gold for "the thing to attend to"), with halo; put everything else at 0.7x width, mixed toward paper (not alpha, to
   avoid doubled alpha at joins) with no halo. Add a very light wash (`wash`, 10 to 15 percent gold) on the highlighted cell's faces
   so it reads as a volume; this reuses the existing wash path.
8. **Silhouette weight.** Per edge, compute the signs of `n_f1 . v` and `n_f2 . v` for the two faces sharing it. Silhouette edges
   (signs differ) get +40 percent width; creases facing the viewer base width; edges of back faces 60 percent. A 3D solid then
   reads in a few strokes. For the 4D case use the two adjacent *cells*.
9. **Order-independent alternatives if sorting is not wanted.** For ink on paper, **multiply** blending is order independent and
   physically right: `out = dst * mix(vec3(1), ink, a)` (`gl_blendFunc(DST_COLOR, ZERO)`, as the wash already does). It loses
   halos (halos need order). McGuire and Bavoil's Weighted Blended OIT
   ([JCGT 2013 pdf](https://www.jcgt.org/published/0002/02/09/paper.pdf)) [V] needs float targets and blurs thin lines; I would
   not use it here. For thin lines the depth sort above is cheaper and gives better results.
10. **Glow that does not turn to mush (night plate).** The cause of mush: bloom input is `max(c-.28,0)*1.35`, summed by blur; in a
    dense tangle, overlapping lines and the blur add up to saturation. Fix: (a) bloom source = **line coverage** (0..1, clamped),
    not colour, so 40 overlapping lines are still 1; (b) soft-clip the add: `c = 1. - (1.-c)*(1.-bloom*k)` (screen) instead of `c += bloom`;
    (c) lower gain on dense views: scale `k` by `1/(1 + lineCount/300)` as a uniform; (d) per-line `glow` should be 0 for back
    edges; (e) keep a tight core plus a wide faint skirt (see 5.3), never one big blur.

### Cell-first orientation
Start the 120-cell and 600-cell views in a cell-first (or vertex-first) pose with the 4D camera on the axis, so the first thing shown is
the nested-shell structure; the free double rotation then reveals the rest. Offer `LB/RB` as "next cell to highlight".

---------------------------------------------------------------------------------------------------------------

## 4. Ink-line quality

### Width modulation, taper, overshoot (all in `LINE_VS`/`LINE_FS`)
- **Anchor wobble to the edge, not to px.** Current wobble uses `sc = s/uDpr` in px from endpoint A, so when the camera zooms the
  ripple pattern stays at the same px positions while the line stretches. Use the perspective-correct parameter
  `tw = (t/wb) / ((1.-t)/wa + t/wb)` (clip-space `w` of the endpoints as flat varyings) and drive the wobble from `tw * L3 / 0.35`
  (L3 = 3D edge length): then ripples are attached to the edge.
- **Swell and taper like a burin stroke.** `r *= mix(.55, 1., smoothstep(0., 9.*uDpr, min(s, L - s)))` thins the last 9 px at each
  end; layer a slow pressure swell `1. + .12*sin(tw*3.14159*(1.+vSeed))`. Keep `r >= .5 px` floor.
- **Overshoot at corners.** Extend each segment by a seeded 0 to 2.2 px at each end in the VS
  (`pa -= dir*ov*hash(seed)`). It looks like hand-ruled lines crossing at corners. Switch it off when the edge is shorter than 24 px or the
  view is dense (600-cell), and always off for `flat` lines.
- **Per-line tone jitter**: `ink = .9 + .1*sin(...)` exists. Add a per-line darkness `0.92 + .08*hash(seed)` so a 12-edge bundle is not
  perfectly even.
- **Paper-tooth interaction**: ink does not coat valleys of the paper. Do it in `FINAL_FS` on the ink layer's darkness (see 5.2).
- **Multiply blend for ink** (physically honest): overlap of two hairlines should saturate towards `ink`, not alpha-accumulate.
  Since lines are pre-mixed to paper (`vFA/vFB`) with `alpha = coverage`, overlaps behave fine; do not draw semi-transparent lines
  (alpha < 1) in the dense views, because adjacent segments overlap at vertices and show beads. Fade by colour toward paper, as the
  code already does.

### Dashes: stable in screen space as lines move (kata is always dashed)
Current: `ph = mod(s, period)` with `s` measured from endpoint A in screen px. Two issues: phase resets when the near-plane clip
moves `pa`; and dash pitch stays constant in px while the line foreshortens, so dashes appear and vanish at the far end (popping). Options:
1. **Object-anchored dashes (recommended):** compute the dash coordinate from the 3D arclength using the perspective-correct `tw`
   above: `sdash = tw * L3 / dashWorld`. Dashes then ride the edge exactly (no crawling under rotation, shrink in perspective like real
   dashed lines), and are anchored to the *unclipped* endpoint A (compute `tw` against the unclipped `aA`, `aB`). Pass `L3`, `wa`, `wb`
   as flat varyings. Dash world length 0.05 to 0.07 in object units for the tesseract (edge 1).
2. **Fade rather than alias:** when `screen pitch < 4 px` blend the dash mask to a solid line: `m = mix(dashMask, 1., smoothstep(6., 3., pitchPx))`.
3. **Fit an integer number of dashes per edge (technical-drawing style):** `n = max(1., round(L/period)); period = L/n`, with a dash at both
   ends. The pattern then stretches slightly as `L` changes; it looks tidy but slides during rotation, so use it only for static diagrams.
Dash ends: current round-ended dashes read as dots at small sizes; use butt-ended (flat) dashes for kata at widths <= 1.6 px and
round for >= 2 px, and keep dash:gap about 1:0.7 as now.

### Joins and caps with instanced quads
Source reading: [Rye Terrell, "Instanced line rendering" (mirror)](https://symmetricaldatasecurity.blogspot.com/2021/05/instanced-line-rendering-using-webgl.html)
[V: title/summary only], [Cesium, "Robust polyline rendering with WebGL"](https://cesium.com/blog/2013/04/22/robust-polyline-rendering-with-webgl/) [V],
[regl-gpu-lines](https://github.com/rreusser/regl-gpu-lines/) [V] (round joins, bevel, miter with limit, round/square caps, two draw calls
to avoid alpha double-draw). Applied to this renderer:
- Each edge is an independent quad with analytic round caps. For **polyline-free wireframes** that is the best choice: round caps give round
  joins for free, there are no miter spikes at near-180 deg corners (the failure mode of shared-vertex joins), and the quads are independent so
  the instance count is just the edge count.
- Quad overshoot `R = max(r)*1.2 + 1.5 px` is right for the caps; keep it. When adding halos and overshoot, add them into `R`.
- Double alpha at overlaps is the only visible join artefact: avoid translucent segments (see above) or write alpha with `MAX` blending
  (`gl.blendEquationSeparate(FUNC_ADD, MAX)`) so overlaps do not accumulate coverage.
- Degenerate segments (`L < 1e-4`) draw as dots; already handled with a default direction.
- Tapered cap: with the taper above, the cap radius at the end becomes smaller, which still works with the distance-to-segment formulation
  because `r = mix(vRA, vRB, t)` is evaluated at the nearest point on the segment, including the clamped end.

### Gold outlines thin when a face is seen edge-on (problem d)
Where it comes from: the gold outline is the face's boundary polylines (e.g. `p4-unfolding.ts:339` `r.line(..., gold, width)`) drawn at constant
px width. As the face turns edge-on its filled area collapses to a 1.6 px line, so the "this is the thing" signal almost disappears.
Fix (all cheap, use two): 
1. **Width boost with obliquity**: `width *= 1. + 1.6*pow(1. - abs(dot(nFace, viewDir)), 2.)` (face normal vs. the direction to the eye, computed on the
   CPU per frame per highlighted face; up to 2.6x). The boost makes the collapsed face still read as a bold gold bar.
2. **Gold underlay ribbon**: draw the same segments a second time first, at 2.2x width and 35 percent alpha (mixed toward paper, wide, with
   `flat: true`), so the outline has body. With multiply blending this behaves like a highlighter stroke under the ink.
3. **Silhouette rule**: for edges where one adjacent face is front and one is back (silhouette) add 40 percent width (see 3.8). An edge-on
   face has all its edges as silhouettes, so it thickens naturally.
4. A translucent gold wash on the face (already supported) would vanish edge-on too, so it is not a substitute.

---------------------------------------------------------------------------------------------------------------

## 5. Paper, plate mark, night plate

### 5.1 Current state [code] and cheap upgrades
- Fibres/clouds are `vnoise` at two scales (anisotropic stretch `.9 x .22`), amplitude `.045`; grain `hash(floor(gl_FragCoord.xy)+uSeed)` at
  `.022`. **The grain re-seeds 12 times a second, which reads as film noise, not paper.** Paper does not flicker. Make it static
  (`uSeed = 0`) or at most re-seed at 1 to 2 Hz when the player is idle. This one change makes the plate feel physical.
- Vignette multiplies toward `paperDeep` with `smoothstep(.35, 1.05, ...)`. Fine; offset the centre slightly up-left (about 3 percent) so it
  does not read as a CRT.

### 5.2 Subtle paper that interacts with ink
In `FINAL_FS`, work on the **darkness** of the ink layer in paper space and let the paper's height field erode light strokes:
```glsl
float h   = vnoise(px*.55)*.6 + vnoise(px*1.9)*.3 + hash(floor(gl_FragCoord.xy))*.1;       // paper tooth height field, static
vec3 src  = texture(uSrc, vUv).rgb;
float lum = dot(src, W), lp = dot(uPaperC, W), li = dot(uInkC, W);
float k   = clamp((lp - lum)/(lp - li), 0., 1.);                                           // 0 paper .. 1 full ink
float k2  = smoothstep(h*.55 - .12, h*.55 + .20, k);                                       // thin/light ink skips the valleys
c = src + (k2 - k)*(uPaperC - uInkC);                                                       // move along the paper-ink axis only
```
Effect: hairlines and light hatching get slightly broken up (dry-brush at the edges), heavy ink stays solid; coloured lines
(ana/kata) lose a little saturation where they break, as real ink does. Strength: keep the `.55` and `.12/.20` small; if the lines look
dirty, reduce.
- **Laid lines (optional):** faint parallel lines every 9 to 11 px with 1.5 percent amplitude, `sin(px.y*0.62)*.5+.5` squashed with `pow(,8.)`,
  visible only on bright paper. Antique laid paper shows chain lines 20 to 25 mm apart [R]; keep amplitude barely above threshold.
- **Foxing** (very sparse warm flecks): `step(.9985, hash(floor(px/3.))) * .06` tinted toward `#C9A56B`, multiplied by a low-frequency mask so they
  cluster at the edges. Optional.

### 5.3 Plate mark (the embossed rectangle of an intaglio print)
A rounded rectangle slightly inside the screen; the paper inside is pressed down, so there is a bevel: a lighter rim outside and a shaded rim
inside, plus a faint tone line where the plate edge wiped ink.
```glsl
// q in px relative to screen centre, hs = half size of the plate (e.g. (W/2 - 28, H/2 - 28) CSS px), rad ~ 6
vec2 dq = abs(q) - (hs - rad);
float sd = length(max(dq, 0.)) + min(max(dq.x, dq.y), 0.) - rad;      // signed distance (negative inside the plate)
float bev = exp(-sd*sd/(2.2*2.2));                                      // 2 px wide ridge centred on the edge
vec2  g   = normalize(vec2(dFdx(sd), dFdy(sd)) + 1e-5);                // gradient points outward
float lit = dot(g, normalize(vec2(-.6, .8)));                           // light from the upper left
c *= 1. + .035*lit*bev;                                                // rim light/shade, +-3.5 percent
c *= 1. - .05*bev*step(0., -sd);                                       // tiny darker seam just inside
c *= 1. - .015*smoothstep(0., 40., sd);                                // outside the mark: slightly shaded margin paper
```
Keep it under 4 percent so it never competes with the drawing. Put it **under** the DOM text. The mark also frames the game's insets.

### 5.4 Night plate: white ink / mezzotint, not neon
The night remap already inverts luminance, which gives the right basis: cream lines on near-black. To make it feel like scraperboard or
a mezzotint (white ink drawn on a rocker-textured black) instead of a glow effect:
1. **Replace the smooth glow term with a mezzotint dust.** In `LINE_FS`, instead of `a = max(a, glow*gauss)` make the skirt stochastic:
   `float g = vGlow*.38*exp(-x*x/(30.*dpr*dpr));  float dust = step(hash(floor(vPos)), g*1.4);  a = max(a, col.a*dust*.8);`
   (`hash` anchored to the pixel; static). The halo becomes a speckled halation (a scatter of white ink) that cannot saturate and never
   looks like a Gaussian neon tube.
2. **Bloom: low gain, narrow, warm, screen-blended.** Lower `*.85` to about `.25`; compute the bloom source from **coverage** (see 3.10); add a
   2-scale blur (4x and 16x downsample) with weights `.7/.3`; combine with `c = 1. - (1.-c)*(1.-bloom)`. Tint the bloom `vec3(1., .93, .8)`
   (halation of cream, not cyan). The existing remap keeps ana/kata colours; keep their glow even lower (they are the data).
3. **Rocker texture on the black**: static `hash`-based speckle at 1.5 percent luminance and a faint lighter centre (inverse vignette)
   so the black reads as burnished copper under ink, not a flat `#14161C`.
4. **Bleed**: modulate line coverage with the paper tooth (5.2) in the night plate too; white ink is chalky at the edges, so
   `k2` with a higher threshold is the right "ink on rough paper" read.
5. **Hatching on the night plate** is already scraperboard: white hatch on black. Make the tone ramp invert (more light = more white hatch):
   the remap does it automatically; check that the thin-line fade-out in `hatchLOD` does not turn lit faces to black voids; add a small
   floor (`w1 >= .25 px`) in night.
6. Never pure white: cream `#F1E9D8` is the peak. Total emitted radiance from bloom should stay below the line's own luminance.

---------------------------------------------------------------------------------------------------------------

## 6. Problem (e): second viewport hidden by the first's geometry

Reading the passes [code]: `viewport` limits where primitives land, so two **disjoint** viewports cannot hide each other (their
fragments are in different pixels). The depth buffer is shared **and cleared once**, so it matters whenever two views overlap:
(1) a non-inset second `camera()` whose rectangle overlaps the first (or both full-screen); (2) the way `inset()` restores the main camera
afterwards, which starts a new full-screen non-inset view; (3) the `occlude` lines of **every** view run in the ink pass after all
scene passes, so they are depth-tested against whichever view wrote the pixel **last** (including an inset above them). Only
`inset: true` views clear their rectangle (scissored) in the scene pass.

Fix, per view, with no shared state:
```ts
// scene pass, for each view v: scissor to v.vp for EVERY view (not just insets) and clear depth there
gl.enable(gl.SCISSOR_TEST); gl.scissor(...v.vp); gl.clearBufferfv(gl.DEPTH, 0, [1]);   // colour only cleared for inset
... draw ground, hatch, wash ...
// ink pass, per view v (before its lines): re-establish this view's depth for the occluding lines
gl.colorMask(false,false,false,false); gl.clear(gl.DEPTH_BUFFER_BIT) /* scissored */; gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
this.drawMesh(v.hatch)  /* depth only, with the view's uniforms */; gl.colorMask(true,true,true,true);
gl.depthFunc(gl.LEQUAL); draw v.occ; gl.disable(gl.DEPTH_TEST); draw v.lines;
```
Cost: one extra depth-only draw of each view's hatch mesh (tiny). It makes overlap order irrelevant and also gives the Everts halo
(3.6) a dedicated per-view depth. Cheaper partial fix: in the scene pass scissor-clear depth for any non-inset view whose rectangle
intersects an earlier view's rectangle, and ban overlapping non-inset views in `plate.ts` docs. Round the viewport edges identically
(`Math.round` on x and x+w, not on x and w separately) so adjacent viewports do not overlap by 1 px.

---------------------------------------------------------------------------------------------------------------

## Priority list

1. **Aux to RGBA16F, NEAREST + `texelFetch`, Laplacian (or id) edge test, 4+4 taps; line-VS depth bias.** About 25 lines. Fixes (b), makes
   outlines crisper, and is a prerequisite for the id/halo upgrades.
2. **Face-anchored hatch coordinates (`hatchUV`), nested-stripe LOD, per-face direction, tone by thickness then sets.** Fixes (a) and (looks like) engraving. About
   40 lines in the shader plus a per-solid cache.
3. **Sort lines far-to-near with paper halos, trim ends, fade short/back edges, 4D back-cell dimming.** Fixes (c); with the silhouette
   weight boost and the oblique width boost it fixes (d). Free extra: freeze the grain seed, plate mark, mezzotint glow.

## Source list
- Praun, Hoppe, Webb, Finkelstein, Real-Time Hatching (SIGGRAPH 2001): https://gfx.cs.princeton.edu/proj/hatching , https://gfx.cs.princeton.edu/proj/hatching/hatching.pdf
- Webb, Praun, Finkelstein, Hoppe, Fine Tone Control in Hardware Hatching (NPAR 2002): https://hhoppe.com/proj/finetone/
- Hertzmann and Zorin, Illustrating Smooth Surfaces (SIGGRAPH 2000): https://cs.nyu.edu/~dzorin/papers/hertzmann2000iss.pdf
- Everts, Bekker, Roerdink, Isenberg, Depth-Dependent Halos (TVCG 2009): https://www.cg.tuwien.ac.at/courses/CA/material/papers/DepthHalos.pdf , https://tobias.isenberg.cc/p/Everts2009DDH
- McGuire and Bavoil, Weighted Blended OIT (JCGT 2013): https://www.jcgt.org/published/0002/02/09/paper.pdf
- Ostromoukhov, Digital Facial Engraving (SIGGRAPH 1999): https://www.cs.princeton.edu/courses/archive/fall00/cs597b/papers/SIGGRAPH99_FacialEngraving_1200dpi.pdf
- Cesium, Robust Polyline Rendering with WebGL: https://cesium.com/blog/2013/04/22/robust-polyline-rendering-with-webgl/
- regl-gpu-lines: https://github.com/rreusser/regl-gpu-lines/
- Rye Terrell, Instanced line rendering (mirror): https://symmetricaldatasecurity.blogspot.com/2021/05/instanced-line-rendering-using-webgl.html
- MDN / Khronos, EXT_color_buffer_float: https://developer.mozilla.org/en-US/docs/Web/API/EXT_color_buffer_float , https://registry.khronos.org/webgl/extensions/EXT_color_buffer_float/
- Jenn3d: https://jenn3d.org/ ; Met Museum engraving: https://www.metmuseum.org/perspectives/materials-and-techniques-printmaking-engraving ; Wikipedia Hatching.
- Not verified / from memory: Appel 1967, Elber 1998, Saito and Takahashi 1990, Salisbury et al. 1997, *Dimensions* film technique, laid-paper chain-line spacing.
