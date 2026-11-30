// Shared by plates III (Hinton's Cubes) and IV (The Unfolding): Hinton's names and colours for the eight
// cells, the rolling "print book" (which roll prints, which is refused, undo, wipe), folding an arbitrary
// rolled net along its roll tree, and drawing cells and bodies in the "Plate" style.
//
// Projection, as in plate II. The lamp hangs ana of the room at w = L and the shadow falls here, so what lies
// further ana (nearer the lamp) is drawn larger:  xyz' = c + (xyz - c) * L / (L - w),  c the body's own centre.
// A tesseract resting in the room on one cell (w = 0) extends ana: the cell that is here is drawn at its true
// place and size, and its shadow opens around it (the far cell is the outer box). Colour follows plate II's rule:
// ink in the room, vermilion solid toward ana, blue dashed toward kata, weight falling with distance.
import { apply, type M4, type V3, type V4 } from '../engine/math4';
import { oppositeDir, roll, rollCenter, rollDirections, rollPose, startRoll, type RollAnim, type RollState } from '../engine/net';
import { mix, palette, wColor, withAlpha, type RGBA, type Renderer } from '../engine/render';
import type { Input } from '../engine/input';
import { pickDirection } from '../engine/helpers';

// ---------------------------------------------------------------------------------------------- Hinton
const hex = (h: string, a = 1): RGBA => {
  const n = parseInt(h.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, a];
};

/** Hinton's 1888 names for the eight cells (A New Era of Thought, p. 160) and his model colours, as washes
 *  on cream. Indexed by cell id 2a + (s > 0): Hinton's X (right) is our x, his Z (up) our y, his Y (away) our −z.
 *  Mala is the cube "in its normal position" (w−), Margo its far end; the six others grow from Mala's faces. */
export const HINTON: { name: string; colour: string; rgba: RGBA }[] = [
  { name: 'Vesper', colour: 'pale green', rgba: hex('#A9BE8C') },   // 0 x−  from Alvus (left)
  { name: 'Idus', colour: 'oak', rgba: hex('#B08442') },            // 1 x+  from Proes (right)
  { name: 'Lar', colour: 'brick red', rgba: hex('#A9442E') },       // 2 y−  from Syce (bottom)
  { name: 'Velum', colour: 'chocolate', rgba: hex('#5C3B27') },     // 3 y+  from Mel (top)
  { name: 'Tela', colour: 'salmon', rgba: hex('#DE8E72') },         // 4 z−  from Murex (back)
  { name: 'Pluvium', colour: 'dark stone', rgba: hex('#6B675C') },  // 5 z+  from Moena (front)
  { name: 'Mala', colour: 'light buff', rgba: hex('#D9BC86') },     // 6 w−  the cube itself
  { name: 'Margo', colour: 'sage green', rgba: hex('#8C9C74') },    // 7 w+  its far end
];
/** Hinton's order (Models 1–8). */
export const HINTON_ORDER = [6, 7, 2, 3, 0, 1, 5, 4];
export const opposite = (cell: number): number => cell ^ 1;

// ---------------------------------------------------------------------------------------------- geometry
const upOf = (dim: 3 | 4): number => (dim === 3 ? 1 : 3);
const floorOf = (dim: 3 | 4): number[] => (dim === 3 ? [0, 2] : [0, 1, 2]);

export interface Box { verts: V4[]; faces: number[][]; edges: [number, number][]; normals: V4[] }
const boxes = new Map<number, Box>();
/** A cell (dim 4: a cube) or face (dim 3: a square) of the unit body centred at the origin, in body coordinates.
 *  Vertex k has free axis j at +1/2 iff bit j of k is set. faces[] (cubes only) are loops with outward normals[]. */
