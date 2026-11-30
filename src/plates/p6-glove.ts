// Plate VI, "The Glove": handedness. A flat shape is turned over out of the page to meet its mirror twin;
// then a block left hand is turned through the fourth direction (x-w) and arrives as a right hand.
import { apply, identity, project, rotPlane, W, X, type V3, type V4 } from '../engine/math4';
import { drawPolytope } from '../engine/draw4';
import { OrbitCam } from '../engine/helpers';
import { mix as mixc, palette, wColor } from '../engine/render';
import type { Plate } from '../engine/plate';
import { clamp, ek, fa, sstep } from './lib-p567';

const PI = Math.PI;

// ---------------------------------------------------------------- scene A: an F-shaped polyomino
const CS = 0.6;                                                    // cell size
const CELLS: [number, number][] = [[1, 0], [2, 0], [0, 1], [1, 1], [1, 2]];
const has = (i: number, j: number): boolean => CELLS.some(([a, b]) => a === i && b === j);
const loc = (i: number, j: number): [number, number] => [(i - 1.5) * CS, (j - 1.3) * CS];
const BOUNDARY: [[number, number], [number, number]][] = [];       // outline segments in local coords
for (const [i, j] of CELLS) {
  if (!has(i, j - 1)) BOUNDARY.push([loc(i, j), loc(i + 1, j)]);
  if (!has(i, j + 1)) BOUNDARY.push([loc(i, j + 1), loc(i + 1, j + 1)]);
  if (!has(i - 1, j)) BOUNDARY.push([loc(i, j), loc(i, j + 1)]);
  if (!has(i + 1, j)) BOUNDARY.push([loc(i + 1, j), loc(i + 1, j + 1)]);
}
const HATCH: [[number, number], [number, number]][] = [];          // diagonal hatching, per cell
for (const [i, j] of CELLS) for (const [a, b, c, d] of [[0.5, 0, 0, 0.5], [1, 0, 0, 1], [1, 0.5, 0.5, 1]] as const) HATCH.push([loc(i + a, j + b), loc(i + c, j + d)]);
const TRIS: [number, number][][] = CELLS.map(([i, j]) => [loc(i, j), loc(i + 1, j), loc(i + 1, j + 1), loc(i, j + 1)]);
const LX = -1.7, RX = 1.7;

// ---------------------------------------------------------------- scene B: a block left hand
type Box = { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number; tip?: 'y' | 'x' };
const FINGER_LEN = [0.75, 1.0, 1.15, 1.0];                         // little, ring, middle, index (palm toward the viewer: thumb on the right)
const BOXES: Box[] = [{ x0: -0.9, x1: 0.9, y0: -0.95, y1: 0.3, z0: -0.25, z1: 0.25 }];
FINGER_LEN.forEach((l, k) => BOXES.push({ x0: -0.9 + k * 0.47, x1: -0.9 + k * 0.47 + 0.39, y0: 0.3, y1: 0.3 + l, z0: -0.2, z1: 0.2, tip: 'y' }));
BOXES.push({ x0: 0.9, x1: 1.55, y0: -0.8, y1: -0.3, z0: -0.05, z1: 0.4 });
BOXES.push({ x0: 1.2, x1: 1.55, y0: -0.3, y1: 0.35, z0: -0.05, z1: 0.4, tip: 'y' });
const HS = 0.68, HOX = 0.325, HOY = 0.25;
const FACE_IDX = [[0, 2, 6, 4], [1, 3, 7, 5], [0, 1, 5, 4], [2, 3, 7, 6], [0, 1, 3, 2], [4, 5, 7, 6]];
const EDGE_IDX: [number, number][] = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
const HAND = { verts: [] as V4[], edges: [] as [number, number][], faces: [] as number[][], tips: [] as number[] };
for (const b of BOXES) {
  const o = HAND.verts.length;
  for (let n = 0; n < 8; n++) HAND.verts.push([((n & 1 ? b.x1 : b.x0) - HOX) * HS, ((n & 2 ? b.y1 : b.y0) - HOY) * HS, (n & 4 ? b.z1 : b.z0) * HS, 0]);
  for (const [a, c] of EDGE_IDX) HAND.edges.push([o + a, o + c]);
  FACE_IDX.forEach((f, k) => { HAND.faces.push(f.map((v) => o + v)); if (b.tip === 'y' && k === 3) HAND.tips.push(HAND.faces.length - 1); });
}
const MIRROR: V4[] = HAND.verts.map((v) => [-v[0], v[1], v[2], 0]);
const HD = 11;                                                     // long-lens perspective distance
const HX = 1.85;

