// Plate 0, "Proof": a hidden development plate (?plate=0) that uses every part of the engine once.
// It is the worked example for writing a plate: state type, init, beats with real `done` conditions,
// update (input → state, eased), draw (renderer + helpers), labels, sound.
import { apply, identity, mul, orthonormalize, rotPlane, rotToward, W, X, Y, type M4, type V3 } from '../engine/math4';
import { cell120, cell16, cell24, cell5, cell600, tesseract, type Polytope } from '../engine/polytopes';
import { sliceW } from '../engine/slice';
import { drawGizmo, drawPolytope, drawSlice } from '../engine/draw4';
import { inset, OrbitCam } from '../engine/helpers';
import { palette, wColor, withAlpha } from '../engine/render';
import type { Plate } from '../engine/plate';

// All plate state lives in one plain object, so a beat's enter() can set exactly what it needs.
interface S {
  rot: M4;            // the tesseract's 4D orientation
  cam: OrbitCam;      // left-stick orbit; cam.travel counts degrees for the look beat
  w0: number;         // where the cutting space sits along w (ana > 0, kata < 0)
  wv: number;         // eased velocity of w0
  resetting: number;  // > 0 while Y eases the object back to rest
  seenAna: boolean; seenKata: boolean;
  turned: number;     // accumulated 4D turn (radians) in this beat
  shape: number;      // index into SHAPES (LB / RB)
}

// Shapes are built lazily (the big ones cost a few ms) and cached by polytopes.ts.
const SHAPES: (() => Polytope)[] = [tesseract, cell5, cell16, cell24, cell600, cell120];
const SHADOW: V3 = [-1.15, 0, 0];     // where the projected tesseract stands
const SLICE: V3 = [1.15, 0, 0];       // where its hatched section stands
const SLICE_SCALE = 0.8;
const GROUND = -0.9;

