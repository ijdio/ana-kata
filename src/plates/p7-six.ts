// Plate VII, "The Six": the night plate. The six regular polychora in turn, a steady double rotation,
// a slice carried through the room, and free play.
import { apply, identity, mul, orthonormalize, rotPlane, rotToward, W, X, Y, Z, type M4 } from '../engine/math4';
import { cell120, cell16, cell24, cell5, cell600, tesseract, type Polytope } from '../engine/polytopes';
import { sliceW } from '../engine/slice';
import { drawGizmo, drawPolytope, drawSlice } from '../engine/draw4';
import { inset, OrbitCam } from '../engine/helpers';
import { palette } from '../engine/render';
import type { Plate } from '../engine/plate';
import type { Hint } from '../engine/ui';
import { clamp, drawPolyRel, ek, fa } from './lib-p567';

const SHAPES: (() => Polytope)[] = [cell5, tesseract, cell16, cell24, cell120, cell600];
const NAMES = ['5-cell', '8-cell', '16-cell', '24-cell', '120-cell', '600-cell'];
const CAPTIONS = [
  'five tetrahedra', 'eight cubes', 'sixteen tetrahedra',
  'twenty-four octahedra: the one with no counterpart in any other dimension',
  'a hundred and twenty dodecahedra', 'six hundred tetrahedra',
];
const SC = 0.98;              // drawing scale
const D = 3.2;                // perspective distance (the lamp)
const OMEGA = 0.55;           // double rotation rate, rad/s, in both planes

interface S {
  b: number; shape: number; pend: number; fade: number;
  rot: M4; c: number; wv: number; resetting: number;      // c: how far the shape is carried ana (kata < 0); the room cuts it at w = -c
  sliceOn: boolean; sliceMix: number; letgo: boolean; rate: number; home: boolean; onT: number; noll: number;
  cam: OrbitCam;
  seen: boolean[]; dwell: number; watch: number;
  sweptLo: boolean; sweptHi: boolean; tt: number; endT: number;
}
let cur: S | null = null;
const END_HINTS: Hint[] = [{ key: 'ls', label: 'look' }, { key: 'rs', label: 'turn' }, { key: 'a', label: 'slice' }, { key: 'lt/rt', label: 'kata / ana' }];
const START_HINT: Hint = { key: 'start', label: 'turn the page', main: true };

/** Change shape through a short fade (immediately when `now`). */
function pick(s: S, idx: number, now = false): void {
  idx = ((idx % 6) + 6) % 6;
  if (idx === s.shape && s.pend < 0) return;
  if (now) { s.shape = idx; s.pend = -1; s.fade = 1; } else s.pend = idx;
}

