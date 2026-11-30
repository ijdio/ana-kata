// Plate III, "Hinton's Cubes": the tesseract held in the room the way a die rests on a table, on one cell.
// The cell that is here is the only solid thing on the plate: an ink, hatched open box in its colour (Hinton,
// 1888), large and centred, its name beside it. The other seven are its shadow, cast by a lamp ana as in plate II:
// fine vermilion wire opening around it, each with a small tag in its colour where it lies. The right stick
// points at one of the six faces of the cube that is here (gold); the cube beyond it brightens. A turns the
// tesseract a quarter turn through w about that face (2 s, watched): the cube that was here swings away ana,
// draining to vermilion wire, and the one beyond opens out from the shared face into the room. B undoes.
// Eight named swatches along the bottom ink in as the cells are met.
import type { V3, V4 } from '../engine/math4';
import { roll, rollCenter, tesseractRoll, type RollState } from '../engine/net';
import { drawOutline } from '../engine/draw4';
import { OrbitCam } from '../engine/helpers';
import { mix, palette, withAlpha, type RGBA, type Renderer } from '../engine/render';
import type { Ctx, Plate } from '../engine/plate';
import {
  cellBox, cellPoints, drawBody, ease, eyeOf, faceOutline, FacePicker, facing, hatchInk, HINTON, HINTON_ORDER, lightOf, Motion,
  openBox, opposite, rollDirs,
} from './lib-roll';

interface S {
  cam: OrbitCam;
  st: RollState;          // at rest
  mo: Motion | null;      // the quarter turn in progress
  undoing: boolean;       // the turn in progress is an undo
  hold: number;           // the stillness after a turn lands (s)
  queue: number;          // a turn chosen while another was under way (-1 none)
  hist: number[];         // directions turned, for B
  sel: number;            // chosen face (roll direction 0..5), -1 none
  pick: FacePicker;
  selT: number;           // eased visibility of the gold outline
  tagT: number;           // eased visibility of the shadow's tags
  met: boolean[];         // by cell id
  ink: number[];          // eased ink of each swatch
  turns: number;          // turns made in this beat
  beat: number;
  req: number[];          // cells asked for in the last beat
  reqI: number;           // how many fetched
  glow: number;           // eased gold glow of the requested swatch
  ang: number[];          // eased screen angle of each tag's name around the figure
  ring: number;           // eased radius (px) of the ring of names
  anaV: number;
}

const L = 3;                         // the lamp hangs ana at w = 3: the far cell's shadow is 1.5 times the cell
const TURN = 2.0, UNDO = 1.6, STILL = 0.45;
const DIRS = rollDirs(4);
const SAY_FETCH = 'He asked for more: to know every cube from every side, until up and down no longer belonged to them. Bring *[name]* into the room.';
const STRIP: [number, number, number, number] = [0.2, 0.69, 0.6, 0.06];

const foot = (st: RollState): V3 => { const c = rollCenter(st); return [c[0], c[1], c[2]]; };
const steering = (s: S) => s.beat >= 1 && !(s.beat === 3 && s.reqI >= 3);
const upper = (k: number) => HINTON[k]!.name.toUpperCase();

function start(s: S, dir: number, undo: boolean): void {
  const r = roll(s.st, dir);
  s.mo = new Motion(s.st, r.anim, r.state, false, undo ? UNDO : TURN);
  s.undoing = undo;
  if (!undo) s.hist.push(dir);
}

function arrive(s: S, c: Ctx): void {
  const here = s.st.down;
  c.audio.tick(); c.haptics.tick();
  if (!s.met[here]) { s.met[here] = true; c.audio.chime(s.met.filter(Boolean).length); }
  if (s.beat === 3 && s.reqI < 3 && here === s.req[s.reqI]) { s.reqI++; if (s.reqI < 3) c.audio.chime(5 + s.reqI); }
}