export function cellBox(dim: 3 | 4, cell: number): Box {
  const key = dim * 16 + cell;
  const hit = boxes.get(key);
  if (hit) return hit;
  const a = cell >> 1, s = cell & 1 ? 0.5 : -0.5;
  const free = [0, 1, 2, 3].slice(0, dim).filter((b) => b !== a);
  const verts: V4[] = [];
  for (let k = 0; k < 1 << free.length; k++) {
    const v: V4 = [0, 0, 0, 0]; v[a] = s;
    free.forEach((b, j) => { v[b] = k >> j & 1 ? 0.5 : -0.5; });
    verts.push(v);
  }
  const edges: [number, number][] = [];
  for (let i = 0; i < verts.length; i++) for (let j = 0; j < free.length; j++) if (!(i >> j & 1)) edges.push([i, i | 1 << j]);
  const faces: number[][] = [], normals: V4[] = [];
  if (free.length === 3) {
    for (let j = 0; j < 3; j++) for (const e of [0, 1]) {
      const o = [0, 1, 2].filter((x) => x !== j);
      const at = (p: number, q: number) => (e << j) | (p << o[0]!) | (q << o[1]!);
      faces.push([at(0, 0), at(1, 0), at(1, 1), at(0, 1)]);
      const n: V4 = [0, 0, 0, 0]; n[free[j]!] = e ? 1 : -1; normals.push(n);
    }
  } else { faces.push([0, 1, 3, 2]); const n: V4 = [0, 0, 0, 0]; n[a] = s > 0 ? 1 : -1; normals.push(n); }
  const b = { verts, faces, edges, normals };
  boxes.set(key, b);
  return b;
}

/** World position of body point p for a pose. */
export const place = (pose: { center: V4; orient: M4 }, p: V4): V4 => {
  const q = apply(pose.orient, p);
  return [q[0] + pose.center[0], q[1] + pose.center[1], q[2] + pose.center[2], q[3] + pose.center[3]];
};
export const poseOf = (st: RollState): { center: V4; orient: M4 } => ({ center: rollCenter(st), orient: st.orient });

/** The shadow of v cast by a lamp ana at w = L about the centre c: further ana is drawn larger. */
export function proj(v: V4, c: V3, L: number): V3 {
  const k = L / (L - Math.min(0.72 * L, v[3]));
  return [c[0] + (v[0] - c[0]) * k, c[1] + (v[1] - c[1]) * k, c[2] + (v[2] - c[2]) * k];
}

export const ease = (t: number): number => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };

// ---------------------------------------------------------------------------------------------- the print book
export interface Print { cell: number; state: RollState; parent: number; born: number }
export interface Verdict {
  kind: 'print' | 'back' | 'refuse';
  next: RollState; anim: RollAnim;
  flash: number;                          // print that flashes on a refusal (-1 none)
  why: '' | 'face' | 'place' | 'turned';  // face: that face is already on the page; place: something else is printed there
}
const sameM = (a: M4, b: M4) => a.every((x, i) => x === b[i]);
const posKey = (p: number[]) => p.join(',');

/** A body rolling on a floor that prints each cell (face) where it first lands. Rolls that would print a cell
 *  twice, or two cells in one place, are refused; so the prints are always a net, a tree of rolls. */
