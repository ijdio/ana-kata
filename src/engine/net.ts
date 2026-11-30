// Unfolding (nets) and rolling, for the cube (one dimension down) and the tesseract. Pure maths.
//
// Conventions. Cell indices follow tesseract(): cell 2a + (s > 0) is the cell whose outward normal is
// s * e_a, for a = X, Y, Z, W. The cube uses the same rule with a = X, Y, Z (faces 0..5).
import { identity, mul, type M4, type V3, type V4 } from './math4';
import { tesseract } from './polytopes';

interface Spec {
  n: number; // space dimension (3 or 4)
  up: number; // axis the net folds toward (cube: Y, tesseract: W)
  free: number[]; // axes along which a cell extends
  column: number; // axis of the 4-long column of the cross
}
const SPEC3: Spec = { n: 3, up: 1, free: [0, 2], column: 2 };
const SPEC4: Spec = { n: 4, up: 3, free: [0, 1, 2], column: 1 };

export interface Hinge {
  cell: number; // the cell that turns
  parent: number; // the cell it is hinged on
  center: number[]; // centre of the hinge face (a square for the tesseract, an edge midpoint for the cube), current pose
  plane: [number, number]; // the turning plane: (in-space hinge normal axis, fold axis)
  angle: number; // current signed fold angle of this hinge
}

interface Step { pivot: number[]; axis: number; sign: number }
interface FlatCell { id: number; center: number[]; chain: Step[] } // chain[0] is applied first

function flatCells(sp: Spec): FlatCell[] {
  const e = (a: number, k: number): number[] => { const v = new Array(sp.n).fill(0); v[a] = k; return v; };
  const out: FlatCell[] = [{ id: 2 * sp.up, center: e(sp.up, 0), chain: [] }];
  for (const a of sp.free)
    for (const s of [-1, 1])
      out.push({ id: 2 * a + (s > 0 ? 1 : 0), center: e(a, s), chain: [{ pivot: e(a, s / 2), axis: a, sign: s }] });
  out.push({
    id: 2 * sp.up + 1,
    center: e(sp.column, 2),
    chain: [
      { pivot: e(sp.column, 1.5), axis: sp.column, sign: 1 },
      { pivot: e(sp.column, 0.5), axis: sp.column, sign: 1 },
    ],
  });
  return out.sort((p, q) => p.id - q.id);
}

function flatVerts(sp: Spec, c: FlatCell): number[][] {
  const out: number[][] = [];
  for (let m = 0; m < 1 << sp.free.length; m++) {
    const v = c.center.slice();
    sp.free.forEach((a, k) => { v[a] += m >> k & 1 ? 0.5 : -0.5; });
    out.push(v);
  }
  return out;
}

function trig(t: number): [number, number] {
  if (t <= 0) return [1, 0];
  if (t >= 1) return [0, 1];
  const a = t * Math.PI / 2;
  return [Math.cos(a), Math.sin(a)];
}

function rotateAbout(p: number[], st: Step, up: number, c: number, s: number): number[] {
  const q = p.slice();
  const di = p[st.axis] - st.pivot[st.axis], dj = p[up] - st.pivot[up];
  const sn = s * st.sign;
  q[st.axis] = st.pivot[st.axis] + c * di - sn * dj;
  q[up] = st.pivot[up] + sn * di + c * dj;
  return q;
}

function foldPoint(sp: Spec, chain: Step[], p: number[], t: number): number[] {
  const [c, s] = trig(t);
  let q = p;
  for (const st of chain) q = rotateAbout(q, st, sp.up, c, s);
  q = q.slice();
  q[sp.up] -= t / 2; // keeps the base cell at its tesseract/cube position when t = 1
  return q;
}

function hingesAt(sp: Spec, cells: FlatCell[], t: number): Hinge[] {
  const out: Hinge[] = [];
  for (const c of cells) {
    if (!c.chain.length) continue;
    const st = c.chain[0];
    const parentChain = c.chain.slice(1);
    const parent = parentChain.length ? 2 * sp.column + 1 : 2 * sp.up;
    out.push({
      cell: c.id,
      parent,
      center: foldPoint(sp, parentChain, st.pivot, t),
      plane: [st.axis, sp.up],
      angle: st.sign * Math.min(1, Math.max(0, t)) * Math.PI / 2,
    });
  }
  return out;
}

