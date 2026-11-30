// Plate IV, "The Unfolding". Scene A: an inked die rolls on the page and each face prints where it first lands;
// six squares and the cube lies open. Scene B: the tesseract rests in the room on one cell (an ink open box in its
// colour, its shadow vermilion wire as in plate III) and rolls over the chosen face; each cell prints as an ink
// box lightly hatched in Hinton's colour where it first lands. A roll that would print a face twice (or two in
// one place) is gently refused. B undoes, Y wipes. A body boxed in (nothing left it can roll to prints the rest)
// says so and points at undo. With all eight printed, RT folds the player's own net shut along its roll tree, one
// hinge at a time, leaves first: each cube turns to vermilion wire as it lifts ana and to ink as it lands.
import type { V3, V4 } from '../engine/math4';
import { rollCenter, rollDirections, startRoll, type RollState } from '../engine/net';
import { drawOutline } from '../engine/draw4';
import { OrbitCam } from '../engine/helpers';
import { mix, palette, withAlpha, type RGBA, type Renderer } from '../engine/render';
import type { Ctx, Plate } from '../engine/plate';
import type { Hint } from '../engine/ui';
import {
  autoBook, Book, FacePicker, cellBox, cellPoints, checkNet, drawBody, ease, eyeOf, faceOutline, facing, foldOrder, hatchInk, HINTON,
  isCross, lightOf, Motion, openBox, place, poseOf, proj, rollDirs, stagedFold, type Print,
} from './lib-roll';

type Scene = 'die' | 'tess';
type Label = (id: string, t: string, xy: [number, number] | null, tone?: 'ink' | 'soft' | 'ana' | 'kata' | 'gold') => void;
interface S {
  cam: OrbitCam;
  scene: Scene;
  appear: number;           // eased 0..1 after a scene change
  book: Book;
  mo: Motion | null;
  moPrints: boolean;        // the roll in progress will print
  queue: number;            // a roll chosen while another was under way (-1 none)
  sel: number; selT: number; pick: FacePicker;
  beat: number;
  clock: number;            // plate time (s), for print fades and flashes
  rolls: number;            // completed rolls (prints or returns) in this beat
  refusals: number; undos: number; wipes: number;
  flash: { idx: number; t0: number; why: string } | null;
  lifted: { p: Print; t0: number }[];
  sinceNew: number; nudgeDir: number; nudged: boolean;
  boxed: boolean; boxedT: number; way: number; boxedSeen: number; pulseAt: number;
  fold: number;             // 0 flat .. 1 shut
  order: number[];          // hinges in folding order (print indices)
  bodyA: number;            // eased presence of the rolling body (it gives way to the net in the fold)
  frame: { target: V3; dist: number } | null;   // the fold's framing of the whole net
  netOk: boolean | null; netWhy: string; cross: boolean;
  target: V3; dist: number; groundY: number;
  anaV: number;
  wantFull: boolean;        // the beat asks for a full net: count idle time toward the nudge
}

const L = 4;                                      // lamp ana for the rolling tesseract and the fold: far cell 4/3
const ROLL = 1.4, ROLL_QUEUED = 1.15, BOX_HELP = 6;
const PIPS = [2, 5, 1, 6, 3, 4];                  // die face id (2a + (s > 0)) -> pips; opposite faces sum to 7
const PIP_AT: number[][][] = [
  [], [[0, 0]], [[-1, -1], [1, 1]], [[-1, -1], [0, 0], [1, 1]], [[-1, -1], [-1, 1], [1, -1], [1, 1]],
  [[-1, -1], [-1, 1], [1, -1], [1, 1], [0, 0]], [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]],
];
const WHY: Record<string, string> = {
  face: '(that face is already on the page)',
  place: '(another face is printed there)',
  turned: '(it would land there turned)',
};
const DALI = 'One of the 261 is a cross of eight cubes. In 1954 Dalí set a crucifixion before it: *Corpus Hypercubus*.';
const DALI_YOURS = 'Yours is the cross: one of the 261. In 1954 Dalí set a crucifixion before it: *Corpus Hypercubus*.';

const H_DIE: Hint[] = [{ key: 'rs', label: 'choose an edge', main: true }, { key: 'a', label: 'roll', main: true }, { key: 'b', label: 'undo' }, { key: 'y', label: 'wipe' }];
const H_TESS: Hint[] = [{ key: 'rs', label: 'choose a face', main: true }, { key: 'a', label: 'roll', main: true }, { key: 'b', label: 'undo' }, { key: 'y', label: 'wipe' }];
const boxedHints = (h: Hint[]): Hint[] => h.map((x) => (x.key === 'b' ? { key: 'b', label: 'undo a roll', main: true } : { ...x, main: false }));

