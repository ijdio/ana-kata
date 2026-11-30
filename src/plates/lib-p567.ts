// Small drawing and easing helpers shared by plates V, VI and VII.
import type { V3 } from '../engine/math4';
import { withAlpha, type LineStyle, type RGBA, type Renderer } from '../engine/render';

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