const plate: Plate<S> = {
  id: 'p3-cubes', numeral: 'III', title: 'Hinton\'s Cubes',
  epigraph: { text: 'I built up a block of cubes, and giving each a name I learnt a mass of them.', by: 'C. H. Hinton, *A New Era of Thought*, 1888' },
  close: 'Alicia Boole learnt Hinton\'s cubes at about eighteen, and went on to build the sections of four-dimensional shapes in cardboard.',

  init: () => {
    const st = tesseractRoll();
    const met = new Array<boolean>(8).fill(false); met[st.down] = true;
    return {
      cam: new OrbitCam({ yaw: -0.62, pitch: 0.34, dist: 14.6, fov: 20, target: [0, -0.72, 0] }),
      st, mo: null, undoing: false, hold: 0, queue: -1, hist: [], sel: -1, pick: new FacePicker(), selT: 0, tagT: 1, met,
      ink: met.map((m) => (m ? 1 : 0)), turns: 0, beat: 0, req: [], reqI: 0, glow: 0, ang: new Array<number>(8).fill(NaN), ring: 0, anaV: 0,
    };
  },

  beats: [
    {
      id: 'here',
      say: 'A die rests on a table on one face. A tesseract is skinned in eight cubes, and rests in a room on one. This one is here with you. Seven are not.',
      margin: { text: '"The tesseract has thus eight cubic boundaries."', by: 'Hinton, 1904' },
      hints: [{ key: 'ls', label: 'look', main: true }],
      enter: (s) => { s.beat = 0; s.cam.resetTravel(); s.sel = -1; s.queue = -1; },
      done: (s) => s.cam.travel >= 90,
    },
    {
      id: 'turn',
      say: 'Point at a face and turn the cube beyond it into the room.',
      hints: [{ key: 'rs', label: 'choose a face', main: true }, { key: 'a', label: 'turn', main: true }, { key: 'ls', label: 'look' }],
      enter: (s) => { s.beat = 1; s.turns = 0; s.queue = -1; },
      done: (s) => s.turns >= 1 && !s.mo && s.hold <= 0,
    },
    {
      id: 'meet',
      say: 'It was there all along, edge-on to everything you know. Hinton gave each cube a colour and a Latin name. Meet all eight.',
      margin: { text: '"Thus we symbolise the going up by adding red to null."', by: 'Hinton, 1904, on his colours' },
      hints: [{ key: 'rs', label: 'choose a face', main: true }, { key: 'a', label: 'turn', main: true }, { key: 'b', label: 'undo' }, { key: 'ls', label: 'look' }],
      enter: (s) => { s.beat = 2; s.met[s.st.down] = true; s.queue = -1; },
      done: (s) => s.met.every(Boolean) && !s.mo && s.hold <= 0,
    },
    {
      id: 'fetch',
      say: SAY_FETCH,
      hints: [{ key: 'rs', label: 'choose a face', main: true }, { key: 'a', label: 'turn', main: true }, { key: 'b', label: 'undo' }, { key: 'ls', label: 'look' }],
      enter: (s) => {
        s.beat = 3; s.queue = -1;
        s.met.fill(true);
        // one cube a turn away, then the cube opposite it (two turns), then the one opposite where you began
        const c0 = s.st.down;
        const r1 = HINTON_ORDER.find((x) => x !== c0 && x !== opposite(c0))!;
        s.req = [r1, opposite(r1), opposite(c0)];
        s.reqI = 0;
      },
      done: (s) => s.reqI >= 3 && !s.mo && s.hold <= 0,
      minTime: 3,
    },
  ],

  update(s, c) {
    const { input: i, dt } = c;
    s.cam.update(i, dt, c.still ? 0 : 0.02);
    const steer = steering(s);
    // choose: camera-relative, sticky (the thumb leaves the stick to press A); a choice made while a turn is
    // under way is kept for the next one
    if (steer) {
      s.cam.apply(c.r);
      s.pick.sel = s.sel;
      s.pick.update(c.r, i, [0, 0, 0], DIRS);
      s.sel = s.pick.sel;
    }
    const resting = !s.mo && s.hold <= 0;
    s.selT += ((steer && s.sel >= 0 && resting ? 1 : 0) - s.selT) * Math.min(1, dt * 8);
    s.tagT += ((s.mo ? 0 : 1) - s.tagT) * Math.min(1, dt * (s.mo ? 6 : 2.5));
    if (steer && s.sel >= 0 && i.pressed('a')) {
      if (resting) start(s, s.sel, false);
      else s.queue = s.sel;
    } else if (steer && s.beat >= 2 && resting && s.hist.length && i.pressed('b')) {
      start(s, s.hist.pop()! ^ 1, true);
    }
    if (s.mo) {
      s.mo.t += dt;
      if (s.mo.done) { s.st = s.mo.to; s.mo = null; s.turns++; s.hold = STILL; arrive(s, c); }
    } else if (s.hold > 0) {
      s.hold -= dt;
      if (s.hold <= 0 && s.queue >= 0 && steering(s)) { start(s, s.queue, false); s.queue = -1; }
    }
    for (let k = 0; k < 8; k++) s.ink[k]! += ((s.met[k] ? 1 : 0) - s.ink[k]!) * Math.min(1, dt * 2.2);
    s.glow += ((s.beat === 3 && s.reqI < 3 ? 1 : 0) - s.glow) * Math.min(1, dt * 3);
    // sound: the filter opens while a cube swings ana
    const goal = s.mo ? Math.sin(Math.PI * s.mo.a) * 0.75 : 0;
    s.anaV += (goal - s.anaV) * Math.min(1, dt * 6);
    c.audio.ana(s.anaV);
  },

  draw(s, c) {
    const { r, ui } = c;
    if (s.beat === 3) ui.say(SAY_FETCH.replace('[name]', HINTON[s.req[Math.min(2, s.reqI)]!]!.name));
    s.cam.apply(r);
    r.ground(-0.8, 2.3);        // under the whole shadow, so nothing of it dips below the floor
    const eye = eyeOf(s.cam), light = lightOf(eye, s.cam.target);

    // the body, re-centred so the cube that is here stays where you hold it
    const mo = s.mo;
    const a = mo ? mo.a : 0;
    const f0 = foot(mo ? mo.from : s.st), f1 = foot(mo ? mo.to : s.st);
    const off: V3 = [-(f0[0] + (f1[0] - f0[0]) * a), -(f0[1] + (f1[1] - f0[1]) * a), -(f0[2] + (f1[2] - f0[2]) * a)];
    const raw = mo ? mo.pose() : { center: rollCenter(s.st), orient: s.st.orient };
    const pose = { center: [raw.center[0] + off[0], raw.center[1] + off[1], raw.center[2] + off[2], raw.center[3]] as V4, orient: raw.orient };
    const pc: V3 = [pose.center[0], pose.center[1], pose.center[2]];

    // the cell in the room: hatched open box in its colour. In a turn the leaving one drains to vermilion and
    // thins away as it swings ana; the arriving one fills with its colour as it opens out of the shared face.
    const here = s.st.down;
    const leaving = mo ? mo.from.down : -1, arriving = mo ? mo.to.down : -1;
    const cells = [...Array(8).keys()].map((k) => ({ k, ...cellPoints(4, k, pose, pc, L) }));
    for (const { k, pts, w } of cells) {
      const h = Math.min(1, Math.max(0, 1 - 2 * w));
      if (h < 0.03) continue;
      const base = hatchInk(HINTON[k]!.rgba);
      // the leaving cube drains early, toward vermilion; the arriving one takes its colour early
      const amt = k === leaving ? ease(h) ** 2.2 : k === arriving ? ease(Math.min(1, h * 1.5)) : ease(h);
      const col = k === leaving ? mix(base, palette.ana, Math.min(1, (1 - h) * 1.8)) : base;
      openBox(r, pts, cellBox(4, k), eye, mix(palette.paper, col, amt), light);
    }
    const v3 = drawBody(r, 4, pose, pc, L);
    if (mo) {   // the arriving cube's edges ink in as it opens out of the shared face
      const a2 = cells[arriving]!, h2 = Math.min(1, Math.max(0, 1 - 2 * a2.w));
      const segs: number[] = [];
      for (const [i, j] of cellBox(4, arriving).edges) segs.push(...a2.pts[i]!, ...a2.pts[j]!);
      r.lines(segs, { color: withAlpha(palette.ink, ease(Math.min(1, h2 * 1.4)) * 0.9), width: 0.8 + 1.6 * h2 });
    }

    // the chosen face, gold with weight; the cube beyond it brightens
    const preview = s.sel >= 0 && !mo && steering(s) ? roll(s.st, s.sel).state.down : -1;
    if (preview >= 0 && s.selT > 0.02) {
      drawBody(r, 4, pose, pc, L, { only: [preview], strong: 2.6, fine: 1.25 + 1.1 * s.selT, alpha: s.selT });
      drawOutline(r, faceOutline(4, pose, s.sel), { color: withAlpha(palette.gold, s.selT), width: 3.2 });
    }

    // where every other cube is: a tag in its colour at its place in the shadow, its name on a ring around the
    // figure with a hairline to it; the cube that is here named beside it, in ink
    tags(s, c, r, cells.filter((x) => x.k !== here), v3, pc, preview);
    swatches(s, c, r);
  },

  debug: (s) => ({
    hereName: HINTON[s.st.down]!.name, hereCell: s.st.down, sel: s.sel, moving: !!s.mo, turnT: s.mo ? +s.mo.t.toFixed(2) : -1, turnDur: s.mo?.dur ?? 0,
    hold: +s.hold.toFixed(2), queue: s.queue, turns: s.turns,
    met: s.met.filter(Boolean).length, metCells: s.met.flatMap((m, k) => (m ? [k] : [])), pbeat: s.beat, req: s.req.map((k) => HINTON[k]!.name), reqI: s.reqI,
    beyond: s.sel >= 0 ? roll(s.st, s.sel).state.down : -1, beyondAll: [0, 1, 2, 3, 4, 5].map((d) => roll(s.st, d).state.down), pos: s.st.pos.join(','),
  }),
};