interface S {
  scene: 0 | 1; b: number; mix: number; mixT: number;
  cam: OrbitCam; goal: { active: boolean; yaw: number; pitch: number; dist: number; target: V3 };
  // A
  theta: number; thetaT: number; phi: number; spinOK: boolean; flipOK: boolean;
  // B
  th: number; turnOK: boolean; parity: number; changes: number;
  idle: number; hold: number; tt: number;
  lookOK: boolean; lookIdle: number; kPrev: number; settleTick: boolean;
}

const wrap2 = (a: number): number => a - Math.round(a / (2 * PI)) * 2 * PI;
const GOAL_A = { yaw: 0.16, pitch: 0.95, dist: 9, target: [0, 0.15, 0.35] as V3 };
const GOAL_B = { yaw: 0.1, pitch: 0.1, dist: 9.2, target: [0.75, 0.1, 0] as V3 };   // both hands left of the margin column
const aim = (s: S, g: { yaw: number; pitch: number; dist: number; target: V3 }, steer: boolean): void => {
  s.goal = { active: steer, ...g };
  if (s.tt === 0) { s.cam.yaw = g.yaw; s.cam.pitch = g.pitch; s.cam.dist = g.dist; s.cam.target = [...g.target]; s.mix = s.mixT; }   // arriving by a jump: no travelling
};
const fitA = (s: S): boolean => Math.abs(s.phi) > PI - 0.02 && Math.abs(wrap2(s.theta)) < 0.02;
const slideOf = (a: number): number => sstep(0.5, 1, (1 - Math.cos(a)) / 2);
const kk = (a: number): number => Math.round(a / PI);
const settledB = (s: S): boolean => Math.abs(s.th - kk(s.th) * PI) < 0.012 && s.idle > 0.25;

