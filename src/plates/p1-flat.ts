// Plate I, "The Flat Country": a solid passes through a page (slices), then a 4D solid through our room.
// Scene A (beats 1-5): the page is the ground; a ball and a cube hang above it. Scene B (beats 6-8): the page
// sinks to become the floor of the room, and the main view shows what the room sees: the 3D section, hatched.
// Two insets: "what the page sees" (scene A only) and "from the side" (the page or room as a line, the solid
// as its outline crossing it, so position along the hidden direction is seen as a place).
import { apply, identity, rotSlerp, type M4, type V3 } from '../engine/math4';
import { cube, tesseract } from '../engine/polytopes';
import { slicePlane, sliceW, type SliceMesh } from '../engine/slice';
import { inset, OrbitCam } from '../engine/helpers';
import { palette, withAlpha, type RGBA, type Renderer } from '../engine/render';
import type { Plate } from '../engine/plate';

type Shape = 'ball' | 'cube' | 'hyper' | 'tess';
type Need = 'none' | 'flat' | 'corner';

interface Sec {
  empty: boolean;
  loops: [number, number][][];   // scene A: the section on the page, (x, z)
  mesh: SliceMesh | null;        // scene B tesseract section
  radius: number;                // ball / hypersphere section radius
  xlo: number; xhi: number;      // horizontal extent of the section (for the side inset)
  zhi: number;
}
interface S {
  cam: OrbitCam;
  scene: number; sceneTo: number;       // 0 = page (A), 1 = room (B), eased
  shape: Shape;
  c: number; cv: number; cTo: number | null;   // centre of the solid along the hidden direction
  tilt: number; tiltTo: number; canTip: boolean;
  pop: number;                          // 0..1: a shape grows in when it first appears
  need: Need; above: boolean; tainted: boolean;
  sec: Sec;
}

const SIZE: Record<Shape, number> = { ball: 1.05, cube: 1.15, hyper: 1.2, tess: 1.55 };   // circumradius, world units
const START: Record<Shape, number> = { ball: 1.75, cube: 1.7, hyper: 1.95, tess: 2.25 };
const CMAX = 2.7;
const PAGE = 1.8;                         // half-size of the sheet
const ROOM_Y = -1.6;                      // where the floor of the room sits in scene B

const CUBE = cube();
const TESS = tesseract();
const smooth = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };

// A cube's rotation taking the body diagonal (1,1,1) to straight up as t goes 0 → 1 (Rodrigues about (-1,0,1)/√2).
function cubeRot(t: number): number[] {
  const th = t * Math.acos(1 / Math.sqrt(3));
  const k: V3 = [-Math.SQRT1_2, 0, Math.SQRT1_2];
  const c = Math.cos(th), s = Math.sin(th), o = 1 - c;
  return [
    c + k[0] * k[0] * o, -k[2] * s + k[0] * k[1] * o, k[1] * s + k[0] * k[2] * o,
    k[2] * s + k[1] * k[0] * o, c + k[1] * k[1] * o, -k[0] * s + k[1] * k[2] * o,
    -k[1] * s + k[2] * k[0] * o, k[0] * s + k[2] * k[1] * o, c + k[2] * k[2] * o,
  ];
}
const m4of3 = (m: number[]): M4 => {
  const r = identity();
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[i * 4 + j] = m[i * 3 + j]!;
  return r;
};
// The tesseract's rotation taking its long diagonal (1,1,1,1)/2 onto w (rows: three vectors orthogonal to it, then it).
const TESS_VERTEX: M4 = (() => {
  const rows = [[1, -1, 0, 0], [1, 1, -2, 0], [1, 1, 1, -3], [1, 1, 1, 1]].map((r) => { const l = Math.hypot(...r); return r.map((x) => x / l); });
  const det = (m: number[][]): number => {
    if (m.length === 1) return m[0]![0]!;
    let d = 0;
    for (let j = 0; j < m.length; j++) d += (j % 2 ? -1 : 1) * m[0]![j]! * det(m.slice(1).map((r) => r.filter((_, k) => k !== j)));
    return d;
  };
  if (det(rows) < 0) rows[0] = rows[0]!.map((x) => -x);
  return Float64Array.from(rows.flat());
})();

const tessRot = (t: number): M4 => rotSlerp(identity(), TESS_VERTEX, t);
const rot3 = (s: S): number[] => cubeRot(s.tilt);

