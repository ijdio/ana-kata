# R1: Seeing four-dimensional shapes: implementable reference

Verification legend. **[V-web]** = checked against a fetched page this session. **[V-calc]** = checked by running code on this machine (pure Python, scratchpad scripts, nothing installed, nothing else written to disk). **[mem]** = from memory, not re-checked. **[?]** = uncertain, treat with care.

Conventions: points are `(x,y,z,w)`, w is the 4th axis, φ = (1+√5)/2 ≈ 1.6180340, 1/φ = φ−1 ≈ 0.6180340, φ² = φ+1.

---------------------------------------------------------------------------

## 1. Ways to show a 4D object to a 3D viewer

The master analogy: a Flatlander (2D) wants to see a 3D cube. Everything the Flatlander can do, we can do one dimension up.

| Method | 2D→3D analogy for a newcomer | Good at | Bad at |
|---|---|---|---|
| **Cross-section (slice)** | A Flatlander meets a cube passing through their plane: they see a square that grows, changes shape (triangle→hexagon for a corner-first cube), then shrinks. | Honest: what you see is exactly a 3D slice, no distortion. Shape changes make "aha" moments (tesseract vertex-first: tetrahedron→truncated tetrahedron→octahedron). Needs only a moving slider or a drag in w. Natural for a game: the player's 3D world is a slice. | You see one slice at a time; the whole object must be reconstructed in the head ("memory"). Slices of rotated objects change wildly, so rotation is hard to follow. |
| **Orthographic projection (parallel)** | Shadow of a cube cast by a distant sun on the floor: a hexagon or a square-in-a-square depending on direction. Depth lost entirely. | Cheap, simple, shows symmetry (e.g. rotating tesseract shows cube-cell shapes sheared). Good with transparency/colour per cell. | Overlap: far and near cells coincide, and the viewer cannot tell which cell is in front (the classic "which is inside?" ambiguity). No depth cue for w. |
| **Perspective projection (central, from a 4D eye)** | A cube seen by a 2D eye: a small square inside a big square, joined at corners. Near face looks bigger. | Gives w-depth cues: near cells large, far cells small ("cube within a cube"). Combined with rotation gives the inside-out illusion. | Cells look distorted; the near cell vs far cell can flip in perception. Needs w-fog / alpha to disambiguate. |
| **Schlegel diagram** | Squash a cube so one face is huge and the rest sit inside it (a cube in a cube). Perspective projection with the eye just outside one cell, looking through its centre. | Shows all cell-adjacency topology with no overlap (all cells visible, nested). Best for *counting* and connectivity (120-cell: 119 cells nested in one). | Cells near the outer cell look wildly different sizes; not a "natural" view. |
| **Stereographic projection from the 3-sphere** | Draw a globe on a plane from the north pole: circles stay circles, angles preserved, but the pole goes to infinity. | Beautiful for round things: Clifford tori become nested tori, Hopf fibres become linked circles, great circles become circles/lines. Preserves angles locally (conformal). Edges of the 120-cell/600-cell (all on S³) become circular arcs. | Distances grossly distorted near the pole; needs the object to lie on S³ (radially normalise polytope vertices; edges then must be drawn as great-circle arcs, not straight lines). |
| **Net / unfolding** | Cut a cube's skin and lay it flat as a cross of 6 squares (11 ways). A Flatlander can fold it up using 3D. | Concrete, tactile. Shows all cells at once as 3D solids. Folding animation = the "aha" (cubes hinge about whole faces, which are 2D). | The folding rotation happens in 4D and has no 3D picture; folded result is never seen "whole". Adjacency is hidden by how the net is laid out. |
| **Colour or time as 4th axis** | Colour a 2D picture by height: contour map. Time: a movie of the 3D cube passing through the plane = slice animation. | Time-as-w = animated slice, which is the easiest to implement. Colour-as-w (w→hue, red/blue) works as an *extra cue* alongside projection (Aflalo & Graziano used hot/cold hues). | Colour alone is not spatial: the viewer must decode it consciously. Time sequences require memory. |
| **"3D retina" (4D being's view)** | Our retina is a 2D sheet, which sees a 1D line image of a 2D world. A 4D being has a 3D retina: it sees a 3D "picture" of a 4D scene, with a cube's inside visible all at once. Equivalent to rendering with a 3D image buffer: project along a 4D line of sight onto the 3D (x,y,z) ray-set. | Best way to *explain* what 4D vision means (inside of a closed box is visible; every cell of a tesseract visible, front-on). Can be rendered as a volume: each 3D voxel = first hit along w. | You cannot show a 3D image to a person on a 2D screen without a second trick (transparency, slicing, rotation). It is the target of the other methods, not a standalone method. |

Practical implication: a game should combine (a) a **slice** that the player explores, (b) a **projection** of the whole object for context, (c) **rotation by dragging** both, and (d) per-cell colour and w-depth shading. Aflalo & Graziano and Miwa et al. (section 6) both found colour hints help; Ambinder et al. used slices as the stimulus.

---------------------------------------------------------------------------

## 2. Rotation in 4D

### 2.1 Planes, not axes
A rotation fixes a plane's *complement* and turns within a plane. In n-D the number of independent rotation planes is C(n,2): 3 in 3D (xy, xz, yz, usually misdescribed as "about the z axis"), **6 in 4D: xy, xz, yz, xw, yw, zw**. In 4D, "rotation about an axis" is wrong: rotating in the xy plane leaves the whole **zw plane** fixed (every point of that plane stays put), not just a line. Ten Bosch's blog says the same: "As long as we think of rotations as happening on 2D planes instead of around 1D axes ... There are 6" [V-web].

### 2.2 Simple rotation matrices
Rotation by θ in plane (i,j): identity except
```
R_ij(θ):  M[i][i]=cosθ  M[i][j]=-sinθ
          M[j][i]=sinθ  M[j][j]=cosθ
```
e.g. xw plane (indices 0 and 3):
```
[ c 0 0 -s ]
[ 0 1 0  0 ]
[ 0 0 1  0 ]
[ s 0 0  c ]
```
A pure xw rotation (θ from 0 to π/2) takes the x axis into the w axis. In the game's 3D slice, an object rotating in xw "shrinks along x while another part sweeps in from w": it turns inside-out (see 2.4). Compose as `M = R_zw · R_yw · R_xw · R_xy · R_xz · R_yz` (order matters: they do not commute when planes share an axis). For game control, apply incremental rotations in the *camera/world frame* each frame and re-orthonormalise (Gram–Schmidt on the 4 rows every ~100 frames to kill drift).

### 2.3 Simple vs double vs isoclinic
Any 4D rotation matrix (SO(4)) has two orthogonal invariant planes, with independent angles (α, β):
```
M = blockdiag( R(α) , R(β) )   in a suitable orthonormal basis
```
- **Simple rotation**: one angle is zero; a whole plane is fixed. (All of 2.2.)
- **Double rotation**: both nonzero, α ≠ ±β; only the origin is fixed. Points in the two invariant planes spin at different speeds. Motion of a generic point is quasi-periodic on a torus; it never exactly repeats unless α/β is rational.
- **Isoclinic (Clifford) rotation**: α = ±β. Then *every* plane through... *every point* rotates by the same angle α: all points move along great circles of the same speed, and the circles are the **Hopf-fibre** circles (below). Two kinds: **left-isoclinic** (α=β) and **right-isoclinic** (α=−β). They are not equal: a left one cannot be written as a right one (chirality). The rotation shifts every point by the same angle along its Hopf fibre, and no fixed points exist (except the identity). A left isoclinic rotation by π equals a right isoclinic by π equals −I (point reflection: *(x,y,z,w)→(−x,−y,−z,−w)*). Nice visual: isoclinic rotation makes polytopes like the 600-cell *flow* smoothly along their fibre rings with no seams; this is the best-looking demo rotation [mem].

### 2.4 How an xw (or any w-plane) rotation looks in projection
Suppose the tesseract has vertices (±1,±1,±1,±1) and the 4D eye sits at (0,0,0,D) looking toward −w; perspective scale for a point is `s = D/(D − w)` and the 3D point is `(x,y,z)·s`. Rotate in xw by θ: x' = x c − w s_θ, w' = x s_θ + w c. Because nearer points (w' large) get scaled up and farther ones scaled down, the near cell grows while the far cell shrinks. At θ = π the whole tesseract is again its own image, but the nested cube order is swapped: **the small inner cube becomes the large outer one and vice versa, as if turned inside-out**, with the faces moving without ever intersecting the viewer. This "inside-out" behaviour is not a bug: it is what a 4D rotation looks like when the projection depends on w. In a rotation such as xy only the 3D picture rotates normally (w is untouched), so players first meet w-rotations as "unnatural".

Tip: draw cell faces transparent with alpha ∝ w-depth; otherwise the inside-out flip is unreadable.

### 2.5 Rotor / quaternion-pair representation [matrices verified by hand algebra; see flag]
Identify R⁴ with quaternions p = a + bi + cj + dk (a ↔ x? any fixed assignment, e.g. (w,x,y,z) → (a,b,c,d); this is only labelling, pick one and stick to it). Every 4D rotation is
```
p  →  l · p · r̄          (l, r unit quaternions; r̄ = conjugate; (l,r) and (−l,−r) give the same rotation)
```
This is the double cover Spin(4) = S³ × S³ → SO(4). Matrices (q=(a,b,c,d) real part first):
```
Left  mult  L(q): p→qp   [ a -b -c -d ]     Right mult  R(q): p→pq   [ a -b -c -d ]
                          [ b  a -d  c ]                              [ b  a  d -c ]
                          [ c  d  a -b ]                              [ c -d  a  b ]
                          [ d -c  b  a ]                              [ d  c -b  a ]
M = L(l) · R(r̄)    (L and R matrices commute)
```
Angles: if l = e^{u·a} = cos a + u sin a, r = e^{u'·b} (same pair u = u' gives a rotation with both planes invariant), the plane angles of the resulting rotation are **a + b and a − b**. So: right factor r = 1 → left-isoclinic by angle a (both planes rotate by a); l = 1 → right-isoclinic by −b; the "general" double rotation = a left isoclinic composed with a right isoclinic. 
Why use it: (1) **compose cheaply and without drift**: multiply two unit quaternions and renormalise (8 numbers, not 16); (2) **smooth interpolation (slerp)** of each quaternion independently gives a smooth path between any two orientations, incl. the double-rotation case, without gimbal-like issues; (3) clean access to isoclinic rotations (l only or r only); (4) an orientation = a pair of points on S³, which maps neatly to a UI of two 3D "trackballs" (left and right). When it doesn't matter: for plain "drag rotates in the plane the drag lies in", six Givens rotations are simpler and sufficient. Bivector/rotor viewpoint (Ten Bosch: general rotor = scalar + bivector part, can rotate in two planes at once) is equivalent. Extracting (l, r) from a matrix: use the associate-matrix trick (Wikipedia "Rotations in 4-dimensional Euclidean space"); I did not verify the exact extraction formula [?].

### 2.6 Rotation of a left hand into a right hand
Not by a rotation of the 4D hand through w *about a plane*... precisely: a hand is a 3D object; a 180° rotation in a plane containing w and one 3D axis (e.g. xw plane by π) maps x→−x, w→−w, leaving y,z, w̄: net mirror of the x axis, if the object lies in w=0. So the 3D hand is mirrored (left→right) after rotating through the 4th dimension. See section 5.

---------------------------------------------------------------------------

## 3. The six regular convex 4-polytopes: exact data

All counts [V-web] (Wikipedia tesseract/24-cell/120-cell/600-cell pages) and Euler check V−E+F−C = 0 holds for all six [V-calc]. Coordinate sets, edge lengths and edge counts below were **[V-calc]**: generated in Python and the edge count obtained from the minimum pairwise distance.

| Polytope | Schläfli | V | E | F | C | Cell | Vertex figure | Dual | Dihedral [mem] |
|---|---|---|---|---|---|---|---|---|---|
| 5-cell (pentachoron) | {3,3,3} | 5 | 10 | 10 triangles | 5 | tetrahedron | tetrahedron | self | arccos(1/4) ≈ 75.52° |
| 8-cell (tesseract) | {4,3,3} | 16 | 32 | 24 squares | 8 | cube | tetrahedron | 16-cell | 90° |
| 16-cell | {3,3,4} | 8 | 24 | 32 triangles | 16 | tetrahedron | octahedron | 8-cell | 120° |
| 24-cell | {3,4,3} | 24 | 96 | 96 triangles | 24 | octahedron | cube | self | 120° |
| 120-cell | {5,3,3} | 600 | 1200 | 720 pentagons | 120 | dodecahedron | tetrahedron | 600-cell | 144° |
| 600-cell | {3,3,5} | 120 | 720 | 1200 triangles | 600 | tetrahedron | icosahedron | 120-cell | ≈164.48° |

Edges per vertex: 4, 4, 6, 8, 4, 12. (The 24-cell edge length equals its circumradius; so does the tesseract in the (±½)⁴ unit-radius scaling.)

### 3.1 Vertex generation (JS-ish pseudocode; sign flips = all 2^k combos of non-zero entries)
```
signs(p)        : all sign combos of the entries of p
perms(p)        : all distinct permutations
evenPerms(p)    : the 12 even permutations of 4 positions (inversion count even)

5-cell    : (1,1,1,-1/√5), (1,-1,-1,-1/√5), (-1,1,-1,-1/√5), (-1,-1,1,-1/√5), (0,0,0, √5-1/√5)
            circumradius 4/√5 ≈ 1.7889, edge 2√2 ≈ 2.8284 (all 10 pairs)          [V-calc]
8-cell    : (±1,±1,±1,±1)                       16 pts, R=2,      edge 2          [V-calc]
            (or (±½)^4 : R=1, edge 1)
16-cell   : ±e_i  (perms of (±1,0,0,0))          8 pts,  R=1,      edge √2        [V-calc]
24-cell   : perms of (±1,±1,0,0)                24 pts, R=√2,     edge √2        [V-calc]
            (= 16-cell vertices ∪ 8-cell vertices at the same radius, in the unit-radius form
             (±1,0,0,0) ∪ (±½,±½,±½,±½); the 24 are the Hurwitz quaternion units)
600-cell  : unit radius, 120 pts:  φ/2 etc.                                       [V-web+V-calc]
              8  : perms of (±1,0,0,0)
              16 : (±½,±½,±½,±½)
              96 : EVEN perms of (±φ/2, ±½, ±1/(2φ), 0)
            edge = 1/φ ≈ 0.6180340 ; each vertex has 12 neighbours.
120-cell  : 600 pts, circumradius 2√2 ≈ 2.8284; edge = 3−√5 ≈ 0.7639320  (= 4−2φ)
            [coordinate families V-web; the even/odd-perm rule was inferred from counts and then V-calc confirmed (600 vertices, 1200 edges, edge 0.7639320, all at radius 2√2)]
              24  : perms of (0, 0, ±2, ±2)
              64  : perms of (±φ, ±φ, ±φ, ±φ⁻²)         NOTE: written "φ−2" on Wikipedia = −φ⁻²? see below
              64  : perms of (±1, ±1, ±1, ±√5)
              64  : perms of (±φ⁻¹, ±φ⁻¹, ±φ⁻¹, ±φ²)
              96  : EVEN perms of (0, ±φ⁻², ±1, ±φ²)   
              96  : EVEN perms of (0, ±φ⁻¹, ±φ, ±√5)
              192 : EVEN perms of (±φ⁻¹, ±1, ±φ, ±2)
```
The first 120-cell list above is a loose paraphrase (the Wikipedia page mixes "φ−2"/"φ⁻²" notation); use the block below, which is the code that actually ran. What I ran in code (and what produced exactly 600 vertices, 1200 edges, constant radius 2√2 [V-calc]) was:
```
(0,0,2,2)               all perms, all signs         24
(φ,φ,φ,φ−2)            all perms, all signs         64   <- note φ−2 = −1/φ² ≈ −0.382; signs flip it anyway
(1,1,1,√5)              all perms, all signs         64
(φ−1,φ−1,φ−1,φ²)       all perms, all signs         64
(0,φ−1,φ,√5)           EVEN perms, all signs        96
(0,φ−2,1,φ²)           EVEN perms, all signs        96
(φ−1,1,φ,2)            EVEN perms, all signs       192
```
(24+64+64+64+96+96+192 = 600.) **"all perms" for the 24-family means distinct permutations of (0,0,2,2) with sign flips = 6×4 = 24.** "All perms" for the 64-families: the odd one out placed in any of 4 positions × 2^4 signs = 64.

**Alternative that avoids the table (recommended; orientation-consistent) [V-calc]:** build the 600-cell (below), find its 600 tetrahedra as 4-cliques in the edge graph, and take each tetrahedron's centroid normalised to the sphere: the 600 results are the 120-cell vertices at the same orientation (edge ≈ 0.2700907 = (3−√5)/(2√2) at unit radius). The 120-cell's 120 dodecahedral cells = for each 600-cell vertex v, the 20 centroids of tetrahedra containing v. Reverse also works (600-cell vertices = centroids of 120-cell cells). **Pitfall:** the 120-cell coordinate table above and the 600-cell table above are *not* in the same orientation (I tried using the 600-cell vertices as the 120-cell's facet normals and got wrong cell sets), so derive duals from each other by construction, not by mixing tables.

### 3.2 600-cell as the binary icosahedral group (120 unit icosians)
Treat (a,b,c,d) as the quaternion a + bi + cj + dk:
- 24 = binary tetrahedral group: ±1, ±i, ±j, ±k, ½(±1±i±j±k).
- 96 = even permutations of ½(±φ, ±1, ±φ⁻¹, 0) in (a,b,c,d) order (same as the list above, scaled).
These 120 are closed under quaternion multiplication, so the 600-cell is a group; left- and right-multiplication by any of them are symmetries of the polytope. **Use**: its isoclinic rotations by 2π/5 etc. permute vertices; "rings of 10 vertices" (decagonal great circles, 72 of them) = cosets of a cyclic subgroup of order 10, giving a Hopf-fibre decomposition of the 600-cell into 12 disjoint rings of 10 [mem; ring counts from Wikipedia 600-cell page, partially read]. Verified by me: 120 vertices, 720 edges, edge 0.618034 [V-calc].

### 3.3 Edge length summary (for finding edges by distance)
Use `d_min = min pairwise distance`; edges = pairs with `|dist − d_min| < 1e-6·R`.

| Polytope | coordinates above | edge | R | edge/R |
|---|---|---|---|---|
| 5-cell | as listed | 2√2 = 2.8284 | 4/√5 = 1.7889 | √(5/2) = 1.5811 |
| 8-cell (±1)^4 | | 2 | 2 | 1 |
| 16-cell | | √2 = 1.4142 | 1 | 1.4142 |
| 24-cell | | √2 | √2 | 1 |
| 600-cell | unit | 1/φ = 0.6180 | 1 | 0.6180 |
| 120-cell | table above | 3−√5 = 0.7639 | 2√2 = 2.8284 | 0.2701 |

(Also: the 8-cell, 16-cell and 24-cell sit inside the 600-cell's first 24 vertices as noted in Wikipedia: the 8 form a 16-cell, the next 16 a tesseract, the first 24 a 24-cell [V-web].)

### 3.4 Cells (needed for slicing, shading and per-cell colour)
- **5-cell**: cell_k = all vertices except k (5 tetrahedra).
- **8-cell**: for each axis a and sign s: vertices with x_a = s (8 cubes of 8 vertices).
- **16-cell**: for each sign vector s∈{±1}⁴: the 4 vertices s_i·e_i (16 tetrahedra).
- **24-cell**: facet normals n ∈ {±e_i (8)} ∪ {(±½)^4 (16)}; cell = vertices with n·v = max (=1) (6 each) [V-calc: 24 octahedra].
- **600-cell**: 4-cliques in the edge graph = 600 tetrahedra [V-calc]. Or facet normals = 120-cell vertices *in matching orientation* (my test with the wrong orientation gave 312 sets, not 600).
- **120-cell**: from the 600-cell as above (20 vertices each).
General rule: cell = the set of vertices maximising `n·v` over the dual's vertex directions, **but only if the dual is in the matching orientation**.

---------------------------------------------------------------------------

## 4. Cross-sections

Setup: hyperplane `n·x = d`, `|n|=1`; d is the signed distance from the origin along n. Vertex-section counts below were **[V-calc]** (edge-crossing counts on the exact vertex sets, at sample offsets); named solids and offsets are derived analytically and cross-checked against Wikipedia's qualitative descriptions where noted. Tesseract uses (±1)^4 (R=2, half-width 1).

### 4.1 Tesseract (±1)^4
Let t = n̂·x with n un-normalised for convenience; d = t/|n|.

| Pass | n (un-normalised) | sections | change points (d) | max d |
|---|---|---|---|---|
| **Cell-first** | (0,0,0,1) | cube (side 2), unchanged all the way | none, for |d|<1 | 1 (cell is a cube) |
| **Face-first** | (0,0,1,1) | square × segment = **cuboid** 2×2×√2(2−\|t\|)... i.e. a square prism whose length is 2√2 at t=0 shrinking to 0 at \|t\|=2 | none inside; degenerates to a square (the face) at t=±2 | √2 ≈ 1.414 (8 section vertices, 6 faces at every offset) [V-calc] |
| **Edge-first** | (0,1,1,1) (d=t/√3) | **triangular prism** for 1<\|t\|<3 (6 vertices, 5 faces); **hexagonal prism** for \|t\|<1 (12 vertices, 8 faces; regular-hexagon prism at t=0) | \|d\|=1/√3 ≈ 0.577 | √3 ≈ 1.732 |
| **Vertex-first** | (1,1,1,1) (d=t/2) | **tetrahedron** for 2<t<4 (d∈(1,2)), growing from a point; **truncated tetrahedron** for 0<t<2 (d∈(0,1)), 12 vertices, uniform at t=1; **regular octahedron** at t=0 (d=0, 6 vertices); then symmetric | \|d\| = 1 (tet↔trunc.tet), d=0 (octahedron) | 2 (the vertex) |

Check of vertex-first against Wikipedia: layer vertex counts 1,4,6,4,1 for the shadow (projection) [V-web]; the section counts (4 → 12 → 6 → 12 → 4) are my calc [V-calc: 12 vertices/8 faces for |d|<1, 4/4 beyond]. The d=0 octahedron: 6 vertices are the sums-to-zero vertices (1,1,−1,−1) perms [V-calc, hand].
Edge-first/face-first/vertex-first sequences and the exact offsets are derived by me; Wikipedia gives only the *projection* envelopes (rhombic dodecahedron vertex-first, cube cell-first, cuboid face-first, hexagonal prism edge-first) [V-web]. Hexagon↔triangle transition at t=±1 derived by hand from the cube slice x+y+z=t. For a unit tesseract (side 1) divide d by 2.

### 4.2 16-cell (vertices ±e_i, R=1)
- **Vertex-first** n=e_1 (d∈(−1,1)): section is a **regular octahedron** for every |d|<1, size ∝ (1−|d|); at d=0 the octahedron has vertices ±e_2,±e_3,±e_4 [V-calc: 6 vertices].
- **Cell-first** n=(1,1,1,1)/2, |d|<½: **12 vertices, 14 faces** (cuboctahedron combinatorics) deforming from the **cuboctahedron at d=0** (vertices = (e_i−e_j)/2 midpoints) to a **tetrahedron** at d=½, where the section meets the cell [V-calc: 12 vertices/14 faces for d∈[0,0.49]; 0 beyond 0.5]. Intermediate shape is a deformed cuboctahedron; I did not name it [?] (the truncated-tetrahedron-like shape arises near the end, but face count says 14 not 8).
- Edge-first / face-first: not computed.

### 4.3 24-cell (vertices perms of (±1,±1,0,0), R=√2)
- **Cell-first** n=e_1, d∈(−1,1): at d=0 the **cuboctahedron** (12 vertices); for 0<|d|<1: **24 vertices, 14 faces**, i.e. the **truncated octahedron family** deforming toward the **octahedron** at |d|=1 (the cell) [V-calc: 12/22→24/14; truncated-octahedron identity inferred from 24V/14F and shrinking squares, not formally checked]. Layers along this axis have 6, 12, 6 vertices.
- **Vertex-first** n=(1,1,0,0)/√2: vertex layers at d = ±√2 (1 vertex), ±1/√2 (8, cube), 0 (6, octahedron) [V-web "1,8,6,8,1 cell rings"]. Sections: **rhombic dodecahedron** at d=0 (14 vertices, 12 faces) [V-calc counts; name = known result, [mem]]; for 0<|d|<1/√2: a 32-vertex, 18-face polyhedron [V-calc, unnamed]; for 1/√2<|d|<√2: a **cube** (8,6) shrinking to the vertex [V-calc].
- The 24-cell is the only regular 4-polytope whose sections include a 14-vertex rhombic dodecahedron at the centre and is self-dual, so any central-section tour is rich.

### 4.4 5-cell
Any hyperplane splits the 5 vertices 1|4 or 2|3 [exact]. 1|4 gives a **tetrahedron**, 2|3 gives a **triangular prism** (6 vertices, 5 faces) [V-calc: 4/4 and 6/5]. Vertex-first sweep: tetrahedron the whole way (growing then shrinking, apex at depth 1.789 above the base tetrahedron at depth −0.447). Passing "edge-first" sweeps through the prism. Sections are *never* hexagons or octahedra. Pitfall: the sweep is asymmetrical since the polytope is not centrally symmetric.

### 4.5 Hypersphere slice
Hypersphere x²+y²+z²+w²=R²: slice w=d (or n·x=d) is a **3D sphere of radius r(d)=√(R²−d²)**, for |d|≤R, centre at the foot point. Its surface slice (the S³ itself) is a 2-sphere. Flatland analogy: a circle seen as a point, growing circle, point. For 4D hypercube-in-hypersphere (circumradius) show both.

### 4.6 Robust slicing algorithm (convex polytope → triangles)
Precompute once: vertex list V, edge list E (pairs by distance), **cell list C**, each cell = list of vertex indices **and its facet normal** (outward unit normal n_c, plane n_c·x = h_c).

Per frame, for hyperplane (n, d) after the object's rotation (rotate vertices, not the plane; or apply the inverse to the plane. Equivalent):
1. `s_i = n·V_i − d` for each vertex. Classify with ε (1e-9·R): `side_i ∈ {−1,0,+1}`. If any vertex has |s|<ε, **nudge d by +1e-7** (or classify 0 as +); this removes all degeneracies (hyperplane through a vertex/edge/face/cell) cheaply and is what most renderers do. Slight flicker is invisible.
2. **Edge points**: for each edge (i,j) with `side_i·side_j < 0` (strictly opposite), `p = V_i + t(V_j−V_i)`, `t = s_i/(s_i−s_j)`. Cache by edge index: each point is shared by all cells touching the edge, giving a watertight mesh with no near-duplicate vertices.
3. **Per cell**: gather the cached points of the cell's edges that crossed (3 to 12 or so). If fewer than 3: skip (cell not cut). Their 3D position in the slice: build an orthonormal basis (u1,u2,u3) of the hyperplane (e.g. Gram–Schmidt from n and the 3 axes with the smallest |n| component, or a Householder reflection taking n to e_w; **keep the basis continuous across frames** to prevent the slice from flipping handedness or spinning, or choose it fixed and rotate the object instead). 3D coords = (p·u1,p·u2,p·u3).
4. The section polygon lies in the plane spanned within the hyperplane: its 3D normal is the projection of the cell normal onto the hyperplane: `m = n_c − (n_c·n)n` (normalise; skip if |m|<ε: cell parallel to the hyperplane, section degenerate). Sort the points by angle around their centroid in that plane (pick e1 = any in-plane unit vector, e2 = m×e1), and orient so that (e1×e2)=m for outward winding. Triangulate as a fan; vertex normal = m. Flat shading per cell colour is automatic and a nice cue: **colour = cell id**.
5. Non-convex shapes (the hypersphere's torus-like pieces, duocylinder) don't need this.

Alternative: compute all edge-crossing points then run a 3D convex hull; simpler to code but loses per-cell identity (colouring) and needs a hull library; fine for a prototype, and it is robust for convex sections since the section of a convex polytope is convex.

Pitfalls:
- **Degenerate planes**: hyperplane through a vertex, an edge, or coincident with a cell (cell-first: d = ±1 exactly): sections collapse; handle by nudging or skipping.
- **Winding/normal consistency**: sort angle direction must follow the 3D-projected cell normal, not the sign of w; otherwise lighting is inverted on half the faces.
- **Orientation of the basis**: n and −n produce mirror-image slices. A basis that flips when n crosses an axis gives mirroring jumps; use a Householder map or a fixed w-axis slice (n=e_w) with the *object* rotated.
- **Duplicated vertices**: floating-point intersection points from two edges meeting at a section vertex differ in the last digits: if classification is strict (no zeros) there are none, because a crossing lies strictly inside an edge.
- **Large cell counts**: 120-cell (120 cells, 1200 edges) and 600-cell (600 cells, 720 edges) are cheap on CPU (≈ 1–2 k edge tests per frame); fine in JS. 4-cliques → cells at startup, not per frame.
- **Precision**: use doubles in JS (default); float32 in shaders is ok for 600-cell but the golden-ratio edge lengths need a tolerance of ~1e-4 if done on the GPU.
- **Triangle thinness near degeneracy** (very small polygons near d≈R); clamp.
- **Z-fighting / transparency**: the sections of different cells share edges; use polygon offset or draw outlines separately.

---------------------------------------------------------------------------

## 5. "Aha" moments for an interactive piece

1. **Left hand → right hand.** Rotate a chiral 3D object (hand, or 3D "R" letter) lying in the w=0 hyperplane by π in the xw plane: it comes back with x→−x (mirror image) and w→−w. Show: the player picks the object up through w, turns it, sets it down. Flatland analogy: flip a flat "F" over through the third dimension to get its mirror. [mem, standard]
2. **Unlinking / untying.** Two linked rings in 3D (Hopf link) are separated by lifting one ring to w≠0, sliding it off, and bringing it back; a knot in 3D is unknotted by moving strands past each other through w (every 3D knot is trivial in 4D). Flatland analogy: two circles that cross (a "link" in 2D) are separated by lifting one into the third dimension. Implement as: each strand has a w(s) coordinate; two strands intersect in the 3D slice only if their w's match; draw w via colour/opacity. [mem; standard topology result: knots in R⁴ are trivial; rings: links in R³ are all trivial in R⁴]
3. **Taking something out of a closed box.** A coin inside a closed 3D box (all of its 3D shell present at w=0) is lifted to w=ε, translated sideways beyond the walls (walls only exist at w=0..thin), lowered. 2D analogy: a coin inside a closed square drawn in the plane can be lifted off the page and put down outside. Needs the container to have finite w-thickness.
4. **A 4D being sees the inside.** The "3D retina" (section 1): the 4D viewer's image of a 3D box includes the interior and the contents, as we see a flat figure's interior in 2D including a closed polygon's inside. Render as: slice through w a little above w=0 so the contents are visible while the shell is only a projection.
5. **Nets: 11 for the cube, 261 for the tesseract.** The cube count (11) is standard [mem]; the **261 distinct nets** of the tesseract (Turney 1984; each tiles 3D space) is [V-web, Wikipedia tesseract]. The Dalí cross: 4 cubes in a stack with 4 attached to the second-from-top [V-web]. Folding: in 3D the squares of a cube net hinge about **shared edges** (1D hinges) and rotate about those lines in 3D. In 4D, the cubes hinge about **shared square faces** (2D hinges) and rotate about those planes through 4D. Folding animation: each cube rotates about the plane of its shared face (rotation *about a plane* = rotation in the orthogonal 2D plane, section 2.1). Parameterise a net as a tree: each child cube hinged at one square face of its parent, with fold angle φ from 0 (flat) to π/2 (closed). **Tip**: a net's fold must keep adjacent cubes sharing the hinge face exactly; implement as parent transform × rotation about the hinge plane (2D reflection centre-of-face frame). Counting: nets = spanning trees of the cell-adjacency graph up to symmetry that unfold without overlap (Turney); not proven by me.
6. **Hopf fibration / Clifford torus.** S³ ∋ (z₁,z₂)∈ℂ², |z₁|²+|z₂|²=1. Hopf map h(z₁,z₂)=(2z₁z̄₂, |z₁|²−|z₂|²) ∈ S²⊂ℝ³. Fibres = the circles (e^{it}z₁, e^{it}z₂): any two fibres form a Hopf link; stereographic projection shows them as linked circles nested in tori. **Clifford torus**: |z₁|=|z₂|=1/√2 (flat, a square torus; it splits S³ in two solid tori). Parametrise (cosη e^{iξ₁}, sinη e^{iξ₂}) for fixed η=π/4 and ξ's in [0,2π). Banchoff's *Beyond the Third Dimension* chapter 6 §8 (stereographic projection) discusses the Clifford torus and the cyclides of Dupin that rotating S³ produces [V-web]. The exact formulas above are [mem], standard.
7. **Duocylinder.** Product of two discs: {x²+y²≤1}×{z²+w²≤1}, bounded by two solid tori that meet along the Clifford torus (flat, a 2-torus). Hyperplane w=c: a solid cylinder (radius 1, length 2√(1−c²) along z); hyperplane through the origin at angle: sections are cylinders, a lens, or a thickened-torus-like shape [?]. It rolls: the product of two circles can roll in two independent directions (xy and zw rotation planes). Good for "double rotation" intuition: points on the Clifford torus travel along helices.
8. **4D ball rolling.** A 3-sphere (hypersphere) slice is a sphere that grows and shrinks; a 4D ball rolling in w changes its slice radius √(R²−d²). Analogy: a ball rolling on a plane appears to a 1D Flatlander as a segment that grows and shrinks. Rolling in 4D (rotation + translation constraint) uses 6 angular degrees of freedom. Ten Bosch's N-dimensional rigid body dynamics paper (ACM TOG 2020) treats rotation in several planes at once [V-web, summary only].
9. **Perspective tesseract = cube within a cube.** Eye at (0,0,0,D) in front of a cell; project (x,y,z,w)→(x,y,z)·D/(D−w) (w<D). The near cube (w=+1) and far cube (w=−1) project to a big and small cube with the 8 'connector' edges between them (the 6 side cells become frustums) [V-web: the Wikipedia perspective description matches]. For D=3: scale 1.5 and 0.75. Schlegel version = eye very close to one cell.

---------------------------------------------------------------------------

## 6. What research says about learning 4D intuition

| Study | Venue | Finding | Notes |
|---|---|---|---|
| Aflalo & Graziano (2008) "Four-dimensional spatial reasoning in humans" | *J. Exp. Psychol.: Human Perception and Performance* 34(5): 1066–1077 | 5 adults practised navigating a 4D maze (projected on a 2D display, 4th dim shown with hot/cold labels and red→blue hue) for 15 min to 1 h a day over weeks, with feedback; they improved, then improved again after ~160 trials, and beat simulated 3D-only reasoning models on path integration (pointing back to the start). | [V-web via Frontiers 2019 review]. Criticised: task solvable with 3D info or algebra (Wang 2014a); navigation may rely on graphs (Chrastil & Warren 2014). |
| Ambinder, Wang, Crowell, Francis & Brinkmann (2009) "Human four-dimensional spatial intuition in virtual reality" | *Psychonomic Bulletin & Review* 16: 818–823, doi 10.3758/PBR.16.5.818 | 4 adults walked through successive slices of 4D tetrahedra in VR and judged vertex distances and surface orientations; judgments correlated with the true 4D values (R² 0.29–0.81), with minimal exposure and **no feedback**. | [V-web]. Length and angle are low-dimensional properties, so a lower-D strategy could explain them (Wang 2014a). |
| Wang (2014) "Human four-dimensional spatial judgments of hyper-volume" | *Spatial Cognition & Computation* | 3 adults rotated 4D objects about a chosen plane (the "rotation technique") and estimated hypervolume, an inherently 4D quantity; estimates correlated with truth (β 0.44–0.73), no feedback. | [V-web via review]. Frank (2014) questioned that hypervolume needs a 4D representation. |
| Miwa, Sakai & Hashimoto (2018) | *IEEE Trans. on Cognitive and Developmental Systems* | 12 participants per experiment explored a perspective-projected 4D hypercube (8 coloured cells, vanishing points drawn) for up to 3 h; 8/12 reached ≥70% on a navigation test, 7/12 on a "which colour is opposite" test; others dropped out or did poorly. | [V-web via review]. Colour and vanishing-point cues may have helped; large individual differences. |
| Frontiers mini-review (2019) | *Frontiers in Psychology* 10:3000 | Overview and caveats: tiny samples (3–12), low-dimensional cues may explain success, feedback may allow artefact strategies, no standard measures, possible critical periods. | [V-web]. |

What worked (from the above, plus design lessons): extended (hours) interactive exploration; navigation tasks with feedback; redundant cues (colour, vanishing points, slices in sequence); using motion/rotation (the Wang rotation technique). What did not clearly work: brief passive exposure; claims of true "4D intuition" are contested because the tasks can be solved with lower-D strategies; a minority of participants never improve. Other items I could not verify and did not search: Banchoff's own teaching experience with *Beyond the Third Dimension*, the eusebeia.dyndns.org 4D visualization site, Hoffmann/Hollands/ten Bosch user studies, MathWorld entries. Marc ten Bosch's 4D Toys/Miegakure is unreported as a study (no data) [V-web: existence only]. Also Davis et al. (1995) is anecdotal (mathematicians' reports) per the review.

---------------------------------------------------------------------------

## 7. Flags: not verified or soft

- Dihedral angles in the table (section 3) and all of 2.3's "left isoclinic by π = −I" remarks are [mem], standard.
- The quaternion matrices L(q), R(q) were derived by hand from the quaternion product; I did not run numeric tests. The "a+b / a−b angles" statement derives from the same algebra (hand-checked for l=e^{ua}, r̄=e^{−ub}).
- Section sequences for the tesseract were derived analytically and checked in code only for vertex/face counts at sample offsets, not the exact geometric shapes at each offset. The 16-cell cell-first and 24-cell intermediate shapes are named only partly; the 24-cell vertex-first 32-vertex shape is unnamed.
- Wikipedia's 120-cell page does not state which families use even permutations; I resolved this by code (even for the 96,96,192 families gave exactly 600 vertices, 1200 edges at constant radius).
- Cube nets = 11 and the Hopf/Clifford formulas, duocylinder sections, knot/link facts: [mem]. Banchoff and ten Bosch pages were only skimmed via search results, not read in full. eusebeia, MathWorld, John Baez were not consulted.
- Wikipedia fetches returned only the first ~100k characters of long pages (24-cell, 120-cell, 600-cell), so ring/cell-structure statements from those pages are partial.

## Sources
- https://en.wikipedia.org/wiki/Tesseract
- https://en.wikipedia.org/wiki/24-cell
- https://en.wikipedia.org/wiki/120-cell
- https://en.wikipedia.org/wiki/600-cell
- https://link.springer.com/article/10.3758%2FPBR.16.5.818
- https://www.frontiersin.org/articles/10.3389/fpsyg.2019.03000/full
- https://grazianolab.princeton.edu/publications/four-dimensional-spatial-reasoning-humans
- https://marctenbosch.com/news/?p=115
- https://www.math.brown.edu/tbanchof/Beyond3d/chapter6/section08.html
- https://www.wikipedia.org/wiki/Rotations_in_4D