const plate: Plate<S> = {
  id: 'p7-six', numeral: 'VII', title: 'The Six', night: true,

  init: () => (cur = {
    b: 0, shape: 0, pend: -1, fade: 1, rot: mul(rotPlane(X, W, 0.3), rotPlane(Y, W, 0.18)), c: 0, wv: 0, resetting: 0,
    sliceOn: false, sliceMix: 0, letgo: false, rate: 0, home: false, onT: 0, noll: 0,
    cam: new OrbitCam({ yaw: -0.25, pitch: 0.25, dist: 7.4, target: [0, -0.35, 0] }),
    seen: [false, false, false, false, false, false], dwell: 0, watch: 0, sweptLo: false, sweptHi: false, tt: 0, endT: 0,
  }),

  beats: [
    {
      id: 'bern',
      say: 'Bern, 1852. Ludwig Schläfli finds all six regular shapes that four dimensions allow. The academies turn the work away. It is printed whole in 1901, after his death.',
      hints: [{ key: 'lb/rb', label: 'next', main: true }, { key: 'ls', label: 'look' }],
      enter: (s) => { s.b = 0; pick(s, 0, s.tt === 0); },
      done: (s) => s.shape !== 0 || s.pend >= 0,
    },
    {
      id: 'six',
      say: CAPTIONS[0]!,
      hints: [{ key: 'lb/rb', label: 'previous / next', main: true }, { key: 'ls', label: 'look' }],
      enter: (s) => { s.b = 1; s.seen = [false, false, false, false, false, false]; s.dwell = 0; },
      done: (s) => s.seen.every(Boolean),
    },
    {
      id: 'let-go',
      say: 'Turn it. Then let it go: it will turn two ways at once, as nothing in this room can.',
      hints: [{ key: 'rs', label: 'turn through w' }, { key: 'x', label: 'let go', main: true }, { key: 'y', label: 'rest' }, { key: 'lb/rb', label: 'shape' }],
      enter: (s) => { s.b = 2; s.letgo = false; s.watch = 0; },
      done: (s) => s.watch >= 6,
    },
    {
      id: 'slice',
      say: 'Slice it.',
      margin: { text: 'Alicia Boole Stott worked out these sections without coordinates, built them in cardboard, and posted photographs to Schoute in Groningen.' },
      hints: [{ key: 'a', label: 'slice', main: true }, { key: 'lt/rt', label: 'kata / ana' }, { key: 'rs', label: 'turn' }, { key: 'y', label: 'rest' }],
      enter: (s) => { s.b = 3; s.sliceOn = false; s.onT = 0; s.sweptLo = false; s.sweptHi = false; s.letgo = false; s.home = false; s.c = 0; s.wv = 0; pick(s, 4, s.tt === 0); },
      done: (s) => s.sweptLo && s.sweptHi,
    },
    {
      id: 'noll',
      say: 'In 1967 a man at Bell Labs filmed a hypercube by computer and reported that "no profound \'feeling\' or insight into the fourth spatial dimension was obtained." Perhaps. But he was only watching.',
      margin: { text: 'A. Michael Noll, *Communications of the ACM*, August 1967.' },
      hints: [{ key: 'ls', label: 'look', main: true }, { key: 'rs', label: 'turn' }, { key: 'x', label: 'let go' }, { key: 'lt/rt', label: 'kata / ana' }, { key: 'lb/rb', label: 'shape' }],
      // The shape comes back to the middle, the slice goes off, and it turns slowly two ways at once.
      enter: (s) => { s.b = 4; s.home = true; s.sliceOn = false; s.letgo = true; s.noll = 0; s.resetting = 0; pick(s, 4); },
      done: (s) => s.noll >= 7,
    },
    {
      id: 'end',
      say: 'Here you are not only watching.',
      // Start leads on: shown from the first moment (the runner adds the same hint at 12 s, so this steps aside then).
      get hints() { return cur && cur.endT > 11.9 ? END_HINTS : [...END_HINTS, START_HINT]; },
      enter: (s) => { s.b = 5; s.home = false; },
      done: () => false,
      free: true,
    },
  ],

  update(s, c) {
    const { input: i, dt } = c;
    s.tt += dt;
    s.cam.update(i, dt, c.still ? 0 : 0.03);

    // Shapes: a short fade out and in, never a cut.
    if (s.pend >= 0) { s.fade -= dt / 0.35; if (s.fade <= 0) { s.fade = 0; s.shape = s.pend; s.pend = -1; s.dwell = 0; } }
    else s.fade = Math.min(1, s.fade + dt / 0.55);
    if (i.pressed('rb')) { pick(s, (s.pend >= 0 ? s.pend : s.shape) + 1); s.dwell = 0; }
    if (i.pressed('lb')) { pick(s, (s.pend >= 0 ? s.pend : s.shape) - 1); s.dwell = 0; }
    if (s.pend < 0 && s.fade > 0.95) s.dwell += dt;
    if (s.b === 1) {
      if (s.dwell > 0.8) s.seen[s.shape] = true;
      c.ui.say(CAPTIONS[s.pend >= 0 ? s.pend : s.shape]!);
    }

    const turning = s.b >= 2, slicing = s.b >= 3;
    // Right stick: turn through w (x-w, y-w), applied in world space.
    if (turning) {
      const ax = i.rx * dt * 1.1, ay = i.ry * dt * 1.1;
      if (ax || ay) { s.rot = orthonormalize(mul(rotPlane(Y, W, ay), mul(rotPlane(X, W, ax), s.rot))); s.resetting = 0; }
      // X: let go (the double rotation eases in and out)
      if (i.pressed('x')) s.letgo = !s.letgo;
      if (i.pressed('y')) { s.resetting = 1; s.letgo = false; }
    }
    s.rate += ((s.letgo ? 1 : 0) - s.rate) * ek(dt, 0.9);
    if (s.rate > 0.002) {
      const a = OMEGA * s.rate * dt;   // equal rates in two completely orthogonal planes: an isoclinic rotation
      s.rot = orthonormalize(mul(mul(rotPlane(X, Y, a), rotPlane(Z, W, a)), s.rot));
    }
    if (s.resetting > 0) {
      s.rot = rotToward(s.rot, identity(), Math.min(1, dt * 4));
      s.c += (0 - s.c) * ek(dt, 4);
      s.resetting -= dt * 1.2;
    }
    // A: the slice; triggers: carry the shape along w through the room (RT ana, LT kata).
    if (slicing) {
      if (i.pressed('a')) s.sliceOn = !s.sliceOn;
      const tv = i.rt - i.lt;
      if (Math.abs(tv) > 0.05) s.home = false;
      s.wv += (tv * 0.8 - s.wv) * ek(dt, 5);
      s.c = clamp(s.c + s.wv * dt, -0.95, 0.95);
      if (s.home) { s.c += (0 - s.c) * ek(dt, 2.2); s.wv = 0; }
    }
    s.sliceMix += ((s.sliceOn ? 1 : 0) - s.sliceMix) * ek(dt, 4);
    s.onT = s.sliceOn ? s.onT + dt : 0;
    // The room cuts the shape at w = -c. Both ends must be reached with the slice already on.
    if (s.b === 3 && s.sliceOn && s.onT > 1 && s.shape === 4 && s.pend < 0) { if (s.c < -0.55) s.sweptLo = true; if (s.c > 0.55) s.sweptHi = true; }
    if (s.b === 2 && s.rate > 0.9) s.watch += dt;
    if (s.b === 4) s.noll += dt;
    if (s.b === 5) s.endT += dt;

    for (let k = 0; k < 4; k++) c.audio.axis(k, (1 - Math.abs(s.rot[k * 4 + k]!)) * 6);
    c.audio.ana(s.c / 0.95);
  },

  draw(s, c) {
    const { r, ui } = c;
    const T = SHAPES[s.shape]!();
    const big = T.edges.length > 100;
    s.cam.apply(r);
    // The shape as it stands in the room: rotated. Colour is w relative to the shape's own middle (nearer / farther
    // than its centre), so carrying the whole shape never tints it all one hue; the carry shows in the side inset
    // and in where the room cuts it.
    const v4 = T.verts.map((v) => apply(s.rot, v));
    const dim = 1 - 0.72 * s.sliceMix;
    const p3 = v4.map((q) => { const k = D / (D - q[3]); return [q[0] * k * SC, q[1] * k * SC, q[2] * k * SC] as [number, number, number]; });
    drawPolyRel(r, p3, v4.map((q) => q[3]), T.edges, {
      width: big ? 1.05 : 1.8, alpha: s.fade * dim * (big ? 0.85 : 1), glow: 0.4, kataGlow: 0.12, wFull: 0.7,
    });
    if (s.sliceMix > 0.01) {
      const m = sliceW(T, s.rot, -s.c);
      drawSlice(r, m, { scale: SC, color: fa(palette.ink, s.fade * s.sliceMix), outline: fa(palette.gold, s.fade * s.sliceMix), width: 1.6 });
    }
    let top = -Infinity, bot = Infinity;
    for (const p of p3) { top = Math.max(top, p[1]); bot = Math.min(bot, p[1]); }
    const nm = `${NAMES[s.shape]}${s.b >= 2 ? ' · ' + CAPTIONS[s.shape]!.split(':')[0] : ''}`;
    const nameXY = r.toScreen([0, top + 0.3, 0]);
    if (s.b >= 4) ui.label('name', nm, nameXY ? [nameXY[0], Math.max(112, nameXY[1])] : null, 'soft');   // above the figure: the narration owns the foot of the page
    else if (s.b >= 1) ui.label('name', nm, r.toScreen([0, bot - 0.28, 0]), 'soft');
    if (s.b >= 3) {
      const tone = s.c > 0.05 ? 'ana' : s.c < -0.05 ? 'kata' : 'soft';
      const wp = r.toScreen([0, top + 0.2, 0]);
      const wy = s.b >= 4 ? Math.max(112, nameXY ? nameXY[1] : 0) + 28 : 95;
      const txt = Math.abs(s.c) < 0.05 ? '' : `carried ${s.c > 0 ? 'ana' : 'kata'} ${Math.abs(s.c).toFixed(2)}`;
      ui.label('w0', txt, wp ? [wp[0], s.b >= 4 ? wy : Math.max(95, wp[1])] : null, tone);
      inset(r, ui, 'side', [0.775, 0.075, 0.17, 0.17], 'from the side: w is up', { yaw: 0, pitch: 0, dist: 4.4, fov: 30 }, () => {
        const rw = mul(rotPlane(W, Y, Math.PI / 2), s.rot);
        drawPolytope(r, T, rw, { mode: 'ortho', width: 0.8, alpha: 0.75, dash: false, color: palette.inkSoft, offset: [0, s.c, 0] });
        r.line([-1.25, 0, 0], [1.25, 0, 0], { color: palette.gold, width: 2, flat: true });   // the room, fixed; the shape moves through it
      });
    }
    if (s.b >= 2) {
      const tips = drawGizmo(r, s.rot);
      for (const n of ['x', 'y', 'z', 'w'] as const) ui.label('g' + n, n, tips[n], n === 'w' ? 'ana' : 'soft');
    }
  },

  debug: (s) => ({
    shape: NAMES[s.shape], seen: s.seen.filter(Boolean).length, letgo: s.letgo, rate: +s.rate.toFixed(2), watch: +s.watch.toFixed(1),
    sliceOn: s.sliceOn, c: +s.c.toFixed(2), noll: +s.noll.toFixed(1), sweptLo: s.sweptLo, sweptHi: s.sweptHi,
  }),
};

export default plate;
