// Drawing helpers on top of the renderer: 4D polytopes, sections, the axis gizmo.
import { apply, project, type M4, type V3, type V4 } from './math4';
import type { SliceMesh } from './slice';
import { palette, wColor, withAlpha, type LineStyle, type RGBA, type Renderer } from './render';

export interface PolyOpts {
  mode?: 'persp' | 'ortho' | 'stereo';  // 4D → 3D projection (default persp, d = 3)
  d?: number;
  scale?: number;          // after projection (default 1)
  offset?: V3;             // after scaling
  width?: number;          // CSS px (default 1.6)
  color?: RGBA;            // fixed colour instead of wColor (kata stays dashed unless dash: false)
  dash?: boolean;          // dash the kata side (default true)
  wFull?: number;          // |w| at which colour is full (default 0.5)
  alpha?: number;          // overall opacity (default 1)
  glow?: number;
  occlude?: boolean;
  /** Paper halo under each edge, drawn far to near (see LineStyle.halo). Default 1 for dense shapes
   *  (more than 100 edges), 0.6 otherwise; 0 turns it off. */
  halo?: number;
  underlay?: number;       // see LineStyle.underlay (default: on when `color` is palette.gold)
}

/** Projects and draws a polytope's edges: colour by w (ana solid, kata dashed), weight by depth.
 *  Edges crossing w = 0 are split there, so each part has one style. Returns the projected vertices. */
export function drawPolytope(r: Renderer, p: { verts: V4[]; edges: [number, number][] }, rot: M4, o: PolyOpts = {}): V3[] {
  const mode = o.mode ?? 'persp', sc = o.scale ?? 1, off = o.offset ?? [0, 0, 0];
  const wk = 0.6 / (o.wFull ?? 0.5), alpha = o.alpha ?? 1;
  const v4 = p.verts.map((v) => apply(rot, v));
  const pr = (v: V4): V3 => { const q = project(v, mode, o.d); return [q[0] * sc + off[0], q[1] * sc + off[1], q[2] * sc + off[2]]; };
  const v3 = v4.map(pr);
  const col = (w: number): RGBA => { const c = o.color ?? wColor(w * wk); return withAlpha(c, c[3] * alpha); };
  const solid: number[] = [], solidC: number[] = [], dashed: number[] = [], dashedC: number[] = [];
  const push = (a: V3, b: V3, wa: number, wb: number) => {
    const kata = (wa + wb) / 2 < -1e-6 && o.dash !== false;
    const xs = kata ? dashed : solid, cs = kata ? dashedC : solidC;
    xs.push(a[0], a[1], a[2], b[0], b[1], b[2]);
    cs.push(...col(wa), ...col(wb));
  };
  for (const [i, j] of p.edges) {
    const A = v4[i]!, B = v4[j]!;
    const wa = A[3], wb = B[3];
    if ((wa < 0) !== (wb < 0) && Math.abs(wa - wb) > 1e-9) {
      const t = wa / (wa - wb);
      const M: V4 = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t, 0];
      const m = pr(M);
      push(v3[i]!, m, wa, 0); push(m, v3[j]!, 0, wb);
    } else push(v3[i]!, v3[j]!, wa, wb);
  }
  const halo = o.halo ?? (p.edges.length > 100 ? 1 : 0.6);
  const base = { color: o.color ?? palette.ink, width: o.width ?? 1.6, glow: o.glow, occlude: o.occlude, halo, underlay: o.underlay ?? (o.color === palette.gold ? 1 : 0) };
  if (solid.length) r.lines(solid, base, new Float32Array(solidC));
  if (dashed.length) r.lines(dashed, { ...base, dash: 6 }, new Float32Array(dashedC));
  return v3;
}

export interface SliceOpts {
  color?: RGBA;        // hatch ink (default ink)
  wash?: boolean;      // flat translucent wash instead of hatching
  outline?: RGBA;      // outline edge colour (default ink); null-ish alpha 0 to skip
  width?: number;      // outline width (default 1.4)
  offset?: V3; scale?: number;
}