export class Book {
  st: RollState;
  prints: Print[] = [];
  hist: { dir: number; printed: boolean }[] = [];
  constructor(st: RollState, now = 0) { this.st = st; this.prints.push({ cell: st.down, state: st, parent: -1, born: now }); }
  get dim(): 3 | 4 { return this.st.dim; }
  get full(): boolean { return this.prints.length === 2 * this.st.dim; }
  at(pos: number[]): number { const k = posKey(pos); return this.prints.findIndex((p) => posKey(p.state.pos) === k); }
  printed(cell: number): number { return this.prints.findIndex((p) => p.cell === cell); }
  /** What a roll in direction dir would do. */
  judge(dir: number, st = this.st): Verdict {
    const { state: next, anim } = roll(st, dir);
    const there = this.at(next.pos), mine = this.printed(next.down);
    const v: Verdict = { kind: 'print', next, anim, flash: -1, why: '' };
    if (there >= 0) {
      const p = this.prints[there]!;
      if (p.cell === next.down && sameM(p.state.orient, next.orient)) v.kind = 'back';
      else { v.kind = 'refuse'; v.flash = p.cell === next.down ? there : mine >= 0 ? mine : there; v.why = p.cell === next.down ? 'turned' : mine >= 0 ? 'face' : 'place'; }
    } else if (mine >= 0) { v.kind = 'refuse'; v.flash = mine; v.why = 'face'; }
    return v;
  }
  /** Apply a judged roll (not a refusal). */
  commit(v: Verdict, now = 0): void {
    if (v.kind === 'refuse') return;
    const from = this.at(this.st.pos);
    if (v.kind === 'print') this.prints.push({ cell: v.next.down, state: v.next, parent: from, born: now });
    this.hist.push({ dir: v.anim.dir, printed: v.kind === 'print' });
    this.st = v.next;
  }
  /** Undo the last roll: returns the reverse roll to animate (and the print it lifts), or null. */
  undo(): { from: RollState; anim: RollAnim; to: RollState; lifted: Print | null } | null {
    const h = this.hist.pop();
    if (!h) return null;
    const from = this.st;
    const { state: to, anim } = roll(from, oppositeDir(h.dir));
    const lifted = h.printed ? this.prints.pop() ?? null : null;
    this.st = to;
    return { from, anim, to, lifted };
  }
  /** Clear the page; what rests on the floor prints again at once. Returns the lifted prints. */
  wipe(now = 0): Print[] {
    const old = this.prints;
    this.prints = [{ cell: this.st.down, state: this.st, parent: -1, born: now }];
    this.hist = [];
    return old;
  }
  /** Rolls that print, reachable from here over already-printed places (by 'back' rolls), nearest first. */
  private reach(): { path: number[]; dir: number }[] {
    const n = rollDirections(this.dim), out: { path: number[]; dir: number }[] = [];
    const seen = new Set([posKey(this.st.pos)]);
    let frontier: { st: RollState; path: number[] }[] = [{ st: this.st, path: [] }];
    while (frontier.length) {
      const next: typeof frontier = [];
      for (const f of frontier) for (let d = 0; d < n; d++) {
        const v = this.judge(d, f.st);
        if (v.kind === 'print') out.push({ path: f.path, dir: d });
        else if (v.kind === 'back' && !seen.has(posKey(v.next.pos))) { seen.add(posKey(v.next.pos)); next.push({ st: v.next, path: [...f.path, d] }); }
      }
      frontier = next;
    }
    return out;
  }
  /** Roll along a path then dir (all legal), returning how many history entries were added. */
  private walk(path: number[], dir: number): number {
    for (const d of [...path, dir]) this.commit(this.judge(d));
    return path.length + 1;
  }
  /** A copy that can be played forward and undone without touching this one. */
  clone(): Book {
    const b = Object.create(Book.prototype) as Book;
    b.st = this.st; b.prints = [...this.prints]; b.hist = [...this.hist];
    return b;
  }
  /** Can the rest still be printed from here without undoing? (Searches the partial nets; `limit` nodes, then
   *  it gives the benefit of the doubt.) */
  canFinish(limit = 6000): boolean {
    const b = this.clone(), memo = new Set<string>();
    let nodes = 0;
    const key = () => b.prints.map((p) => p.cell + '@' + posKey(p.state.pos)).sort().join('|') + '#' + posKey(b.st.pos) + ':' + b.st.orient.join(',');
    const rec = (): boolean => {
      if (b.full) return true;
      if (++nodes > limit) return true;
      const k = key();
      if (memo.has(k)) return false;
      memo.add(k);
      for (const c of b.reach()) {
        const m = b.walk(c.path, c.dir);
        const ok = rec();
        for (let j = 0; j < m; j++) b.undo();
        if (ok) return true;
      }
      return false;
    };
    return rec();
  }
  /** Boxed in: something is left to print and no single roll from here prints it (every way is refused or goes
   *  back onto a print). The way on is back across the page (nudge), or undo. */
  get stuck(): boolean {
    if (this.full) return false;
    for (let d = 0; d < rollDirections(this.dim); d++) if (this.judge(d).kind === 'print') return false;
    return true;
  }
  /** Rolls back across the page before the nearest roll that prints (-1 if none prints at all). */
  wayOut(): number { const c = this.reach()[0]; return c ? c.path.length : -1; }
  /** The first roll of a shortest path (over already-printed places) to a roll that prints, preferring a print
   *  after which the rest can still be printed; -1 if none. */
  nudge(): number {
    const all = this.reach();
    for (const c of all) {
      const b = this.clone();
      b.walk(c.path, c.dir);
      if (b.full || b.canFinish(1500)) return c.path.length ? c.path[0]! : c.dir;
    }
    const c = all[0];
    return c ? (c.path.length ? c.path[0]! : c.dir) : -1;
  }
}

