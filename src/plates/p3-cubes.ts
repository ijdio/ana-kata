// Plate III, "Hinton's Cubes": the tesseract held in the room the way a die rests on a table, on one cell.
// The cell that is here is a hatched open box in its colour (Hinton, 1888); the other seven are its shadow,
// faintly tinted by their own colours. The right stick points at one of the six faces of the cube that is here;
// A turns the tesseract a quarter turn through w about that face, so the cube beyond it swings into the room
// and the old one swings away ana. B undoes. Eight named swatches ink in as the cells are met.
import type { V3 } from '../engine/math4';
import { roll, rollCenter, tesseractRoll, type RollState } from '../engine/net';
import { OrbitCam } from '../engine/helpers';
import { mix, palette, withAlpha } from '../engine/render';
import type { Plate } from '../engine/plate';
import { cellBox, cellPoints, drawCell, drawEdges, eyeOf, faceOutline, FacePicker, facing, lightOf, HINTON, HINTON_ORDER, Motion, opposite, rollDirs } from './lib-roll';

interface S {
  cam: OrbitCam;
  st: RollState;          // at rest
  mo: Motion | null;      // the quarter turn in progress
  hist: number[];         // directions turned, for B
  sel: number;            // chosen face (roll direction 0..5), -1 none
  pick: FacePicker;
  selT: number;           // eased visibility of the gold outline
  met: boolean[];         // by cell id
  ink: number[];          // eased ink of each swatch
  turns: number;          // turns made in this beat
  beat: number;
  req: number[];          // cells asked for in the last beat
  reqI: number;           // how many fetched
  glow: number;           // eased gold glow of the requested swatch
  anaV: number;
}

const D = 1.6;                       // 4D eye distance: the far cell is drawn at d/(d+1) ≈ 0.62
const DIRS = rollDirs(4);
const SAY_FETCH = 'He asked for more: to know every cube from every side, until up and down no longer belonged to them. Bring *[name]* into the room.';

const foot = (st: RollState): V3 => { const c = rollCenter(st); return [c[0], c[1], c[2]]; };

function arrive(s: S, c: { audio: { chime(d: number): void; tick(): void }; haptics: { tick(): void } }): void {
  const here = s.st.down;
  c.audio.tick(); c.haptics.tick();
  if (!s.met[here]) { s.met[here] = true; c.audio.chime(s.met.filter(Boolean).length); }
  if (s.beat === 3 && s.reqI < 3 && here === s.req[s.reqI]) { s.reqI++; if (s.reqI < 3) c.audio.chime(5 + s.reqI); }
}