function setScene(s: S, scene: Scene, book?: Book): void {
  s.scene = scene; s.appear = 0;
  s.book = book ?? new Book(startRoll(scene === 'die' ? 3 : 4), s.clock);
  s.mo = null; s.queue = -1; s.sel = -1; s.flash = null; s.lifted = []; s.fold = 0; s.sinceNew = 0; s.nudged = false; s.nudgeDir = -1;
  s.boxed = false; s.boxedT = 0; s.way = 0; s.boxedSeen = 0; s.pulseAt = -1;
  s.netOk = null; s.cross = false; s.bodyA = 1; s.frame = null; s.order = [];
  if (scene === 'die') { s.cam.pitch = 0.82; s.dist = 15; } else { s.cam.pitch = 0.36; s.dist = 12.5; }
}

function judgeNet(s: S): void {
  const r = checkNet(s.book.prints);
  s.netOk = r.ok && s.book.full; s.netWhy = r.why;
  s.cross = s.book.dim === 4 && isCross(s.book.prints);
  if (!r.ok) console.warn('ana-kata: illegal net', r.why);
}

/** After anything changes the page: is the body boxed in (no single roll prints)? Say so and point at undo at
 *  once; after a pause (BOX_HELP) point at the way out, roll by roll, back across the page. */
function checkBox(s: S, c: Ctx): void {
  const was = s.boxed;
  s.boxed = s.beat <= 3 && s.book.stuck;
  const base = s.scene === 'die' ? H_DIE : H_TESS;
  if (s.boxed && !was) {
    s.boxedT = 0; s.way = s.book.wayOut(); s.boxedSeen++; s.nudgeDir = -1;
    c.ui.hints(boxedHints(base)); s.pulseAt = s.clock + 0.45;
  } else if (s.boxed) {
    s.way = s.book.wayOut();
    if (s.boxedT > BOX_HELP) s.nudgeDir = s.book.nudge();
  } else if (was) {
    c.ui.hints(base);
    s.nudgeDir = s.book.nudge(); s.nudged = true; s.sinceNew = 0;     // free again: the roll that prints
  }
}

// world-space footprint centre of a rolling state (die: on the page y = 0; tesseract: the cell in the room)
const centreOf = (st: RollState): V3 => {
  const c = rollCenter(st);
  return st.dim === 3 ? [c[0], 0, c[2]] : [c[0], c[1], c[2]];
};

function tryRoll(s: S, c: Ctx, dir: number, quick: boolean): void {
  const b = s.book;
  const v = b.judge(dir);
  if (v.kind === 'refuse') {
    s.mo = new Motion(b.st, v.anim, b.st, true);
    s.flash = { idx: v.flash, t0: s.clock, why: v.why };
    s.refusals++;
    c.audio.thud(0.4);
  } else {
    s.mo = new Motion(b.st, v.anim, v.next, false, quick ? ROLL_QUEUED : ROLL);
    b.commit(v, s.clock + s.mo.dur);
    s.moPrints = v.kind === 'print';
    if (v.kind === 'print') { s.sinceNew = 0; s.nudged = false; s.nudgeDir = -1; }
  }
}

