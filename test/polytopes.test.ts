import { describe, expect, it } from 'vitest';
import * as P from '../src/engine/polytopes';

const COUNTS: [() => P.Polytope, number, number, number, number][] = [
  [P.cell5, 5, 10, 10, 5],
  [P.tesseract, 16, 32, 24, 8],
  [P.cell16, 8, 24, 32, 16],
  [P.cell24, 24, 96, 96, 24],
  [P.cell600, 120, 720, 1200, 600],
  [P.cell120, 600, 1200, 720, 120],
];
const d = (a: number[], b: number[]) => Math.hypot(...a.map((x, i) => x - b[i]));

describe.each(COUNTS)('polychoron %#', (make, V, E, F, C) => {
  const p = make();
  it(`${p.name}: counts, Euler, radius`, () => {
    expect([p.verts.length, p.edges.length, p.faces.length, p.cells.length]).toEqual([V, E, F, C]);
    expect(V - E + F - C).toBe(0);
    for (const v of p.verts) expect(Math.hypot(...v)).toBeCloseTo(1, 9);
    expect(p.cellVerts.length).toBe(C);
  });
  it('edges equal length, faces are closed edge loops, cells consistent', () => {
    const L = d(p.verts[p.edges[0][0]], p.verts[p.edges[0][1]]);
    for (const [a, b] of p.edges) expect(Math.abs(d(p.verts[a], p.verts[b]) - L)).toBeLessThan(1e-9);
    const es = new Set(p.edges.map(([a, b]) => `${a},${b}`));
    for (const f of p.faces)
      f.forEach((v, i) => {
        const w = f[(i + 1) % f.length];
        expect(es.has(`${Math.min(v, w)},${Math.max(v, w)}`)).toBe(true);
      });
    for (let c = 0; c < C; c++) {
      const vs = new Set(p.cellVerts[c]);
      for (const fi of p.cells[c]) for (const v of p.faces[fi]) expect(vs.has(v)).toBe(true);
    }
  });
  it('each face lies in exactly 2 cells', () => {
    const n = new Array(F).fill(0);
    for (const c of p.cells) for (const f of c) n[f]++;
    expect(n.every((k) => k === 2)).toBe(true);
  });
  it('is cached', () => expect(make()).toBe(p));
});

it('tesseract is (+-1/2)^4 with edge 1', () => {
  const t = P.tesseract();
  expect(t.verts.every((v) => v.every((x) => Math.abs(Math.abs(x) - 0.5) < 1e-12))).toBe(true);
  expect(d(t.verts[t.edges[0][0]], t.verts[t.edges[0][1]])).toBeCloseTo(1, 12);
  // cell 2a+(s>0) has x_a = s/2
  for (let a = 0; a < 4; a++)
    for (const s of [-1, 1]) for (const v of t.cellVerts[2 * a + (s > 0 ? 1 : 0)]) expect(t.verts[v][a]).toBe(s / 2);
});


describe('solids', () => {
  const S: [() => P.Solid, number, number, number][] = [
    [P.tetrahedron, 4, 6, 4], [P.cube, 8, 12, 6], [P.octahedron, 6, 12, 8], [P.icosahedron, 12, 30, 20], [P.dodecahedron, 20, 30, 12],
  ];
  it.each(S)('%#', (make, V, E, F) => {
    const s = make();
    expect([s.verts.length, s.edges.length, s.faces.length]).toEqual([V, E, F]);
    expect(V - E + F).toBe(2);
    for (const v of s.verts) expect(Math.hypot(...v)).toBeCloseTo(1, 9);
    // faces counter-clockwise from outside: (b-a)x(c-a) points away from the origin
    for (const f of s.faces) {
      const [a, b, c] = [s.verts[f[0]], s.verts[f[1]], s.verts[f[2]]];
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      expect(n[0] * a[0] + n[1] * a[1] + n[2] * a[2]).toBeGreaterThan(0);
    }
  });
  it('embed lays a solid in w = const', () => {
    const e = P.embed(P.cube(), 0.25);
    expect(e.verts.every((v) => v[3] === 0.25)).toBe(true);
    expect(e.faces).toBe(P.cube().faces);
  });
});