function section(s: S): Sec {
  const e: Sec = { empty: true, loops: [], mesh: null, radius: 0, xlo: 0, xhi: 0, zhi: 0 };
  const k = SIZE[s.shape];
  if (s.shape === 'ball' || s.shape === 'hyper') {
    const r2 = k * k - s.c * s.c;
    if (r2 > 1e-4) { e.empty = false; e.radius = Math.sqrt(r2); e.xlo = -e.radius; e.xhi = e.radius; e.zhi = e.radius; }
  } else if (s.shape === 'cube') {
    const R = rot3(s);
    const loops = slicePlane(CUBE, m4of3(R), -s.c / k).loops.map((l) => l.map(([x, z]) => [x * k, z * k] as [number, number]));
    if (loops.length) {
      e.empty = false; e.loops = loops;
      const xs = loops[0]!.map((p) => p[0]), zs = loops[0]!.map((p) => p[1]);
      e.xlo = Math.min(...xs); e.xhi = Math.max(...xs); e.zhi = Math.max(...zs);
    }
  } else {
    const m = sliceW(TESS, tessRot(s.tilt), -s.c / k);
    if (m.positions.length) {
      e.empty = false; e.mesh = m;
      let lo = Infinity, hi = -Infinity, zh = -Infinity;
      for (let i = 0; i < m.positions.length; i += 3) { lo = Math.min(lo, m.positions[i]! * k); hi = Math.max(hi, m.positions[i]! * k); zh = Math.max(zh, m.positions[i + 2]! * k); }
      e.xlo = lo; e.xhi = hi; e.zhi = zh;
    }
  }
  return e;
}

// ------------------------------------------------------------------------------------------ drawing helpers
const ease = (r: Renderer, a: V3, b: V3, col: RGBA, w: number, alpha: number) => r.line(a, b, { color: withAlpha(col, col[3] * alpha), width: w });

/** Segments (xyz pairs) drawn in ink above the page and faintly below it (y < 0 in scene A). */
function drawSplit(r: Renderer, segs: number[], width: number, alpha: number, split: boolean): void {
  const up: number[] = [], dn: number[] = [];
  for (let i = 0; i < segs.length; i += 6) {
    const a: V3 = [segs[i]!, segs[i + 1]!, segs[i + 2]!], b: V3 = [segs[i + 3]!, segs[i + 4]!, segs[i + 5]!];
    if (!split || (a[1] >= 0 && b[1] >= 0)) { up.push(...a, ...b); continue; }
    if (a[1] <= 0 && b[1] <= 0) { dn.push(...a, ...b); continue; }
    const t = a[1] / (a[1] - b[1]);
    const m: V3 = [a[0] + (b[0] - a[0]) * t, 0, a[2] + (b[2] - a[2]) * t];
    if (a[1] > 0) { up.push(...a, ...m); dn.push(...m, ...b); } else { dn.push(...a, ...m); up.push(...m, ...b); }
  }
  if (up.length) r.lines(up, { color: withAlpha(palette.ink, alpha), width });
  if (dn.length) r.lines(dn, { color: withAlpha(palette.inkSoft, 0.4 * alpha), width: width * 0.85 });
}

function ringSegs(n: number, f: (th: number) => V3): number[] {
  const o: number[] = [];
  let p = f(0);
  for (let i = 1; i <= n; i++) { const q = f((i / n) * Math.PI * 2); o.push(...p, ...q); p = q; }
  return o;
}

/** Engraved wire sphere: equator, two meridians and two parallels. */
function ballSegs(R: number, cy: number): number[] {
  const o: number[] = [];
  const at = (x: number, y: number, z: number): V3 => [x * R, y * R + cy, z * R];
  o.push(...ringSegs(48, (t) => at(Math.cos(t), 0, Math.sin(t))));
  o.push(...ringSegs(48, (t) => at(Math.cos(t), Math.sin(t), 0)));
  o.push(...ringSegs(48, (t) => at(0, Math.sin(t), Math.cos(t))));
  for (const h of [-0.62, 0.62]) { const q = Math.sqrt(1 - h * h); o.push(...ringSegs(40, (t) => at(q * Math.cos(t), h, q * Math.sin(t)))); }
  return o;
}

