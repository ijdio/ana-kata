// The six regular polychora and five Platonic solids, generated from coordinates. Pure maths.
import type { V3, V4 } from './math4';

export interface Polytope {
  name: string;
  verts: V4[]; // circumradius 1 (tesseract = (+-1/2)^4, edge 1)
  edges: [number, number][];
  faces: number[][]; // ordered vertex loops (orientation in 4D is arbitrary)
  cells: number[][]; // face indices of each cell
  cellVerts: number[][]; // vertex indices of each cell
}
export interface Solid {
  name: string;
  verts: V3[];
  edges: [number, number][];
  faces: number[][]; // ordered loops, counter-clockwise seen from outside
}

const PHI = (1 + Math.sqrt(5)) / 2;
const EPS = 1e-6;

type Vec = number[];
const sub = (a: Vec, b: Vec): Vec => a.map((x, i) => x - b[i]);
const dotv = (a: Vec, b: Vec): number => a.reduce((s, x, i) => s + x * b[i], 0);
const norm = (a: Vec): number => Math.sqrt(dotv(a, a));
const scale = (a: Vec, k: number): Vec => a.map((x) => x * k);
const centroid = (vs: Vec[]): Vec => {
  const c = new Array(vs[0].length).fill(0);
  for (const v of vs) for (let i = 0; i < c.length; i++) c[i] += v[i] / vs.length;
  return c;
};

/** Edges = all pairs at the minimum pairwise distance. */
function findEdges(verts: Vec[]): [number, number][] {
  let dmin = Infinity;
  for (let i = 0; i < verts.length; i++)
    for (let j = i + 1; j < verts.length; j++) {
      const d = norm(sub(verts[i], verts[j]));
      if (d < dmin) dmin = d;
    }
  const out: [number, number][] = [];
  for (let i = 0; i < verts.length; i++)
    for (let j = i + 1; j < verts.length; j++)
      if (norm(sub(verts[i], verts[j])) < dmin * (1 + 1e-6)) out.push([i, j]);
  return out;
}

function adjacency(n: number, edges: [number, number][]): number[][] {
  const adj: number[][] = Array.from({ length: n }, () => []);
  for (const [a, b] of edges) { adj[a].push(b); adj[b].push(a); }
  return adj;
}

/** Faces (supporting planar polygons made of edges) of one convex cell, as unordered vertex sets. */
function cellFaceSets(verts: Vec[], cell: number[], adj: number[][]): number[][] {
  const inCell = new Set(cell);
  const cc = centroid(cell.map((i) => verts[i]));
  const seen = new Set<string>();
  const out: number[][] = [];
  for (const b of cell) {
    const nb = adj[b].filter((x) => inCell.has(x));
    for (let i = 0; i < nb.length; i++)
      for (let j = i + 1; j < nb.length; j++) {
        const e1 = sub(verts[nb[i]], verts[b]);
        const l1 = norm(e1);
        const u1 = scale(e1, 1 / l1);
        let e2 = sub(verts[nb[j]], verts[b]);
        e2 = sub(e2, scale(u1, dotv(e2, u1)));
        const l2 = norm(e2);
        if (l2 < EPS) continue;
        const u2 = scale(e2, 1 / l2);
        const plane: number[] = [];
        for (const s of cell) {
          let r = sub(verts[s], verts[b]);
          r = sub(sub(r, scale(u1, dotv(r, u1))), scale(u2, dotv(r, u2)));
          if (norm(r) < EPS) plane.push(s);
        }
        const key = plane.slice().sort((p, q) => p - q).join(',');
        if (seen.has(key)) continue;
        seen.add(key);
        // supporting? every cell vertex on the inner side of the face, within the cell's own space
        const fc = centroid(plane.map((s) => verts[s]));
        let u = sub(fc, cc);
        u = sub(sub(u, scale(u1, dotv(u, u1))), scale(u2, dotv(u, u2)));
        const un = norm(u);
        if (un < EPS) continue;
        let ok = true;
        for (const s of cell) if (dotv(sub(verts[s], fc), u) > EPS * un) { ok = false; break; }
        if (ok) out.push(plane);
      }
  }
  return out;
}

/** Order a planar vertex set into a loop. */
function orderLoop(verts: Vec[], set: number[]): number[] {
  const fc = centroid(set.map((i) => verts[i]));
  const u1 = scale(sub(verts[set[0]], fc), 1 / norm(sub(verts[set[0]], fc)));
  let e2 = sub(verts[set[1]], fc);
  e2 = sub(e2, scale(u1, dotv(e2, u1)));
  const u2 = scale(e2, 1 / norm(e2));
  return set
    .map((i) => {
      const d = sub(verts[i], fc);
      return { i, a: Math.atan2(dotv(d, u2), dotv(d, u1)) };
    })
    .sort((p, q) => p.a - q.a)
    .map((o) => o.i);
}