const plate: Plate<S> = {
  id: 'p4-unfolding', numeral: 'IV', title: 'The Unfolding',
  close: 'Folded, every face of your net meets another. In this room they cannot reach. Ana, they can.',

  init: () => {
    const s = {
      cam: new OrbitCam({ yaw: -0.55, pitch: 0.82, dist: 11, fov: 22, target: [0, 0, 0] }),
      scene: 'die', appear: 1, book: new Book(startRoll(3)), mo: null, moPrints: false, queue: -1, sel: -1, pick: new FacePicker(), selT: 0, beat: 0, clock: 0,
      rolls: 0, refusals: 0, undos: 0, wipes: 0, flash: null, lifted: [], sinceNew: 0, nudgeDir: -1, nudged: false,
      boxed: false, boxedT: 0, way: 0, boxedSeen: 0, pulseAt: -1,
      fold: 0, order: [], bodyA: 1, frame: null, netOk: null, netWhy: '', cross: false, target: [0.5, 0, 0.5], dist: 11, groundY: -0.5, anaV: 0, wantFull: false,
    } as S;
    return s;
  },

  beats: [
    {
      id: 'die',
      say: 'Ink a die and roll it across the page. Each face prints where it first lands.',
      hints: [{ key: 'rs', label: 'choose an edge', main: true }, { key: 'a', label: 'roll', main: true }, { key: 'ls', label: 'look' }],
      enter: (s) => { s.beat = 0; if (s.scene !== 'die') setScene(s, 'die'); s.rolls = 0; s.wantFull = true; },
      done: (s) => s.rolls >= 1 && !s.mo,
    },
    {
      id: 'die-net',
      say: 'Print all six, and the cube lies open. There are eleven ways to do it.',
      hints: H_DIE,
      enter: (s) => { s.beat = 1; if (s.scene !== 'die') setScene(s, 'die'); s.wantFull = true; s.boxed = false; },
      done: (s) => s.book.full && !s.mo && s.netOk === true,
      minTime: 3,
    },
    {
      id: 'tess',
      say: 'Now the tesseract. It rests on one cube. Roll it over a face and the next cube prints.',
      hints: H_TESS,
      enter: (s) => { s.beat = 2; setScene(s, 'tess'); s.rolls = 0; s.wantFull = true; },
      done: (s) => s.rolls >= 1 && !s.mo,
    },
    {
      id: 'tess-net',
      say: 'Print all eight, and it lies open in the room. There are two hundred and sixty-one ways.',
      hints: H_TESS,
      enter: (s) => { s.beat = 3; if (s.scene !== 'tess') setScene(s, 'tess'); s.wantFull = true; s.boxed = false; },
      done: (s) => s.book.full && !s.mo && s.netOk === true,
      minTime: 3,
    },
    {
      id: 'fold',
      say: 'Fold it.',
      margin: { text: DALI },
      hints: [{ key: 'rt', label: 'fold (ana)', main: true }, { key: 'lt', label: 'unfold' }, { key: 'ls', label: 'look' }],
      enter: (s) => {
        s.beat = 4; s.wantFull = false;
        if (s.scene !== 'tess' || !s.book.full) { setScene(s, 'tess', autoBook(4, 7)); s.appear = 1; }
        s.mo = null; s.queue = -1; s.sel = -1; s.fold = 0; s.boxed = false; s.nudgeDir = -1;
        s.order = foldOrder(s.book.prints, 0);
        // frame the whole net, and the shadow it will close into
        const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
        const grow = (p: V3, r: number) => { for (let j = 0; j < 3; j++) { lo[j] = Math.min(lo[j]!, p[j]! - r); hi[j] = Math.max(hi[j]!, p[j]! + r); } };
        for (const p of s.book.prints) grow(centreOf(p.state), 0.5);
        grow(centreOf(s.book.prints[0]!.state), 0.5 * L / (L - 1));
        const ext = Math.max(hi[0]! - lo[0]!, hi[1]! - lo[1]!, hi[2]! - lo[2]!);
        s.frame = { target: [(lo[0]! + hi[0]!) / 2, (lo[1]! + hi[1]!) / 2 - 0.12 * ext, (lo[2]! + hi[2]!) / 2], dist: 6 + ext * 2.7 };
        judgeNet(s);
      },
      done: (s) => s.fold >= 0.999,
      minTime: 3,
    },
  ],

  update(s, c) {
    const { input: i, dt } = c;
    s.clock += dt;
    s.cam.update(i, dt, c.still ? 0 : 0.02);
    s.appear += (1 - s.appear) * Math.min(1, dt * 1.6);
    s.bodyA += ((s.beat >= 4 ? 0 : 1) - s.bodyA) * Math.min(1, dt * 2.5);
    const b = s.book, dim = b.dim;
    const building = s.beat <= 3;

    // choose an edge (die) or a face (tesseract), camera-relative and sticky; the directions are the room's, so
    // a choice made during a roll holds for the next
    if (building) {
      s.cam.apply(c.r, { target: s.target, dist: s.dist });
      s.pick.sel = s.sel;
      s.pick.update(c.r, i, centreOf(b.st), rollDirs(dim));
      s.sel = s.pick.sel;
    }
    s.selT += ((building && s.sel >= 0 && !s.mo ? 1 : 0) - s.selT) * Math.min(1, dt * 8);

    if (building) {
      if (s.sel >= 0 && i.pressed('a')) {
        if (!s.mo) tryRoll(s, c, s.sel, false);
        else if (!s.mo.refused) s.queue = s.sel;
      } else if (!s.mo && s.beat >= 1 && i.pressed('b')) {
        const u = b.undo();
        if (u) {
          s.mo = new Motion(u.from, u.anim, u.to, false, 1.0); s.moPrints = false; s.queue = -1;
          if (u.lifted) s.lifted.push({ p: u.lifted, t0: s.clock });
          s.undos++; s.netOk = null;
        }
      } else if (!s.mo && s.beat >= 1 && i.pressed('y')) {
        const old = b.wipe(s.clock);
        for (const p of old) s.lifted.push({ p, t0: s.clock });
        s.wipes++; s.netOk = null; s.sinceNew = 0; s.nudged = false; s.nudgeDir = -1; s.queue = -1;
        c.audio.print(0);
        checkBox(s, c);
      }
    }
    if (s.mo) {
      s.mo.t += dt;
      if (s.mo.done) {
        const m = s.mo; s.mo = null;
        if (!m.refused) {
          s.rolls++;
          c.audio.tick(); c.haptics.tick();
          if (s.moPrints) c.audio.print(b.prints.length - 1);     // a soft dab per print, rising with the count
          if (b.full) judgeNet(s);
          checkBox(s, c);
        }
        if (s.queue >= 0 && building) { const q = s.queue; s.queue = -1; tryRoll(s, c, q, true); }
        s.queue = -1;
      }
    }
    s.lifted = s.lifted.filter((l) => s.clock - l.t0 < 1.2);
    if (s.flash && s.clock - s.flash.t0 > 3.4) s.flash = null;

    // boxed in: after a pause, the way out pulses (the first roll back across the page), and the roll hints
    if (s.boxed) {
      s.boxedT += dt;
      if (s.boxedT > BOX_HELP && !s.mo && s.nudgeDir < 0) {
        s.nudgeDir = b.nudge();
        c.ui.hints(s.scene === 'die' ? H_DIE : H_TESS); s.pulseAt = s.clock + 0.45;
      }
    }
    if (s.pulseAt >= 0 && s.clock >= s.pulseAt) { s.pulseAt = -1; c.ui.pulseHints(); }

    // the 25 s nudge: the roll that would print something pulses
    if (building && s.wantFull && !b.full && !s.mo && !s.boxed) {
      s.sinceNew += dt;
      if (s.sinceNew > 25 && !s.nudged) {
        s.nudged = true; s.nudgeDir = b.nudge();
        if (s.nudgeDir < 0) c.ui.pulseHints();
      }
    }
    if (s.nudgeDir >= 0 && s.nudgeDir === s.sel && s.mo) s.nudgeDir = -1;   // taken

    // fold: RT ana, LT kata; one hinge at a time, about 7 s end to end at full trigger
    if (s.beat >= 4) {
      const v = i.rt * 0.15 - i.lt * 0.3;
      s.fold = Math.max(0, Math.min(1, s.fold + v * dt));
      if (s.fold > 0.997 && v > 0) s.fold = 1;
    }

    // the view follows the page as it fills; in the fold it holds the whole net
    const k = Math.min(1, dt * 1.5);
    if (s.frame && s.beat >= 4) {
      // the whole net while it folds; as it shuts, the view settles on the tesseract it has become
      const rc = centreOf(b.prints[0]!.state), f = ease((s.fold - 0.75) / 0.25);
      for (let j = 0; j < 3; j++) {
        const shut = rc[j]! + (j === 1 ? -0.25 : 0);
        s.target[j] = s.target[j]! + (s.frame.target[j]! + (shut - s.frame.target[j]!) * f - s.target[j]!) * k;
      }
      s.dist += (s.frame.dist + (12 - s.frame.dist) * f - s.dist) * k;
    } else {
      const pts = b.prints.map((p) => centreOf(p.state));
      pts.push(centreOf(b.st));
      const lo = [0, 1, 2].map((j) => Math.min(...pts.map((p) => p[j]!)));
      const hi = [0, 1, 2].map((j) => Math.max(...pts.map((p) => p[j]!)));
      const mid: V3 = [(lo[0]! + hi[0]!) / 2, dim === 3 ? 0 : (lo[1]! + hi[1]!) / 2, (lo[2]! + hi[2]!) / 2];
      const ext = Math.max(hi[0]! - lo[0]!, hi[1]! - lo[1]!, hi[2]! - lo[2]!);
      const tgt: V3 = dim === 3 ? [mid[0], -0.35, mid[2] + 0.4] : [mid[0], mid[1] - 0.35, mid[2]];
      for (let j = 0; j < 3; j++) s.target[j] = s.target[j]! + (tgt[j]! - s.target[j]!) * k;
      s.dist += ((dim === 3 ? 15 : 13) + ext * (dim === 3 ? 1.2 : 2.3) - s.dist) * k;
    }
    const floorLo = Math.min(...b.prints.map((p) => centreOf(p.state)[1]), centreOf(b.st)[1]);
    s.groundY += ((dim === 3 ? -0.012 : floorLo - 0.5 * L / (L - 1) - 0.02) - s.groundY) * k;

    // sound: the filter opens while the body swings ana, and as the net folds
    const goal = s.mo && !s.mo.refused ? Math.sin(Math.PI * s.mo.a) * (dim === 4 ? 0.75 : 0.35) : s.beat >= 4 ? s.fold * 0.6 : 0;
    s.anaV += (goal - s.anaV) * Math.min(1, dt * 6);
    c.audio.ana(s.anaV);
  },

  draw(s, c) {
    const { r, ui } = c;
    if (s.beat === 4) ui.margin(s.cross ? DALI_YOURS : DALI);
    s.cam.apply(r, { target: s.target, dist: s.dist });
    const eye = eyeOf({ ...s.cam, target: s.target, dist: s.dist }), light = lightOf(eye, s.target);
    r.ground(s.groundY, s.scene === 'die' ? 6 : 5);
    if (s.scene === 'die') drawDie(s, c.r, eye);
    else drawTess(s, c.r, ui.label.bind(ui), eye, light);

    // the refused roll's old print, and its caption beside it
    if (s.flash) {
      const p = s.book.prints[s.flash.idx];
      const at = p ? centreOf(p.state) : null;
      // under the old print, clear of its pips (die) or above the box (tesseract)
      const by: V3 | null = at && (s.scene === 'die' ? [at[0], 0, at[2] + 0.5] : [at[0], at[1] + 0.5, at[2]]);
      const xy = by && r.toScreen(by);
      ui.label('refuse', WHY[s.flash.why] ?? WHY['face']!, xy && [xy[0], xy[1] + (s.scene === 'die' ? 34 : -34)], 'ink');
    } else ui.label('refuse', '', null);
    // boxed in
    if (s.boxed && !s.mo) {
      const cc = centreOf(s.book.st);
      const xy = r.toScreen(s.scene === 'die' ? [cc[0], 0, cc[2] + 0.5] : [cc[0], cc[1] - 0.5, cc[2]]);
      const text = s.boxedT > BOX_HELP ? '(roll back across the page, or undo)' : '(no roll from here prints a new face)';
      ui.label('boxed', text, xy && [xy[0], xy[1] + 40], 'ink');
    } else ui.label('boxed', '', null);
  },

  debug: (s) => ({
    scene: s.scene, prints: s.book.prints.length, cells: s.book.prints.map((p) => p.cell), sel: s.sel, moving: !!s.mo, rollT: s.mo ? +s.mo.t.toFixed(2) : -1, rollDur: s.mo?.dur ?? 0,
    queue: s.queue, rolls: s.rolls, refusals: s.refusals, undos: s.undos, wipes: s.wipes, fold: +s.fold.toFixed(3),
    netOk: s.netOk, netWhy: s.netWhy, cross: s.cross, full: s.book.full, pos: s.book.st.pos.join(','),
    verdicts: [...Array(rollDirections(s.book.dim)).keys()].map((d) => s.book.judge(d).kind), nudgeDir: s.nudgeDir, toPrint: s.book.nudge(),
    boxed: s.boxed, boxedSeen: s.boxedSeen, way: s.way, flash: s.flash ? s.flash.why : '',
  }),
};