const folds = new Map<Spec, { cells: FlatCell[]; order: number[][] }>();
function foldSetup(sp: Spec) {
  let f = folds.get(sp);
  if (f) return f;
  const cells = flatCells(sp);
  const order: number[][] = [];
  const tess = sp.n === 4 ? tesseract() : null;
  for (const c of cells) {
    const fv = flatVerts(sp, c);
    if (tess) {
      // order each cell's vertices like tesseract().cellVerts so cells[i][k] -> verts[cellVerts[i][k]]
      const final = fv.map((v) => foldPoint(sp, c.chain, v, 1));
      order.push(tess.cellVerts[c.id].map((vi) => {
        const tv = tess.verts[vi];
        return final.findIndex((q) => q.every((x, i) => Math.abs(x - tv[i]) < 1e-9));
      }));
    } else {
      order.push([0, 1, 3, 2]); // loop order of a square from bit-order corners
    }
  }
  f = { cells, order };
  folds.set(sp, f);
  return f;
}

function fold(sp: Spec, t: number) {
  const tt = Math.min(1, Math.max(0, t));
  const { cells, order } = foldSetup(sp);
  const out = cells.map((c, i) => {
    const fv = flatVerts(sp, c);
    return order[i].map((k) => foldPoint(sp, c.chain, fv[k], tt));
  });
  return { out, hinges: hingesAt(sp, cells, tt) };
}

/**
 * The cross-shaped net of the tesseract folding up. t = 0: flat in w = -t/2 = 0, a cross of 8 unit cubes
 * (column of four along y: top, +y, base, -y; the other four on the base cube's x and z faces).
 * t = 1: exactly tesseract() ((+-1/2)^4, edge 1): cells[i][k] = tesseract().verts[tesseract().cellVerts[i][k]].
 * Cell i follows the tesseract() cell numbering. Each cell hinges about a shared square face by turning
 * through 90 deg in the plane (hinge normal axis, w); the top cell hinges on the +y cell and turns 180 deg in total.
 * The whole thing also slides by -t/2 in w so the base cell ends where tesseract() has it.
 */
export function foldTesseract(t: number): { cells: V4[][]; hinges: Hinge[] } {
  const { out, hinges } = fold(SPEC4, t);
  return { cells: out as V4[][], hinges };
}

/**
 * Same one dimension down: the six squares of a cube, a cross lying flat at t = 0 (y = 0) folding to the
 * cube (+-1/2)^3 (edge 1) at t = 1. faces[i] is a square loop (4 vertices) for face i = 2a + (s > 0),
 * i.e. outward normal s * e_a; the base is face 2 (y-). Hinges are the cube's edges. The column of the cross
 * runs along z.
 */
export function foldCube(t: number): { faces: V3[][]; hinges: Hinge[] } {
  const { out, hinges } = fold(SPEC3, t);
  return { faces: out as V3[][], hinges };
}

// ---------------------------------------------------------------- rolling

export interface RollState {
  dim: 3 | 4; // 3: a cube on the plane y = 0; 4: a tesseract on the hyperplane w = 0
  pos: number[]; // integer lattice position of the footprint's low corner, along the floor axes (cube: x, z; tesseract: x, y, z)
  orient: M4; // body -> world rotation (integer entries), applied to body coordinates centred on the body
  down: number; // body cell (face) resting on the floor: 2a + (s > 0) in body coordinates
}

export interface RollAnim {
  pivot: V4; // a point on the hinge (centre of the face/edge being rolled over)
  plane: [number, number]; // turns axis plane[0] (up) toward axis plane[1] (the rolling direction axis)
  angle: number; // final signed angle: +-pi/2. At fraction a use angle * a
  dir: number;
}

const floorAxes = (dim: 3 | 4): number[] => (dim === 3 ? [0, 2] : [0, 1, 2]);
const upAxis = (dim: 3 | 4): number => (dim === 3 ? 1 : 3);

