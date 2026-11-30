// Plate IV, "The Unfolding". Scene A: an inked die rolls on the page and each face prints where it first lands;
// six squares and the cube lies open. Scene B: the tesseract rests in the room on one cell and rolls over the
// chosen face; each cell prints as a box in Hinton's colour where it first lands. A roll that would print a face
// twice (or two in one place) is gently refused. B undoes, Y wipes. With all eight printed, RT folds the
// player's own net shut along its roll tree, ana, into the tesseract's shadow; LT unfolds.
import type { V3, V4 } from '../engine/math4';
import { rollCenter, rollDirections, startRoll, type RollState } from '../engine/net';
import { OrbitCam } from '../engine/helpers';
import { mix, palette, withAlpha, type RGBA, type Renderer } from '../engine/render';
import type { Plate } from '../engine/plate';
import {
  autoBook, Book, FacePicker, cellBox, cellPoints, checkNet, drawCell, drawEdges, ease, eyeOf, faceOutline, foldNet, HINTON,
  facing, isCross, lightOf, Motion, place, poseOf, proj, rollDirs, type Print,
} from './lib-roll';

type Scene = 'die' | 'tess';
interface S {
  cam: OrbitCam;
  scene: Scene;
  appear: number;           // eased 0..1 after a scene change
  book: Book;
  mo: Motion | null;
  moPrints: boolean;         // the roll in progress will print
  sel: number; selT: number; pick: FacePicker;
  beat: number;
  clock: number;            // plate time (s), for print fades and flashes
  rolls: number;            // completed rolls (prints or returns) in this beat
  refusals: number; undos: number; wipes: number;
  flash: { idx: number; t0: number; why: string } | null;
  lifted: { p: Print; t0: number }[];
  sinceNew: number; nudgeDir: number; nudged: boolean;
  fold: number;             // 0 flat .. 1 shut
  netOk: boolean | null; netWhy: string; cross: boolean;
  target: V3; dist: number; groundY: number;
  anaV: number;
  wantFull: boolean;        // the beat asks for a full net: count idle time toward the nudge
}

const D = 1.6;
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

function setScene(s: S, scene: Scene, book?: Book): void {
  s.scene = scene; s.appear = 0;
  s.book = book ?? new Book(startRoll(scene === 'die' ? 3 : 4), s.clock);
  s.mo = null; s.sel = -1; s.flash = null; s.lifted = []; s.fold = 0; s.sinceNew = 0; s.nudged = false; s.nudgeDir = -1;
  s.netOk = null; s.cross = false;
  if (scene === 'die') { s.cam.pitch = 0.82; s.dist = 15; } else { s.cam.pitch = 0.36; s.dist = 12.5; }
}

function judgeNet(s: S): void {
  const r = checkNet(s.book.prints);
  s.netOk = r.ok && s.book.full; s.netWhy = r.why;
  s.cross = s.book.dim === 4 && isCross(s.book.prints);
  if (!r.ok) console.warn('ana-kata: illegal net', r.why);
}

// world-space footprint centre of a rolling state (die: on the page y = 0; tesseract: the cell in the room)
const centreOf = (st: RollState): V3 => {
  const c = rollCenter(st);
  return st.dim === 3 ? [c[0], 0, c[2]] : [c[0], c[1], c[2]];
};

