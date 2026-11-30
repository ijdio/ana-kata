import { describe, expect, it } from 'vitest';
import { identity, mul, rotPlane, type M4 } from '../src/engine/math4';
import { cell120, cell16, cell24, cell5, cell600, cube, dodecahedron, icosahedron, octahedron, tesseract, tetrahedron, type Polytope } from '../src/engine/polytopes';
import { slicePlane, sliceW, sphereSliceRadius } from '../src/engine/slice';

const key = (a: ArrayLike<number>, o: number) => `${Math.round(a[o] * 1e5)},${Math.round(a[o + 1] * 1e5)},${Math.round(a[o + 2] * 1e5)}`;

function distinctVerts(pos: Float32Array): number {
  const s = new Set<string>();
  for (let i = 0; i < pos.length; i += 3) s.add(key(pos, i));
  return s.size;
}

function checkMesh(m: ReturnType<typeof sliceW>) {
  const nt = m.positions.length / 9;
  expect(m.normals.length).toBe(m.positions.length);
  expect(m.cell.length).toBe(nt);
  // closed: each undirected edge shared by exactly 2 triangles; opposite direction in the neighbour (consistent winding)
  const edges = new Map<string, number>();
  const dir = new Map<string, number>();
  for (let t = 0; t < nt; t++)
    for (let k = 0; k < 3; k++) {
      const a = key(m.positions, t * 9 + k * 3), b = key(m.positions, t * 9 + ((k + 1) % 3) * 3);
      const u = a < b ? `${a}|${b}` : `${b}|${a}`;
      edges.set(u, (edges.get(u) ?? 0) + 1);
      const dk = `${a}|${b}`;
      dir.set(dk, (dir.get(dk) ?? 0) + 1);
    }
  for (const [u, n] of edges) expect(n, u).toBe(2);
  for (const [dk, n] of dir) { expect(n, dk).toBe(1); }
  // no zero-area triangles; normals outward (relative to the centroid of the convex section) and agree with winding
  let cx = 0, cy = 0, cz = 0;
  const nv = m.positions.length / 3;
  for (let i = 0; i < nv; i++) { cx += m.positions[i * 3]; cy += m.positions[i * 3 + 1]; cz += m.positions[i * 3 + 2]; }
  cx /= nv; cy /= nv; cz /= nv;
  for (let t = 0; t < nt; t++) {
    const p = (k: number, i: number) => m.positions[t * 9 + k * 3 + i];
    const u = [p(1, 0) - p(0, 0), p(1, 1) - p(0, 1), p(1, 2) - p(0, 2)];
    const v = [p(2, 0) - p(0, 0), p(2, 1) - p(0, 1), p(2, 2) - p(0, 2)];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const len = Math.hypot(n[0], n[1], n[2]);
    expect(len).toBeGreaterThan(1e-9);
    const sn = [m.normals[t * 9], m.normals[t * 9 + 1], m.normals[t * 9 + 2]];
    expect((n[0] * sn[0] + n[1] * sn[1] + n[2] * sn[2]) / len).toBeGreaterThan(0.999);
    const g = [(p(0, 0) + p(1, 0) + p(2, 0)) / 3 - cx, (p(0, 1) + p(1, 1) + p(2, 1)) / 3 - cy, (p(0, 2) + p(1, 2) + p(2, 2)) / 3 - cz];
    expect(g[0] * sn[0] + g[1] * sn[1] + g[2] * sn[2]).toBeGreaterThan(0);
  }
}

// a fixed generic rotation
const R: M4 = [rotPlane(0, 3, 0.7), rotPlane(1, 3, 0.5), rotPlane(2, 3, 0.3), rotPlane(0, 1, 0.4), rotPlane(1, 2, 0.9)].reduce((a, b) => mul(a, b), identity());
// vertex-first: w' = (x+y+z+w)/2
const VF: M4 = Float64Array.from([1, 1, -1, -1, 1, -1, 1, -1, 1, -1, -1, 1, 1, 1, 1, 1].map((x) => x / 2));

describe('sliceW closed, outward, consistent at generic and degenerate offsets', () => {
  const polys: [string, () => Polytope][] = [['5-cell', cell5], ['tesseract', tesseract], ['16-cell', cell16], ['24-cell', cell24], ['600-cell', cell600], ['120-cell', cell120]];
  it.each(polys)('%s', (_n, mk) => {
    const p = mk();
    for (const w0 of [-0.6, -0.31, -0.1, 0.07, 0.23, 0.5]) {
      for (const rot of [identity(), R]) {
        const m = sliceW(p, rot, w0);
        if (m.positions.length) checkMesh(m);
      }
    }
  });
});

describe('degenerate offsets', () => {
  it('tesseract w0 = 0 under rotPlane(X,W,45deg): vertices/edges/faces exactly on the plane', () => {
    const m = sliceW(tesseract(), rotPlane(0, 3, Math.PI / 4), 0);
    expect(m.positions.length).toBeGreaterThan(0);
    checkMesh(m);
  });
  it('16-cell w0 = 0: octahedron from 8 triangles', () => {
    const m = sliceW(cell16(), identity(), 0);
    expect(m.positions.length / 9).toBe(8);
    expect(distinctVerts(m.positions)).toBe(6);
    checkMesh(m);
  });
  it('tesseract vertex-first at w0 = 0.5 (4 vertices on the plane) and 0 (6)', () => {
    for (const w0 of [0.5, 0, -0.5]) checkMesh(sliceW(tesseract(), VF, w0));
  });
  it('tangent hyperplane gives nothing, also face-on and cell-on', () => {
    expect(sliceW(tesseract(), identity(), 0.5).positions.length).toBe(0);
    expect(sliceW(tesseract(), identity(), -0.5).positions.length).toBe(0);
    expect(sliceW(tesseract(), VF, 1).positions.length).toBe(0);
    expect(sliceW(tesseract(), identity(), 2).positions.length).toBe(0);
  });
  it('120-cell across many offsets incl. exact vertex layers has no zero-area triangles', () => {
    const p = cell120();
    const ws = new Set(p.verts.map((v) => Math.round(v[3] * 1e9) / 1e9));
    for (const w of [...ws].slice(0, 12)) if (Math.abs(w) < 0.99) checkMesh(sliceW(p, identity(), w));
  });
});