/** A section mesh (from sliceW) as a hatched solid with inked edges. */
export function drawSlice(r: Renderer, m: SliceMesh, o: SliceOpts = {}): void {
  if (!m.positions.length) return;
  const sc = o.scale ?? 1, off = o.offset ?? [0, 0, 0];
  const tx = (a: Float32Array) => {
    if (sc === 1 && !o.offset) return a;
    const b = new Float32Array(a.length);
    for (let i = 0; i < a.length; i += 3) { b[i] = a[i]! * sc + off[0]; b[i + 1] = a[i + 1]! * sc + off[1]; b[i + 2] = a[i + 2]! * sc + off[2]; }
    return b;
  };
  r.mesh(tx(m.positions), m.normals, { color: o.color ?? (o.wash ? palette.wash : palette.ink), hatch: !o.wash, wash: !!o.wash, anchor: 'world' });
  const oc = o.outline ?? palette.ink;
  if (oc[3] > 0 && m.edges.length) r.lines(tx(m.edges), { color: oc, width: o.width ?? 1.4, occlude: !o.wash });
}

/** A closed planar outline (a highlighted face) that keeps its weight when the face turns edge-on: the width
 *  grows with obliquity (up to 2.4× at grazing), and gold outlines get their soft underlay. */
export function drawOutline(r: Renderer, loop: V3[], s: LineStyle): void {
  const n = loop.length;
  if (n < 2) return;
  let nx = 0, ny = 0, nz = 0, cx = 0, cy = 0, cz = 0;
  for (let i = 0; i < n; i++) {   // Newell normal and centroid
    const a = loop[i]!, b = loop[(i + 1) % n]!;
    nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]);
    cx += a[0] / n; cy += a[1] / n; cz += a[2] / n;
  }
  const e = r.eye, vx = e[0] - cx, vy = e[1] - cy, vz = e[2] - cz;
  const ln = Math.hypot(nx, ny, nz), lv = Math.hypot(vx, vy, vz);
  const facing = ln > 1e-9 && lv > 1e-9 ? Math.abs(nx * vx + ny * vy + nz * vz) / (ln * lv) : 1;
  const k = 1 + 1.4 * (1 - facing) ** 2;
  const xyz: number[] = [];
  for (let i = 0; i < n; i++) { const a = loop[i]!, b = loop[(i + 1) % n]!; xyz.push(a[0], a[1], a[2], b[0], b[1], b[2]); }
  r.lines(xyz, { ...s, width: s.width * k });
}

export interface GizmoOpts { viewport?: [number, number, number, number]; size?: number }

/** The small axis gizmo in an inset viewport: x, y, z arms in ink (tinted as they turn into w), the w arm in
 *  ana (solid, +w) and kata (dashed, −w); a dot at the hub grows while w still points out of our space.
 *  Uses the yaw/pitch of the current camera and restores it afterwards. Returns arm-tip screen positions. */
export function drawGizmo(r: Renderer, rot: M4, o: GizmoOpts = {}): Record<'x' | 'y' | 'z' | 'w', [number, number] | null> {
  const prev = r.cameraOpts;
  r.camera({ yaw: prev.yaw, pitch: prev.pitch, dist: 5.2, fov: 26, viewport: o.viewport ?? [0.03, 0.7, 0.14, 0.22] });
  const L = o.size ?? 1;
  const tips: Record<string, [number, number] | null> = {};
  const names = ['x', 'y', 'z', 'w'] as const;
  names.forEach((n, i) => {
    const e: V4 = [0, 0, 0, 0]; e[i] = 1;
    const v = apply(rot, e);
    const tip: V3 = [v[0] * L, v[1] * L, v[2] * L];
    if (i < 3) {
      r.line([0, 0, 0], tip, { color: wColor(v[3] * 1.2), width: 1.5, flat: true });
    } else {
      const neg: V3 = [-tip[0], -tip[1], -tip[2]];
      r.line([0, 0, 0], tip, { color: palette.ana, width: 2, flat: true });
      r.line([0, 0, 0], neg, { color: palette.kata, width: 2, dash: 4, flat: true });
      r.dot([0, 0, 0], 2 + 3.5 * Math.abs(v[3]), palette.ana);
    }
    r.dot(tip, i < 3 ? 1.8 : 2.4, i < 3 ? palette.inkSoft : palette.ana);
    const lab: V3 = [tip[0] * 1.28, tip[1] * 1.28, tip[2] * 1.28];
    tips[n] = Math.hypot(tip[0], tip[1], tip[2]) > 0.15 ? r.toScreen(lab) : null;
  });
  r.camera(prev);
  return tips as Record<'x' | 'y' | 'z' | 'w', [number, number] | null>;
}