const plate: Plate<S> = {
  id: 'p4-unfolding', numeral: 'IV', title: 'The Unfolding',

  init: () => {
    const s = {
      cam: new OrbitCam({ yaw: -0.55, pitch: 0.82, dist: 11, fov: 22, target: [0, 0, 0] }),
      scene: 'die', appear: 1, book: new Book(startRoll(3)), mo: null, moPrints: false, sel: -1, pick: new FacePicker(), selT: 0, beat: 0, clock: 0,
      rolls: 0, refusals: 0, undos: 0, wipes: 0, flash: null, lifted: [], sinceNew: 0, nudgeDir: -1, nudged: false,
      fold: 0, netOk: null, netWhy: '', cross: false, target: [0.5, 0, 0.5], dist: 11, groundY: -0.5, anaV: 0, wantFull: false,
    } as S;
    return s;
  },

  beats: [
    {
      id: 'die',
      say: 'Ink a die and roll it across the page. Each face prints where it first lands.',
      hints: [{ key: 'rs', label: 'choose an edge' }, { key: 'a', label: 'roll' }, { key: 'ls', label: 'look' }],
      enter: (s) => { s.beat = 0; if (s.scene !== 'die') setScene(s, 'die'); s.rolls = 0; s.wantFull = true; },
      done: (s) => s.rolls >= 1 && !s.mo,
    },
    {
      id: 'die-net',
      say: 'Six squares, and the cube lies open. There are eleven ways to do it.',
      hints: [{ key: 'rs', label: 'choose an edge' }, { key: 'a', label: 'roll' }, { key: 'b', label: 'undo' }, { key: 'y', label: 'wipe' }],
      enter: (s) => { s.beat = 1; if (s.scene !== 'die') setScene(s, 'die'); s.wantFull = true; },
      done: (s) => s.book.full && !s.mo && s.netOk === true,
      minTime: 3,
    },
    {
      id: 'tess',
      say: 'Now the tesseract. It rests on one cube. Roll it over a face and the next cube prints.',
      hints: [{ key: 'rs', label: 'choose a face' }, { key: 'a', label: 'roll' }, { key: 'b', label: 'undo' }, { key: 'y', label: 'wipe' }],
      enter: (s) => { s.beat = 2; setScene(s, 'tess'); s.rolls = 0; s.wantFull = true; },
      done: (s) => s.rolls >= 1 && !s.mo,
    },
    {
      id: 'tess-net',
      say: 'Eight cubes, and it lies open in the room. There are two hundred and sixty-one ways.',
      hints: [{ key: 'rs', label: 'choose a face' }, { key: 'a', label: 'roll' }, { key: 'b', label: 'undo' }, { key: 'y', label: 'wipe' }],
      enter: (s) => { s.beat = 3; if (s.scene !== 'tess') setScene(s, 'tess'); s.wantFull = true; },
      done: (s) => s.book.full && !s.mo && s.netOk === true,
      minTime: 3,
    },
    {
      id: 'fold',
      say: 'Fold it.',
      margin: { text: DALI },
      hints: [{ key: 'rt', label: 'fold (ana)' }, { key: 'lt', label: 'unfold' }, { key: 'ls', label: 'look' }],
      enter: (s) => {
        s.beat = 4; s.wantFull = false;
        if (s.scene !== 'tess' || !s.book.full) { setScene(s, 'tess', autoBook(4, 7)); s.appear = 1; }
        s.mo = null; s.sel = -1; s.fold = 0;
        judgeNet(s);
      },
      done: (s) => s.fold >= 0.999,
      minTime: 3,
    },
    {
      id: 'close',
      say: 'Folded, every face of your net meets another. In this room they cannot reach. Ana, they can.',
      hints: [{ key: 'lt', label: 'unfold' }, { key: 'rt', label: 'fold' }, { key: 'ls', label: 'look' }],
      enter: (s) => {
        s.beat = 5; s.wantFull = false;
        if (s.scene !== 'tess' || !s.book.full) { setScene(s, 'tess', autoBook(4, 7)); s.appear = 1; judgeNet(s); }
        s.fold = 1;
      },
      done: () => false,
      free: true,
    },
  ],

  update(s, c) {
    const { input: i, dt } = c;
    s.clock += dt;
    s.cam.update(i, dt, c.still ? 0 : 0.02);
    s.appear += (1 - s.appear) * Math.min(1, dt * 1.6);
    const b = s.book, dim = b.dim;
    const building = s.beat <= 3;

    // choose an edge (die) or a face (tesseract), camera-relative and sticky
    if (building && !s.mo) {
      s.cam.apply(c.r, { target: s.target, dist: s.dist });
      s.pick.sel = s.sel;
      s.pick.update(c.r, i, centreOf(b.st), rollDirs(dim));
      s.sel = s.pick.sel;
    }
    s.selT += ((building && s.sel >= 0 && !s.mo ? 1 : 0) - s.selT) * Math.min(1, dt * 8);

    if (building && !s.mo) {
      if (s.sel >= 0 && i.pressed('a')) {
        const v = b.judge(s.sel);
        if (v.kind === 'refuse') {
          s.mo = new Motion(b.st, v.anim, b.st, true);
          s.flash = { idx: v.flash, t0: s.clock, why: v.why };
          s.refusals++;
        } else {
          s.mo = new Motion(b.st, v.anim, v.next);
          b.commit(v, s.clock + s.mo.dur);
          s.moPrints = v.kind === 'print';
          if (v.kind === 'print') { s.sinceNew = 0; s.nudged = false; s.nudgeDir = -1; }
        }
      } else if (s.beat >= 1 && i.pressed('b')) {
        const u = b.undo();
        if (u) {
          s.mo = new Motion(u.from, u.anim, u.to); s.moPrints = false;
          if (u.lifted) s.lifted.push({ p: u.lifted, t0: s.clock });
          s.undos++; s.netOk = null;
        }
      } else if (s.beat >= 1 && i.pressed('y')) {
        const old = b.wipe(s.clock);
        for (const p of old) s.lifted.push({ p, t0: s.clock });
        s.wipes++; s.netOk = null; s.sinceNew = 0; s.nudged = false; s.nudgeDir = -1;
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
        }
      }
    }
    s.lifted = s.lifted.filter((l) => s.clock - l.t0 < 1.2);
    if (s.flash && s.clock - s.flash.t0 > 2.6) s.flash = null;

    // the 25 s nudge: the roll that would print something pulses
    if (building && s.wantFull && !b.full && !s.mo) {
      s.sinceNew += dt;
      if (s.sinceNew > 25 && !s.nudged) {
        s.nudged = true; s.nudgeDir = b.nudge();
        if (s.nudgeDir < 0) c.ui.pulseHints();
      }
    }

    // fold: RT ana, LT kata (eased, ~3 s end to end)
    if (s.beat >= 4) {
      const v = (i.rt - i.lt) * 0.36;
      s.fold = Math.max(0, Math.min(1, s.fold + v * dt));
      if (s.fold > 0.997 && v > 0) s.fold = 1;
    }

    // the view follows the page as it fills
    const pts = b.prints.map((p) => centreOf(p.state));
    pts.push(centreOf(b.st));
    const lo = [0, 1, 2].map((k) => Math.min(...pts.map((p) => p[k]!)));
    const hi = [0, 1, 2].map((k) => Math.max(...pts.map((p) => p[k]!)));
    const mid: V3 = [(lo[0]! + hi[0]!) / 2, dim === 3 ? 0 : (lo[1]! + hi[1]!) / 2, (lo[2]! + hi[2]!) / 2];
    const ext = Math.max(hi[0]! - lo[0]!, hi[1]! - lo[1]!, hi[2]! - lo[2]!);
    const k = Math.min(1, dt * 1.5);
    const tgt: V3 = dim === 3 ? [mid[0], -0.35, mid[2] + 0.4] : [mid[0], mid[1] - 0.35, mid[2]];
    if (dim === 4 && s.beat >= 4) {     // folding: the view settles on the cube the net closes about
      const rc = centreOf(b.prints[0]!.state), f = ease(s.fold);
      for (let j = 0; j < 3; j++) tgt[j] = tgt[j]! + (rc[j]! + (j === 1 ? -0.15 : 0) - tgt[j]!) * f;
    }
    for (let j = 0; j < 3; j++) s.target[j] = s.target[j]! + (tgt[j]! - s.target[j]!) * k;
    const fd = dim === 4 && s.beat >= 4 ? ease(s.fold) : 0;
    s.dist += (((dim === 3 ? 15 : 12.5) + ext * (dim === 3 ? 1.2 : 2.2)) * (1 - 0.3 * fd) - s.dist) * k;
    s.groundY += ((dim === 3 ? -0.012 : lo[1]! - 0.512) - s.groundY) * k;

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
    if (s.scene === 'die') drawDie(s, c.r, ui, eye);
    else drawTess(s, c.r, ui, eye, light);

    // the refused roll's old print, and its caption
    if (s.flash) {
      const p = s.book.prints[s.flash.idx];
      const at = p ? centreOf(p.state) : null;
      const lift: V3 | null = at && (s.scene === 'die' ? [at[0], 0, at[2]] : [at[0], at[1] + 0.5, at[2]]);
      const xy = lift && r.toScreen(lift);
      ui.label('refuse', WHY[s.flash.why] ?? WHY['face']!, xy && [xy[0], xy[1] - (s.scene === 'die' ? 58 : 34)], 'ink');
    } else ui.label('refuse', '', null);
  },

  debug: (s) => ({
    scene: s.scene, prints: s.book.prints.length, cells: s.book.prints.map((p) => p.cell), sel: s.sel, moving: !!s.mo,
    rolls: s.rolls, refusals: s.refusals, undos: s.undos, wipes: s.wipes, fold: +s.fold.toFixed(3),
    netOk: s.netOk, netWhy: s.netWhy, cross: s.cross, full: s.book.full, pos: s.book.st.pos.join(','),
    verdicts: [...Array(rollDirections(s.book.dim)).keys()].map((d) => s.book.judge(d).kind), nudgeDir: s.nudgeDir, toPrint: s.book.nudge(),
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

function drawDie(s: S, r: Renderer, ui: { label: (id: string, t: string, xy: [number, number] | null, tone?: 'ink' | 'soft' | 'ana' | 'kata' | 'gold') => void }, eye: V3): void {
  const b = s.book, A = s.appear;
  // prints on the page: a faint square, an ink border, the pips (each face is its own mark)
  const drawPrint = (p: Print, alpha: number, flash: number) => {
    const pose = poseOf(p.state);
    const sq = cellBox(3, p.cell).verts.map((v) => { const q = place(pose, v); return [q[0], 0.002, q[2]] as V3; });
    const loop = [0, 1, 3, 2].map((k) => sq[k]!);
    r.mesh([...loop[0]!, ...loop[1]!, ...loop[2]!, ...loop[0]!, ...loop[2]!, ...loop[3]!], null, { color: withAlpha(palette.wash, 0.16 * alpha), wash: true });
    const segs: number[] = [];
    for (let k = 0; k < 4; k++) segs.push(...loop[k]!, ...loop[(k + 1) % 4]!);
    r.lines(segs, { color: withAlpha(mix(palette.ink, palette.gold, flash), alpha * (0.85 + 0.15 * flash)), width: 1.3 + 1.8 * flash });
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
  for (let f = 0; f < 6; f++) {
    const q = cellBox(3, f).verts.map((v) => { const w = place(pose, v); return [w[0], w[1], w[2]] as V3; });
    const [p0, p1, p2, p3] = [q[0]!, q[1]!, q[3]!, q[2]!];
    const n4: V4 = [0, 0, 0, 0]; n4[f >> 1] = f & 1 ? 1 : -1;
    const z = place(pose, [0, 0, 0, 0]), e = place(pose, n4);
    const n: V3 = [e[0] - z[0], e[1] - z[1], e[2] - z[2]];
    const L = lightOf(eye, s.target);
    const nl: V3 = [n[0] + 0.7 * L[0], n[1] + 0.7 * L[1], n[2] + 0.7 * L[2]];
    for (const p of facing([p0, p1, p2, p0, p2, p3], eye)) { tri.push(...p); nrm.push(...nl); }
    pips(dots, pose, f, 0.004);
  }
  r.mesh(tri, nrm, { color: mix(palette.paper, palette.inkSoft, A), hatch: true });
  r.mesh(dots, null, { color: withAlpha(palette.ink, 0.88 * A), wash: true });
  drawEdges(r, 3, pose, [0, 0, 0], D, { width: 1.7, alpha: A });

  // the chosen edge of the resting face, in gold; where the die would land, faintly
  const st = b.st;
  const outline = (dir: number, alpha: number, width: number) => {
    const e = faceOutline(3, poseOf(st), dir, [0, 0, 0], D).map((p): V3 => [p[0], 0.006, p[2]]);
    r.line(e[0]!, e[1]!, { color: withAlpha(palette.gold, alpha), width, occlude: true });
    const c = centreOf(st), axis = dir >> 1 ? 2 : 0, sg = dir & 1 ? -1 : 1;
    const d: V3 = [c[0], 0.006, c[2]]; d[axis] += sg;
    const sq: V3[] = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map(([x, z]) => [d[0] + x!, 0.006, d[2] + z!]);
    const segs: number[] = [];
    for (let k = 0; k < 4; k++) segs.push(...sq[k]!, ...sq[(k + 1) % 4]!);
    r.lines(segs, { color: withAlpha(palette.gold, alpha * 0.45), width: 1.1, dash: 5 });
  };
  if (!s.mo && s.sel >= 0 && s.selT > 0.02) outline(s.sel, s.selT, 3);
  if (!s.mo && s.nudgeDir >= 0 && s.nudgeDir !== s.sel && !b.full) outline(s.nudgeDir, 0.35 + 0.35 * Math.sin(s.clock * 4), 2.4);
}

function flashOf(s: S, idx: number): number {
  if (!s.flash || s.flash.idx !== idx) return 0;
  const t = s.clock - s.flash.t0;
  const env = t < 0.2 ? t / 0.2 : Math.max(0, 1 - (t - 0.2) / 2.2);
  return env * (0.75 + 0.25 * Math.cos(t * 8));
}

// ---------------------------------------------------------------------------------------------- scene B: the tesseract
function drawTess(s: S, r: Renderer, ui: { label: (id: string, t: string, xy: [number, number] | null, tone?: 'ink' | 'soft' | 'ana' | 'kata' | 'gold') => void }, eye: V3, light: V3): void {
  const b = s.book, A = s.appear;

  // a print: a box in its Hinton colour, inked (wash on every face, ink edges)
  const printBox = (pts: V3[], cell: number, alpha: number, flash: number, wv: number[] | null) => {
    const box = cellBox(4, cell);
    const tri: number[] = [];
    for (const f of box.faces) { const [p0, p1, p2, p3] = f.map((k) => pts[k]!) as [V3, V3, V3, V3]; tri.push(...p0, ...p1, ...p2, ...p0, ...p2, ...p3); }
    r.mesh(tri, null, { color: withAlpha(HINTON[cell]!.rgba, 0.11 * alpha), wash: true });
    const segs: number[] = [], cols: number[] = [];
    for (const [i, j] of box.edges) {
      segs.push(...pts[i]!, ...pts[j]!);
      for (const k of [i, j]) {
        const w = wv ? wv[k]! : 0;
        const base: RGBA = w > 0.01 ? mix(palette.ink, palette.ana, Math.min(1, w * 0.62)) : mix(palette.ink, HINTON[cell]!.rgba, 0.35);
        cols.push(...withAlpha(mix(base, palette.gold, flash), alpha * (0.75 + 0.25 * flash)));
      }
    }
    r.lines(segs, { color: palette.ink, width: 1.15 + 1.6 * flash }, new Float32Array(cols));
  };

  if (s.fold > 0.0005) {
    // the player's own net, folding shut along its roll tree: each cube hinges about the face it was rolled
    // over, ana, and they close about the first print into the tesseract's shadow
    const root = b.prints[0]!;
    const pc3 = centreOf(root.state);
    const cells = foldNet(b.prints, 0, ease(s.fold));
    cells.forEach((v4, idx) => {
      const pts = v4.map((v) => proj(v, pc3, D));
      const w = v4.reduce((a, v) => a + v[3], 0) / 8;
      const cell = b.prints[idx]!.cell;
      if (idx === 0) drawCell(r, pts, cellBox(4, cell), eye, { colour: HINTON[cell]!.rgba, here: 1, light });
      else {
        const pres = 1 - 2 * w;
        if (pres > 0.35) printBox(pts, cell, A, 0, v4.map((v) => v[3]));
        else { drawCell(r, pts, cellBox(4, cell), eye, { colour: HINTON[cell]!.rgba, here: pres, light, tint: 1.4 }); printBox(pts, cell, 0.5, 0, v4.map((v) => v[3])); }
      }
    });
    // the tesseract's shadow it closes into, very faint until it is shut
    drawEdges(r, 4, poseOf(root.state), pc3, D, { width: 1.3, alpha: 0.12 + 0.6 * ease((s.fold - 0.85) / 0.15) });
    ui.label('fold', s.fold >= 0.999 ? 'shut' : '', s.fold >= 0.999 ? r.toScreen([pc3[0], pc3[1] + 0.85, pc3[2]]) : null, 'ana');
  } else {
    ui.label('fold', '', null);
    // prints in the room
    b.prints.forEach((p, idx) => {
      const ink = ease((s.clock - p.born) / 0.5) * A;
      if (ink <= 0) return;
      const pts = cellBox(4, p.cell).verts.map((v) => { const q = place(poseOf(p.state), v); return [q[0], q[1], q[2]] as V3; });
      printBox(pts, p.cell, ink, flashOf(s, idx), null);
    });
    for (const l of s.lifted) {
      const pts = cellBox(4, l.p.cell).verts.map((v) => { const q = place(poseOf(l.p.state), v); return [q[0], q[1], q[2]] as V3; });
      printBox(pts, l.p.cell, (1 - ease((s.clock - l.t0) / 0.9)) * A, 0, null);
    }
    // the tesseract: the cell that is here a hatched open box, the other seven its shadow
    const pose = s.mo ? s.mo.pose() : poseOf(b.st);
    const pc: V3 = [pose.center[0], pose.center[1], pose.center[2]];
    for (let k = 0; k < 8; k++) {
      const { pts, w } = cellPoints(4, k, pose, pc, D);
      drawCell(r, pts, cellBox(4, k), eye, { colour: HINTON[k]!.rgba, here: 1 - 2 * w, light, fade: A });
    }
    drawEdges(r, 4, pose, pc, D, { width: 1.5, alpha: A });

    // the chosen face in gold; where the next cube would print, a dashed box with its name
    const face = (dir: number, alpha: number, width: number, named: boolean) => {
      const q = faceOutline(4, poseOf(b.st), dir, pc, D);
      const segs: number[] = [];
      for (let k = 0; k < 4; k++) segs.push(...q[k]!, ...q[(k + 1) % 4]!);
      r.lines(segs, { color: withAlpha(palette.gold, alpha), width });
      const v = b.judge(dir);
      const c = centreOf(v.next);
      const box = cellBox(4, 6).verts.map((u): V3 => [c[0] + u[0], c[1] + u[1], c[2] + u[2]]);
      const e: number[] = [];
      for (const [i, j] of cellBox(4, 6).edges) e.push(...box[i]!, ...box[j]!);
      r.lines(e, { color: withAlpha(palette.gold, alpha * 0.4), width: 1, dash: 5 });
      if (named) ui.label('next', v.kind === 'print' ? HINTON[v.next.down]!.name : '', v.kind === 'print' ? r.toScreen([c[0], c[1] + 0.72, c[2]]) : null, 'gold');
    };
    if (!s.mo && s.sel >= 0 && s.selT > 0.02 && s.beat <= 3) face(s.sel, s.selT, 3, true);
    else ui.label('next', '', null);
    if (!s.mo && s.nudgeDir >= 0 && s.nudgeDir !== s.sel && !b.full && s.beat <= 3) face(s.nudgeDir, 0.35 + 0.35 * Math.sin(s.clock * 4), 2.4, false);
  }
}

export default plate;
