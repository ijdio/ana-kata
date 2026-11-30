// Hyperplane and plane sections of convex polytopes. Pure maths.
//
// Degeneracy rule (symbolic perturbation): a vertex whose signed distance is within EPS of the cutting
// hyperplane counts as being on the positive (w >= w0) side and a crossing at it is placed exactly on
// that vertex. This is equivalent to slicing at w0 - tiny, so every cell/face decision is consistent,
// the mesh stays watertight, and no duplicate points arise at a vertex, edge or face exactly on the plane.
// When the polytope only touches the plane (nothing strictly below it, or nothing strictly above it) the
// section has no volume and the result is empty.
import type { M4 } from './math4';
import type { Polytope, Solid } from './polytopes';

const EPS = 1e-9;

export interface SliceMesh {
  positions: Float32Array; // triangles, xyz
  normals: Float32Array; // flat, outward from the section solid
  edges: Float32Array; // outline segments, xyz pairs
  cell: Uint16Array; // per triangle: index of the cell it was cut from
}

interface Prep {
  nV: number;
  nE: number;
  cellEdges: number[][]; // edge indices inside each cell
  cellNormal: Float64Array; // 4 per cell, outward unit
  faceEdges: number[][]; // edge indices around each face
  maxTris: number;
  // scratch
  s: Float64Array;
  rx: Float64Array; ry: Float64Array; rz: Float64Array;
  neg: Uint8Array;
  ecross: Int32Array;
  stamp: Int32Array;
  pos: Float64Array;
  tri: Float32Array; nrm: Float32Array; cellOut: Uint16Array; seg: Float32Array;
  frame: number;
}
const preps = new WeakMap<Polytope, Prep>();

function prep(p: Polytope): Prep {
  let r = preps.get(p);
  if (r) return r;
  const nV = p.verts.length, nE = p.edges.length;
  const emap = new Map<number, number>();
  p.edges.forEach(([a, b], i) => { emap.set(a * nV + b, i); emap.set(b * nV + a, i); });
  const cellEdges = p.cellVerts.map((cv) => {
    const set = new Set(cv);
    const out: number[] = [];
    p.edges.forEach(([a, b], i) => { if (set.has(a) && set.has(b)) out.push(i); });
    return out;
  });
  const faceEdges = p.faces.map((f) => f.map((v, i) => emap.get(v * nV + f[(i + 1) % f.length])!));
  const cellNormal = new Float64Array(p.cells.length * 4);
  p.cellVerts.forEach((cv, ci) => {
    const o = p.verts[cv[0]];
    const basis: number[][] = [];
    for (const k of cv) {
      const v = [0, 1, 2, 3].map((i) => p.verts[k][i] - o[i]);
      for (const b of basis) { const d = v[0] * b[0] + v[1] * b[1] + v[2] * b[2] + v[3] * b[3]; for (let i = 0; i < 4; i++) v[i] -= d * b[i]; }
      const n = Math.hypot(v[0], v[1], v[2], v[3]);
      if (n > 1e-6) basis.push(v.map((x) => x / n));
      if (basis.length === 3) break;
    }
    let best: number[] | null = null, bn = 0;
    for (let a = 0; a < 4; a++) {
      const v = [0, 0, 0, 0]; v[a] = 1;
      for (const b of basis) { const d = b[a]; for (let i = 0; i < 4; i++) v[i] -= d * b[i]; }
      const n = Math.hypot(v[0], v[1], v[2], v[3]);
      if (n > bn) { bn = n; best = v; }
    }
    const n = best!.map((x) => x / bn);
    let c = 0;
    for (let i = 0; i < 4; i++) { let m = 0; for (const k of cv) m += p.verts[k][i] / cv.length; c += m * n[i]; }
    const sg = c < 0 ? -1 : 1;
    for (let i = 0; i < 4; i++) cellNormal[ci * 4 + i] = n[i] * sg;
  });
  let maxTris = 0;
  for (const ce of cellEdges) maxTris += ce.length;
  r = {
    nV, nE, cellEdges, cellNormal, faceEdges, maxTris,
    s: new Float64Array(nV), rx: new Float64Array(nV), ry: new Float64Array(nV), rz: new Float64Array(nV),
    neg: new Uint8Array(nV), ecross: new Int32Array(nE), stamp: new Int32Array(nE + nV).fill(-1),
    pos: new Float64Array((nE + nV) * 3),
    tri: new Float32Array(maxTris * 9), nrm: new Float32Array(maxTris * 9), cellOut: new Uint16Array(maxTris),
    seg: new Float32Array(p.faces.length * 6),
    frame: 0,
  };
  preps.set(p, r);
  return r;
}

