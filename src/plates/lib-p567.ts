// Small drawing and easing helpers shared by plates V, VI and VII.
import type { V3 } from '../engine/math4';
import { palette, wColor, withAlpha, type LineStyle, type RGBA, type Renderer } from '../engine/render';

export const clamp = (x: number, a: number, b: number): number => Math.max(a, Math.min(b, x));
export const sstep = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Colour with its alpha multiplied. */
export const fa = (c: RGBA, a: number): RGBA => [c[0], c[1], c[2], c[3] * a];
/** Exponential-ease factor for this frame. */
export const ek = (dt: number, rate: number): number => Math.min(1, dt * rate);
export { withAlpha };

/** A circle of radius `rad` about `c` in the plane spanned by unit vectors u and v. */
export function ring(r: Renderer, c: V3, rad: number, u: V3, v: V3, style: LineStyle, n = 40): void {
  const pts: number[] = [];
  for (let i = 0; i < n; i++) {
    for (const a of [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2]) {
      const ca = Math.cos(a) * rad, sa = Math.sin(a) * rad;
      pts.push(c[0] + u[0] * ca + v[0] * sa, c[1] + u[1] * ca + v[1] * sa, c[2] + u[2] * ca + v[2] * sa);
    }
  }
  r.lines(pts, style);
}
const EX: V3 = [1, 0, 0], EY: V3 = [0, 1, 0], EZ: V3 = [0, 0, 1];
/** A wire sphere: three great circles. */
export function sphereRings(r: Renderer, c: V3, rad: number, style: LineStyle, n = 30): void {
  ring(r, c, rad, EX, EY, style, n); ring(r, c, rad, EY, EZ, style, n); ring(r, c, rad, EX, EZ, style, n);
}
/** A flat disc in the x–z plane (wash). */
export function disc(r: Renderer, c: V3, rad: number, color: RGBA, sx = 1, n = 24): void {
  const t: number[] = [];
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
    t.push(c[0], c[1], c[2], c[0] + Math.cos(a0) * rad * sx, c[1], c[2] + Math.sin(a0) * rad, c[0] + Math.cos(a1) * rad * sx, c[1], c[2] + Math.sin(a1) * rad);
  }
  r.mesh(t, null, { color, wash: true });
}

/** A UV sphere as triangles with smooth normals (stable order), for `r.mesh(pos, nrm, { hatch: true })`. */
export function sphereMesh(c: V3, rad: number, nLat = 10, nLon = 18): { pos: number[]; nrm: number[] } {
  const pos: number[] = [], nrm: number[] = [];
  const P = (i: number, j: number): V3 => {
    const th = (i / nLat) * Math.PI, ph = (j / nLon) * Math.PI * 2;
    return [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
  };
  const push = (p: V3): void => { nrm.push(p[0], p[1], p[2]); pos.push(c[0] + p[0] * rad, c[1] + p[1] * rad, c[2] + p[2] * rad); };
  for (let i = 0; i < nLat; i++) for (let j = 0; j < nLon; j++) {
    const a = P(i, j), b = P(i + 1, j), d = P(i, j + 1), e = P(i + 1, j + 1);
    if (i > 0) { push(a); push(d); push(b); }
    if (i < nLat - 1) { push(d); push(e); push(b); }
  }
  return { pos, nrm };
}

/** A circle that faces the eye (a sphere's outline). */
export function facingRing(r: Renderer, c: V3, rad: number, style: LineStyle, n = 48): void {
  const e = r.eye;
  let nx = e[0] - c[0], ny = e[1] - c[1], nz = e[2] - c[2];
  const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
  let ux = ny * 0 - nz * 1, uy = nz * 0 - nx * 0, uz = nx * 1 - ny * 0;   // up × n
  const lu = Math.hypot(ux, uy, uz) || 1; ux /= lu; uy /= lu; uz /= lu;
  const v: V3 = [ny * uz - nz * uy, nz * ux - nx * uz, nx * uy - ny * ux];
  ring(r, c, rad, [ux, uy, uz], v, style, n);
}

/** Edges of a polytope whose colour is taken from `wc` (w relative to the shape's own centre) while the
 *  positions `p3` come from elsewhere: tint is "nearer / farther than the middle", never "than the room".
 *  Kata (wc < 0) is dashed. Edges are split where wc changes sign. */
export function drawPolyRel(r: Renderer, p3: V3[], wc: number[], edges: [number, number][],
  o: { width: number; alpha: number; wFull: number; glow?: number; kataGlow?: number; halo?: number }): void {
  const wk = 0.6 / o.wFull;
  const col = (w: number): RGBA => { const c = wColor(w * wk); return [c[0], c[1], c[2], c[3] * o.alpha]; };
  const S: number[] = [], SC: number[] = [], D: number[] = [], DC: number[] = [];
  const push = (a: V3, b: V3, wa: number, wb: number): void => {
    const kata = (wa + wb) / 2 < -1e-6;
    (kata ? D : S).push(...a, ...b); (kata ? DC : SC).push(...col(wa), ...col(wb));
  };
  const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  for (const [i, j] of edges) {
    const A = p3[i]!, B = p3[j]!, wa = wc[i]!, wb = wc[j]!;
    if ((wa < 0) !== (wb < 0) && Math.abs(wa - wb) > 1e-9) {
      const m = lerp(A, B, wa / (wa - wb));
      push(A, m, wa, 0); push(m, B, 0, wb);
    } else push(A, B, wa, wb);
  }
  const base = { color: palette.ink, width: o.width, halo: o.halo ?? (edges.length > 100 ? 1 : 0.6) };
  if (S.length) r.lines(S, { ...base, glow: o.glow }, new Float32Array(SC));
  if (D.length) r.lines(D, { ...base, glow: o.kataGlow ?? o.glow, dash: 6 }, new Float32Array(DC));
}
