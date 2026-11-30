// Plate V, "The Sealed Box": a bead locked in a square on the page, lifted out of it; then the same
// bead in a sealed glass box, taken ana of the room and brought back outside the walls.
// Left stick moves the bead; triggers move it along the hidden direction (up off the page; ana / kata).
import type { V3 } from '../engine/math4';
import { inset } from '../engine/helpers';
import { palette, type RGBA } from '../engine/render';
import type { Plate } from '../engine/plate';
import { clamp, disc, ek, fa, ring, sphereRings, sstep } from './lib-p567';

const R = 0.13;            // bead radius
const WALL_H = 0.08;       // below this the bead still touches the page, and the wall holds it
const ROOM_T = 0.1;        // |w| below this the bead is in the room, and the walls hold it
const REACH = 2.7;         // how far the page or table extends
const BOX_H = 1.3;
const band = (x: number, z: number): boolean => { const d = Math.max(Math.abs(x), Math.abs(z)); return d > 1 - R && d < 1 + R; };
const dOf = (s: S): number => Math.max(Math.abs(s.x), Math.abs(s.z));
const isOut = (s: S): boolean => dOf(s) > 1 + R + 0.02;
const isIn = (s: S): boolean => dOf(s) < 1 - R - 0.05;

interface S {
  scene: 0 | 1; b: number;      // 0 the page, 1 the room; current beat
  mix: number; mixT: number;    // cross-fade between the scenes
  x: number; z: number; h: number; w: number;
  vx: number; vz: number; hv: number; wv: number;
  trig: boolean;                // triggers live in this beat
  shiv: number[]; thud: number; wasHit: boolean; pushT: number;
  lifted: boolean; left: boolean; entered: boolean;
  hold: number; idleT: number; tt: number;
}

const WALLS: [V3, V3, V3][] = [   // a, b, outward normal
  [[1, 0, -1], [1, 0, 1], [1, 0, 0]], [[-1, 0, -1], [-1, 0, 1], [-1, 0, 0]],
  [[-1, 0, 1], [1, 0, 1], [0, 0, 1]], [[-1, 0, -1], [1, 0, -1], [0, 0, -1]],
];

/** Diagonal hatch lines across a rectangle O + s*U + t*V, 0 <= s <= a, 0 <= t <= b. */
function hatch(O: V3, U: V3, V: V3, a: number, b: number, step: number, flip: boolean): number[] {
  const out: number[] = [];
  const P = (s: number, t: number): number[] => { const ss = flip ? a - s : s; return [O[0] + U[0] * ss + V[0] * t, O[1] + U[1] * ss + V[1] * t, O[2] + U[2] * ss + V[2] * t]; };
  for (let k = step; k < a + b - 1e-6; k += step) {
    const x0 = Math.max(0, k - b), x1 = Math.min(a, k);
    out.push(...P(x0, k - x0), ...P(x1, k - x1));
  }
  return out;
}

const BOXES: { O: V3; U: V3; V: V3; a: number; b: number }[] = [
  { O: [-1, 0, -1], U: [1, 0, 0], V: [0, 1, 0], a: 2, b: BOX_H },   // back
  { O: [-1, 0, 1], U: [1, 0, 0], V: [0, 1, 0], a: 2, b: BOX_H },    // front
  { O: [-1, 0, -1], U: [0, 0, 1], V: [0, 1, 0], a: 2, b: BOX_H },   // left
  { O: [1, 0, -1], U: [0, 0, 1], V: [0, 1, 0], a: 2, b: BOX_H },    // right
  { O: [-1, BOX_H, -1], U: [1, 0, 0], V: [0, 0, 1], a: 2, b: 2 },   // lid
  { O: [-1, 0, -1], U: [1, 0, 0], V: [0, 0, 1], a: 2, b: 2 },       // floor
];

function quad(O: V3, U: V3, V: V3, a: number, b: number): number[] {
  const p = (s: number, t: number): number[] => [O[0] + U[0] * s + V[0] * t, O[1] + U[1] * s + V[1] * t, O[2] + U[2] * s + V[2] * t];
  return [...p(0, 0), ...p(a, 0), ...p(a, b), ...p(0, 0), ...p(a, b), ...p(0, b)];
}