/** Number of rolling directions: 4 for the cube, 6 for the tesseract. dir = 2k + (negative ? 1 : 0), k indexing floor axes. */
export const rollDirections = (dim: 3 | 4): number => 2 * floorAxes(dim).length;
/** The direction that undoes dir. */
export const oppositeDir = (dir: number): number => dir ^ 1;

export function startRoll(dim: 3 | 4, pos?: number[]): RollState {
  return { dim, pos: pos ? pos.slice() : floorAxes(dim).map(() => 0), orient: identity(), down: 2 * upAxis(dim) };
}
export const cubeRoll = (pos?: number[]): RollState => startRoll(3, pos);
export const tesseractRoll = (pos?: number[]): RollState => startRoll(4, pos);

function rot90(i: number, j: number, sign: number): M4 {
  const m = identity();
  m[i * 4 + i] = 0; m[j * 4 + j] = 0;
  m[i * 4 + j] = -sign; m[j * 4 + i] = sign;
  return m;
}
const roundM = (m: M4): M4 => m.map((x) => { const r = Math.round(x); return r === 0 ? 0 : r; });

/** Where the body's centre is in the world. */
export function rollCenter(st: RollState): V4 {
  const c: V4 = [0, 0, 0, 0];
  const fa = floorAxes(st.dim);
  fa.forEach((a, k) => { c[a] = st.pos[k] + 0.5; });
  c[upAxis(st.dim)] = 0.5;
  return c;
}

/** The body cell currently on the floor, computed from the orientation. */
export function downCell(st: RollState): number {
  const u = upAxis(st.dim);
  for (let a = 0; a < st.dim; a++) {
    const v = st.orient[u * 4 + a]; // body axis a expressed on the world up axis: (orient^T)(e_up) component
    if (v === -1 || v === 1) return 2 * a + (v < 0 ? 1 : 0);
  }
  return st.down;
}

/** The footprint on the floor: lo..hi unit square (cube) or unit cube (tesseract), and the id of what rests there. */
export function footprint(st: RollState): { lo: number[]; hi: number[]; cell: number } {
  return { lo: st.pos.slice(), hi: st.pos.map((x) => x + 1), cell: st.down };
}

/** Roll over the face (edge) in direction dir. Returns the next state and the data for a continuous animation. */
export function roll(st: RollState, dir: number): { state: RollState; anim: RollAnim } {
  const fa = floorAxes(st.dim), u = upAxis(st.dim);
  const k = dir >> 1, sgn = dir & 1 ? -1 : 1, axis = fa[k];
  const c = rollCenter(st);
  const pivot: V4 = [c[0], c[1], c[2], c[3]];
  pivot[axis] += sgn * 0.5;
  pivot[u] = 0;
  // the up axis turns toward the rolling direction: e_up -> sgn * e_axis
  const R = rot90(u, axis, sgn);
  const orient = roundM(mul(R, st.orient));
  const pos = st.pos.slice();
  pos[k] += sgn;
  const next: RollState = { dim: st.dim, pos, orient, down: 0 };
  next.down = downCell(next);
  return { state: next, anim: { pivot, plane: [u, axis], angle: sgn * Math.PI / 2, dir } };
}

/**
 * Pose partway through a roll a in 0..1 (the pre-roll state st is the starting pose): world position of a
 * body-frame point p is  centre + orient * p  with the returned centre and orient.
 */
export function rollPose(st: RollState, anim: RollAnim, a: number): { center: V4; orient: M4 } {
  const th = anim.angle * Math.min(1, Math.max(0, a));
  const m = identity();
  const [i, j] = anim.plane;
  const cs = Math.cos(th), sn = Math.sin(th);
  m[i * 4 + i] = cs; m[j * 4 + j] = cs; m[i * 4 + j] = -sn; m[j * 4 + i] = sn;
  const c = rollCenter(st);
  const d = [c[0] - anim.pivot[0], c[1] - anim.pivot[1], c[2] - anim.pivot[2], c[3] - anim.pivot[3]];
  const center: V4 = [0, 0, 0, 0];
  for (let r = 0; r < 4; r++) center[r] = anim.pivot[r] + m[r * 4] * d[0] + m[r * 4 + 1] * d[1] + m[r * 4 + 2] * d[2] + m[r * 4 + 3] * d[3];
  return { center, orient: mul(m, st.orient) };
}