/** Is this a legal net? Distinct places, distinct cells, and every print is one roll from its parent. */
export function checkNet(prints: Print[]): { ok: boolean; why: string } {
  if (!prints.length) return { ok: false, why: 'empty' };
  const places = new Set(prints.map((p) => posKey(p.state.pos)));
  if (places.size !== prints.length) return { ok: false, why: 'two prints in one place' };
  if (new Set(prints.map((p) => p.cell)).size !== prints.length) return { ok: false, why: 'a cell printed twice' };
  if (prints.filter((p) => p.parent < 0).length !== 1) return { ok: false, why: 'not one root' };
  const fa = floorOf(prints[0]!.state.dim);
  for (const [i, p] of prints.entries()) {
    if (p.parent < 0) continue;
    if (p.parent >= i) return { ok: false, why: 'parent printed later' };
    const q = prints[p.parent]!;
    const diff = p.state.pos.map((x, k) => x - q.state.pos[k]!);
    const k = diff.findIndex((x) => x !== 0);
    if (k < 0 || Math.abs(diff[k]!) !== 1 || diff.some((x, j) => j !== k && x !== 0)) return { ok: false, why: 'not face-adjacent to its parent' };
    void fa;
    const r = roll(q.state, 2 * k + (diff[k]! < 0 ? 1 : 0)).state;
    if (r.down !== p.cell || !sameM(r.orient, p.state.orient)) return { ok: false, why: 'not one roll from its parent' };
  }
  return { ok: true, why: '' };
}

// ---------------------------------------------------------------------------------------------- folding a rolled net
interface HingeStep { pivot: V4; axis: number; sgn: number }
/** Fold the printed net shut about the print `root`: every print turns about the face it shares with its
 *  neighbour toward the root (along the roll tree), composed outward, by t·90°, rising toward +up (ana).
 *  Returns per print its cell's vertices in cellBox order. At t = 1 they are exactly the body's cells as it
 *  rests on the root print (when the root is where the body is, the net closes into the body itself). */
export function foldNet(prints: Print[], root: number, t: number): V4[][] {
  return foldBy(prints, root, () => t);
}

/** The roll tree about `root`: per print its own hinge (null for the root), the chain of prints whose hinges
 *  carry it (itself first, then toward the root), and its depth. */
function hingeTree(prints: Print[], root: number): { hinge: (HingeStep | null)[]; chain: number[][]; depth: number[] } {
  const dim = prints[0]!.state.dim, up = upOf(dim), fa = floorOf(dim);
  const adj: number[][] = prints.map(() => []);
  prints.forEach((p, i) => { if (p.parent >= 0) { adj[i]!.push(p.parent); adj[p.parent]!.push(i); } });
  const hinge: (HingeStep | null)[] = prints.map(() => null);
  const chain: number[][] = prints.map(() => []);
  const depth = prints.map(() => 0);
  const seen = new Set([root]);
  const queue = [root];
  while (queue.length) {
    const u = queue.shift()!;
    for (const v of adj[u]!) {
      if (seen.has(v)) continue;
      seen.add(v); queue.push(v);
      const cu = rollCenter(prints[u]!.state), cv = rollCenter(prints[v]!.state);
      const pivot: V4 = [(cu[0] + cv[0]) / 2, (cu[1] + cv[1]) / 2, (cu[2] + cv[2]) / 2, (cu[3] + cv[3]) / 2];
      pivot[up] = 0;
      const axis = fa[fa.findIndex((a) => Math.abs(cv[a]! - cu[a]!) > 0.5)]!;
      hinge[v] = { pivot, axis, sgn: Math.sign(cv[axis]! - cu[axis]!) };
      chain[v] = [v, ...chain[u]!];       // first its own hinge, then u's chain
      depth[v] = depth[u]! + 1;
    }
  }
  return { hinge, chain, depth };
}