const plate: Plate<S> = {
  id: 'p3-cubes', numeral: 'III', title: 'Hinton\'s Cubes',
  epigraph: { text: 'I built up a block of cubes, and giving each a name I learnt a mass of them.', by: 'C. H. Hinton, *A New Era of Thought*, 1888' },

  init: () => {
    const st = tesseractRoll();
    const met = new Array<boolean>(8).fill(false); met[st.down] = true;
    return {
      cam: new OrbitCam({ yaw: -0.62, pitch: 0.36, dist: 10, fov: 20, target: [0, -0.3, 0] }),
      st, mo: null, hist: [], sel: -1, pick: new FacePicker(), selT: 0, met, ink: met.map((m) => (m ? 1 : 0)), turns: 0, beat: 0,
      req: [], reqI: 0, glow: 0, anaV: 0,
    };
  },

  beats: [
    {
      id: 'here',
      say: 'A die rests on a table on one face. A tesseract is skinned in eight cubes, and rests in a room on one. This one is here with you. Seven are not.',
      margin: { text: '"The tesseract has thus eight cubic boundaries."', by: 'Hinton, 1904' },
      hints: [{ key: 'ls', label: 'look' }],
      enter: (s) => { s.beat = 0; s.cam.resetTravel(); s.sel = -1; },
      done: (s) => s.cam.travel >= 90,
    },
    {
      id: 'turn',
      say: 'Point at a face and turn the cube beyond it into the room.',
      hints: [{ key: 'rs', label: 'choose a face' }, { key: 'a', label: 'turn' }, { key: 'ls', label: 'look' }],
      enter: (s) => { s.beat = 1; s.turns = 0; },
      done: (s) => s.turns >= 1 && !s.mo,
    },
    {
      id: 'meet',
      say: 'It was there all along, edge-on to everything you know. Hinton gave each cube a colour and a Latin name. Meet all eight.',
      margin: { text: '"Thus we symbolise the going up by adding red to null."', by: 'Hinton, 1904, on his colours' },
      hints: [{ key: 'rs', label: 'choose a face' }, { key: 'a', label: 'turn' }, { key: 'b', label: 'undo' }, { key: 'ls', label: 'look' }],
      enter: (s) => { s.beat = 2; s.met[s.st.down] = true; },
      done: (s) => s.met.every(Boolean) && !s.mo,
    },
    {
      id: 'fetch',
      say: SAY_FETCH,
      hints: [{ key: 'rs', label: 'choose a face' }, { key: 'a', label: 'turn' }, { key: 'b', label: 'undo' }, { key: 'ls', label: 'look' }],
      enter: (s) => {
        s.beat = 3;
        s.met.fill(true);
        // one cube a turn away, then the cube opposite it (two turns), then the one opposite where you began
        const c0 = s.st.down;
        const r1 = HINTON_ORDER.find((x) => x !== c0 && x !== opposite(c0))!;
        s.req = [r1, opposite(r1), opposite(c0)];
        s.reqI = 0;
      },
      done: (s) => s.reqI >= 3 && !s.mo,
      minTime: 3,
    },
    {
      id: 'close',
      say: 'Alicia Boole learnt Hinton\'s cubes at about eighteen, and went on to build the sections of four-dimensional shapes in cardboard.',
      hints: [{ key: 'rs', label: 'choose a face' }, { key: 'b', label: 'undo' }, { key: 'ls', label: 'look' }],
      enter: (s) => { s.beat = 4; s.met.fill(true); s.reqI = Math.max(s.reqI, s.req.length ? 3 : 0); },
      done: () => false,
      free: true,
    },
  ],

  update(s, c) {
    const { input: i, dt } = c;
    s.cam.update(i, dt, c.still ? 0 : 0.025);
    const steer = s.beat >= 1;
    // choose: camera-relative, sticky (the thumb leaves the stick to press A)
    if (steer && !s.mo) {
      s.cam.apply(c.r);
      s.pick.sel = s.sel;
      s.pick.update(c.r, i, [0, 0, 0], DIRS);
      s.sel = s.pick.sel;
    }
    s.selT += ((steer && s.sel >= 0 && !s.mo ? 1 : 0) - s.selT) * Math.min(1, dt * 8);
    // A turns (not in the close beat, where A turns the page)
    if (steer && s.beat < 4 && !s.mo && s.sel >= 0 && i.pressed('a')) {
      const r = roll(s.st, s.sel);
      s.mo = new Motion(s.st, r.anim, r.state);
      s.hist.push(s.sel);
    } else if (s.beat >= 2 && !s.mo && s.hist.length && i.pressed('b')) {
      const d = s.hist.pop()!;
      const r = roll(s.st, d ^ 1);
      s.mo = new Motion(s.st, r.anim, r.state);
    }
    if (s.mo) {
      s.mo.t += dt;
      if (s.mo.done) { s.st = s.mo.to; s.mo = null; s.turns++; arrive(s, c); }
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
    r.ground(-0.512, 2.2);      // a hair below the floor of the box, so the two never fight
    const eye = eyeOf(s.cam), light = lightOf(eye, s.cam.target);

    // the body, re-centred so the cube that is here stays where you hold it
    const mo = s.mo;
    const a = mo ? mo.a : 0;
    const f0 = foot(mo ? mo.from : s.st), f1 = foot(mo ? mo.to : s.st);
    const off: V3 = [-(f0[0] + (f1[0] - f0[0]) * a), -(f0[1] + (f1[1] - f0[1]) * a), -(f0[2] + (f1[2] - f0[2]) * a)];
    const raw = mo ? mo.pose() : { center: rollCenter(s.st), orient: s.st.orient };
    const pose = { center: [raw.center[0] + off[0], raw.center[1] + off[1], raw.center[2] + off[2], raw.center[3]] as [number, number, number, number], orient: raw.orient };
    const pc: V3 = [pose.center[0], pose.center[1], pose.center[2]];

    const preview = s.sel >= 0 && !mo && s.beat >= 1 ? roll(s.st, s.sel).state.down : -1;
    const here = s.st.down;
    const asked = s.beat === 3 && s.reqI < 3 ? s.req[s.reqI]! : -1;
    const centres: (V3 | null)[] = [];
    for (let k = 0; k < 8; k++) {
      const { pts, w } = cellPoints(4, k, pose, pc, D);
      const presence = 1 - 2 * w;
      const tint = k === preview ? 1 + 2.2 * s.selT : 1;
      drawCell(r, pts, cellBox(4, k), eye, { colour: HINTON[k]!.rgba, here: presence, tint, shrink: 0.8, light });
      const m: V3 = [0, 0, 0];
      for (const p of pts) { m[0] += p[0] / 8; m[1] += p[1] / 8; m[2] += p[2] / 8; }
      centres.push(m);
    }
    drawEdges(r, 4, pose, pc, D, { width: 1.5 });

    // the chosen face, in gold; the cube beyond it previews (stronger tint, its name)
    if (s.sel >= 0 && s.selT > 0.02 && !mo) {
      const q = faceOutline(4, pose, s.sel, pc, D);
      const segs: number[] = [];
      for (let k = 0; k < q.length; k++) segs.push(...q[k]!, ...q[(k + 1) % q.length]!);
      r.lines(segs, { color: withAlpha(palette.gold, s.selT), width: 3 });
    }
    // labels: the cube that is here, above its box; the previewed one beside its shadow
    if (!mo) ui.label('here', HINTON[here]!.name, r.toScreen([0, 0.72, 0]), 'ink');
    else ui.label('here', '', null);
    if (preview >= 0) {
      // beside the chosen face, just outside the box
      const d = DIRS[s.sel]!, k = 1.05 / 0.62;
      ui.label('beyond', HINTON[preview]!.name, r.toScreen([d[0] * k, d[1] * k + (d[1] ? 0.08 : 0), d[2] * k]), 'gold');
    } else ui.label('beyond', '', null);

    // eight swatches along the bottom, in Hinton's order, inking in as met: small oblique cubes, like his plate
    // an opaque strip (its own depth), so the room's floor never hides the swatches
    r.camera({ yaw: 0, pitch: 0, dist: 60, fov: 3.0, viewport: [0.16, 0.655, 0.68, 0.09], target: [0, 0.1, 0], inset: true });
    const SP = 4.1, cy = Math.cos(-0.62), sy = Math.sin(-0.62), cp = Math.cos(0.4), sp = Math.sin(0.4);
    const turn = (v: number[]): V3 => {       // yaw then pitch, like the main view
      const x = v[0]! * cy + v[2]! * sy, z = -v[0]! * sy + v[2]! * cy;
      return [x, v[1]! * cp - z * sp, v[1]! * sp + z * cp];
    };
    HINTON_ORDER.forEach((cell, j) => {
      const x = (j - 3.5) * SP;
      const box = cellBox(4, 6);       // any cube: its 8 corners in x, y, z
      const pts: V3[] = box.verts.map((v) => { const t = turn([v[0] * 0.9, v[1] * 0.9, v[2] * 0.9]); return [t[0] + x, t[1], t[2]]; });
      const ink = s.ink[cell]!;
      const g = cell === asked ? s.glow * (0.75 + 0.25 * Math.sin(c.time * 3)) : 0;
      if (ink > 0.02) {
        // hatched in its colour, lit like the main view (eye far down +z)
        const tri: number[] = [], nrm: number[] = [];
        box.faces.forEach((f, fi) => {
          const [p0, p1, p2, p3] = f.map((k) => pts[k]!) as [V3, V3, V3, V3];
          const n = turn(box.normals[fi]!.slice(0, 3));
          for (const p of facing([p0, p1, p2, p0, p2, p3], [0, 0, 60])) { tri.push(...p); nrm.push(...n); }
        });
        r.mesh(tri, nrm, { color: mix(palette.paper, HINTON[cell]!.rgba, ink), hatch: true });
      }
      const segs: number[] = [];
      for (const [p, q] of box.edges) segs.push(...pts[p]!, ...pts[q]!);
      const col = g > 0.02 ? mix(mix(palette.inkSoft, palette.ink, ink), palette.gold, g) : withAlpha(mix(palette.inkSoft, palette.ink, ink), 0.3 + 0.6 * ink);
      r.lines(segs, { color: col, width: g > 0.02 ? 1.1 + 1.3 * g : 0.9, dash: ink < 0.5 ? 2.5 : undefined, flat: true });
      if (cell === here && !mo) r.dot([x, -1.2, 0], 2.2, palette.ink);
      const at = r.toScreen([x, -0.95, 0]);
      ui.label('sw' + cell, HINTON[cell]!.name, at && [at[0], at[1] + 30], g > 0.3 ? 'gold' : ink > 0.5 ? 'ink' : 'soft');
    });
  },

  debug: (s) => ({
    hereName: HINTON[s.st.down]!.name, hereCell: s.st.down, sel: s.sel, moving: !!s.mo, turns: s.turns,
    met: s.met.filter(Boolean).length, metCells: s.met.flatMap((m, k) => (m ? [k] : [])), pbeat: s.beat, req: s.req.map((k) => HINTON[k]!.name), reqI: s.reqI,
    beyond: s.sel >= 0 ? roll(s.st, s.sel).state.down : -1, beyondAll: [0, 1, 2, 3, 4, 5].map((d) => roll(s.st, d).state.down), pos: s.st.pos.join(','),
  }),
};

export default plate;
