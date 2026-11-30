// Plate II, "The Shadow": a lamp above a wire cube throws a square-in-square on the page; the right stick turns the
// cube and the gold face trades inner for outer. Then the lamp hangs ana of the room, and a tesseract's shadow
// (a cube in a cube) falls here: ana solid vermilion, kata dashed blue, one gold cell to follow. In the last beat
// the slice (what is actually in the room) stands beside the shadow, hatched, linked to the gold cell.
import { apply, identity, mul, orthonormalize, rotPlane, rotToward, W, X, Y, Z, type M4, type V3, type V4 } from '../engine/math4';
import { cube, tesseract } from '../engine/polytopes';
import { sliceW } from '../engine/slice';
import { drawGizmo, drawOutline, drawPolytope } from '../engine/draw4';
import { OrbitCam } from '../engine/helpers';
import { palette, withAlpha } from '../engine/render';
import type { Plate } from '../engine/plate';

interface S {
  cam: OrbitCam;
  scene: number; sceneTo: number;     // 0 = lamp above a cube (A), 1 = lamp ana of the room (B), eased
  split: number; splitTo: number;     // 0..1: the slice stands beside the shadow
  rot: M4;                            // 3D turn of the cube (scene A) / 4D turn of the tesseract (scene B)
  c: number; cv: number;              // tesseract carried along w
  resetting: number;
  seenInner: boolean; reachedOuter: boolean;
  rested: boolean; moved: number;
  turned: number;
  hold: number;                       // seconds a new object stays still
  snap: boolean;                      // soft detent at quarter and half turns
  cmax: number; glide: boolean;       // limit on the carry along w; glide back to the centre until the player takes over
}

const TESS = tesseract();
const CUBE = cube();
const K3 = 0.95;                      // cube circumradius scale: half-edge 0.55
const LAMP = 3.3, H = 1.1, PAGE = 1.8;
const SCALE4 = 1.45;
const GOLD_FACE = CUBE.faces.reduce((b, f, i, a) => (cy(f) < cy(a[b]!) ? i : b), 0);   // the face under the cube at rest
function cy(f: number[]): number { return f.reduce((q, v) => q + CUBE.verts[v]![1], 0) / f.length; }
const GOLD_CELL = 6;                  // outward normal -w: the cell that is the inner (kata) cube at rest
const GOLD_VERTS = new Set(TESS.cellVerts[GOLD_CELL]!);
const GOLD_EDGES = TESS.edges.filter(([a, b]) => GOLD_VERTS.has(a) && GOLD_VERTS.has(b));
const ROOM_Y = -1.55;
const smooth = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };
const nearRest = (m: M4): boolean => { let d = 0; for (let i = 0; i < 16; i++) d += Math.abs(m[i]! - (i % 5 === 0 ? 1 : 0)); return d < 0.05; };
const quarter = (): M4 => mul(rotPlane(X, W, 2.6), rotPlane(Y, W, 0.5));

function hull(pts: [number, number][]): [number, number][] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o: [number, number], a: [number, number], b: [number, number]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: [number, number][] = [], up: [number, number][] = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2]!, lo[lo.length - 1]!, q) <= 1e-9) lo.pop(); lo.push(q); }
  for (const q of [...p].reverse()) { while (up.length >= 2 && cr(up[up.length - 2]!, up[up.length - 1]!, q) <= 1e-9) up.pop(); up.push(q); }
  lo.pop(); up.pop();
  return lo.concat(up);
}

// ---- scene A geometry: the cube's world vertices and their shadows on the page (central projection from the lamp)
function cubeWorld(rot: M4): V3[] {
  return CUBE.verts.map((v) => { const q = apply(rot, [v[0], v[1], v[2], 0]); return [q[0] * K3, q[1] * K3 + H, q[2] * K3] as V3; });
}
const shadowOf = (p: V3): V3 => { const k = LAMP / (LAMP - p[1]); return [p[0] * k, 0.004, p[2] * k]; };

// ---- scene B geometry: the tesseract turned, then carried c along w; its gold cell's mean w
function tessWorld(rot: M4, c: number): V4[] {
  return TESS.verts.map((v) => { const q = apply(rot, v); return [q[0], q[1], q[2], q[3] + c] as V4; });
}
const goldW = (v4: V4[]): number => { let t = 0; for (const i of GOLD_VERTS) t += v4[i]![3]; return t / GOLD_VERTS.size; };