function cubeSegs(s: S, scale: number): number[] {
  const R = rot3(s), k = SIZE.cube * scale;
  const P = CUBE.verts.map((v) => [(R[0]! * v[0] + R[1]! * v[1] + R[2]! * v[2]) * k, (R[3]! * v[0] + R[4]! * v[1] + R[5]! * v[2]) * k + s.c, (R[6]! * v[0] + R[7]! * v[1] + R[8]! * v[2]) * k]);
  const o: number[] = [];
  for (const [i, j] of CUBE.edges) o.push(...P[i]!, ...P[j]!);
  return o;
}

// A unit UV sphere as triangles with normals, for the hatched ball the room sees.
const UV = (() => {
  const nu = 28, nv = 18, pos: number[] = [];
  const pt = (i: number, j: number): V3 => { const u = (i / nu) * Math.PI * 2, v = (j / nv) * Math.PI - Math.PI / 2; return [Math.cos(v) * Math.cos(u), Math.sin(v), Math.cos(v) * Math.sin(u)]; };
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const a = pt(i, j), b = pt(i + 1, j), c = pt(i + 1, j + 1), d = pt(i, j + 1);
    pos.push(...a, ...c, ...b, ...a, ...d, ...c);
  }
  return new Float32Array(pos);
})();
const ballMesh = (R: number, off: V3) => {
  const p = new Float32Array(UV.length);
  for (let i = 0; i < UV.length; i += 3) { p[i] = UV[i]! * R + off[0]; p[i + 1] = UV[i + 1]! * R + off[1]; p[i + 2] = UV[i + 2]! * R + off[2]; }
  return { positions: p, normals: UV };
};

function hull(pts: [number, number][]): [number, number][] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o: [number, number], a: [number, number], b: [number, number]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: [number, number][] = [], up: [number, number][] = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2]!, lo[lo.length - 1]!, q) <= 1e-9) lo.pop(); lo.push(q); }
  for (const q of [...p].reverse()) { while (up.length >= 2 && cr(up[up.length - 2]!, up[up.length - 1]!, q) <= 1e-9) up.pop(); up.push(q); }
  lo.pop(); up.pop();
  return lo.concat(up);
}

/** The solid's outline in the (horizontal, hidden) plane: x against y in scene A, x against w in scene B. */
function outline(s: S): [number, number][] {
  const k = SIZE[s.shape];
  if (s.shape === 'ball' || s.shape === 'hyper') return Array.from({ length: 64 }, (_, i) => { const t = (i / 64) * Math.PI * 2; return [Math.cos(t) * k, Math.sin(t) * k + s.c] as [number, number]; });
  if (s.shape === 'cube') { const R = rot3(s); return hull(CUBE.verts.map((v) => [(R[0]! * v[0] + R[1]! * v[1] + R[2]! * v[2]) * k, (R[3]! * v[0] + R[4]! * v[1] + R[5]! * v[2]) * k + s.c] as [number, number])); }
  const R = tessRot(s.tilt);
  return hull(TESS.verts.map((v) => { const q = apply(R, v); return [q[0] * k, q[3] * k + s.c] as [number, number]; }));
}

// ------------------------------------------------------------------------------------------ beats
function setShape(s: S, shape: Shape, c = START[shape]): void {
  s.shape = shape; s.c = c; s.cv = 0; s.cTo = null; s.pop = 0; s.tilt = 0; s.tiltTo = 0;
}
/** Make sure the solid is whole and well above the page/room, ready to fall through. */
function raise(s: S, shape: Shape, tip: boolean, need: Need): void {
  if (s.shape !== shape || s.c < SIZE[shape] + 0.1) setShape(s, shape);
  s.tiltTo = 0; if (!tip) { s.tilt = 0; }
  s.canTip = tip; s.need = need; s.above = true; s.tainted = false;
  s.sceneTo = shape === 'hyper' || shape === 'tess' ? 1 : 0;
}
const lookHints = [{ key: 'ls', label: 'look' }];