const plate: Plate<S> = {
  id: 'p0-proof', numeral: '0', title: 'Proof',
  epigraph: { text: 'We can only see the shadows of the higher things.', by: 'after C. H. Hinton' },

  init: () => ({
    rot: mul(rotPlane(X, W, 0.35), rotPlane(Y, W, 0.2)),
    cam: new OrbitCam({ yaw: -0.2, pitch: 0.3, dist: 8, target: [0, -0.45, 0] }),   // target below centre lifts the figures clear of the narration
    w0: 0, wv: 0, resetting: 0, seenAna: false, seenKata: false, turned: 0, shape: 0,
  }),

  beats: [
    {
      id: 'look',
      say: 'On the left, the shadow of a tesseract; on the right, the solid where our space cuts it. Look around them.',
      margin: { text: 'Hinton called the four-dimensional cube a *tesseract* in 1888.', by: 'A New Era of Thought' },
      hints: [{ key: 'ls', label: 'look' }],
      enter: (s) => { s.cam.resetTravel(); },
      done: (s) => s.cam.travel >= 90,             // real travel, not a brush of the stick
    },
    {
      id: 'ana-kata',
      say: 'Move the cutting space ana and kata. The slice swells and shrinks; its trace glows in the shadow.',
      margin: { text: '*Ana* and *kata*, “up toward” and “down from”: Hinton’s names for the two ways along the fourth axis.' },
      hints: [{ key: 'lt/rt', label: 'kata / ana' }, { key: 'ls', label: 'look' }],
      enter: (s) => { s.seenAna = false; s.seenKata = false; },
      done: (s) => s.seenAna && s.seenKata,        // been well to both sides
    },
    {
      id: 'turn',
      say: 'Now turn it through the fourth direction, and watch the slice change its kind.',
      hints: [{ key: 'rs', label: 'turn through w' }, { key: 'lt/rt', label: 'kata / ana' }, { key: 'lb/rb', label: 'shape' }, { key: 'y', label: 'rest' }],
      enter: (s) => { s.turned = 0; },
      done: (s) => s.turned > 1.4,                 // about 80° of 4D turning
    },
  ],

  update(s, c) {
    const { input: i, dt } = c;
    // Look: orbit the ordinary 3D view (eased; slow idle drift unless ?still=1).
    s.cam.update(i, dt, c.still ? 0 : 0.03);
    // Ana / kata: move the cutting space, with a little momentum so it never snaps.
    s.wv += ((i.rt - i.lt) * 0.7 - s.wv) * Math.min(1, dt * 6);
    s.w0 = Math.max(-0.95, Math.min(0.95, s.w0 + s.wv * dt));
    if (s.w0 > 0.35) s.seenAna = true;
    if (s.w0 < -0.35) s.seenKata = true;
    // Turn through w: right stick turns x↔w and y↔w, applied in world space (left-multiplied).
    const ax = i.rx * dt * 1.1, ay = i.ry * dt * 1.1;
    if (ax || ay) { s.rot = orthonormalize(mul(rotPlane(Y, W, ay), mul(rotPlane(X, W, ax), s.rot))); s.turned += Math.abs(ax) + Math.abs(ay); }
    // Rest: Y eases back (≥ 250 ms, never a snap).
    if (i.pressed('rb')) s.shape = (s.shape + 1) % SHAPES.length;
    if (i.pressed('lb')) s.shape = (s.shape + SHAPES.length - 1) % SHAPES.length;
    if (i.pressed('y')) s.resetting = 1;
    if (s.resetting > 0) {
      s.rot = rotToward(s.rot, identity(), Math.min(1, dt * 4));
      s.w0 += (0 - s.w0) * Math.min(1, dt * 4);
      s.resetting -= dt * 1.2;
    }
    // Sound: each axis voice beats in proportion to how far that axis has turned out of place.
    for (let k = 0; k < 4; k++) c.audio.axis(k, (1 - Math.abs(s.rot[k * 4 + k]!)) * 6);
    c.audio.ana(s.w0 / 0.95);
  },

  draw(s, c) {
    const { r, ui } = c;
    const T = SHAPES[s.shape]!();
    s.cam.apply(r);
    r.ground(GROUND, 3.4);

    // Left: the perspective shadow, coloured by w (ana solid, kata dashed).
    const v3 = drawPolytope(r, T, s.rot, { offset: SHADOW, scale: 0.95, width: T.edges.length > 100 ? 1.1 : 1.7 });
    // Its vertices as dots, gold for the one nearest the cutting space.
    let near = 0, best = Infinity;
    T.verts.forEach((v, k) => { const d = Math.abs(apply(s.rot, v)[3] - s.w0); if (d < best) { best = d; near = k; } });
    v3.forEach((p, k) => r.dot(p, k === near ? 4 : T.verts.length > 50 ? 1.2 : 2.2, k === near ? palette.gold : palette.inkSoft));

    // Right: the section at w = w0, hatched, with a wash for its shadow on the ground.
    const m = sliceW(T, s.rot, s.w0);
    drawSlice(r, m, { offset: SLICE, scale: SLICE_SCALE, color: wColor(s.w0) });   // the slice lives at w0: its hatch says so
    if (m.positions.length) {
      const flat = new Float32Array(m.positions.length);
      for (let k = 0; k < flat.length; k += 3) {
        flat[k] = m.positions[k]! * SLICE_SCALE + SLICE[0] + 0.2; flat[k + 1] = GROUND + 0.002; flat[k + 2] = m.positions[k + 2]! * SLICE_SCALE + 0.15;
      }
      r.mesh(flat, null, { color: palette.wash, wash: true });
    }
    // The same section traced inside the shadow: points with w = w0 project by d/(d − w0).
    const k = (3 / (3 - s.w0)) * 0.95;
    const tr = new Float32Array(m.edges.length);
    for (let j = 0; j < tr.length; j += 3) for (let a = 0; a < 3; a++) tr[j + a] = m.edges[j + a]! * k + SHADOW[a]!;
    r.lines(tr, { color: withAlpha(palette.gold, 0.95), width: 2.8 });

    // Labels follow things; gizmo tips come back in screen space.
    const tone = s.w0 > 0.05 ? 'ana' : s.w0 < -0.05 ? 'kata' : 'soft';
    const wTxt = `w = ${s.w0 >= 0 ? '+' : '−'}${Math.abs(s.w0).toFixed(2)}`;
    ui.label('slice', wTxt, r.toScreen([SLICE[0], 0.78, SLICE[2]]), tone);
    ui.label('shadow', 'shadow', r.toScreen([SHADOW[0], Math.max(...v3.map((p) => p[1])) + 0.22, SHADOW[2]]));
    // Inset "from the side": w drawn upward (turn w into y), so the cutting space is a level gold line at w0.
    inset(r, ui, 'side', [0.775, 0.075, 0.17, 0.17], 'from the side: w is up', { yaw: 0, pitch: 0, dist: 4.4, fov: 30 }, () => {
      drawPolytope(r, T, mul(rotPlane(W, Y, Math.PI / 2), s.rot), { mode: 'ortho', width: 1, alpha: 0.8, dash: false, color: palette.inkSoft });
      r.line([-1.25, s.w0, 0], [1.25, s.w0, 0], { color: palette.gold, width: 2, flat: true });
      r.line([-1.25, 0, 0], [1.25, 0, 0], { color: palette.inkSoft, width: 0.8, dash: 3, flat: true });
    });
    const tips = drawGizmo(r, s.rot);
    for (const n of ['x', 'y', 'z', 'w'] as const) ui.label('g' + n, n, tips[n], n === 'w' ? 'ana' : 'soft');
  },

  debug: (s) => ({ shape: SHAPES[s.shape]!().name, w0: +s.w0.toFixed(3), travel: Math.round(s.cam.travel), turned: +s.turned.toFixed(2), seenAna: s.seenAna, seenKata: s.seenKata }),
};

export default plate;