const plate: Plate<S> = {
  id: 'p2-shadow', numeral: 'II', title: 'The Shadow',
  epigraph: { text: '…as a shadow is to a solid object, so is the solid object to the reality.', by: 'C. H. Hinton, The Fourth Dimension, 1904' },

  init: () => ({
    cam: new OrbitCam({ yaw: -0.55, pitch: 0.5, dist: 13, target: [0, 0.9, 0] }),
    scene: 0, sceneTo: 0, split: 0, splitTo: 0, rot: identity(), c: 0, cv: 0, resetting: 0,
    seenInner: false, reachedOuter: false, rested: false, moved: 0, turned: 0, hold: 0, snap: false, cmax: 0.75, glide: false,
  }),

  close: 'Between the two, you can begin to see.',

  beats: [
    {
      id: 'lamp',
      say: 'A lamp above a wire cube. On the page its shadow is a square inside a square.',
      hints: [{ key: 'ls', label: 'look', main: true }],
      enter: (s) => { s.cam.resetTravel(); s.sceneTo = 0; s.splitTo = 0; s.rot = identity(); },
      done: (s) => s.cam.travel >= 90,
    },
    {
      id: 'turn-cube',
      say: 'The small square is not smaller. It is farther from the lamp. Turn the cube and watch the gold face.',
      hints: [{ key: 'rs', label: 'turn', main: true }, { key: 'ls', label: 'look' }],
      enter: (s) => { s.snap = true; s.hold = 0; s.sceneTo = 0; s.splitTo = 0; s.seenInner = false; s.reachedOuter = false; if (!nearRest(s.rot)) s.rot = identity(); },
      done: (s) => s.seenInner && s.reachedOuter,
    },
    {
      id: 'ana-lamp',
      say: 'Now the lamp hangs ana of the room, and the shadow of a tesseract falls here: a cube inside a cube.',
      margin: { text: 'Hinton named it in 1888, spelling it *tessaract*.' },
      hints: [{ key: 'ls', label: 'look', main: true }],
      enter: (s) => { s.cam.resetTravel(); s.sceneTo = 1; s.splitTo = 0; s.rot = identity(); s.c = 0; s.cv = 0; s.hold = 1.2; s.snap = false; s.glide = false; },
      done: (s) => s.cam.travel >= 90,
    },
    {
      id: 'turn-tess',
      say: 'The inner cube is not smaller. It is farther kata. Turn it and follow the gold cube: inside comes out, outside goes in. Nothing bends.',
      hints: [{ key: 'rs', label: 'turn through w', main: true }, { key: 'ls', label: 'look' }],
      enter: (s) => { s.snap = true; s.hold = 1; s.sceneTo = 1; s.splitTo = 0; s.seenInner = false; s.reachedOuter = false; if (!nearRest(s.rot)) s.rot = identity(); s.c = 0; },
      done: (s) => s.seenInner && s.reachedOuter,
    },
    {
      id: 'rest',
      say: 'Y brings it to rest. The triggers carry it toward the lamp and away.',
      hints: [{ key: 'y', label: 'rest', main: true }, { key: 'lt/rt', label: 'away / toward the lamp', main: true }, { key: 'rs', label: 'turn' }, { key: 'ls', label: 'look' }],
      enter: (s) => { s.snap = false; s.glide = false; s.cmax = 0.75; s.hold = 0.6; s.sceneTo = 1; s.splitTo = 0; s.rested = false; s.moved = 0; s.c = 0; if (nearRest(s.rot)) s.rot = quarter(); },
      done: (s) => s.rested && s.resetting <= 0 && s.moved >= 0.5,
    },
    {
      id: 'slice',
      say: 'Beside it, its slice: the part that is actually in the room. The shadow keeps every edge and lies about size. The slice is honest and forgets almost everything.',
      hints: [{ key: 'rs', label: 'turn', main: true }, { key: 'lt/rt', label: 'carry along w' }, { key: 'y', label: 'rest' }, { key: 'ls', label: 'look' }],
      enter: (s) => { s.snap = false; s.cmax = 0.5; s.glide = true; s.hold = 0; s.sceneTo = 1; s.splitTo = 1; s.turned = 0; },
      done: (s) => s.turned >= Math.PI / 2 && s.split > 0.9,
    },
  ],

  update(s, c) {
    const { input: i, dt } = c;
    s.cam.update(i, dt, c.still ? 0 : 0.03);
    s.scene += (s.sceneTo - s.scene) * Math.min(1, dt * 1.6);
    if (Math.abs(s.sceneTo - s.scene) < 0.002) s.scene = s.sceneTo;
    s.split += (s.splitTo - s.split) * Math.min(1, dt * 1.8);
    if (Math.abs(s.splitTo - s.split) < 0.002) s.split = s.splitTo;

    const inB = s.sceneTo === 1;
    // The right stick turns: in scene A the cube end over end (about z and x); in scene B through w (x↔w, y↔w).
    s.hold = Math.max(0, s.hold - dt);
    const rx = s.hold > 0 ? 0 : i.rx, ry = s.hold > 0 ? 0 : i.ry;
    const ax = rx * dt * 1.1, ay = ry * dt * 1.1;
    if (ax || ay) {
      const t = inB
        ? mul(rotPlane(Y, W, ay), rotPlane(X, W, ax))
        : mul(rotPlane(Y, Z, ay), rotPlane(X, Y, -ax));
      s.rot = orthonormalize(mul(t, s.rot));
      s.turned += Math.abs(ax) + Math.abs(ay);
      s.resetting = 0;
    }
    // Triggers carry the tesseract along w (RT toward the lamp, ana), eased.
    if (inB) {
      const dir = s.hold > 0 ? 0 : i.rt - i.lt;
      if (Math.abs(dir) > 0.05) s.glide = false;
      s.cv += (dir * 0.8 - s.cv) * Math.min(1, dt * 4);
      if (s.glide) { s.c += (0 - s.c) * Math.min(1, dt * 2.2); s.cv = 0; }
      s.c = Math.max(-s.cmax, Math.min(s.cmax, s.c + s.cv * dt));
    }
    // A soft detent: when the stick rests near a quarter or half turn, settle onto it so the moment can be read.
    if (s.snap && s.hold === 0 && Math.hypot(i.rx, i.ry) < 0.05 && s.resetting <= 0) {
      const R = Float64Array.from(s.rot, (x) => Math.round(x));
      let err = 0, ok = true;
      for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) {
        err = Math.max(err, Math.abs(s.rot[a * 4 + b]! - R[a * 4 + b]!));
        let d = 0; for (let q = 0; q < 4; q++) d += R[a * 4 + q]! * R[b * 4 + q]!;
        if (Math.abs(d - (a === b ? 1 : 0)) > 1e-6) ok = false;
      }
      if (ok && err < 0.4 && err > 0.002) { s.rot = rotToward(s.rot, R, Math.min(1, dt * 2.5)); }
    }
    if (i.pressed('y') && s.hold === 0) { s.resetting = 1; if (inB) s.rested = true; }
    if (s.resetting > 0) {
      s.rot = rotToward(s.rot, identity(), Math.min(1, dt * 4));
      s.c += (0 - s.c) * Math.min(1, dt * 4);
      s.resetting -= dt * 1.2;
    }
    if (i.pressed('y')) s.moved = 0;
    if (s.rested && s.resetting <= 0) s.moved = Math.max(s.moved, Math.abs(s.c));

    // Where is the gold thing? Inner = nearer the page / farther from the lamp.
    if (!inB) {
      const g = CUBE.faces[GOLD_FACE]!;
      const w = cubeWorld(s.rot);
      const y = g.reduce((q, v) => q + w[v]![1], 0) / g.length - H;
      if (y < -0.4) s.seenInner = true;
      if (s.seenInner && y > 0.4) s.reachedOuter = true;
    } else {
      const gw = goldW(tessWorld(s.rot, s.c));
      if (gw < -0.4) s.seenInner = true;
      if (s.seenInner && gw > 0.4) s.reachedOuter = true;
    }
    for (let k = 0; k < 4; k++) c.audio.axis(k, (1 - Math.abs(s.rot[k * 4 + k]!)) * 6);
    c.audio.ana(inB ? s.c : 0);
  },

  draw(s, c) {
    const { r, ui } = c;
    const t = smooth(s.scene), a = 1 - t, sp = smooth(s.split);
    s.cam.apply(r, { target: [0, 0.45 * a - 0.45 * t - 0.55 * sp, 0], dist: 13 - 1.5 * t + 1.2 * sp });
    r.ground(ROOM_Y * t - 0.01, 3.4);

    // ================= scene A: lamp, cube, shadow on the page
    if (a > 0.01) {
      const P = PAGE;
      const co: V3[] = [[-P, 0, -P], [P, 0, -P], [P, 0, P], [-P, 0, P]];
      for (let q = 0; q < 4; q++) r.line(co[q]!, co[(q + 1) % 4]!, { color: withAlpha(palette.ink, 0.9 * a), width: 1.5 });
      const w = cubeWorld(s.rot), sh = w.map(shadowOf);
      const lamp: V3 = [0, LAMP, 0];
      // rays from the lamp through each corner to its shadow
      const rays: number[] = [];
      w.forEach((p, k) => rays.push(...lamp, ...sh[k]!));
      r.lines(rays, { color: withAlpha(palette.inkSoft, 0.28 * a), width: 1, dash: 5 });
      r.dot(lamp, 5, withAlpha(palette.ink, a));
      ui.label('lamp', 'the lamp', a > 0.5 ? (() => { const q = r.toScreen([0, LAMP, 0]); return q ? ([q[0] + 52, q[1]] as [number, number]) : null; })() : null, 'ink');
      // the shadow: a wash over its hull, then its edges
      if (a > 0.5) {
        const hp = hull(sh.map((p) => [p[0], p[2]] as [number, number]));
        const cx = hp.reduce((q, p) => q + p[0], 0) / hp.length, cz = hp.reduce((q, p) => q + p[1], 0) / hp.length;
        const tri: number[] = [];
        for (let j = 0; j < hp.length; j++) { const p = hp[j]!, q = hp[(j + 1) % hp.length]!; tri.push(cx, 0.002, cz, p[0], 0.002, p[1], q[0], 0.002, q[1]); }
        r.mesh(tri, null, { color: palette.wash, wash: true });
      }
      const eSh: number[] = [], eCube: number[] = [];
      for (const [i, j] of CUBE.edges) { eSh.push(...sh[i]!, ...sh[j]!); eCube.push(...w[i]!, ...w[j]!); }
      r.lines(eSh, { color: withAlpha(palette.ink, a), width: 2.2 });
      r.lines(eCube, { color: withAlpha(palette.ink, a), width: 1.6 });
      // the gold face, on the cube and on the page
      const g = CUBE.faces[GOLD_FACE]!;
      drawOutline(r, g.map((v) => w[v]!), { color: withAlpha(palette.gold, a), width: 3.4 });
      drawOutline(r, g.map((v) => sh[v]!), { color: withAlpha(palette.gold, a), width: 3.6 });
      if (a > 0.5) {
        const lab = hull(sh.map((p) => [p[0], p[2]] as [number, number]));
        const mx = Math.max(...lab.map((p) => p[0]));
        ui.label('shadow', 'its shadow', r.toScreen([mx + 0.15, 0, 0]) ? (() => { const q = r.toScreen([mx, 0, 0])!; return [q[0] + 70, q[1]] as [number, number]; })() : null, 'soft');
        ui.label('face', 'this face', (() => { const q = r.toScreen(w[g[0]!]!); return q ? ([q[0] - 70, q[1] - 14] as [number, number]) : null; })(), 'gold');
      }
    } else { ui.label('lamp', '', null); ui.label('shadow', '', null); ui.label('face', '', null); }

    // ================= scene B: the tesseract's shadow in the room, and (last beat) its slice
    if (t > 0.01) {
      const v4 = tessWorld(s.rot, s.c);
      const shx = -1.7 * sp;
      const off: V3 = [shx, 0, 0];
      const al = t;
      // shadow wire, coloured by w; ana solid, kata dashed
      const v3 = drawPolytope(r, { verts: v4, edges: TESS.edges }, identity(), { scale: SCALE4 * (1 - 0.22 * sp), offset: off, width: 1.9, alpha: al });
      // the gold cell: its edges in gold, its faces in a faint gold wash
      const ge: number[] = [];
      for (const [i, j] of GOLD_EDGES) ge.push(...v3[i]!, ...v3[j]!);
      r.lines(ge, { color: withAlpha(palette.gold, al), width: 2.6, dash: goldW(v4) < -0.02 ? 7 : undefined });
      if (al > 0.5) {
        const fw: number[] = [];
        for (const fi of TESS.cells[GOLD_CELL]!) {
          const f = TESS.faces[fi]!;
          for (let j = 1; j + 1 < f.length; j++) fw.push(...v3[f[0]!]!, ...v3[f[j]!]!, ...v3[f[j + 1]!]!);
        }
        r.mesh(fw, null, { color: withAlpha(palette.gold, 0.2), wash: true });
      }
      // the shadow's perspective inflates; the honest scale is shown by the slice
      if (al > 0.5) ui.label('shadow4', sp > 0.5 ? 'its shadow' : 'shadow', r.toScreen([Math.min(...v3.map((p) => p[0])) + 0.4, Math.max(...v3.map((p) => p[1])) + 0.35, 0]), 'soft');
      else ui.label('shadow4', '', null);

      // the slice: what is actually in the room, hatched, linked to the gold cell
      if (sp > 0.02) {
        const m = sliceW(TESS, s.rot, -s.c);
        const so: V3 = [1.75 * sp + 0.0, 0, 0], k = SCALE4 * (0.4 + 0.4 * sp);
        if (m.positions.length) {
          const main: number[] = [], mn: number[] = [], gold: number[] = [], gn: number[] = [];
          for (let q = 0; q < m.cell.length; q++) {
            const dst = m.cell[q] === GOLD_CELL ? gold : main, dn = m.cell[q] === GOLD_CELL ? gn : mn;
            for (let j = 0; j < 9; j++) { const ax = j % 3; dst.push(m.positions[q * 9 + j]! * k + so[ax]!); dn.push(m.normals[q * 9 + j]!); }
          }
          if (main.length) r.mesh(main, mn, { color: palette.ink, hatch: true, anchor: 'world' });
          if (gold.length) r.mesh(gold, gn, { color: palette.gold, hatch: true, anchor: 'world' });
          const e = new Float32Array(m.edges.length);
          for (let j = 0; j < e.length; j++) e[j] = m.edges[j]! * k + so[j % 3]!;
          r.lines(e, { color: palette.ink, width: 1.5, occlude: true });
          // the link: a thin gold thread from the gold cell's shadow to its place in the slice
          if (gold.length) {
            const cx = gold.filter((_, j) => j % 3 === 0).reduce((q, v) => q + v, 0) / (gold.length / 3);
            const cyy = gold.filter((_, j) => j % 3 === 1).reduce((q, v) => q + v, 0) / (gold.length / 3);
            const cz = gold.filter((_, j) => j % 3 === 2).reduce((q, v) => q + v, 0) / (gold.length / 3);
            let gx = 0, gy = 0, gz = 0; for (const i of GOLD_VERTS) { gx += v3[i]![0]; gy += v3[i]![1]; gz += v3[i]![2]; }
            const n = GOLD_VERTS.size;
            const a0: V3 = [gx / n, gy / n, gz / n], b0: V3 = [cx, cyy, cz];
            r.line(a0, b0, { color: withAlpha(palette.gold, sp), width: 2.2 });
            r.dot(a0, 5, withAlpha(palette.gold, sp)); r.dot(b0, 5, withAlpha(palette.gold, sp));
          }
          // a wash of the slice's footprint on the floor
          const fl = new Float32Array(m.positions.length);
          for (let j = 0; j < fl.length; j += 3) { fl[j] = m.positions[j]! * k + so[0] + 0.25; fl[j + 1] = ROOM_Y + 0.003; fl[j + 2] = m.positions[j + 2]! * k + 0.2; }
          r.mesh(fl, null, { color: palette.wash, wash: true });
        }
        if (sp > 0.8) {
          let top = 0.6; for (let j = 1; j < m.positions.length; j += 3) top = Math.max(top, m.positions[j]! * k);
          ui.label('slice', m.positions.length ? 'its slice' : 'its slice: nothing of it is in the room', r.toScreen([so[0], top + 0.4, 0]), 'soft');
        }
        // what the room contains vs. what the shadow shows (just the legend of the honest one)
      } else ui.label('slice', '', null);

      // legend (from beat 4) and gizmo
      if (al > 0.9) {
        ui.label('leg-a', 'ana, solid: nearer the lamp', [236, 130], 'ana');
        ui.label('leg-k', 'kata, dashed: farther', [199, 160], 'kata');
        const tips = drawGizmo(r, s.rot);
        for (const n of ['x', 'y', 'z', 'w'] as const) ui.label('g' + n, n, tips[n], n === 'w' ? 'ana' : 'soft');
      }
    } else { for (const id of ['shadow4', 'slice', 'leg-a', 'leg-k']) ui.label(id, '', null); }
  },

  debug: (s) => {
    const gw = goldW(tessWorld(s.rot, s.c));
    return { scene: +s.scene.toFixed(2), c: +s.c.toFixed(2), seenInner: s.seenInner, reachedOuter: s.reachedOuter, gw: +gw.toFixed(2), rested: s.rested, moved: +s.moved.toFixed(2), turned: +s.turned.toFixed(2), travel: Math.round(s.cam.travel) };
  },
};

export default plate;