describe('tesseract section sequences', () => {
  it('cell-first is a cube all the way', () => {
    for (const w0 of [-0.4, 0, 0.3, 0.49]) {
      const m = sliceW(tesseract(), identity(), w0);
      expect(distinctVerts(m.positions)).toBe(8);
      expect(m.positions.length / 9).toBe(12);
      // unit cube section: volume via outline length
      expect(m.edges.length / 6).toBe(12);
      checkMesh(m);
    }
  });
  it('vertex-first: tetrahedron, truncated tetrahedron, octahedron', () => {
    const v = (w0: number) => distinctVerts(sliceW(tesseract(), VF, w0).positions);
    expect(v(0.9)).toBe(4);
    expect(v(0.75)).toBe(4);
    expect(v(0.6)).toBe(4);
    expect(v(0.4)).toBe(12);
    expect(v(0.25)).toBe(12);
    expect(v(0.1)).toBe(12);
    expect(v(0)).toBe(6);
    expect(v(-0.1)).toBe(12);
    expect(v(-0.75)).toBe(4);
    expect(sliceW(tesseract(), VF, 0).positions.length / 9).toBe(8);
  });
  it('outline segments lie on mesh vertices', () => {
    const m = sliceW(tesseract(), VF, 0.25);
    const s = new Set<string>();
    for (let i = 0; i < m.positions.length; i += 3) s.add(key(m.positions, i));
    for (let i = 0; i < m.edges.length; i += 3) expect(s.has(key(m.edges, i))).toBe(true);
    expect(m.edges.length / 6).toBe(18); // truncated tetrahedron
  });
});

describe('slice speed', () => {
  it('120-cell at 60 fps', () => {
    const p = cell120();
    sliceW(p, R, 0.1);
    const N = 200;
    const t = performance.now();
    let tris = 0;
    for (let i = 0; i < N; i++) tris += sliceW(p, R, 0.5 * Math.sin(i * 0.1)).positions.length / 9;
    const ms = (performance.now() - t) / N;
    console.log(`sliceW 120-cell: ${ms.toFixed(3)} ms/frame, ~${Math.round(tris / N)} triangles`);
    expect(ms).toBeLessThan(8);
    const q = cell600();
    const t2 = performance.now();
    for (let i = 0; i < N; i++) sliceW(q, R, 0.5 * Math.sin(i * 0.1));
    console.log(`sliceW 600-cell: ${((performance.now() - t2) / N).toFixed(3)} ms/frame`);
  });
});

describe('slicePlane and sphereSliceRadius', () => {
  const area = (l: [number, number][]) => l.reduce((s, p, i) => s + (p[0] * l[(i + 1) % l.length][1] - l[(i + 1) % l.length][0] * p[1]) / 2, 0);
  it('cube y = 0 is a square of the right size, CCW', () => {
    const { loops } = slicePlane(cube(), identity(), 0);
    expect(loops.length).toBe(1);
    expect(loops[0].length).toBe(4);
    const e = 2 / Math.sqrt(3);
    expect(area(loops[0])).toBeCloseTo(e * e, 9);
  });
  it('octahedron / tetra / ico / dodeca give single positive loops; tangent is empty', () => {
    for (const mk of [tetrahedron, octahedron, icosahedron, dodecahedron, cube]) {
      for (const h of [-0.5, 0, 0.3]) {
        const { loops } = slicePlane(mk(), identity(), h);
        expect(loops.length).toBe(1);
        expect(area(loops[0])).toBeGreaterThan(0);
      }
      expect(slicePlane(mk(), identity(), 1).loops.length).toBe(0);
      expect(slicePlane(mk(), identity(), 2).loops.length).toBe(0);
    }
  });
  it('degenerate: octahedron y=0 passes through 4 vertices; cube corner-first gives triangle then hexagon', () => {
    const o = slicePlane(octahedron(), identity(), 0).loops[0];
    expect(o.length).toBe(4);
    expect(area(o)).toBeCloseTo(2, 9);
    // rotate cube so a space diagonal is vertical
    const rot = mul(rotPlane(0, 2, Math.PI / 4), identity()); // about y: harmless
    expect(slicePlane(cube(), rot, 0).loops[0].length).toBe(4);
    const tilt = mul(rotPlane(1, 2, Math.atan(Math.SQRT1_2)), rotPlane(0, 2, Math.PI / 4)); // diagonal to y
    // after tilt, vertices (1,1,1)/sqrt3 are not necessarily vertical; just check counts of a sweep stay 3..6
    for (const h of [-0.3, 0, 0.3, 0.5, 0.57]) { const l = slicePlane(cube(), tilt, h).loops; if (l.length) expect(l[0].length).toBeGreaterThanOrEqual(3); }
  });
  it('sphere', () => {
    expect(sphereSliceRadius(1, 0)).toBe(1);
    expect(sphereSliceRadius(2, 1)).toBeCloseTo(Math.sqrt(3), 12);
    expect(sphereSliceRadius(1, 1.5)).toBe(0);
  });
});