// ---------------------------------------------------------------------------------------------- scene A: the die
function disc(out: number[], c: V3, u: V3, v: V3, rad: number): void {
  const N = 14;
  for (let k = 0; k < N; k++) {
    const a0 = (k / N) * Math.PI * 2, a1 = ((k + 1) / N) * Math.PI * 2;
    const p0: V3 = [c[0] + rad * (Math.cos(a0) * u[0] + Math.sin(a0) * v[0]), c[1] + rad * (Math.cos(a0) * u[1] + Math.sin(a0) * v[1]), c[2] + rad * (Math.cos(a0) * u[2] + Math.sin(a0) * v[2])];
    const p1: V3 = [c[0] + rad * (Math.cos(a1) * u[0] + Math.sin(a1) * v[0]), c[1] + rad * (Math.cos(a1) * u[1] + Math.sin(a1) * v[1]), c[2] + rad * (Math.cos(a1) * u[2] + Math.sin(a1) * v[2])];
    out.push(...c, ...p0, ...p1);
  }
}

/** Pip discs of face f of a die in pose, pushed `lift` outward along the face normal. */
function pips(out: number[], pose: { center: V4; orient: Float64Array }, f: number, lift: number): void {
  const a = f >> 1, sg = f & 1 ? 1 : -1;
  const [u, v] = [0, 1, 2].filter((x) => x !== a) as [number, number];
  const W = (p: V4): V3 => { const q = place(pose, p); return [q[0], q[1], q[2]]; };
  const axis = (k: number): V3 => { const e: V4 = [0, 0, 0, 0]; e[k] = 1; const o = W(e), z = W([0, 0, 0, 0]); return [o[0] - z[0], o[1] - z[1], o[2] - z[2]]; };
  const U = axis(u), V = axis(v);
  for (const [ou, ov] of PIP_AT[PIPS[f]!]!) {
    const p: V4 = [0, 0, 0, 0]; p[a] = sg * (0.5 + lift); p[u] = ou! * 0.26; p[v] = ov! * 0.26;
    disc(out, W(p), U, V, 0.066);
  }
}