/** Fold with each hinge at its own fraction (frac(i) for the hinge between print i and its neighbour toward the root). */
export function foldBy(prints: Print[], root: number, frac: (i: number) => number): V4[][] {
  const dim = prints[0]!.state.dim, up = upOf(dim);
  const { hinge, chain } = hingeTree(prints, root);
  const cs: number[] = [], sn: number[] = [];
  prints.forEach((_, i) => { const th = Math.min(1, Math.max(0, frac(i))) * Math.PI / 2; cs[i] = Math.cos(th); sn[i] = Math.sin(th); });
  return prints.map((p, i) => {
    const pose = poseOf(p.state);
    return cellBox(dim, p.cell).verts.map((bv) => {
      const q = place(pose, bv);
      for (const j of chain[i]!) {
        const h = hinge[j]!;
        const d = h.sgn * (q[h.axis]! - h.pivot[h.axis]!), w = q[up]! - h.pivot[up]!;
        q[h.axis] = h.pivot[h.axis]! + h.sgn * (d * cs[j]! - w * sn[j]!);
        q[up] = h.pivot[up]! + d * sn[j]! + w * cs[j]!;
      }
      return q;
    });
  });
}

/** The order the hinges close in: leaves first (deepest in the roll tree), so each turn carries a folded bundle. */
export function foldOrder(prints: Print[], root: number): number[] {
  const { depth } = hingeTree(prints, root);
  return prints.map((_, i) => i).filter((i) => i !== root).sort((a, b) => depth[b]! - depth[a]! || a - b);
}

/** Fold one hinge at a time along the roll tree, each overlapping the next by `overlap`, as t goes 0 → 1.
 *  prog[i]: print i's own hinge 0..1 (root 1); moving[i]: some hinge that carries print i is turning. */
export function stagedFold(prints: Print[], root: number, t: number, overlap = 0.3): { cells: V4[][]; prog: number[]; moving: boolean[]; active: number } {
  const order = foldOrder(prints, root), n = order.length;
  const step = 1 - overlap, span = 1 + Math.max(0, n - 1) * step;
  const prog = prints.map(() => 1);
  let active = -1;
  order.forEach((i, j) => {
    const p = Math.min(1, Math.max(0, Math.min(1, Math.max(0, t)) * span - j * step));
    prog[i] = ease(p);
    if (p > 0 && p < 1 && active < 0) active = i;
  });
  const { chain } = hingeTree(prints, root);
  const moving = prints.map((_, i) => chain[i]!.some((j) => prog[j]! > 1e-4 && prog[j]! < 1 - 1e-4));
  return { cells: foldBy(prints, root, (i) => prog[i]!), prog, moving, active };
}

/** Is the net (a tesseract's) the cross of Corpus Hypercubus: a column of four with four more about one inner cube? */
export function isCross(prints: Print[]): boolean {
  if (prints.length !== 8 || prints[0]!.state.dim !== 4) return false;
  const canon = (pts: number[][]): string => {
    let best = '';
    const perms = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
    for (const pm of perms) for (let sg = 0; sg < 8; sg++) {
      const q = pts.map((p) => pm.map((a, j) => p[a]! * (sg >> j & 1 ? -1 : 1)));
      const lo = [0, 1, 2].map((j) => Math.min(...q.map((p) => p[j]!)));
      const key = q.map((p) => p.map((x, j) => x - lo[j]!).join(',')).sort().join(';');
      if (!best || key < best) best = key;
    }
    return best;
  };
  const cross = [[0, -1, 0], [0, 0, 0], [0, 1, 0], [0, 2, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]];
  return canon(prints.map((p) => p.state.pos)) === canon(cross);
}