function build(name: string, verts: V4[], cellVerts: number[][], edges?: [number, number][]): Polytope {
  const E = edges ?? findEdges(verts);
  const adj = adjacency(verts.length, E);
  const faceIndex = new Map<string, number>();
  const faces: number[][] = [];
  const cells: number[][] = [];
  for (const cv of cellVerts) {
    const fi: number[] = [];
    for (const set of cellFaceSets(verts, cv, adj)) {
      const key = set.slice().sort((p, q) => p - q).join(',');
      let idx = faceIndex.get(key);
      if (idx === undefined) {
        idx = faces.length;
        faceIndex.set(key, idx);
        faces.push(orderLoop(verts, set));
      }
      fi.push(idx);
    }
    cells.push(fi);
  }
  return { name, verts, edges: E, faces, cells, cellVerts };
}

/** Cell = vertices maximising n.v, for each facet normal n. */
function cellsByNormals(verts: Vec[], normals: Vec[]): number[][] {
  return normals.map((n) => {
    let m = -Infinity;
    for (const v of verts) m = Math.max(m, dotv(n, v));
    const out: number[] = [];
    verts.forEach((v, i) => { if (dotv(n, v) > m - 1e-7) out.push(i); });
    return out;
  });
}

function evenPerms(): number[][] {
  const out: number[][] = [];
  const rec = (cur: number[], rest: number[]) => {
    if (!rest.length) {
      let inv = 0;
      for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) if (cur[i] > cur[j]) inv++;
      if (inv % 2 === 0) out.push(cur);
      return;
    }
    rest.forEach((r, k) => rec([...cur, r], rest.filter((_, q) => q !== k)));
  };
  rec([], [0, 1, 2, 3]);
  return out;
}

function signs4(): number[][] {
  const out: number[][] = [];
  for (let m = 0; m < 16; m++) out.push([0, 1, 2, 3].map((b) => (m >> b & 1 ? 1 : -1)));
  return out;
}

// ---------------- the six ----------------
let c5: Polytope | undefined, c8: Polytope | undefined, c16: Polytope | undefined;
let c24: Polytope | undefined, c120: Polytope | undefined, c600: Polytope | undefined;

export function cell5(): Polytope {
  if (c5) return c5;
  const s5 = Math.sqrt(5), R = 4 / s5;
  const raw: V4[] = [
    [1, 1, 1, -1 / s5],
    [1, -1, -1, -1 / s5],
    [-1, 1, -1, -1 / s5],
    [-1, -1, 1, -1 / s5],
    [0, 0, 0, s5 - 1 / s5],
  ];
  const verts = raw.map((v) => v.map((x) => x / R) as V4);
  const cv = [0, 1, 2, 3, 4].map((k) => [0, 1, 2, 3, 4].filter((i) => i !== k));
  return (c5 = build('5-cell', verts, cv));
}

export function tesseract(): Polytope {
  if (c8) return c8;
  // vertex i has x_a = +1/2 iff bit a of i is set. Cell index 2a + (sign > 0).
  const verts: V4[] = [];
  for (let i = 0; i < 16; i++) verts.push([0, 1, 2, 3].map((b) => (i >> b & 1 ? 0.5 : -0.5)) as V4);
  const cv: number[][] = [];
  for (let a = 0; a < 4; a++)
    for (const s of [0, 1])
      cv.push(verts.map((_, i) => i).filter((i) => (i >> a & 1) === s));
  return (c8 = build('tesseract', verts, cv));
}

export function cell16(): Polytope {
  if (c16) return c16;
  // vertex 2i + (sign > 0) is +-e_i
  const verts: V4[] = [];
  for (let i = 0; i < 4; i++)
    for (const s of [-1, 1]) { const v: V4 = [0, 0, 0, 0]; v[i] = s; verts.push(v); }
  const cv: number[][] = [];
  for (let m = 0; m < 16; m++) cv.push([0, 1, 2, 3].map((i) => 2 * i + (m >> i & 1)));
  return (c16 = build('16-cell', verts, cv));
}