const plate: Plate<S> = {
  id: 'p1-flat', numeral: 'I', title: 'The Flat Country',
  epigraph: { text: 'Upward, not Northward.', by: 'Edwin Abbott, Flatland, 1884' },

  init: () => ({
    cam: new OrbitCam({ yaw: -0.5, pitch: 0.5, dist: 12.5, target: [0, 0.5, 0] }),
    scene: 0, sceneTo: 0, shape: 'ball', c: START.ball, cv: 0, cTo: null, tilt: 0, tiltTo: 0, canTip: false, pop: 1,
    need: 'none', above: true, tainted: false,
    sec: { empty: true, loops: [], mesh: null, radius: 0, xlo: 0, xhi: 0, zhi: 0 },
  }),

  beats: [
    {
      id: 'country',
      say: 'This page is a country. Whoever lives in it knows north and south, east and west, and nothing else.',
      hints: lookHints,
      enter: (s) => { s.cam.resetTravel(); s.sceneTo = 0; if (s.shape !== 'ball') setShape(s, 'ball'); s.canTip = false; },
      done: (s) => s.cam.travel >= 90,
    },
    {
      id: 'ball',
      say: 'A ball hangs above the page. Lower it.',
      hints: [{ key: 'lt/rt', label: 'lower / raise' }, { key: 'ls', label: 'look' }],
      enter: (s) => { s.sceneTo = 0; s.canTip = false; s.need = 'none'; if (s.shape !== 'ball' || s.c < SIZE.ball + 0.1) setShape(s, 'ball'); },
      done: (s) => s.shape === 'ball' && !s.sec.empty && s.c < SIZE.ball - 0.02,
    },
    {
      id: 'arrives',
      say: 'To the page, a point has arrived from nowhere. Keep going.',
      margin: { text: '…my Circle will become smaller and smaller till it dwindles to a point and finally vanishes.', by: 'the Sphere, in *Flatland*' },
      hints: [{ key: 'lt/rt', label: 'lower / raise' }, { key: 'ls', label: 'look' }],
      enter: (s) => {
        s.sceneTo = 0; s.canTip = false; s.need = 'none'; s.above = true; s.tainted = false;
        if (s.shape !== 'ball') setShape(s, 'ball', SIZE.ball);
        if (s.c > SIZE.ball - 0.012) s.cTo = SIZE.ball - 0.012;
      },
      done: (s) => s.shape === 'ball' && s.above && s.sec.empty && s.c < 0,
    },
    {
      id: 'cube-flat',
      say: 'A cube, flat side first. The page sees a square appear all at once, wait, and go.',
      hints: [{ key: 'lt/rt', label: 'lower / raise' }, { key: 'ls', label: 'look' }],
      enter: (s) => raise(s, 'cube', false, 'flat'),
      done: (s) => s.shape === 'cube' && s.above && !s.tainted && s.sec.empty && s.c < 0,
    },
    {
      id: 'cube-corner',
      say: 'Tip it onto a corner and send it through again.',
      hints: [{ key: 'x', label: 'tip' }, { key: 'lt/rt', label: 'lower / raise' }, { key: 'ls', label: 'look' }],
      enter: (s) => raise(s, 'cube', true, 'corner'),
      done: (s) => s.shape === 'cube' && s.above && !s.tainted && s.sec.empty && s.c < 0 && s.tilt > 0.97,
    },
    {
      id: 'leave',
      say: 'Now leave the page. This room is a country too, and something stands beside it, in a direction you cannot point to.',
      margin: { text: 'Hinton wrote *ana* and *kata* “for up and down in the fourth dimension”.' },
      hints: [{ key: 'lt/rt', label: 'kata / ana' }, { key: 'ls', label: 'look' }],
      enter: (s) => raise(s, 'hyper', false, 'none'),
      done: (s) => s.shape === 'hyper' && s.above && s.sec.empty && s.c < 0,
    },
    {
      id: 'tess-flat',
      say: 'A tesseract, flat side first: a cube appears all at once, waits, and goes.',
      hints: [{ key: 'lt/rt', label: 'kata / ana' }, { key: 'ls', label: 'look' }],
      enter: (s) => raise(s, 'tess', false, 'flat'),
      done: (s) => s.shape === 'tess' && s.above && !s.tainted && s.sec.empty && s.c < 0,
    },
    {
      id: 'tess-corner',
      say: 'Tip it onto a corner.',
      hints: [{ key: 'x', label: 'tip' }, { key: 'lt/rt', label: 'kata / ana' }, { key: 'ls', label: 'look' }],
      enter: (s) => raise(s, 'tess', true, 'corner'),
      done: (s) => s.shape === 'tess' && s.above && !s.tainted && s.sec.empty && s.c < 0 && s.tilt > 0.97,
    },
    {
      id: 'close',
      say: 'A slice is true. It is never the whole thing.',
      hints: [{ key: 'x', label: 'tip' }, { key: 'lt/rt', label: 'kata / ana' }, { key: 'y', label: 'rest' }, { key: 'ls', label: 'look' }],
      enter: (s) => { s.canTip = true; s.need = 'none'; if (s.shape !== 'tess') raise(s, 'tess', true, 'none'); },
      free: true,
      done: () => false,
    },
  ],

  update(s, c) {
    const { input: i, dt } = c;
    s.cam.update(i, dt, c.still ? 0 : 0.03);
    // Along the hidden direction: eased velocity; a beat may glide the solid to a place until the player takes over.
    const dir = i.rt - i.lt;
    s.cv += (dir * 0.95 - s.cv) * Math.min(1, dt * 4);
    if (s.cTo !== null) {
      if (Math.abs(dir) > 0.05) s.cTo = null;
      else { s.c += (s.cTo - s.c) * Math.min(1, dt * 2.2); s.cv = 0; if (Math.abs(s.cTo - s.c) < 0.004) { s.c = s.cTo; s.cTo = null; } }
    }
    s.c = Math.max(-CMAX, Math.min(CMAX, s.c + s.cv * dt));
    if (s.canTip && i.pressed('x')) s.tiltTo = s.tiltTo > 0.5 ? 0 : 1;
    if (i.pressed('y')) { s.tiltTo = 0; s.cTo = START[s.shape]; }
    s.tilt += (s.tiltTo - s.tilt) * Math.min(1, dt * 2.4);
    if (Math.abs(s.tiltTo - s.tilt) < 0.0015) s.tilt = s.tiltTo;
    s.pop = Math.min(1, s.pop + dt * 0.9);
    s.scene += (s.sceneTo - s.scene) * Math.min(1, dt * 1.6);
    if (Math.abs(s.sceneTo - s.scene) < 0.002) s.scene = s.sceneTo;

    s.sec = section(s);
    // Bookkeeping for "passed through": it must start whole above, never cut at the wrong tilt, and end whole below.
    if (s.sec.empty && s.c > 0) { s.above = true; s.tainted = false; }
    if (!s.sec.empty) {
      if (s.need === 'flat' && s.tilt > 0.03) s.tainted = true;
      if (s.need === 'corner' && s.tilt < 0.97) s.tainted = true;
    }
    c.audio.ana(Math.max(-1, Math.min(1, s.c / CMAX)));
    c.audio.axis(3, s.tilt * 5);
    c.audio.axis(1, s.shape === 'tess' || s.shape === 'hyper' ? 0 : s.tilt * 3);
  },

  draw(s, c) {
    const { r, ui } = c;
    const t = smooth(s.scene), a = 1 - t;           // a: how much of the page is left
    const k = SIZE[s.shape], sc = smooth(s.pop);
    const sec = s.sec;
    const inB = s.shape === 'hyper' || s.shape === 'tess';

    s.cam.apply(r, { target: [0, 0.05 * a - 0.3 * t, 0] });
    r.ground(ROOM_Y * t - 0.01, 3.3);

    // ---- scene A: the sheet, the solid above it, its section inked on the sheet
    if (a > 0.01) {
      const P = PAGE;
      const corners: V3[] = [[-P, 0, -P], [P, 0, -P], [P, 0, P], [-P, 0, P]];
      for (let q = 0; q < 4; q++) ease(r, corners[q]!, corners[(q + 1) % 4]!, palette.ink, 1.5, a * 0.9);
      ui.label('page', 'the page', a < 0.5 ? null : r.toScreen([P * 0.55, 0, P + 0.32]), 'soft');
      if (!inB) {
        const segs = s.shape === 'ball' ? ballSegs(k * sc, s.c) : cubeSegs(s, sc);
        drawSplit(r, segs, 1.5, a, true);
      }
      if (!sec.empty && !inB && a > 0.5) {
        let tri: number[] = [];
        let ring: number[] = [];
        if (s.shape === 'ball') {
          const n = 56, R = sec.radius;
          const pts: V3[] = Array.from({ length: n }, (_, j) => [Math.cos((j / n) * 6.2832) * R, 0.004, Math.sin((j / n) * 6.2832) * R]);
          for (let j = 0; j < n; j++) { const p = pts[j]!, q = pts[(j + 1) % n]!; tri.push(0, 0.004, 0, q[0], q[1], q[2], p[0], p[1], p[2]); ring.push(...p, ...q); }
        } else {
          const L = sec.loops[0]!;
          const cx = L.reduce((q, p) => q + p[0], 0) / L.length, cz = L.reduce((q, p) => q + p[1], 0) / L.length;
          for (let j = 0; j < L.length; j++) {
            const p = L[j]!, q = L[(j + 1) % L.length]!;
            tri.push(cx, 0.004, cz, q[0], 0.004, q[1], p[0], 0.004, p[1]);
            ring.push(p[0], 0.004, p[1], q[0], 0.004, q[1]);
          }
        }
        const nrm = new Float32Array(tri.length); for (let j = 1; j < nrm.length; j += 3) nrm[j] = 1;
        r.mesh(tri, nrm, { color: palette.ink, hatch: true });
        r.lines(ring, { color: palette.ink, width: 2.6 });
        if (s.shape === 'ball' && sec.radius < 0.1) r.dot([0, 0.004, 0], 4, palette.ink);
      }
    }

    // ---- scene B: what the room sees
    if (inB && t > 0.3) {
      if (sec.mesh) {
        const m = sec.mesh, p = new Float32Array(m.positions.length);
        for (let j = 0; j < p.length; j++) p[j] = m.positions[j]! * k;
        r.mesh(p, m.normals, { color: palette.ink, hatch: true });
        const e = new Float32Array(m.edges.length); for (let j = 0; j < e.length; j++) e[j] = m.edges[j]! * k;
        r.lines(e, { color: palette.ink, width: 1.6, occlude: true });
        const fl = new Float32Array(p.length);
        for (let j = 0; j < p.length; j += 3) { fl[j] = p[j]! + 0.25; fl[j + 1] = ROOM_Y + 0.003; fl[j + 2] = p[j + 2]! + 0.2; }
        r.mesh(fl, null, { color: palette.wash, wash: true });
      } else if (s.shape === 'hyper' && !sec.empty) {
        const b = ballMesh(sec.radius, [0, 0, 0]);
        r.mesh(b.positions, b.normals, { color: palette.ink, hatch: true });
        const fl = new Float32Array(b.positions.length);
        for (let j = 0; j < fl.length; j += 3) { fl[j] = b.positions[j]! + 0.25; fl[j + 1] = ROOM_Y + 0.003 + (b.positions[j + 1]! * 0.02); fl[j + 2] = b.positions[j + 2]! + 0.2; }
        // a flat wash disc on the floor for the shadow of the ball
        const n = 40, d: number[] = [];
        for (let j = 0; j < n; j++) { const u = (j / n) * 6.2832, v = ((j + 1) / n) * 6.2832; d.push(0.25, ROOM_Y + 0.003, 0.2, 0.25 + Math.cos(v) * sec.radius, ROOM_Y + 0.003, 0.2 + Math.sin(v) * sec.radius, 0.25 + Math.cos(u) * sec.radius, ROOM_Y + 0.003, 0.2 + Math.sin(u) * sec.radius); }
        r.mesh(d, null, { color: palette.wash, wash: true });
      }
      if (t > 0.9) ui.label('room', 'what the room sees', [innerWidth * 0.5, 110], 'soft');
    }

    // ---- names for what is seen (only when the section is clearly one thing)
    if (!sec.empty) {
      const pos = (dx: number): [number, number] | null => { const q = inB ? r.toScreen([0, 0, 0]) : r.toScreen([sec.xhi, 0.05, 0]); return q ? [q[0] + dx, q[1] - (inB ? 40 : 0)] : null; };
      let name = '', cap = '', tone: 'ink' | 'gold' = 'ink';
      if (s.shape === 'ball') name = sec.radius < 0.12 ? 'a point' : 'a circle';
      else if (s.shape === 'hyper') name = sec.radius < 0.12 ? 'a point' : 'a ball';
      else if (s.shape === 'cube') {
        const n = sec.loops[0]?.length ?? 0;
        if (s.tilt < 0.03 && n === 4) name = 'a square';
        else if (s.tilt > 0.97 && n === 3) name = 'a triangle';
        else if (s.tilt > 0.97 && n === 6) { name = 'a hexagon'; cap = 'No face of a cube is a hexagon.'; tone = 'gold'; }
      } else {
        const nc = sec.mesh ? new Set(Array.from(sec.mesh.cell)).size : 0;
        const nt = sec.mesh ? sec.mesh.positions.length / 9 : 0;
        if (s.tilt < 0.03 && nt > 0) name = 'a cube';
        else if (s.tilt > 0.97) {
          // count the cell families: 4 triangles = tetrahedron; 8 faces (4 tri + 4 hex) = truncated; 8 triangles = octahedron
          if (nc === 4 && nt <= 4) name = 'a tetrahedron';
          else if (nc === 8 && Math.abs(s.c) < 0.12 * k) { name = 'an octahedron'; cap = 'No cell of a tesseract is an octahedron.'; tone = 'gold'; }
          else if (nc >= 4) name = 'a truncated tetrahedron';
        }
      }
      const p = pos(inB ? 430 : 210);
      ui.label('sec', name, name ? p : null, tone);
      if (cap && p) ui.label('cap', cap, [p[0], p[1] + 26], 'gold'); else ui.label('cap', '', null);
    }

    // ---- inset: what the page sees (scene A only)
    if (a > 0.99) {
      inset(r, ui, 'page', [0.03, 0.06, 0.14, 0.224], 'what the page sees', { yaw: 0, pitch: 1.5, dist: 8.4, fov: 30 }, () => {
        const P = 1.95;
        const co: V3[] = [[-P, 0, -P], [P, 0, -P], [P, 0, P], [-P, 0, P]];
        for (let q = 0; q < 4; q++) r.line(co[q]!, co[(q + 1) % 4]!, { color: palette.inkSoft, width: 1.2, flat: true });
        if (sec.empty || inB) return;
        const tri: number[] = [], ring: number[] = [];
        const L: [number, number][] = s.shape === 'ball'
          ? Array.from({ length: 56 }, (_, j) => [Math.cos((j / 56) * 6.2832) * sec.radius, Math.sin((j / 56) * 6.2832) * sec.radius] as [number, number])
          : sec.loops[0]!;
        const cx = L.reduce((q, p) => q + p[0], 0) / L.length, cz = L.reduce((q, p) => q + p[1], 0) / L.length;
        for (let j = 0; j < L.length; j++) {
          const p = L[j]!, q = L[(j + 1) % L.length]!;
          tri.push(cx, 0, cz, q[0], 0, q[1], p[0], 0, p[1]);
          ring.push(p[0], 0, p[1], q[0], 0, q[1]);
        }
        const nrm = new Float32Array(tri.length); for (let j = 1; j < nrm.length; j += 3) nrm[j] = 1;
        r.mesh(tri, nrm, { color: palette.ink, hatch: true });
        r.lines(ring, { color: palette.ink, width: 2.4, flat: true });
      });
    } else ui.frame('page', null);

    // ---- inset: from the side. The page (or room) is a line; the solid is its outline crossing it.
    inset(r, ui, 'side', [0.2, 0.06, 0.085, 0.46], t > 0.5 ? 'from the side: where it stands, not when' : 'from the side',
      { yaw: 0, pitch: 0, dist: 16, fov: 30, target: [0, 0, 0] }, () => {
        const H = outline(s);
        const loop: number[] = [];
        for (let j = 0; j < H.length; j++) { const p = H[j]!, q = H[(j + 1) % H.length]!; loop.push(p[0], p[1], 0, q[0], q[1], 0); }
        r.lines(loop, { color: palette.ink, width: 1.8, flat: true });
        r.line([-0.95, 0, 0], [0.95, 0, 0], { color: palette.inkSoft, width: 1.2, flat: true });
        if (!sec.empty) r.line([sec.xlo, 0, 0], [sec.xhi, 0, 0], { color: palette.gold, width: 5, flat: true });
        const top = inB ? 'ana' : 'up', bot = inB ? 'kata' : 'down';
        ui.label('side-top', top, r.toScreen([0, 3.6, 0]), inB ? 'ana' : 'soft');
        ui.label('side-bot', bot, r.toScreen([0, -3.6, 0]), inB ? 'kata' : 'soft');
        const e = r.toScreen([0.95, 0, 0]);
        ui.label('side-line', inB ? 'the room' : 'the page', e ? [e[0] + 54, e[1]] : null, 'soft');
      });
  },

  debug: (s) => ({ shape: s.shape, c: +s.c.toFixed(2), tilt: +s.tilt.toFixed(2), above: s.above, tainted: s.tainted, empty: s.sec.empty, travel: Math.round(s.cam.travel), scene: +s.scene.toFixed(2) }),
};

export default plate;