const EMPTY = (): SliceMesh => ({
  positions: new Float32Array(0), normals: new Float32Array(0), edges: new Float32Array(0), cell: new Uint16Array(0),
});

const ids = new Int32Array(128);
const ang = new Float64Array(128);

/** Section of the rotated polytope (vertices = rot * verts) with the hyperplane w = w0, as a 3D mesh. */
export function sliceW(p: Polytope, rot: M4, w0: number): SliceMesh {
  const P = prep(p);
  const { nV, nE, s, rx, ry, rz, neg, ecross, stamp, pos } = P;
  const frame = ++P.frame;
  let maxS = -Infinity, anyNeg = false;
  for (let i = 0; i < nV; i++) {
    const v = p.verts[i];
    rx[i] = rot[0] * v[0] + rot[1] * v[1] + rot[2] * v[2] + rot[3] * v[3];
    ry[i] = rot[4] * v[0] + rot[5] * v[1] + rot[6] * v[2] + rot[7] * v[3];
    rz[i] = rot[8] * v[0] + rot[9] * v[1] + rot[10] * v[2] + rot[11] * v[3];
    const d = rot[12] * v[0] + rot[13] * v[1] + rot[14] * v[2] + rot[15] * v[3] - w0;
    s[i] = d;
    neg[i] = d < -EPS ? 1 : 0;
    if (neg[i]) anyNeg = true;
    if (d > maxS) maxS = d;
  }
  if (!anyNeg || maxS <= EPS) return EMPTY();

  for (let e = 0; e < nE; e++) {
    const [a, b] = p.edges[e];
    if (neg[a] === neg[b]) { ecross[e] = -1; continue; }
    const pe = neg[a] ? b : a;
    if (s[pe] <= EPS) {
      const id = nE + pe;
      ecross[e] = id;
      if (stamp[id] !== frame) { stamp[id] = frame; pos[id * 3] = rx[pe]; pos[id * 3 + 1] = ry[pe]; pos[id * 3 + 2] = rz[pe]; }
    } else {
      ecross[e] = e;
      const t = s[a] / (s[a] - s[b]);
      pos[e * 3] = rx[a] + t * (rx[b] - rx[a]);
      pos[e * 3 + 1] = ry[a] + t * (ry[b] - ry[a]);
      pos[e * 3 + 2] = rz[a] + t * (rz[b] - rz[a]);
      stamp[e] = frame;
    }
  }

  const { tri, nrm, cellOut } = P;
  let nt = 0;
  const nCells = p.cells.length;
  for (let c = 0; c < nCells; c++) {
    let n = 0;
    for (const e of P.cellEdges[c]) {
      const id = ecross[e];
      if (id < 0) continue;
      let dup = false;
      for (let k = 0; k < n; k++) if (ids[k] === id) { dup = true; break; }
      if (!dup) ids[n++] = id;
    }
    if (n < 3) continue;
    const N = P.cellNormal;
    const mx = rot[0] * N[c * 4] + rot[1] * N[c * 4 + 1] + rot[2] * N[c * 4 + 2] + rot[3] * N[c * 4 + 3];
    const my = rot[4] * N[c * 4] + rot[5] * N[c * 4 + 1] + rot[6] * N[c * 4 + 2] + rot[7] * N[c * 4 + 3];
    const mz = rot[8] * N[c * 4] + rot[9] * N[c * 4 + 1] + rot[10] * N[c * 4 + 2] + rot[11] * N[c * 4 + 3];
    const ml = Math.hypot(mx, my, mz);
    if (ml < 1e-9) continue;
    const nx = mx / ml, ny = my / ml, nz = mz / ml;
    let cx = 0, cy = 0, cz = 0;
    for (let k = 0; k < n; k++) { cx += pos[ids[k] * 3]; cy += pos[ids[k] * 3 + 1]; cz += pos[ids[k] * 3 + 2]; }
    cx /= n; cy /= n; cz /= n;
    // in-plane basis e1, e2 = m x e1 (counter-clockwise seen from outside)
    let ex = pos[ids[0] * 3] - cx, ey = pos[ids[0] * 3 + 1] - cy, ez = pos[ids[0] * 3 + 2] - cz;
    const dn = ex * nx + ey * ny + ez * nz;
    ex -= dn * nx; ey -= dn * ny; ez -= dn * nz;
    const el = Math.hypot(ex, ey, ez);
    if (el < 1e-12) continue;
    ex /= el; ey /= el; ez /= el;
    const fx = ny * ez - nz * ey, fy = nz * ex - nx * ez, fz = nx * ey - ny * ex;
    for (let k = 0; k < n; k++) {
      const dx = pos[ids[k] * 3] - cx, dy = pos[ids[k] * 3 + 1] - cy, dz = pos[ids[k] * 3 + 2] - cz;
      ang[k] = Math.atan2(dx * fx + dy * fy + dz * fz, dx * ex + dy * ey + dz * ez);
    }
    for (let i = 1; i < n; i++) {
      const a = ang[i], id = ids[i];
      let j = i - 1;
      while (j >= 0 && ang[j] > a) { ang[j + 1] = ang[j]; ids[j + 1] = ids[j]; j--; }
      ang[j + 1] = a; ids[j + 1] = id;
    }
    const o0 = ids[0] * 3;
    for (let k = 1; k < n - 1; k++) {
      const o1 = ids[k] * 3, o2 = ids[k + 1] * 3;
      const ax = pos[o1] - pos[o0], ay = pos[o1 + 1] - pos[o0 + 1], az = pos[o1 + 2] - pos[o0 + 2];
      const bx = pos[o2] - pos[o0], by = pos[o2 + 1] - pos[o0 + 1], bz = pos[o2 + 2] - pos[o0 + 2];
      const kx = ay * bz - az * by, ky = az * bx - ax * bz, kz = ax * by - ay * bx;
      if (kx * kx + ky * ky + kz * kz < 1e-24) continue;
      const b = nt * 9;
      for (let q = 0; q < 3; q++) {
        const o = q === 0 ? o0 : q === 1 ? o1 : o2;
        tri[b + q * 3] = pos[o]; tri[b + q * 3 + 1] = pos[o + 1]; tri[b + q * 3 + 2] = pos[o + 2];
        nrm[b + q * 3] = nx; nrm[b + q * 3 + 1] = ny; nrm[b + q * 3 + 2] = nz;
      }
      cellOut[nt++] = c;
    }
  }

  // outline: every 2D face that the hyperplane cuts in a proper segment
  const seg = P.seg;
  let ns = 0;
  for (let f = 0; f < P.faceEdges.length; f++) {
    let a = -1, b = -1, bad = false;
    for (const e of P.faceEdges[f]) {
      const id = ecross[e];
      if (id < 0 || id === a || id === b) continue;
      if (a < 0) a = id; else if (b < 0) b = id; else { bad = true; break; }
    }
    if (bad || a < 0 || b < 0) continue;
    seg.set(pos.subarray(a * 3, a * 3 + 3), ns * 6);
    seg.set(pos.subarray(b * 3, b * 3 + 3), ns * 6 + 3);
    ns++;
  }
  return {
    positions: tri.slice(0, nt * 9),
    normals: nrm.slice(0, nt * 9),
    edges: seg.slice(0, ns * 6),
    cell: cellOut.slice(0, nt),
  };
}