// ---------------------------------------------------------------------------------------------- tags
const wrap = (x: number) => Math.atan2(Math.sin(x), Math.cos(x));

function tags(s: S, c: Ctx, r: Renderer, shadow: { k: number; pts: V3[]; w: number }[], v3: V3[], pc: V3, preview: number): void {
  const { ui } = c;
  const O = r.toScreen(pc);
  if (!O) return;
  // the ring sits just outside the figure as drawn at rest
  let R = 0;
  for (const p of v3) { const q = r.toScreen(p); if (q) R = Math.max(R, Math.hypot(q[0] - O[0], q[1] - O[1])); }
  R += 30;
  s.ring = s.ring > 0 && s.mo ? s.ring : s.ring > 0 ? s.ring + (R - s.ring) * Math.min(1, c.dt * 3) : R;
  const T = s.tagT;
  // camera basis (for leaders drawn in the plane of the screen)
  const e = r.eye, t = s.cam.target;
  let f: V3 = [t[0] - e[0], t[1] - e[1], t[2] - e[2]];
  const fl = Math.hypot(...f); f = [f[0] / fl, f[1] / fl, f[2] / fl];
  const rl = Math.hypot(f[2], f[0]) || 1;
  const right: V3 = [-f[2] / rl, 0, f[0] / rl];
  const up: V3 = [right[1] * f[2] - right[2] * f[1], right[2] * f[0] - right[0] * f[2], right[0] * f[1] - right[1] * f[0]];
  const at = (p: V3, dx: number, dy: number): V3 => {      // p moved by (dx, dy) screen px in the screen plane
    const a = r.toScreen(p), b = r.toScreen([p[0] + right[0], p[1] + right[1], p[2] + right[2]]);
    const ppu = a && b ? Math.hypot(b[0] - a[0], b[1] - a[1]) || 1 : 1;
    return [p[0] + (right[0] * dx - up[0] * dy) / ppu, p[1] + (right[1] * dx - up[1] * dy) / ppu, p[2] + (right[2] * dx - up[2] * dy) / ppu];
  };

  // each shadow cell's place: its centre; the far cell (whose centre is behind the one here) at its uppermost face
  const far = opposite(s.st.down);
  const nodes: { k: number; p: V3; xy: [number, number]; want: number }[] = [];
  for (const { k, pts } of shadow) {
    let p: V3 = [0, 0, 0];
    for (const q of pts) { p[0] += q[0] / 8; p[1] += q[1] / 8; p[2] += q[2] / 8; }
    if (k === far && !s.mo) {
      let best = Infinity;
      for (const fc of cellBox(4, k).faces) {
        const m: V3 = [0, 0, 0];
        for (const j of fc) { m[0] += pts[j]![0] / 4; m[1] += pts[j]![1] / 4; m[2] += pts[j]![2] / 4; }
        const q = r.toScreen(m);
        if (q && q[1] < best) { best = q[1]; p = m; }
      }
    }
    const xy = r.toScreen(p);
    if (!xy) continue;
    const dx = xy[0] - O[0], dy = xy[1] - O[1];
    nodes.push({ k, p, xy, want: Math.hypot(dx, dy) > 3 ? Math.atan2(dy, dx) : Math.PI / 2 });
  }
  // spread the names round the ring (the name of the cube here holds the left)
  const HERE = Math.PI, SEP = 0.5;
  const ang = nodes.map((n) => n.want);
  for (let it = 0; it < 40; it++) {
    const all = [...ang.map((a, j) => ({ a, j })), { a: HERE, j: -1 }].sort((x, y) => x.a - y.a);
    for (let q = 0; q < all.length; q++) {
      const A = all[q]!, B = all[(q + 1) % all.length]!;
      let d = B.a - A.a;
      if (q + 1 === all.length) d += 2 * Math.PI;      // the last pair wraps round
      if (d < SEP) {
        const push = (SEP - d) / 2;
        if (A.j >= 0) ang[A.j] = wrap(ang[A.j]! - (B.j >= 0 ? push : 2 * push));
        if (B.j >= 0) ang[B.j] = wrap(ang[B.j]! + (A.j >= 0 ? push : 2 * push));
      }
    }
  }
  const Rr = s.ring;
  nodes.forEach((n, j) => {
    const prev = s.ang[n.k]!;
    const a = Number.isNaN(prev) || T < 0.05 ? ang[j]! : prev + wrap(ang[j]! - prev) * Math.min(1, c.dt * 4);
    s.ang[n.k] = a;
    const isPrev = n.k === preview;
    const col = HINTON[n.k]!.rgba;
    if (T > 0.02) {
      r.dot(n.p, (isPrev ? 7.5 : 5.5) * (0.6 + 0.4 * T), withAlpha(palette.ink, 0.85 * T));
      r.dot(n.p, (isPrev ? 6 : 4.2) * (0.6 + 0.4 * T), withAlpha(col, T));
      // the hairline from the tag out to its name
      const cx = Math.cos(a), cy = Math.sin(a);
      const ex = O[0] + cx * (Rr - 8), ey = O[1] + cy * (Rr - 8);
      const dx = ex - n.xy[0], dy = ey - n.xy[1], dl = Math.hypot(dx, dy);
      if (dl > 20) {
        const p0 = at(n.p, (dx / dl) * 10, (dy / dl) * 10), p1 = at(n.p, dx, dy);
        r.line(p0, p1, { color: withAlpha(isPrev ? palette.gold : palette.inkSoft, (isPrev ? 0.8 : 0.42) * T), width: isPrev ? 0.9 : 0.6, flat: true });
      }
    }
    const lx = O[0] + Math.cos(a) * Rr, ly = O[1] + Math.sin(a) * Rr;
    const half = upper(n.k).length * 6.6 + 6;
    const xy: [number, number] = [lx + Math.cos(a) * half, ly + Math.sin(a) * 12];
    ui.label('tag' + n.k, upper(n.k), T > 0.5 ? xy : null, isPrev ? 'gold' : 'soft');
  });
  for (let k = 0; k < 8; k++) if (!nodes.some((n) => n.k === k)) ui.label('tag' + k, '', null);
  // the cube that is here: its name beside it, in ink
  const hx = O[0] - Rr, hy = O[1];
  const name = upper(s.st.down);
  ui.label('here', name, T > 0.5 ? [hx - name.length * 6.6 - 6, hy] : null, 'ink');
}