function flashOf(s: S, idx: number): number {
  if (!s.flash || s.flash.idx !== idx) return 0;
  const t = s.clock - s.flash.t0;
  const env = t < 0.2 ? t / 0.2 : Math.max(0, 1 - (t - 2.2) / 1.1);
  return Math.min(1, env) * (0.8 + 0.2 * Math.cos(t * 7));
}

function nudgeAlpha(s: S): number { return 0.45 + 0.4 * Math.sin(s.clock * 4); }

function drawDie(s: S, r: Renderer, eye: V3): void {
  const b = s.book, A = s.appear;
  // prints on the page: a faint square, an ink border, the pips (each face is its own mark)
  const drawPrint = (p: Print, alpha: number, flash: number) => {
    const pose = poseOf(p.state);
    const sq = cellBox(3, p.cell).verts.map((v) => { const q = place(pose, v); return [q[0], 0.002, q[2]] as V3; });
    const loop = [0, 1, 3, 2].map((k) => sq[k]!);
    r.mesh([...loop[0]!, ...loop[1]!, ...loop[2]!, ...loop[0]!, ...loop[2]!, ...loop[3]!], null,
      { color: flash > 0.02 ? withAlpha(palette.gold, 0.28 * flash * alpha) : withAlpha(palette.wash, 0.16 * alpha), wash: true });
    const segs: number[] = [];
    for (let k = 0; k < 4; k++) segs.push(...loop[k]!, ...loop[(k + 1) % 4]!);
    r.lines(segs, { color: withAlpha(mix(palette.ink, palette.gold, flash), alpha), width: 1.3 + 2 * flash });
    const d: number[] = [];
    pips(d, pose, p.cell, 0);
    for (let k = 1; k < d.length; k += 3) d[k] = 0.004;
    r.mesh(d, null, { color: withAlpha(palette.ink, 0.78 * alpha), wash: true });
  };
  b.prints.forEach((p, idx) => {
    const ink = ease((s.clock - p.born) / 0.45) * A;
    if (ink <= 0) return;
    drawPrint(p, ink, flashOf(s, idx));
  });
  for (const l of s.lifted) drawPrint(l.p, (1 - ease((s.clock - l.t0) / 0.9)) * A, 0);

  // the die itself: hatched, its pips inked
  const pose = s.mo ? s.mo.pose() : poseOf(b.st);
  const tri: number[] = [], nrm: number[] = [], dots: number[] = [];
  const Lt = lightOf(eye, s.target);
  for (let f = 0; f < 6; f++) {
    const q = cellBox(3, f).verts.map((v) => { const w = place(pose, v); return [w[0], w[1], w[2]] as V3; });
    const [p0, p1, p2, p3] = [q[0]!, q[1]!, q[3]!, q[2]!];
    const n4: V4 = [0, 0, 0, 0]; n4[f >> 1] = f & 1 ? 1 : -1;
    const z = place(pose, [0, 0, 0, 0]), e = place(pose, n4);
    const n: V3 = [e[0] - z[0], e[1] - z[1], e[2] - z[2]];
    const nl: V3 = [n[0] + 0.7 * Lt[0], n[1] + 0.7 * Lt[1], n[2] + 0.7 * Lt[2]];
    for (const p of facing([p0, p1, p2, p0, p2, p3], eye)) { tri.push(...p); nrm.push(...nl); }
    pips(dots, pose, f, 0.004);
  }
  r.mesh(tri, nrm, { color: mix(palette.paper, palette.inkSoft, A), hatch: true });
  r.mesh(dots, null, { color: withAlpha(palette.ink, 0.88 * A), wash: true });
  drawBody(r, 3, pose, [0, 0, 0], L, { strong: 1.8, alpha: A });

  // the chosen edge of the resting face, in gold; where the die would land, faintly
  const st = b.st;
  const outline = (dir: number, alpha: number, width: number) => {
    const e = faceOutline(3, poseOf(st), dir).map((p): V3 => [p[0], 0.006, p[2]]);
    r.line(e[0]!, e[1]!, { color: withAlpha(palette.gold, alpha), width, occlude: true });
    const c = centreOf(st), axis = dir >> 1 ? 2 : 0, sg = dir & 1 ? -1 : 1;
    const d: V3 = [c[0], 0.006, c[2]]; d[axis] += sg;
    const sq: V3[] = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map(([x, z]) => [d[0] + x!, 0.006, d[2] + z!]);
    const segs: number[] = [];
    for (let k = 0; k < 4; k++) segs.push(...sq[k]!, ...sq[(k + 1) % 4]!);
    r.lines(segs, { color: withAlpha(palette.gold, alpha * 0.45), width: 1.1, dash: 5 });
    return sq;
  };
  if (!s.mo && s.sel >= 0 && s.selT > 0.02) outline(s.sel, s.selT, 3);
  if (!s.mo && s.nudgeDir >= 0 && s.nudgeDir !== s.sel && !b.full) {
    const q = outline(s.nudgeDir, nudgeAlpha(s), 2.4).map((p): V3 => [p[0], 0.008, p[2]]);
    r.mesh([...q[0]!, ...q[1]!, ...q[2]!, ...q[0]!, ...q[2]!, ...q[3]!], null, { color: withAlpha(palette.gold, 0.3 * nudgeAlpha(s)), wash: true });
  }
}

