import { describe, expect, it } from 'vitest';
import { rollDirections, startRoll } from '../src/engine/net';
import { tesseract } from '../src/engine/polytopes';
import { autoBook, Book, cellBox, checkNet, foldNet, isCross, place, poseOf } from '../src/plates/lib-roll';

const close = (a: number[], b: number[], e = 1e-9) => a.every((x, i) => Math.abs(x - b[i]!) < e);

// a random play: judged rolls, refusals skipped, an undo now and then, until the net is complete
function play(dim: 3 | 4, seed: number): Book {
  const b = new Book(startRoll(dim));
  const n = rollDirections(dim);
  let s = seed;
  const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let i = 0; i < 4000 && !b.full; i++) {
    if (rnd() < 0.08) { b.undo(); continue; }
    const v = b.judge(Math.floor(rnd() * n));
    if (v.kind !== 'refuse') b.commit(v);
    expect(checkNet(b.prints).ok).toBe(true);
    if (i % 300 === 299 && !b.full) b.wipe();
  }
  return b;
}

describe('print book', () => {
  it('refuses a face printed elsewhere, allows going back, undo lifts the print', () => {
    const b = new Book(startRoll(4));
    expect(b.judge(0).kind).toBe('print');
    b.commit(b.judge(0));
    expect(b.prints.length).toBe(2);
    expect(b.judge(1).kind).toBe('back');        // roll back onto the first print: same cell, same turn
    // four rolls in a line bring the first cell (Mala, 6) round again: refused, it is on the page
    b.commit(b.judge(0)); b.commit(b.judge(0));
    expect(b.prints.length).toBe(4);
    const v = b.judge(0);
    expect(v.kind).toBe('refuse');
    expect(v.why).toBe('face');
    expect(v.flash).toBe(0);
    const u = b.undo();
    expect(u?.lifted?.cell).toBeDefined();
    expect(b.prints.length).toBe(3);
  });
  for (const dim of [3, 4] as const) {
    it(`dim ${dim}: random play always leaves a legal net, and completes`, () => {
      for (let seed = 1; seed < 40; seed++) {
        const b = play(dim, seed);
        expect(b.full).toBe(true);
        expect(checkNet(b.prints).ok).toBe(true);
      }
    });
  }
  it('nudge finds a printing roll while one exists', () => {
    const b = autoBook(4, 5);
    expect(b.full).toBe(true);
    expect(b.nudge()).toBe(-1);
    b.undo();
    expect(b.nudge()).toBeGreaterThanOrEqual(0);
  });
});

describe('folding a rolled net along its roll tree', () => {
  const T = tesseract();
  for (let seed = 1; seed < 25; seed++) {
    it(`seed ${seed}: at t = 1 the eight cells coincide with the tesseract's cells, from every root`, () => {
      const b = seed % 2 ? autoBook(4, seed) : play(4, seed);
      expect(b.full).toBe(true);
      for (let root = 0; root < 8; root++) {
        const folded = foldNet(b.prints, root, 1);
        const pose = poseOf(b.prints[root]!.state);
        const bodyVerts = T.verts.map((v) => place(pose, v));
        folded.forEach((cell, i) => {
          const want = cellBox(4, b.prints[i]!.cell).verts.map((v) => place(pose, v));
          cell.forEach((v, k) => expect(close(v, want[k]!)).toBe(true));
          // and each is one of the tesseract's cells, vertex for vertex
          const tc = T.cellVerts[b.prints[i]!.cell]!.map((vi) => bodyVerts[vi]!);
          for (const v of cell) expect(tc.some((u) => close(u, v))).toBe(true);
        });
        // t = 0 is the flat net
        foldNet(b.prints, root, 0).forEach((cell) => cell.forEach((v) => expect(Math.abs(v[3])).toBeLessThan(1e-12)));
      }
    });
  }
  it('hinged prints share a whole face at every t', () => {
    const b = autoBook(4, 9);
    for (const t of [0.2, 0.5, 0.9]) {
      const f = foldNet(b.prints, 0, t);
      b.prints.forEach((p, i) => {
        if (p.parent < 0) return;
        const shared = f[i]!.filter((v) => f[p.parent]!.some((u) => close(u, v, 1e-9)));
        expect(shared.length).toBe(4);
      });
    }
  });
  it('the die net folds into the die', () => {
    const b = autoBook(3, 2);
    const f = foldNet(b.prints, 0, 1);
    const pose = poseOf(b.prints[0]!.state);
    f.forEach((face, i) => face.forEach((v, k) => expect(close(v, place(pose, cellBox(3, b.prints[i]!.cell).verts[k]!))).toBe(true)));
  });
  it('recognises the cross', () => {
    let found = 0;
    for (let seed = 1; seed < 400 && !found; seed++) if (isCross(autoBook(4, seed).prints)) found = seed;
    // whether or not a random seed finds it, a hand-rolled cross must be recognised
    const b = new Book(startRoll(4));
    // column along y through the start, arms on the second cube: roll +y, then arms around it, then the column
    const go = (d: number) => { const v = b.judge(d); expect(v.kind).not.toBe('refuse'); b.commit(v); };
    go(2); go(0); go(1); go(1); go(0); go(4); go(5); go(5); go(4); go(2); go(2);
    expect(b.full).toBe(true);
    expect(isCross(b.prints)).toBe(true);
    expect(isCross(autoBook(4, 3).prints) === (found === 3)).toBe(true);
  });
});