// ---------------------------------------------------------------------------------------------- swatches
// Eight small hatched squares along the bottom, in Hinton's order, inking in as the cells are met. An overlay
// view: it never blanks or clips the figure above it.
function swatches(s: S, c: Ctx, r: Renderer): void {
  const { ui } = c;
  r.camera({ yaw: 0, pitch: 0, dist: 60, fov: 3.0, viewport: STRIP, target: [0, 0, 0], overlay: true });
  const H = 2 * 60 * Math.tan((1.5 * Math.PI) / 180);          // world units across the strip's height
  const W = H * (STRIP[2] * 1920) / (STRIP[3] * 1200);
  const SP = W / 8, half = 0.5;
  const asked = s.beat === 3 && s.reqI < 3 ? s.req[s.reqI]! : -1;
  const n: V3 = [0.28, -0.42, 0.86];
  const nl = Math.hypot(...n);
  HINTON_ORDER.forEach((cell, j) => {
    const x = (j - 3.5) * SP, y = 0.25;
    const q: V3[] = [[x - half, y - half, 0], [x + half, y - half, 0], [x + half, y + half, 0], [x - half, y + half, 0]];
    const ink = s.ink[cell]!;
    const g = cell === asked ? s.glow * (0.7 + 0.3 * Math.sin(c.time * 3)) : 0;
    if (ink > 0.02) {
      const tri = facing([q[0]!, q[1]!, q[2]!, q[0]!, q[2]!, q[3]!], [0, 0, 60]);
      const nrm: number[] = [];
      for (let k = 0; k < tri.length; k++) nrm.push(n[0] / nl, n[1] / nl, n[2] / nl);
      r.mesh(tri.flat(), nrm, { color: mix(palette.paper, hatchInk(HINTON[cell]!.rgba), ink), hatch: true });
    }
    const here = cell === s.st.down && !s.mo;
    const seg: number[] = [];
    for (let k = 0; k < 4; k++) seg.push(...q[k]!, ...q[(k + 1) % 4]!);
    const edge: RGBA = g > 0.02 ? mix(palette.ink, palette.gold, Math.min(1, g * 1.3)) : withAlpha(mix(palette.inkSoft, palette.ink, ink), 0.35 + 0.6 * ink);
    r.lines(seg, { color: edge, width: g > 0.02 ? 1 + 1.4 * g : here ? 1.7 : 0.9, dash: ink < 0.5 ? 3 : undefined, flat: true });
    if (here) r.line([x - half, y - half - 0.42, 0], [x + half, y - half - 0.42, 0], { color: palette.ink, width: 1.4, flat: true });
    const at = r.toScreen([x, y - half, 0]);
    ui.label('sw' + cell, upper(cell), at && [at[0], at[1] + 26], g > 0.3 ? 'gold' : here ? 'ink' : ink > 0.5 ? 'ink' : 'soft');
  });
}

export default plate;
