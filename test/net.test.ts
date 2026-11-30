import { describe, expect, it } from 'vitest';
import { apply, identity, type V4 } from '../src/engine/math4';
import { tesseract } from '../src/engine/polytopes';
import { cubeRoll, downCell, foldCube, foldTesseract, footprint, oppositeDir, roll, rollDirections, rollPose, tesseractRoll, type RollState } from '../src/engine/net';

const close = (a: number[], b: number[], e = 1e-9) => a.every((x, i) => Math.abs(x - b[i]) < e);

describe('foldTesseract', () => {
  it('t = 1 is exactly the tesseract, cell by cell', () => {
    const T = tesseract();
    const { cells } = foldTesseract(1);
    expect(cells.length).toBe(8);
    cells.forEach((c, i) => c.forEach((v, k) => expect(close(v, T.verts[T.cellVerts[i][k]], 1e-12)).toBe(true)));
  });
  it('t = 0 is a flat cross in w = 0 of 8 unit cubes, no overlaps', () => {
    const { cells } = foldTesseract(0);
    const centers = cells.map((c) => [0, 1, 2].map((a) => c.reduce((s, v) => s + v[a], 0) / 8));
    for (const c of cells) for (const v of c) expect(v[3]).toBeCloseTo(0, 12);
    for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) {
      const d = Math.hypot(...centers[i].map((x, k) => x - centers[j][k]));
      expect(d).toBeGreaterThan(0.99);
    }
    // 7 face-adjacent pairs in the net (a tree)
    let adj = 0;
    for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++)
      if (Math.abs(Math.hypot(...centers[i].map((x, k) => x - centers[j][k])) - 1) < 1e-9) adj++;
    expect(adj).toBe(7);
  });
  it('hinged cells keep sharing a whole square face at every t, and never stretch', () => {
    for (const t of [0, 0.13, 0.5, 0.77, 1]) {
      const { cells, hinges } = foldTesseract(t);
      expect(hinges.length).toBe(7);
      for (const h of hinges) {
        const shared = cells[h.cell].filter((v) => cells[h.parent].some((u) => close(v, u, 1e-9)));
        expect(shared.length).toBe(4);
      }
      for (const c of cells) {
        const edges = [];
        for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) {
          const d = Math.hypot(...c[i].map((x, k) => x - c[j][k]));
          if (d < 1.0001) edges.push(d);
        }
        expect(edges.length).toBeGreaterThanOrEqual(12);
      }
    }
  });
  it('the far cube turns 180 degrees in total', () => {
    const top0 = foldTesseract(0).cells[7], top1 = foldTesseract(1).cells[7];
    const c = (cs: V4[]) => [0, 1, 2, 3].map((a) => cs.reduce((s, v) => s + v[a], 0) / 8);
    expect(close(c(top0), [0, 2, 0, 0], 1e-12)).toBe(true);
    expect(close(c(top1), [0, 0, 0, 0.5], 1e-12)).toBe(true);
  });
});

describe('foldCube', () => {
  it('t = 1 is the cube (+-1/2)^3, t = 0 is flat in y = 0', () => {
    const f1 = foldCube(1).faces, f0 = foldCube(0).faces;
    expect(f1.length).toBe(6);
    const key = (v: number[]) => v.map((x) => Math.round(x * 2)).join(',');
    const all = new Set(f1.flat().map(key));
    expect(all.size).toBe(8);
    for (const k of all) expect(k.split(',').every((x) => Math.abs(+x) === 1)).toBe(true);
    f1.forEach((f, i) => { const a = i >> 1, s = i & 1 ? 0.5 : -0.5; for (const v of f) expect(v[a]).toBeCloseTo(s, 12); });
    for (const f of f0) for (const v of f) expect(v[1]).toBeCloseTo(0, 12);
  });
  it('hinges share an edge at every t', () => {
    for (const t of [0, 0.3, 0.6, 1]) {
      const { faces, hinges } = foldCube(t);
      expect(hinges.length).toBe(5);
      for (const h of hinges) expect(faces[h.cell].filter((v) => faces[h.parent].some((u) => close(v, u))).length).toBe(2);
    }
  });
});

const eq = (a: RollState, b: RollState) => {
  expect(a.pos).toEqual(b.pos);
  expect(Array.from(a.orient)).toEqual(Array.from(b.orient));
  expect(a.down).toBe(b.down);
};