const plate: Plate<S> = {
  id: 'p6-glove', numeral: 'VI', title: 'The Glove',
  close: 'Somewhere ana of here your left hand is a right hand, seen from the other side.',
  epigraph: { text: '…such a space cannot be thought.', by: 'A. F. Möbius, 1827' },

  init: () => {
    const cam = new OrbitCam({ yaw: 0, pitch: GOAL_A.pitch, dist: GOAL_A.dist, target: [...GOAL_A.target] });
    cam.minPitch = 0.3;
    return {
      scene: 0, b: 0, mix: 0, mixT: 0, cam, goal: { active: false, ...GOAL_A },
      theta: 0, thetaT: 0, phi: 0, spinOK: true, flipOK: false, th: 0, turnOK: false, parity: 0, changes: 0, idle: 0, hold: 0, tt: 0, lookOK: false, lookIdle: 0, kPrev: 0, settleTick: false,
    };
  },

  beats: [
    {
      id: 'spin',
      say: 'A flat shape on the page, and beside it the outline of its mirror twin. Spin it. It will not fit.',
      hints: [{ key: 'lb/rb', label: 'spin', main: true }],
      enter: (s, c) => { c.input.latch(); s.lookOK = false; s.b = 0; s.scene = 0; s.mixT = 0; s.spinOK = true; s.flipOK = false; s.phi = 0; s.theta = 0; s.thetaT = 0; aim(s, GOAL_A, true); s.cam.minPitch = 0.3; },
      done: (s) => Math.abs(s.thetaT) >= 2 * PI - 0.01 && Math.abs(s.theta - s.thetaT) < 0.03,
    },
    {
      id: 'turn-over',
      say: 'Lift one edge off the page and turn it over.',
      hints: [{ key: 'rs', label: 'turn over', main: true }, { key: 'lb/rb', label: 'spin' }],
      enter: (s, c) => {
        c.input.latch(); s.lookOK = false;
        s.b = 1; s.scene = 0; s.mixT = 0; s.spinOK = true; s.flipOK = true; s.hold = 0;
        const w = wrap2(s.thetaT); s.theta += w - s.thetaT; s.thetaT = w; s.phi = 0; aim(s, GOAL_A, false); s.cam.minPitch = 0.3;
      },
      done: (s) => s.hold >= 0.8,
    },
    {
      id: 'left-hand',
      say: 'A left hand. Look at it from anywhere. It stays a left hand.',
      hints: [{ key: 'ls', label: 'look', main: true }],
      enter: (s, c) => { c.input.latch(); s.lookOK = true; s.lookIdle = 0; s.b = 2; s.scene = 1; s.mixT = 1; s.turnOK = false; s.th = 0; s.parity = 0; s.changes = 0; aim(s, GOAL_B, true); s.cam.minPitch = -0.25; s.cam.resetTravel(); },
      done: (s) => s.cam.travel >= 90,
    },
    {
      id: 'through-w',
      say: 'Turn it through the fourth direction.',
      hints: [{ key: 'rs', label: 'turn through w', main: true }, { key: 'ls', label: 'look' }],
      enter: (s, c) => { c.input.latch(); s.lookOK = true; s.lookIdle = 9; s.b = 3; s.scene = 1; s.mixT = 1; s.turnOK = true; s.th = 0; s.parity = 0; s.changes = 0; aim(s, GOAL_B, true); s.cam.minPitch = -0.25; },
      done: (s) => s.changes >= 1 && s.parity === 1 && settledB(s),
    },
    {
      id: 'only-turned',
      say: 'Nothing was reflected. It was only turned.',
      margin: { text: 'Möbius saw in 1827 that a half turn in a space of four dimensions would do it, then ruled it out: such a space cannot be thought. Kant had puzzled over the two hands in 1768.' },
      hints: [{ key: 'rs', label: 'turn', main: true }, { key: 'ls', label: 'look' }],
      enter: (s, c) => { c.input.latch(); s.lookOK = true; s.lookIdle = 9; s.b = 4; s.scene = 1; s.mixT = 1; s.turnOK = true; if (s.parity !== 1 || Math.abs(s.th - PI) > 0.05) s.th = PI; s.parity = 1; s.changes = 0; aim(s, GOAL_B, false); s.cam.minPitch = -0.25; },
      done: (s) => s.changes >= 2 && settledB(s),
    },
  ],

  update(s, c) {
    const { input: i, dt } = c;
    s.tt += dt;
    s.mix += (s.mixT - s.mix) * ek(dt, 2.2);
    if (Math.abs(s.mixT - s.mix) < 0.003) s.mix = s.mixT;
    // Camera: the stick looks only where a beat asks for it (beats 3-5), and the view comes home to the beat's framing
    // after 1.5 s of an idle stick, so the figures never drift off the page or under the text. Distance and target are always held.
    const g = s.goal, cam = s.cam;
    const looking = s.lookOK && (Math.abs(i.lx) > 0.1 || Math.abs(i.ly) > 0.1);
    if (looking) { s.lookIdle = 0; g.active = false; } else s.lookIdle += dt;
    if (!s.lookOK) g.active = true; else if (s.lookIdle > 1.5 && s.b >= 3) g.active = true;
    if (g.active) { cam.yaw += (g.yaw - cam.yaw) * ek(dt, 1.8); cam.pitch += (g.pitch - cam.pitch) * ek(dt, 1.8); }
    cam.dist += (g.dist - cam.dist) * ek(dt, 1.8);
    for (let k = 0; k < 3; k++) cam.target[k] = cam.target[k]! + (g.target[k]! - cam.target[k]!) * ek(dt, 1.8);
    if (s.lookOK) cam.update(i, dt, 0);
    if (s.b >= 3) cam.yaw = clamp(cam.yaw, -1.3, 1.3);

    const dom = Math.abs(i.rx) > Math.abs(i.ry) ? i.rx : i.ry;   // right: turn one way, left: the other
    if (s.scene === 0) {
      if (s.spinOK && Math.abs(s.phi) < 0.05) {
        if (i.pressed('rb')) s.thetaT -= PI / 2;
        if (i.pressed('lb')) s.thetaT += PI / 2;
      }
      s.theta += (s.thetaT - s.theta) * ek(dt, 6);
      const active = s.flipOK && Math.abs(dom) > 0.08;
      if (active) { s.phi = clamp(s.phi + dom * 1.2 * dt, -PI, PI); s.idle = 0; } else s.idle += dt;
      if (!active && s.idle > 0.25) {   // released: past half way it goes on to the outline, slowly; before, it settles back
        const a = Math.abs(s.phi), tgt = a > 0.55 * PI ? Math.sign(s.phi) * PI : 0;
        s.phi += (tgt - s.phi) * ek(dt, a > 0.55 * PI ? 1.6 : 3.2);
        if (a > 0.55 * PI) { const t2 = Math.round(s.theta / (2 * PI)) * 2 * PI; s.theta += (t2 - s.theta) * ek(dt, 1.6); s.thetaT = s.theta; }
      }
      const held0 = s.hold;
      s.hold = s.b === 1 && fitA(s) && s.idle > 0.25 ? s.hold + dt : 0;
      if (held0 === 0 && s.hold > 0) { c.audio.tick(); c.audio.chime(2); c.haptics.tick(); }
      for (let k = 1; k < 3; k++) c.audio.axis(k, (1 - Math.abs(Math.cos(s.phi))) * 6);
      c.audio.axis(0, (1 - Math.abs(Math.cos(s.theta))) * 3);
      c.audio.ana(0);
    } else {
      const active = s.turnOK && Math.abs(dom) > 0.08;
      if (active) {   // a gentle resistance at each half turn
        const near = Math.abs(s.th - kk(s.th) * PI);
        s.th += dom * 1.5 * (0.55 + 0.45 * Math.min(1, near / 0.3)) * dt; s.idle = 0;
        if (kk(s.th) !== s.kPrev) { s.kPrev = kk(s.th); c.audio.tick(); c.haptics.tick(); }
      } else { s.idle += dt; if (s.idle > 0.2) s.kPrev = kk(s.th); }
      if (!active && s.idle > 0.2) {   // released: always eases to the nearest half turn, with a soft stop, never edge-on
        const t = kk(s.th) * PI, was = Math.abs(s.th - t);
        s.th += (t - s.th) * ek(dt, 3.4);
        if (was > 0.02 && Math.abs(s.th - t) <= 0.02 && !s.settleTick) { s.settleTick = true; c.audio.tick(); c.haptics.tick(); }
      }
      if (active) s.settleTick = false;
      if (settledB(s)) { const p = ((kk(s.th) % 2) + 2) % 2; if (p !== s.parity) { s.parity = p; s.changes++; } }
      c.audio.axis(0, (1 - Math.abs(Math.cos(s.th))) * 6);
      c.audio.axis(3, (1 - Math.abs(Math.cos(s.th))) * 6);
      c.audio.ana(Math.sin(s.th) * 0.6);
    }
  },

  draw(s, c) {
    const { r, ui } = c;
    s.cam.apply(r);
    const aA = 1 - s.mix, aB = s.mix;
    r.ground(-1.05 * s.mix, 4.4);

    if (aA > 0.01) {
      // spin about the shape's own centre, then turn over about the in-page axis z through the centre, then slide into the outline
      const ct = Math.cos(s.theta), st = Math.sin(s.theta), cf = Math.cos(s.phi), sf = Math.sin(s.phi);
      let ext = 0;
      for (const [px, pz] of BOUNDARY.map((b) => b[0])) ext = Math.max(ext, Math.abs(px * ct + pz * st));
      const cx = LX + (RX - LX) * slideOf(s.phi);
      const xf = ([px, pz]: [number, number]): V3 => {
        const u = px * ct + pz * st, z = -px * st + pz * ct;
        return [cx + u * cf, -u * sf + ext * Math.abs(sf) + 0.004, z];
      };
      // the mirror twin, in gold, on the page
      const fit = fitA(s);
      const tw: number[] = [];
      for (const [a, b] of BOUNDARY) tw.push(RX - a[0], 0.003, a[1], RX - b[0], 0.003, b[1]);
      r.lines(tw, { color: fa(palette.gold, aA), width: fit ? 3 : 2.1, glow: 0 });
      // the shape: wash, hatching, inked outline
      const tri: number[] = [];
      for (const q of TRIS) { const p = q.map(xf); tri.push(...p[0]!, ...p[1]!, ...p[2]!, ...p[0]!, ...p[2]!, ...p[3]!); }
      r.mesh(tri, null, { color: fa([0.54, 0.49, 0.39, 0.3], aA), wash: true });
      const hl: number[] = []; for (const [a, b] of HATCH) hl.push(...xf(a), ...xf(b));
      r.lines(hl, { color: fa(palette.inkSoft, aA * 0.5), width: 0.9 });
      const ol: number[] = []; for (const [a, b] of BOUNDARY) ol.push(...xf(a), ...xf(b));
      r.lines(ol, { color: fa(palette.ink, aA), width: 2.2 });
      ui.label('twin', fit ? 'it fits' : 'mirror twin', r.toScreen([RX, 0, 1.25]), fit ? 'ink' : 'gold');
    } else ui.label('twin', '', null);

    if (aB > 0.01) {
      const R4 = rotPlane(X, W, s.th);
      const slide = slideOf(s.th), cx = -HX + 2 * HX * slide;
      const off: V3 = [cx, 0, 0];
      const pr = (v: V4): V3 => { const q = project(apply(R4, v), 'persp', HD); return [q[0] + cx, q[1], q[2]]; };
      // faces: a faint wash; fingertips tinted, taking ana / kata colour as they travel
      const tri: number[] = [], tip: number[] = [];
      HAND.faces.forEach((f, k) => {
        const p = f.map((n) => pr(HAND.verts[n]!));
        const isTip = HAND.tips.includes(k);
        const t = [...p[0]!, ...p[1]!, ...p[2]!, ...p[0]!, ...p[2]!, ...p[3]!];
        if (isTip) tip.push(...t); else tri.push(...t);
      });
      r.mesh(tri, null, { color: fa([0.54, 0.49, 0.39, 0.2], aB), wash: true });
      HAND.tips.forEach((k, n) => {
        const f = HAND.faces[k]!, w = apply(R4, HAND.verts[f[0]!]!)[3];
        const col = mixc([0.4, 0.35, 0.26, 0.5], wColor(w * 0.9), sstep(0.05, 0.5, Math.abs(w)));
        r.mesh(tip.slice(n * 18, n * 18 + 18), null, { color: fa([col[0], col[1], col[2], 0.5], aB), wash: true });
      });
      // the right hand's gold outline
      drawPolytope(r, { verts: MIRROR, edges: HAND.edges }, identity(), { mode: 'ortho', offset: [HX, 0, 0], color: fa(palette.gold, aB), dash: false, width: slide > 0.99 ? 2.6 : 1.9 });
      // the hand: true 4D projection, edges coloured by w
      drawPolytope(r, HAND, R4, { mode: 'persp', d: HD, offset: off, wFull: 0.8, width: 1.7, alpha: aB });
      ui.label('hand-l', slide < 0.5 ? 'left hand' : 'it stood here', r.toScreen([-HX, -1.05, 0.2]), 'soft');
      ui.label('hand-r', 'right hand', r.toScreen([HX, -1.05, 0.2]), 'gold');
      const wTxt = Math.abs(Math.sin(s.th)) < 0.04 ? '' : 'turning through w';
      ui.label('hand-w', wTxt, r.toScreen([cx, 1.15, 0]), 'soft');
    } else for (const id of ['hand-l', 'hand-r', 'hand-w']) ui.label(id, '', null);
    if (aA <= 0.01) ui.label('twin', '', null);
  },

  debug: (s) => ({
    scene: s.scene, theta: +s.theta.toFixed(3), thetaT: +s.thetaT.toFixed(3), phi: +s.phi.toFixed(3), fit: fitA(s),
    th: +s.th.toFixed(3), parity: s.parity, changes: s.changes, travel: Math.round(s.cam.travel), hold: +s.hold.toFixed(2),
  }),
};

export default plate;
