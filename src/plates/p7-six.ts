// Plate VII, "The Six": the night plate. The six regular polychora in turn, a steady double rotation,
// a slice carried through the room, and free play.
import { apply, identity, mul, orthonormalize, rotPlane, rotToward, W, X, Y, Z, type M4, type V4 } from '../engine/math4';
import { cell120, cell16, cell24, cell5, cell600, tesseract, type Polytope } from '../engine/polytopes';
import { sliceW } from '../engine/slice';
import { drawGizmo, drawPolytope, drawSlice } from '../engine/draw4';
import { inset, OrbitCam } from '../engine/helpers';
import { palette } from '../engine/render';
import type { Plate } from '../engine/plate';
import { clamp, ek, fa } from './lib-p567';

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
  rot: M4; w0: number; wv: number; resetting: number;
  sliceOn: boolean; sliceMix: number; letgo: boolean; rate: number;
  cam: OrbitCam;
  seen: boolean[]; dwell: number; watch: number;
  sweptLo: boolean; sweptHi: boolean; tt: number;
}

/** Change shape through a short fade (immediately when `now`). */
function pick(s: S, idx: number, now = false): void {
  idx = ((idx % 6) + 6) % 6;
  if (idx === s.shape && s.pend < 0) return;
  if (now) { s.shape = idx; s.pend = -1; s.fade = 1; } else s.pend = idx;
}