export function cell24(): Polytope {
  if (c24) return c24;
  const verts: V4[] = [];
  const r = Math.SQRT1_2;
  for (let i = 0; i < 4; i++)
    for (let j = i + 1; j < 4; j++)
      for (const si of [-1, 1])
        for (const sj of [-1, 1]) { const v: V4 = [0, 0, 0, 0]; v[i] = si * r; v[j] = sj * r; verts.push(v); }
  const normals: Vec[] = [];
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const n = [0, 0, 0, 0]; n[i] = s; normals.push(n); }
  for (const sg of signs4()) normals.push(sg.map((x) => x / 2));
  return (c24 = build('24-cell', verts, cellsByNormals(verts, normals)));
}

export function cell600(): Polytope {
  if (c600) return c600;
  const verts: V4[] = [];
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const v: V4 = [0, 0, 0, 0]; v[i] = s; verts.push(v); }
  for (const sg of signs4()) verts.push(sg.map((x) => x / 2) as V4);
  const base = [PHI / 2, 0.5, 1 / (2 * PHI), 0];
  for (const p of evenPerms())
    for (const sg of signs4()) {
      const v = p.map((src, k) => base[src] * sg[k]) as V4;
      // zero entries would duplicate under sign flips: keep the first sign pattern only
      const zi = p.findIndex((src) => src === 3);
      if (sg[zi] === -1) continue;
      verts.push(v);
    }
  const edges = findEdges(verts);
  const n = verts.length;
  const A = new Uint8Array(n * n);
  for (const [a, b] of edges) { A[a * n + b] = 1; A[b * n + a] = 1; }
  const adj = adjacency(n, edges);
  const cv: number[][] = [];
  for (let a = 0; a < n; a++)
    for (const b of adj[a]) {
      if (b < a) continue;
      for (const c of adj[b]) {
        if (c < b || !A[a * n + c]) continue;
        for (const d of adj[c]) if (d > c && A[a * n + d] && A[b * n + d]) cv.push([a, b, c, d]);
      }
    }
  return (c600 = build('600-cell', verts, cv, edges));
}

export function cell120(): Polytope {
  if (c120) return c120;
  const big = cell600();
  const verts: V4[] = big.cellVerts.map((tet) => {
    const c = centroid(tet.map((i) => big.verts[i]));
    const k = 1 / norm(c);
    return c.map((x) => x * k) as V4;
  });
  const cv: number[][] = big.verts.map(() => []);
  big.cellVerts.forEach((tet, t) => { for (const v of tet) cv[v].push(t); });
  return (c120 = build('120-cell', verts, cv));
}

// ---------------- Platonic solids ----------------
function buildSolid(name: string, raw: V3[]): Solid {
  const R = norm(raw[0]);
  const verts = raw.map((v) => v.map((x) => x / R) as V3);
  const edges = findEdges(verts);
  const adj = adjacency(verts.length, edges);
  const all = verts.map((_, i) => i);
  const faces = cellFaceSets(verts, all, adj).map((set) => {
    const loop = orderLoop(verts, set);
    const a = verts[loop[0]], b = verts[loop[1]], c = verts[loop[2]];
    const ab = sub(b, a), ac = sub(c, a);
    const nrm = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
    return dotv(nrm, centroid(set.map((i) => verts[i]))) > 0 ? loop : loop.reverse();
  });
  return { name, verts, edges, faces };
}

const cache3 = new Map<string, Solid>();
const solid = (name: string, raw: () => V3[]): Solid => {
  let s = cache3.get(name);
  if (!s) cache3.set(name, (s = buildSolid(name, raw())));
  return s;
};
const sg3 = (): number[][] => { const o: number[][] = []; for (let m = 0; m < 8; m++) o.push([0, 1, 2].map((b) => (m >> b & 1 ? 1 : -1))); return o; };

export const cube = (): Solid => solid('cube', () => sg3() as V3[]);
export const tetrahedron = (): Solid =>
  solid('tetrahedron', () => [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]]);
export const octahedron = (): Solid =>
  solid('octahedron', () => [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]);
export const icosahedron = (): Solid =>
  solid('icosahedron', () => {
    const o: V3[] = [];
    for (const a of [-1, 1]) for (const b of [-PHI, PHI]) o.push([0, a, b], [a, b, 0], [b, 0, a]);
    return o;
  });
export const dodecahedron = (): Solid =>
  solid('dodecahedron', () => {
    const o: V3[] = sg3() as V3[];
    for (const a of [-1 / PHI, 1 / PHI]) for (const b of [-PHI, PHI]) o.push([0, a, b], [a, b, 0], [b, 0, a]);
    return o;
  });

/** Lay a 3D solid in the hyperplane w = const. */
export function embed(s: Solid, w = 0): { verts: V4[]; edges: [number, number][]; faces: number[][] } {
  return { verts: s.verts.map(([x, y, z]) => [x, y, z, w] as V4), edges: s.edges, faces: s.faces };
}