describe('rolling', () => {
  for (const [name, mk] of [['cube', cubeRoll], ['tesseract', tesseractRoll]] as const) {
    const n = rollDirections(mk().dim);
    it(`${name}: roll then inverse is identity, exactly, along a walk`, () => {
      let s = mk();
      const hist: RollState[] = [s];
      let seed = 7;
      const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
      for (let i = 0; i < 60; i++) { s = roll(s, Math.floor(rnd() * n)).state; hist.push(s); }
      for (const h of hist) { expect(Array.from(h.orient).every((x) => Number.isInteger(x))).toBe(true); }
      for (let d = 0; d < n; d++) eq(roll(roll(s, d).state, oppositeDir(d)).state, s);
    });
    it(`${name}: the down cell lies on the floor and the pose animation is continuous`, () => {
      const dim = mk().dim, up = dim === 3 ? 1 : 3;
      const bodyVerts: V4[] = [];
      for (let m = 0; m < 16; m++) { const v = [0, 1, 2, 3].map((b) => (m >> b & 1 ? 0.5 : -0.5)) as V4; if (dim === 3 && v[3] > 0) continue; if (dim === 3) v[3] = 0; bodyVerts.push(v); }
      let s = mk();
      for (let i = 0; i < 12; i++) {
        const d = i % n, r = roll(s, d);
        for (let a = 0; a <= 1.0001; a += 0.125) {
          const p = rollPose(s, r.anim, a);
          const ys = bodyVerts.map((v) => apply(p.orient, v)[up] + p.center[up]);
          expect(Math.min(...ys)).toBeGreaterThan(-1e-9);
        }
        const end = rollPose(s, r.anim, 1);
        expect(Array.from(end.orient).every((x, k) => Math.abs(x - r.state.orient[k]) < 1e-12)).toBe(true);
        s = r.state;
        expect(s.down).toBe(downCell(s));
        const world = bodyVerts.map((v) => apply(s.orient, v));
        const floor = world.filter((_, k) => Math.abs(world[k][up] + 0 - -0.5) < 1e-9);
        expect(floor.length).toBe(dim === 3 ? 4 : 8);
        const fp = footprint(s);
        expect(fp.cell).toBe(s.down);
        expect(fp.hi[0] - fp.lo[0]).toBe(1);
      }
    });
  }
  // shortest non-backtracking path (iterative deepening) that sets down every one of `want` distinct cells
  const shortest = (s0: RollState, want: number): number[] => {
    const n = rollDirections(s0.dim);
    const go = (s: RollState, seen: Set<number>, path: number[], limit: number): number[] | null => {
      if (seen.size === want) return path;
      if (path.length === limit) return null;
      for (let d = 0; d < n; d++) {
        if (path.length && d === oppositeDir(path[path.length - 1])) continue;
        const nx = roll(s, d).state;
        const r = go(nx, new Set([...seen, nx.down]), [...path, d], limit);
        if (r) return r;
      }
      return null;
    };
    for (let L = 1; L < 14; L++) { const r = go(s0, new Set([s0.down]), [], L); if (r) return r; }
    throw new Error('no path');
  };
  it('rolling a tesseract along a path prints 8 distinct cells', () => {
    const s0 = tesseractRoll();
    const path = shortest(s0, 8);
    let s = s0;
    const printed: string[] = [`start cell ${s.down} at ${s.pos}`];
    const cells = new Set([s.down]);
    for (const d of path) { s = roll(s, d).state; cells.add(s.down); printed.push(`cell ${s.down} at ${s.pos}`); }
    console.log(`path ${path.join(',')}\n  ${printed.join('\n  ')}`);
    expect(cells.size).toBe(8);
    expect(path.length).toBe(7);
  });
  it('a cube prints all 6 faces and a loop of 4 rolls returns to the start cell with a new orientation', () => {
    const s0 = cubeRoll();
    let s = s0;
    const seen = new Set([s.down]);
    for (const d of shortest(s0, 6)) { s = roll(s, d).state; seen.add(s.down); }
    expect(seen.size).toBe(6);
    let l = cubeRoll();
    for (const d of [0, 2, 1, 3]) l = roll(l, d).state;
    expect(l.pos).toEqual([0, 0]);
    expect(Array.from(l.orient)).not.toEqual(Array.from(identity()));
  });
});