const plate: Plate<S> = {
  id: 'p7-six', numeral: 'VII', title: 'The Six', night: true,

  init: () => ({
    b: 0, shape: 0, pend: -1, fade: 1, rot: mul(rotPlane(X, W, 0.3), rotPlane(Y, W, 0.18)), w0: 0, wv: 0, resetting: 0,
    sliceOn: false, sliceMix: 0, letgo: false, rate: 0,
    cam: new OrbitCam({ yaw: -0.25, pitch: 0.25, dist: 7.4, target: [0, -0.35, 0] }),
    seen: [false, false, false, false, false, false], dwell: 0, watch: 0, sweptLo: false, sweptHi: false, tt: 0,
  }),

  beats: [
    {
      id: 'bern',
      say: 'Bern, 1852. Ludwig Schläfli finds all six regular shapes that four dimensions allow. The academies turn the work away. It is printed whole in 1901, after his death.',
      hints: [{ key: 'lb/rb', label: 'next' }, { key: 'ls', label: 'look' }],
      enter: (s) => { s.b = 0; pick(s, 0, s.tt === 0); },
      done: (s) => s.shape !== 0 || s.pend >= 0,
    },
    {
      id: 'six',
      say: CAPTIONS[0]!,
      hints: [{ key: 'lb/rb', label: 'previous / next' }, { key: 'ls', label: 'look' }],
      enter: (s) => { s.b = 1; s.seen = [false, false, false, false, false, false]; s.dwell = 0; },
      done: (s) => s.seen.every(Boolean),
    },
    {
      id: 'let-go',
      say: 'Turn it. Then let it go: it will turn two ways at once, as nothing in this room can.',
      hints: [{ key: 'rs', label: 'turn through w' }, { key: 'x', label: 'let go' }, { key: 'y', label: 'rest' }, { key: 'lb/rb', label: 'shape' }],
      enter: (s) => { s.b = 2; s.letgo = false; s.watch = 0; },
      done: (s) => s.watch >= 6,
    },
    {
      id: 'slice',
      say: 'Slice it.',
      margin: { text: 'Alicia Boole Stott worked out these sections without coordinates, built them in cardboard, and posted photographs to Schoute in Groningen.' },
      hints: [{ key: 'a', label: 'slice' }, { key: 'lt/rt', label: 'kata / ana' }, { key: 'rs', label: 'turn' }, { key: 'y', label: 'rest' }],
      enter: (s) => { s.b = 3; s.sliceOn = false; s.sweptLo = false; s.sweptHi = false; s.letgo = false; pick(s, 4, s.tt === 0); },
      done: (s) => s.sweptLo && s.sweptHi,
    },
    {
      id: 'noll',
      say: 'In 1967 a man at Bell Labs filmed a hypercube by computer and reported that "no profound \'feeling\' or insight into the fourth spatial dimension was obtained." Perhaps. But he was only watching.',
      margin: { text: 'A. Michael Noll, *Communications of the ACM*, August 1967.' },
      hints: [{ key: 'ls', label: 'look' }, { key: 'rs', label: 'turn' }, { key: 'x', label: 'let go' }, { key: 'lt/rt', label: 'kata / ana' }, { key: 'lb/rb', label: 'shape' }],
      enter: (s) => { s.b = 4; },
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
      s.w0 += (0 - s.w0) * ek(dt, 4);
      s.resetting -= dt * 1.2;
    }
    // A: the slice; triggers: carry the shape along w through the room.
    if (slicing) {
      if (i.pressed('a')) s.sliceOn = !s.sliceOn;
      s.wv += ((i.rt - i.lt) * 0.8 - s.wv) * ek(dt, 5);
      s.w0 = clamp(s.w0 + s.wv * dt, -1.05, 1.05);
    }
    s.sliceMix += ((s.sliceOn ? 1 : 0) - s.sliceMix) * ek(dt, 4);
    if (s.b === 3 && s.sliceOn && s.shape === 4 && s.pend < 0) { if (s.w0 < -0.55) s.sweptLo = true; if (s.w0 > 0.55) s.sweptHi = true; }
    if (s.b === 2 && s.rate > 0.9) s.watch += dt;

    for (let k = 0; k < 4; k++) c.audio.axis(k, (1 - Math.abs(s.rot[k * 4 + k]!)) * 6);
    c.audio.ana(s.w0 / 1.05);
  },

  draw(s, c) {
    const { r, ui } = c;
    const T = SHAPES[s.shape]!();
    const big = T.edges.length > 100;
    s.cam.apply(r);
    // The shape as it stands in the room: rotated, then carried along w. Colour says where it is relative to the room.
    const pv: V4[] = T.verts.map((v) => { const p = apply(s.rot, v); p[3] -= s.w0; return p; });
    const dim = 1 - 0.72 * s.sliceMix;
    const v3 = drawPolytope(r, { verts: pv, edges: T.edges }, identity(), {
      mode: 'persp', d: D, scale: SC, width: big ? 1.0 : 1.7, alpha: s.fade * dim * (big ? 0.8 : 1), glow: big ? 0.4 : 0.4, wFull: 1.3,
    });
    if (s.sliceMix > 0.01) {
      const m = sliceW(T, s.rot, s.w0);
      drawSlice(r, m, { scale: SC, color: fa(palette.ink, s.fade * s.sliceMix), outline: fa(palette.gold, s.fade * s.sliceMix), width: 1.6 });
    }
    let top = -Infinity, bot = Infinity;
    for (const p of v3) { top = Math.max(top, p[1]); bot = Math.min(bot, p[1]); }
    if (s.b >= 1) ui.label('name', `${NAMES[s.shape]}${s.b >= 2 ? ' · ' + CAPTIONS[s.shape]!.split(':')[0] : ''}`, r.toScreen([0, bot - 0.28, 0]), 'soft');
    if (s.b >= 3) {
      const tone = s.w0 > 0.05 ? 'ana' : s.w0 < -0.05 ? 'kata' : 'soft';
      const wp = r.toScreen([0, top + 0.25, 0]);
      ui.label('w0', `w = ${s.w0 >= 0 ? '+' : '−'}${Math.abs(s.w0).toFixed(2)}`, wp ? [wp[0], Math.max(95, wp[1])] : null, tone);
      inset(r, ui, 'side', [0.775, 0.075, 0.17, 0.17], 'from the side: w is up', { yaw: 0, pitch: 0, dist: 4.4, fov: 30 }, () => {
        drawPolytope(r, T, mul(rotPlane(W, Y, Math.PI / 2), s.rot), { mode: 'ortho', width: 0.8, alpha: 0.75, dash: false, color: palette.inkSoft });
        r.line([-1.25, s.w0, 0], [1.25, s.w0, 0], { color: palette.gold, width: 2, flat: true });
        r.line([-1.25, 0, 0], [1.25, 0, 0], { color: palette.inkSoft, width: 0.8, dash: 3, flat: true });
      });
    }
    if (s.b >= 2) {
      const tips = drawGizmo(r, s.rot);
      for (const n of ['x', 'y', 'z', 'w'] as const) ui.label('g' + n, n, tips[n], n === 'w' ? 'ana' : 'soft');
    }
  },

  debug: (s) => ({
    shape: NAMES[s.shape], seen: s.seen.filter(Boolean).length, letgo: s.letgo, rate: +s.rate.toFixed(2), watch: +s.watch.toFixed(1),
    sliceOn: s.sliceOn, w0: +s.w0.toFixed(2), sweptLo: s.sweptLo, sweptHi: s.sweptHi,
  }),
};

export default plate;