/** A full net made by rolling (for jumping straight to a beat that needs one). Deterministic for a seed. */
export function autoBook(dim: 3 | 4, seed = 3): Book {
  const b = new Book(startRoll(dim));
  const n = rollDirections(dim);
  let s = seed;
  const order = () => { const o = [...Array(n).keys()]; for (let i = n - 1; i > 0; i--) { s = (s * 1103515245 + 12345) & 0x7fffffff; const j = s % (i + 1); [o[i], o[j]] = [o[j]!, o[i]!]; } return o; };
  const go = (): boolean => {
    if (b.full) return true;
    for (const d of order()) {
      const v = b.judge(d);
      if (v.kind !== 'print') continue;
      b.commit(v);
      if (go()) return true;
      b.undo();
    }
    return false;
  };
  go();
  return b;
}

// ---------------------------------------------------------------------------------------------- motion
/** One eased roll or turn (or a refused nudge, which tips a little and settles back). Slow enough to watch:
 *  the default 1.4 s; plate III's turn through w takes 2 s. */
export class Motion {
  from: RollState; anim: RollAnim; to: RollState; t = 0; dur: number; refused: boolean;
  constructor(from: RollState, anim: RollAnim, to: RollState, refused = false, dur?: number) {
    this.from = from; this.anim = anim; this.to = to; this.refused = refused; this.dur = dur ?? (refused ? 0.9 : 1.4);
  }
  get u(): number { return Math.min(1, this.t / this.dur); }
  /** Rolled fraction 0..1, eased in and out (smootherstep); a refusal rises to 0.16 and returns. */
  get a(): number {
    const x = this.u;
    return this.refused ? 0.16 * Math.sin(Math.PI * ease(x)) : x * x * x * (x * (6 * x - 15) + 10);
  }
  get done(): boolean { return this.t >= this.dur; }
  pose(): { center: V4; orient: M4 } { return rollPose(this.from, this.anim, this.a); }
}

// ---------------------------------------------------------------------------------------------- drawing
/** Hinton's colour as hatching ink: the light ones are deepened so their lines still read on cream. */
export function hatchInk(c: RGBA): RGBA {
  const lum = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
  return mix(c, palette.ink, Math.min(0.42, Math.max(0, (lum - 0.42) * 1.1)));
}

/** Wind triangles (flat list of corners, 3 per triangle) counter-clockwise as seen from the eye, so the hatch
 *  shader never flips their normals (it lights back-facing triangles from behind). */
export function facing(tris: V3[], eye: V3): V3[] {
  const out: V3[] = [];
  for (let k = 0; k + 2 < tris.length; k += 3) {
    const a = tris[k]!, b = tris[k + 1]!, c = tris[k + 2]!;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const toward = nx * (eye[0] - a[0]) + ny * (eye[1] - a[1]) + nz * (eye[2] - a[2]) >= 0;
    out.push(a, toward ? b : c, toward ? c : b);
  }
  return out;
}

/** An open box: the faces of a projected cube (8 points in cellBox order) turned away from the eye, hatched in
 *  `color`, so it can be seen into. The faces lean toward the renderer's light so they stay pale. */
export function openBox(r: Renderer, pts: V3[], box: Box, eye: V3, color: RGBA, light?: V3, lean = 0.55): void {
  const c: V3 = [0, 0, 0];
  for (const p of pts) { c[0] += p[0] / 8; c[1] += p[1] / 8; c[2] += p[2] / 8; }
  const hatch: number[] = [], hn: number[] = [];
  for (const f of box.faces) {
    const [a, b, cc, d] = f.map((k) => pts[k]!) as [V3, V3, V3, V3];
    const fc: V3 = [(a[0] + b[0] + cc[0] + d[0]) / 4, (a[1] + b[1] + cc[1] + d[1]) / 4, (a[2] + b[2] + cc[2] + d[2]) / 4];
    const out: V3 = [fc[0] - c[0], fc[1] - c[1], fc[2] - c[2]];
    const toEye: V3 = [eye[0] - fc[0], eye[1] - fc[1], eye[2] - fc[2]];
    if (out[0] * toEye[0] + out[1] * toEye[1] + out[2] * toEye[2] >= 0) continue;
    const l = Math.hypot(out[0], out[1], out[2]) || 1, k = light ? lean : 0;
    const n: V3 = [-out[0] / l + k * (light?.[0] ?? 0), -out[1] / l + k * (light?.[1] ?? 0), -out[2] / l + k * (light?.[2] ?? 0)];
    const nl = Math.hypot(n[0], n[1], n[2]) || 1;
    for (const p of facing([a, b, cc, a, cc, d], eye)) { hatch.push(...p); hn.push(n[0] / nl, n[1] / nl, n[2] / nl); }
  }
  if (hatch.length) r.mesh(hatch, hn, { color, hatch: true });
}