const plate: Plate<S> = {
  id: 'p5-box', numeral: 'V', title: 'The Sealed Box',
  epigraph: { text: '…the interior of every house and every creature therein, lay open to my view…', by: 'Edwin Abbott, *Flatland*, 1884' },

  init: () => ({
    scene: 0, b: 0, mix: 0, mixT: 0, x: 0, z: 0, h: 0, w: 0, vx: 0, vz: 0, hv: 0, wv: 0, trig: false,
    shiv: [0, 0, 0, 0], thud: 0, wasHit: false, pushT: 0, lifted: false, left: false, entered: false, hold: 0, idleT: 0, tt: 0,
  }),

  beats: [
    {
      id: 'walls',
      say: 'A bead inside a square drawn on the page. In the flat country it is locked in. Try the walls.',
      hints: [{ key: 'ls', label: 'move the bead' }],
      enter: (s) => { s.b = 0; s.scene = 0; s.mixT = 0; s.trig = false; s.pushT = 0; if (isOut(s)) { s.x = 0; s.z = 0; } },
      done: (s) => s.pushT >= 0.7,
    },
    {
      id: 'lift',
      say: 'Lift it off the page, carry it over, set it down.',
      hints: [{ key: 'ls', label: 'move' }, { key: 'rt', label: 'lift' }, { key: 'lt', label: 'lower' }],
      enter: (s) => { s.b = 1; s.scene = 0; s.mixT = 0; s.trig = true; s.lifted = false; s.hold = 0; if (isOut(s) || band(s.x, s.z)) { s.x = 0; s.z = 0; } },
      done: (s) => s.lifted && s.hold >= 0.8,
    },
    {
      id: 'glass',
      say: 'A bead in a sealed glass box. Walls on every side. Try them.',
      hints: [{ key: 'ls', label: 'move the bead' }],
      enter: (s) => { s.b = 2; s.scene = 1; s.mixT = 1; if (s.tt === 0) s.mix = 1; s.trig = false; s.pushT = 0; s.x = 0.15; s.z = -0.1; s.h = 0; s.hv = 0; s.w = 0; s.wv = 0; },
      done: (s) => s.pushT >= 0.7,
    },
    {
      id: 'ana',
      say: 'The box is only as wide as the room. Ana of it, nothing stands.',
      hints: [{ key: 'ls', label: 'move' }, { key: 'rt', label: 'ana' }, { key: 'lt', label: 'kata' }],
      enter: (s) => {
        s.b = 3; s.scene = 1; s.mixT = 1; if (s.tt === 0) s.mix = 1; s.trig = true; s.left = false; s.hold = 0; s.idleT = 0;
        if (!isIn(s)) { s.x = 0.15; s.z = -0.1; s.w = 0; s.wv = 0; }
      },
      done: (s) => s.hold >= 1.4,
    },
    {
      id: 'open',
      say: 'Nothing was broken. From ana the inside of the box lies open, as the inside of the square lies open to you.',
      margin: { text: 'Leipzig, 17 December 1877, eleven in the morning. The astronomer Zöllner sealed the ends of a cord and asked the medium Henry Slade for a knot. He got four, and concluded: a fourth dimension. Slade had been convicted of fraud in London the year before.' },
      hints: [{ key: 'ls', label: 'move' }, { key: 'rt', label: 'ana' }, { key: 'lt', label: 'kata' }],
      enter: (s) => {
        s.b = 4; s.scene = 1; s.mixT = 1; if (s.tt === 0) s.mix = 1; s.trig = true; s.entered = false; s.hold = 0;
        if (!isOut(s) || Math.abs(s.w) > ROOM_T) { s.x = 1.8; s.z = 0.4; s.w = 0; s.wv = 0; }
      },
      done: (s) => s.entered && s.hold >= 0.8,
    },
  ],

  update(s, c) {
    const { input: i, dt } = c;
    s.tt += dt;
    s.mix += (s.mixT - s.mix) * ek(dt, 2.4);
    if (Math.abs(s.mixT - s.mix) < 0.003) s.mix = s.mixT;
    const sp = 1.5;
    s.vx += (i.lx * sp - s.vx) * ek(dt, 9);
    s.vz += (-i.ly * sp - s.vz) * ek(dt, 9);
    const tv = s.trig ? i.rt - i.lt : 0;
    if (s.scene === 0) {
      s.hv += (tv * 1.1 - s.hv) * ek(dt, 6);
      s.h = clamp(s.h + s.hv * dt, 0, 1.3);
      if ((s.h <= 0 && s.hv < 0) || (s.h >= 1.3 && s.hv > 0)) s.hv = 0;
    } else {
      s.wv += (tv * 1.0 - s.wv) * ek(dt, 6);
      if (s.trig && Math.abs(tv) < 0.05 && Math.abs(s.w) < 0.16) s.wv -= s.w * 14 * dt;   // the room draws a bead that is almost back in it the rest of the way
      s.w = clamp(s.w + s.wv * dt, -1.4, 1.4);
      if (Math.abs(s.w) >= 1.4 && s.w * s.wv > 0) s.wv = 0;
    }
    const solid = s.scene === 0 ? s.h < WALL_H : Math.abs(s.w) < ROOM_T;

    // Movement, one axis at a time; a step that would carry the bead into a wall is refused.
    let hit = -1, mag = 0;
    const nx = s.x + s.vx * dt;
    if (solid && !band(s.x, s.z) && band(nx, s.z)) { hit = nx > 0 ? 0 : 1; mag = Math.abs(i.lx); s.vx *= 0.2; } else s.x = nx;
    const nz = s.z + s.vz * dt;
    if (solid && !band(s.x, s.z) && band(s.x, nz)) { hit = nz > 0 ? 2 : 3; mag = Math.abs(i.ly); s.vz *= 0.2; } else s.z = nz;
    s.x = clamp(s.x, -REACH, REACH); s.z = clamp(s.z, -REACH, REACH);
    // Set down or brought back into a wall: the bead is eased to the nearer side, never left inside it.
    if (solid && band(s.x, s.z)) {
      const d = dOf(s), tgt = d < 1 ? 1 - R - 0.01 : 1 + R + 0.01, k = ek(dt, 6);
      if (Math.abs(s.x) >= Math.abs(s.z)) s.x = Math.sign(s.x || 1) * (Math.abs(s.x) + (tgt - Math.abs(s.x)) * k);
      else s.z = Math.sign(s.z || 1) * (Math.abs(s.z) + (tgt - Math.abs(s.z)) * k);
    }
    if (hit >= 0 && mag > 0.35) {
      s.pushT += dt; s.shiv[hit] = 1;
      if (!s.wasHit) { s.thud = 1; c.audio.thud(); c.haptics.thud(); }
      s.wasHit = true;
    } else s.wasHit = false;
    for (let k = 0; k < 4; k++) s.shiv[k]! *= Math.exp(-dt * 3);
    s.thud *= Math.exp(-dt * 2.5);

    // Facts the beats ask about.
    const inRoom = s.scene === 1 && Math.abs(s.w) < 0.03 && Math.abs(s.wv) < 0.05;
    const down = s.scene === 0 && s.h < 0.02 && Math.abs(s.hv) < 0.05;
    if (s.h > 0.3) s.lifted = true;
    if (Math.abs(s.w) > 0.3) s.left = true;
    if (s.b >= 4 && inRoom && isIn(s)) s.entered = true;
    const ok = s.b === 1 ? s.lifted && down && isOut(s)
      : s.b === 3 ? s.left && inRoom && isOut(s)
      : s.b === 4 ? s.entered && inRoom && isOut(s) : false;
    s.hold = ok ? s.hold + dt : 0;
    if (i.rt + i.lt > 0.1 || s.left) s.idleT = 0; else if (s.b === 3) s.idleT += dt;

    // Sound: a soft low beat for the wall; the hidden direction opens and closes the filter.
    c.audio.axis(1, 6 * s.thud);
    c.audio.axis(0, 4 * Math.min(1, Math.abs(s.w)));
    c.audio.ana(s.scene === 1 ? s.w / 1.4 : s.h / 2.6);
  },

  draw(s, c) {
    const { r, ui } = c;
    const sway = c.still ? 0 : c.time;
    const yaw = 0.1 * Math.sin(sway * 0.22), pitch = 0.88 - 0.36 * s.mix + (c.still ? 0 : 0.02 * Math.sin(sway * 0.17));
    r.camera({ yaw, pitch, dist: 8.2 + 2.6 * s.mix, target: [0, 0.35 + 0.25 * s.mix, 0.1], fov: 30 });
    r.ground(0, 4.2);
    const aA = 1 - s.mix, aB = s.mix;
    const bead: V3 = [s.x, R + (s.scene === 0 ? s.h : 0), s.z];

    // ---- Scene A: the page, a square inked on it, the bead.
    if (aA > 0.01) {
      WALLS.forEach(([a, b, n], k) => {
        r.line(a, b, { color: fa(palette.ink, aA), width: 2.3 });
        const sv = s.shiv[k]!;
        if (sv > 0.03) for (const sg of [-1, 1]) {
          const o = sg * 0.02 * sv * Math.sin(s.tt * 55 + k);
          const sh = (p: V3): V3 => [p[0] + n[0] * o, p[1], p[2] + n[2] * o];
          r.line(sh(a), sh(b), { color: fa(palette.ink, aA * 0.5 * sv), width: 1.2 });
        }
      });
      const lift = sstep(0.03, 0.15, s.h);
      if (lift > 0.01) {
        const sh: V3 = [s.x, 0.004, s.z];
        ring(r, sh, R, [1, 0, 0], [0, 0, 1], { color: fa(palette.inkSoft, aA * lift), width: 1.4, dash: 4 });
        disc(r, sh, R, fa(palette.wash, aA * lift));
        r.line(sh, bead, { color: fa(palette.inkSoft, aA * lift * 0.8), width: 1, dash: 3 });
        ui.label('shadow', 'its shadow', r.toScreen([s.x + 0.32, 0, s.z + 0.12]), 'soft');
      } else ui.label('shadow', '', null);
      r.dot(bead, 10.5, fa(palette.ink, aA));
      const inset1 = s.mixT < 0.5;
      if (inset1) inset(r, ui, 'seen', [0.035, 0.09, 0.19, 0.3], 'what the page sees', { yaw: 0, pitch: 1.5, dist: 7.4, fov: 30, target: [0, 0, 0] }, () => {
        WALLS.forEach(([a, b], k) => {
          r.line(a, b, { color: palette.ink, width: 2, flat: true });
          if (s.shiv[k]! > 0.03) r.line(a, b, { color: fa(palette.ink, 0.5), width: 3.2, flat: true });
        });
        const vis = 1 - sstep(0.02, 0.09, s.h);
        if (vis > 0.01) r.dot([s.x, 0, s.z], 9, fa(palette.ink, vis));
      });
    } else ui.label('shadow', '', null);

    // ---- Scene B: a sealed glass box on the table, the bead on its floor.
    if (aB > 0.01) {
      const wash: RGBA = fa([0.54, 0.49, 0.39, 0.16], aB);
      for (const f of BOXES) r.mesh(quad(f.O, f.U, f.V, f.a, f.b), null, { color: wash, wash: true });
      BOXES.forEach((f, k) => r.lines(hatch(f.O, f.U, f.V, f.a, f.b, 0.36, k % 2 === 1), { color: fa(palette.inkSoft, aB * 0.42), width: 0.8 }));
      const e: number[] = [];
      for (const y of [0, BOX_H]) for (const [a, b] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]].map((q) => [[q[0]!, q[1]!], [q[2]!, q[3]!]] as const)) e.push(a[0], y, a[1], b[0], y, b[1]);
      for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) e.push(x!, 0, z!, x!, BOX_H, z!);
      r.lines(e, { color: fa(palette.ink, aB), width: 2 });
      for (let k = 0; k < 4; k++) { // the shiver: a faint doubled edge on the wall that was pushed
        const sv = s.shiv[k]!; if (sv < 0.03) continue;
        const [a, b, n] = WALLS[k]!; const o = 0.02 * sv * Math.sin(s.tt * 55);
        r.lines([a[0] + n[0] * o, 0, a[2] + n[2] * o, b[0] + n[0] * o, 0, b[2] + n[2] * o, a[0] + n[0] * o, BOX_H, a[2] + n[2] * o, b[0] + n[0] * o, BOX_H, b[2] + n[2] * o],
          { color: fa(palette.ink, aB * 0.55 * sv), width: 1.3 });
      }
      const solidness = 1 - sstep(0.04, ROOM_T, Math.abs(s.w));
      const ghost = 1 - solidness;
      disc(r, [s.x, 0.003, s.z], R * 1.1, fa(palette.wash, aB * 0.9));
      if (solidness > 0.01) r.dot(bead, 10.5, fa(palette.ink, aB * solidness));
      if (ghost > 0.01) {
        const ana = s.w > 0;
        const col = fa(ana ? palette.ana : palette.kata, aB * ghost);
        sphereRings(r, bead, R * 1.05, ana ? { color: col, width: 1.6 } : { color: col, width: 1.6, dash: 4 });
        ui.label('ghost', ana ? 'ana' : 'kata', r.toScreen([s.x, R + 0.32, s.z]), ana ? 'ana' : 'kata');
      } else ui.label('ghost', '', null);
      if (s.b === 3 && s.idleT > 20 && ghost < 0.05) {   // a gentle lean toward ana for a player who has not found the triggers
        const br = 0.5 + 0.5 * Math.sin(s.tt * 1.6), lean = sstep(20, 24, s.idleT);
        sphereRings(r, [s.x, R + 0.05 * br, s.z], R * (1.0 + 0.1 * br), { color: fa(palette.ana, aB * 0.3 * lean * br), width: 1.2 }, 24);
      }
      if (s.mixT > 0.5) {
        inset(r, ui, 'side', [0.035, 0.09, 0.2, 0.22], 'from the side', { yaw: 0, pitch: 0, dist: 8.2, fov: 30, target: [0, 0, 0] }, () => {
          r.line([-REACH, 0, 0], [REACH, 0, 0], { color: palette.ink, width: 1.6, flat: true });
          r.mesh(quad([-1, -0.09, 0], [1, 0, 0], [0, 1, 0], 2, 0.18), null, { color: [0.54, 0.49, 0.39, 0.4], wash: true });
          r.lines([-1, -0.09, 0, 1, -0.09, 0, 1, -0.09, 0, 1, 0.09, 0, 1, 0.09, 0, -1, 0.09, 0, -1, 0.09, 0, -1, -0.09, 0], { color: palette.ink, width: 1.6, flat: true });
          const col = s.w > ROOM_T ? palette.ana : s.w < -ROOM_T ? palette.kata : palette.ink;
          r.dot([s.x, s.w, 0], 8, col);
          ui.label('s-room', 'the room', r.toScreen([-REACH + 0.75, -0.28, 0]), 'soft');
          ui.label('s-box', 'the box', r.toScreen([0, -0.3, 0]), 'soft');
          ui.label('s-ana', 'ana', r.toScreen([REACH - 0.3, 1.25, 0]), 'ana');
          ui.label('s-kata', 'kata', r.toScreen([REACH - 0.3, -1.25, 0]), 'kata');
        });
      }
    } else ui.label('ghost', '', null);
    if (s.mixT < 0.5) for (const id of ['s-room', 's-box', 's-ana', 's-kata']) ui.label(id, '', null);
  },

  debug: (s) => ({
    scene: s.scene, x: +s.x.toFixed(3), z: +s.z.toFixed(3), h: +s.h.toFixed(3), w: +s.w.toFixed(3),
    pushT: +s.pushT.toFixed(2), lifted: s.lifted, left: s.left, entered: s.entered, hold: +s.hold.toFixed(2),
  }),
};

export default plate;
