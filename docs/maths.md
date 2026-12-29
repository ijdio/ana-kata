# Pure maths API (`src/engine/math4|polytopes|slice|net.ts`)

All pure, no DOM. Matrices are row-major `Float64Array(16)` acting on column vectors. Axes X,Y,Z,W = 0..3.

## math4
- `identity()`, `transpose(m)`, `mul(a,b)` (b first), `apply(m,v)`.
- `rotPlane(i,j,theta)`: e_i -> cos e_i + sin e_j.
- `orthonormalize(m)`: Gram-Schmidt on rows.
- `rotToward(m,target,t)`: smoothstep-eased short-way interpolation, t clamped to 0..1. `rotSlerp` is the same with linear t. Both handle double rotations through a quaternion-pair split, and stay orthogonal.
- `project(v,mode,d?)`: persp/stereo = xyz*d/(d-w) (default d 3 / 1; denominator clamped), ortho drops w.
- `dot4`, `dist` small helpers.

## polytopes
- `tesseract() cell5() cell16() cell24() cell600() cell120()`: lazily built, cached (same object each call). Circumradius 1.
  Cold build: 120-cell about 250 ms, 600-cell about 60 ms.
- Tesseract is (+-1/2)^4: vertex i has x_a = +1/2 iff bit a of i is set; cell `2a + (s>0)` is the cell with outward normal s*e_a.
- `faces` are ordered loops (4D orientation arbitrary); `cells[i]` lists face indices, `cellVerts[i]` vertex indices.
- `tetrahedron() cube() octahedron() icosahedron() dodecahedron()`: `Solid`, circumradius 1, faces are loops counter-clockwise seen from outside.
- `embed(solid, w=0)` -> `{verts: V4[], edges, faces}` (no cells).

## slice
- `sliceW(p, rot, w0)` -> `{positions, normals, edges, cell}`. Cuts `rot * verts` with w = w0; output xyz are the rotated xyz.
  Triangles wind counter-clockwise seen from outside; `normals` outward; `cell[i]` is the cell index of triangle i; `edges` are outline segments (xyz pairs), one per cut 2-face.
  Vertices within 1e-9 of the plane count as w >= w0 (no flicker, watertight). If the polytope only touches the plane the result is empty (all arrays length 0).
  Returned arrays are fresh copies, safe to keep. Measured: 120-cell 0.06 ms, 600-cell 0.11 ms per call on a Legion Go 2.
- `slicePlane(solid, rot3, h)` -> `{loops}`; rot3 is an M4 whose upper-left 3x3 rotates xyz. Loops of `[x,z]`, counter-clockwise (positive area); empty at a tangent plane.
- `sphereSliceRadius(R, w0)`.

## net
Cell/face numbering: index `2a + (s>0)` is outward normal s*e_a (tesseract a=X..W, cube a=X..Z).
- `foldTesseract(t)` -> `{cells: V4[][], hinges}`. t in 0..1. t=0: cross of 8 unit cubes flat in w=0 (column of four along y: top, +y, base, -y; the four others on the base cube's x and z faces). t=1: exactly `tesseract()`, `cells[i][k] = verts[cellVerts[i][k]]`. Every hinged cell turns 90 deg in (hinge-normal axis, w); the far (top) cell hinges on +y, 180 deg total. The whole net also slides -t/2 in w so the base cell (cell 6) ends where `tesseract()` has it.
- `foldCube(t)` -> `{faces: V3[][], hinges}`: same one dimension down, flat in y=0 at t=0, the cube (+-1/2)^3 at t=1. Face loops of 4. Column of the cross along z.
- `Hinge = {cell, parent, center, plane, angle}`: `center` is a point on the hinge in the current pose.
- Rolling. `cubeRoll(pos?)` (floor y=0, pos = [x,z]) and `tesseractRoll(pos?)` (floor hyperplane w=0, pos = [x,y,z]) give a `RollState {dim, pos, orient, down}`. Body is centred (+-1/2)^n; its footprint is the unit square/cube `[pos, pos+1]`, centre = pos+1/2 and up-coordinate 1/2. World point of body point p: `center + orient*p`.
- `roll(state, dir)` -> `{state, anim}`. dir = 2k + (negative?1:0), k indexing floor axes (cube: +x,-x,+z,-z = 0..3; tesseract: +x,-x,+y,-y,+z,-z = 0..5). `oppositeDir(d)` = d^1 undoes it exactly (orientation is kept as exact integer matrices). `rollDirections(dim)`.
- `anim = {pivot, plane:[up,axis], angle:+-pi/2, dir}`; `rollPose(stateBefore, anim, a)` -> `{center, orient}` for a in 0..1 (body stays on/above the floor throughout).
- `footprint(state)` -> `{lo, hi, cell}` (floor box and the id of the body cell/face resting there); `downCell(state)` recomputes it from orient.