export interface BodyLook {
  strong?: number;   // width of edges in the room (default 2.6)
  fine?: number;     // width of shadow edges at the room (default 1.25); falls with w
  alpha?: number;
  only?: number[];   // draw only the edges of these cells
}
/** The body's edges (a tesseract's 32, a die's 12) for a pose, by plate II's rule: in the room, strong ink; toward
 *  ana, fine vermilion, solid; toward kata, blue dashed; weight and strength falling with distance. Returns the
 *  projected vertices (vertex m has body axis b at +1/2 iff bit b of m is set). */
export function drawBody(r: Renderer, dim: 3 | 4, pose: { center: V4; orient: M4 }, c: V3, L: number, o: BodyLook = {}): V3[] {
  const strong = o.strong ?? 2.6, fine = o.fine ?? 1.25, alpha = o.alpha ?? 1;
  const v4: V4[] = [];
  for (let m = 0; m < 1 << dim; m++) {
    const v: V4 = [0, 0, 0, 0];
    for (let b = 0; b < dim; b++) v[b] = m >> b & 1 ? 0.5 : -0.5;
    v4.push(place(pose, v));
  }
  const v3 = v4.map((v) => proj(v, c, L));
  if (alpha <= 0.01) return v3;
  const cellOf = (m: number, n: number) => { const out: number[] = []; for (let b = 0; b < dim; b++) if ((m >> b & 1) === (n >> b & 1)) out.push(2 * b + (m >> b & 1)); return out; };
  const edges: { i: number; j: number; z: number }[] = [];
  for (let i = 0; i < v4.length; i++) for (let b = 0; b < dim; b++) {
    if (i >> b & 1) continue;
    const j = i | 1 << b;
    if (o.only && !cellOf(i, j).some((k) => o.only!.includes(k))) continue;
    const e = r.eye, A = v3[i]!, B = v3[j]!;
    edges.push({ i, j, z: -Math.hypot((A[0] + B[0]) / 2 - e[0], (A[1] + B[1]) / 2 - e[1], (A[2] + B[2]) / 2 - e[2]) });
  }
  edges.sort((a, b) => a.z - b.z);     // far to near, so the halos cut the farther lines
  for (const { i, j } of edges) {
    const wa = dim === 4 ? v4[i]![3] : 0, wb = dim === 4 ? v4[j]![3] : 0;
    const wm = Math.max(Math.abs(wa), Math.abs(wb)), wav = (wa + wb) / 2;
    const room = 1 - ease(wm / 0.3);
    const width = fine * (1 - 0.32 * Math.min(1, Math.abs(wav))) + (strong - fine) * room;
    const fall = 1 - 0.3 * Math.min(1, Math.abs(wav));
    const ca = withAlpha(wColor(wa * 0.75), alpha * fall), cb = withAlpha(wColor(wb * 0.75), alpha * fall);
    r.lines([...v3[i]!, ...v3[j]!], { color: palette.ink, width, dash: wav < -1e-6 ? 6 : undefined, halo: 0.6 }, new Float32Array([...ca, ...cb]));
  }
  return v3;
}

/** Projected points of one cell of a posed body, and its mean w. */
export function cellPoints(dim: 3 | 4, cell: number, pose: { center: V4; orient: M4 }, c: V3, L: number): { pts: V3[]; w: number } {
  const v4 = cellBox(dim, cell).verts.map((v) => place(pose, v));
  return { pts: v4.map((v) => proj(v, c, L)), w: v4.reduce((s, v) => s + v[3], 0) / v4.length };
}

/** Eye position of an orbit camera (for open-box faces). */
export function eyeOf(o: { yaw: number; pitch: number; dist: number; target: V3 }): V3 {
  const p = Math.max(-1.5, Math.min(1.5, o.pitch));
  return [o.target[0] + o.dist * Math.cos(p) * Math.sin(o.yaw), o.target[1] + o.dist * Math.sin(p), o.target[2] + o.dist * Math.cos(p) * Math.cos(o.yaw)];
}