// ---------------------------------------------------------------------------------------------- scene B: the tesseract
/** A print in the room: an ink box, its faces turned away lightly hatched in its Hinton colour. */
function printBox(r: Renderer, pts: V3[], cell: number, eye: V3, light: V3, alpha: number, flash: number, hatch = 1): void {
  const box = cellBox(4, cell);
  if (hatch > 0.02) openBox(r, pts, box, eye, mix(palette.paper, flash > 0.02 ? palette.gold : hatchInk(HINTON[cell]!.rgba), Math.min(1, 0.5 * alpha * hatch + 0.5 * flash)), light);
  const segs: number[] = [];
  for (const [i, j] of box.edges) segs.push(...pts[i]!, ...pts[j]!);
  r.lines(segs, { color: withAlpha(mix(palette.ink, palette.gold, flash), alpha), width: 1.2 + 1.8 * flash, halo: 0.4 });
}

function drawTess(s: S, r: Renderer, label: Label, eye: V3, light: V3): void {
  const b = s.book, A = s.appear;
  const at = (p: Print): V3[] => cellBox(4, p.cell).verts.map((v) => { const q = place(poseOf(p.state), v); return [q[0], q[1], q[2]] as V3; });

  if (s.fold > 0.0005) {
    // the player's own net folding shut along its roll tree, one hinge at a time, leaves first, about the first print
    const pc3 = centreOf(b.prints[0]!.state);
    const { cells, moving } = stagedFold(b.prints, 0, s.fold);
    // where it is going: the tesseract's shadow, faint, until it is shut
    const ghost = 0.16 * (1 - ease((s.fold - 0.8) / 0.2));
    if (ghost > 0.01) drawBody(r, 4, poseOf(b.prints[0]!.state), pc3, L, { strong: 1.2, fine: 0.9, alpha: ghost });
    cells.forEach((v4, idx) => {
      const pts = v4.map((v) => proj(v, pc3, L));
      const cell = b.prints[idx]!.cell;
      if (idx === 0) {                       // the root stays in the room: the cube that is here
        openBox(r, pts, cellBox(4, cell), eye, hatchInk(HINTON[cell]!.rgba), light);
        printBox(r, pts, cell, eye, light, 1, 0, 0);
        return;
      }
      const lift = Math.min(1, Math.max(...v4.map((v) => v[3])) / 0.35);
      const box = cellBox(4, cell);
      if (lift < 1) printBox(r, pts, cell, eye, light, 1 - lift * 0.6, 0, 1 - lift);
      if (lift > 0.01) {
        // lifting ana: vermilion wire; landed in the shadow: fine ink
        const col: RGBA = moving[idx] ? palette.ana : palette.ink;
        const segs: number[] = [];
        for (const [i, j] of box.edges) segs.push(...pts[i]!, ...pts[j]!);
        r.lines(segs, { color: withAlpha(col, Math.min(1, lift * 1.5) * (moving[idx] ? 1 : 0.85)), width: moving[idx] ? 1.6 : 1.15, halo: 0.5 });
      }
    });
    const top = r.toScreen([pc3[0], pc3[1] + 0.5 * L / (L - 1) + 0.75, pc3[2]]);
    label('fold', s.fold >= 0.999 ? 'shut' : '', s.fold >= 0.999 ? top : null, 'ink');
    label('next', '', null);
    return;
  }
  label('fold', '', null);

  // prints in the room (the one under the resting body is the body's own cell)
  const pose = s.mo ? s.mo.pose() : poseOf(b.st);
  b.prints.forEach((p, idx) => {
    const ink = ease((s.clock - p.born) / 0.5) * A;
    if (ink <= 0) return;
    const under = !s.mo && s.bodyA > 0.5 && p.state.pos.join(',') === b.st.pos.join(',');
    const fl = flashOf(s, idx);
    if (under && fl < 0.02) return;
    printBox(r, at(p), p.cell, eye, light, ink, fl);
  });
  for (const l of s.lifted) printBox(r, at(l.p), l.p.cell, eye, light, (1 - ease((s.clock - l.t0) / 0.9)) * A, 0);

  // the tesseract: the cell that is here an ink open box in its colour, the other seven its shadow (plate II's rule)
  const BA = A * s.bodyA;
  if (BA > 0.01) {
    const pc: V3 = [pose.center[0], pose.center[1], pose.center[2]];
    const leaving = s.mo && !s.mo.refused ? s.mo.from.down : -1;
    for (let k = 0; k < 8; k++) {
      const { pts, w } = cellPoints(4, k, pose, pc, L);
      const h = Math.min(1, Math.max(0, 1 - 2 * w));
      if (h < 0.03) continue;
      const base = hatchInk(HINTON[k]!.rgba);
      const col = k === leaving ? mix(base, palette.ana, Math.min(1, (1 - h) * 1.6)) : base;
      openBox(r, pts, cellBox(4, k), eye, mix(palette.paper, col, ease(h) * BA), light);
    }
    drawBody(r, 4, pose, pc, L, { strong: 2.3, fine: 1.1, alpha: BA });
  }

  // the chosen face in gold; where the next cube would print, a dashed box with its name
  const face = (dir: number, alpha: number, width: number, named: boolean) => {
    drawOutline(r, faceOutline(4, poseOf(b.st), dir), { color: withAlpha(palette.gold, alpha), width });
    const v = b.judge(dir);
    const c = centreOf(v.next);
    const box = cellBox(4, 6).verts.map((u): V3 => [c[0] + u[0], c[1] + u[1], c[2] + u[2]]);
    const e: number[] = [];
    for (const [i, j] of cellBox(4, 6).edges) e.push(...box[i]!, ...box[j]!);
    r.lines(e, { color: withAlpha(palette.gold, alpha * 0.45), width: 1, dash: 5 });
    if (named) label('next', v.kind === 'print' ? HINTON[v.next.down]!.name.toUpperCase() : '', v.kind === 'print' ? r.toScreen([c[0], c[1] + 0.8, c[2]]) : null, 'gold');
  };
  if (!s.mo && s.sel >= 0 && s.selT > 0.02 && s.beat <= 3) face(s.sel, s.selT, 3, true);
  else label('next', '', null);
  if (!s.mo && s.nudgeDir >= 0 && s.nudgeDir !== s.sel && !b.full && s.beat <= 3) face(s.nudgeDir, nudgeAlpha(s), 2.4, false);
}

export default plate;