/** Radius of the section of a hypersphere of radius R by w = w0. */
export function sphereSliceRadius(R: number, w0: number): number {
  return Math.sqrt(Math.max(0, R * R - w0 * w0));
}

/**
 * Section of a convex 3D solid, rotated by rot3 (the upper-left 3x3 of an M4; w untouched), with the plane
 * y = h. Each loop is a closed polygon of [x, z] points, counter-clockwise in the (x, z) plane (positive
 * signed area). Empty when the plane only touches the solid.
 */
export function slicePlane(s: Solid, rot3: M4, h: number): { loops: [number, number][][] } {
  const n = s.verts.length;
  const rx = new Float64Array(n), ry = new Float64Array(n), rz = new Float64Array(n);
  const neg = new Uint8Array(n);
  let anyNeg = false, maxS = -Infinity;
  for (let i = 0; i < n; i++) {
    const v = s.verts[i];
    rx[i] = rot3[0] * v[0] + rot3[1] * v[1] + rot3[2] * v[2];
    ry[i] = rot3[4] * v[0] + rot3[5] * v[1] + rot3[6] * v[2] - h;
    rz[i] = rot3[8] * v[0] + rot3[9] * v[1] + rot3[10] * v[2];
    neg[i] = ry[i] < -EPS ? 1 : 0;
    if (neg[i]) anyNeg = true;
    if (ry[i] > maxS) maxS = ry[i];
  }
  if (!anyNeg || maxS <= EPS) return { loops: [] };
  const pts: [number, number][] = [];
  const cross = new Map<number, number>(); // edge key -> point index
  const pointFor = (a: number, b: number): number => {
    const pe = neg[a] ? b : a;
    let key: number, x: number, z: number;
    if (ry[pe] <= EPS) { key = -1 - pe; x = rx[pe]; z = rz[pe]; }
    else { key = Math.min(a, b) * n + Math.max(a, b); const t = ry[a] / (ry[a] - ry[b]); x = rx[a] + t * (rx[b] - rx[a]); z = rz[a] + t * (rz[b] - rz[a]); }
    let k = cross.get(key);
    if (k === undefined) { k = pts.length; pts.push([x, z]); cross.set(key, k); }
    return k;
  };
  const adj = new Map<number, number[]>();
  for (const f of s.faces) {
    let a = -1, b = -1;
    for (let i = 0; i < f.length; i++) {
      const u = f[i], v = f[(i + 1) % f.length];
      if (neg[u] === neg[v]) continue;
      const k = pointFor(u, v);
      if (k === a || k === b) continue;
      if (a < 0) a = k; else b = k;
    }
    if (a < 0 || b < 0) continue;
    (adj.get(a) ?? adj.set(a, []).get(a)!).push(b);
    (adj.get(b) ?? adj.set(b, []).get(b)!).push(a);
  }
  const loops: [number, number][][] = [];
  const used = new Set<number>();
  for (const start of adj.keys()) {
    if (used.has(start)) continue;
    const loop: number[] = [start];
    used.add(start);
    let prev = -1, cur = start;
    for (;;) {
      const next = adj.get(cur)!.find((q) => q !== prev && !used.has(q));
      if (next === undefined) break;
      loop.push(next); used.add(next); prev = cur; cur = next;
    }
    if (loop.length < 3) continue;
    let area = 0;
    for (let i = 0; i < loop.length; i++) {
      const p = pts[loop[i]], q = pts[loop[(i + 1) % loop.length]];
      area += p[0] * q[1] - q[0] * p[1];
    }
    if (area < 0) loop.reverse();
    loops.push(loop.map((i) => [pts[i][0], pts[i][1]] as [number, number]));
  }
  return { loops };
}