/** The renderer's light (fixed in view space) as a world direction, for a camera looking from eye to target. */
export function lightOf(eye: V3, target: V3): V3 {
  let fx = target[0] - eye[0], fy = target[1] - eye[1], fz = target[2] - eye[2];
  const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
  const rl = Math.hypot(fz, fx) || 1, rx = -fz / rl, rz = fx / rl;          // right = f × y
  const ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy;                 // up = right × f
  const L = [-0.5, 0.75, 0.45], l = Math.hypot(L[0]!, L[1]!, L[2]!);
  const k = (x: number) => x / l;
  return [k(L[0]! * rx + L[1]! * ux - L[2]! * fx), k(L[1]! * uy - L[2]! * fy), k(L[0]! * rz + L[1]! * uz - L[2]! * fz)];
}

/** The chosen face of the cell in the room (dim 4: a square; dim 3: an edge of the resting face). It lies in
 *  the room (w = 0), so it is drawn where it is. */
export function faceOutline(dim: 3 | 4, pose: { center: V4; orient: M4 }, dir: number): V3[] {
  // world: the face of the resting cell on the side dir; it is the hinge of a roll in dir
  const fa = floorOf(dim), up = upOf(dim);
  const axis = fa[dir >> 1]!, sg = dir & 1 ? -1 : 1;
  const ctr = pose.center;
  const others = fa.filter((a) => a !== axis);
  const pts: V3[] = [];
  const corners = others.length === 2 ? [[-1, -1], [1, -1], [1, 1], [-1, 1]] : [[-1], [1]];
  for (const k of corners) {
    const p: V4 = [ctr[0], ctr[1], ctr[2], ctr[3]];
    p[up] = 0; p[axis] = ctr[axis]! + sg * 0.5;
    others.forEach((a, j) => { p[a] = ctr[a]! + 0.5 * k[j]!; });
    pts.push([p[0], p[1], p[2]]);
  }
  return pts;
}

/** World direction vectors for the roll directions (for pickDirection). */
export function rollDirs(dim: 3 | 4): V3[] {
  const fa = floorOf(dim), out: V3[] = [];
  for (const a of fa) for (const s of [1, -1]) { const v: V3 = [0, 0, 0]; v[a] = 0.62 * s; out.push(v); }
  return out;
}

/** The right stick choosing one of the faces (roll directions), camera-relative (call after r.camera).
 *  While held, pickDirection with hysteresis. Two faces can line up on screen (one toward you, one up); a fresh
 *  flick toward the face already chosen moves to the other face lying that way, so every face can be reached
 *  from any view. The choice is sticky: the thumb leaves the stick to press A. */
export class FacePicker {
  sel = -1;
  private held = false;
  update(r: Renderer, i: Input, origin: V3, dirs: V3[]): void {
    const m = Math.hypot(i.rx, i.ry);
    if (m < 0.5) { this.held = false; return; }
    if (this.held) {
      const k = pickDirection(r, i.rx, i.ry, origin, dirs, this.sel);
      if (k >= 0) this.sel = k;
      return;
    }
    this.held = true;
    const k = pickDirection(r, i.rx, i.ry, origin, dirs, -1);
    if (k < 0) return;
    if (k === this.sel) {
      // another face lying the same way on screen? take it
      const o = r.toScreen(origin);
      const sx = i.rx / m, sy = -i.ry / m;
      let alt = -1, best = Math.cos(0.6);
      if (o) dirs.forEach((d, j) => {
        if (j === k) return;
        const p = r.toScreen([origin[0] + d[0], origin[1] + d[1], origin[2] + d[2]]);
        if (!p) return;
        const vx = p[0] - o[0], vy = p[1] - o[1], l = Math.hypot(vx, vy);
        if (l < 6) return;
        const sc = (vx * sx + vy * sy) / l;
        if (sc > best) { best = sc; alt = j; }
      });
      if (alt >= 0) this.sel = alt;
    } else this.sel = k;
  }
}
