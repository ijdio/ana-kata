// Pure 4D maths: vectors, orthogonal 4x4 matrices (row-major Float64Array), projection.

export type V3 = [number, number, number];
export type V4 = [number, number, number, number];
export type M4 = Float64Array; // 16 numbers, row-major, orthogonal 4x4 acting on V4 as a column vector
export const X = 0, Y = 1, Z = 2, W = 3;

export function identity(): M4 {
  const m = new Float64Array(16);
  m[0] = m[5] = m[10] = m[15] = 1;
  return m;
}

/** Turns axis i toward axis j by theta: e_i -> cos e_i + sin e_j. */
export function rotPlane(i: number, j: number, theta: number): M4 {
  const m = identity();
  const c = Math.cos(theta), s = Math.sin(theta);
  m[i * 4 + i] = c;
  m[i * 4 + j] = -s;
  m[j * 4 + i] = s;
  m[j * 4 + j] = c;
  return m;
}

/** a * b: b is applied first, then a. */
export function mul(a: M4, b: M4): M4 {
  const o = new Float64Array(16);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      o[r * 4 + c] =
        a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c] + a[r * 4 + 3] * b[12 + c];
    }
  }
  return o;
}

export function apply(m: M4, v: V4): V4 {
  const [x, y, z, w] = v;
  return [
    m[0] * x + m[1] * y + m[2] * z + m[3] * w,
    m[4] * x + m[5] * y + m[6] * z + m[7] * w,
    m[8] * x + m[9] * y + m[10] * z + m[11] * w,
    m[12] * x + m[13] * y + m[14] * z + m[15] * w,
  ];
}

export function transpose(m: M4): M4 {
  const o = new Float64Array(16);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) o[c * 4 + r] = m[r * 4 + c];
  return o;
}

/** Gram-Schmidt on the rows. Keeps row 0's direction. */
export function orthonormalize(m: M4): M4 {
  const o = new Float64Array(16);
  for (let r = 0; r < 4; r++) {
    const v = [m[r * 4], m[r * 4 + 1], m[r * 4 + 2], m[r * 4 + 3]];
    for (let k = 0; k < r; k++) {
      let d = 0;
      for (let c = 0; c < 4; c++) d += v[c] * o[k * 4 + c];
      for (let c = 0; c < 4; c++) v[c] -= d * o[k * 4 + c];
    }
    const n = Math.hypot(v[0], v[1], v[2], v[3]) || 1;
    for (let c = 0; c < 4; c++) o[r * 4 + c] = v[c] / n;
  }
  return o;
}

// ---- quaternion pair machinery (private) ----
type Q = [number, number, number, number]; // a + bi + cj + dk

function qmul(p: Q, q: Q): Q {
  return [
    p[0] * q[0] - p[1] * q[1] - p[2] * q[2] - p[3] * q[3],
    p[0] * q[1] + p[1] * q[0] + p[2] * q[3] - p[3] * q[2],
    p[0] * q[2] - p[1] * q[3] + p[2] * q[0] + p[3] * q[1],
    p[0] * q[3] + p[1] * q[2] - p[2] * q[1] + p[3] * q[0],
  ];
}
const BASIS: Q[] = [
  [1, 0, 0, 0],
  [0, 1, 0, 0],
  [0, 0, 1, 0],
  [0, 0, 0, 1],
];
/** Matrix of p -> l p r (l, r unit quaternions), acting on (a,b,c,d) = (x,y,z,w). */
function lrMat(l: Q, r: Q): M4 {
  const m = new Float64Array(16);
  for (let k = 0; k < 4; k++) {
    const col = qmul(qmul(l, BASIS[k]), r);
    for (let i = 0; i < 4; i++) m[i * 4 + k] = col[i];
  }
  return m;
}
// 16 basis matrices B[c][d] of p -> e_c p e_d, mutually orthogonal with squared Frobenius norm 4.
const LR_BASIS: M4[][] = BASIS.map((ec) => BASIS.map((ed) => lrMat(ec, ed)));

/** Factor an SO(4) matrix as p -> l p r. */
function decompose(m: M4): { l: Q; r: Q } {
  const K: number[][] = [];
  for (let c = 0; c < 4; c++) {
    K.push([]);
    for (let d = 0; d < 4; d++) {
      let s = 0;
      const B = LR_BASIS[c][d];
      for (let i = 0; i < 16; i++) s += B[i] * m[i];
      K[c].push(s / 4); // = l_c * r_d
    }
  }
  let bd = 0, bn = -1;
  for (let d = 0; d < 4; d++) {
    const n = Math.hypot(K[0][d], K[1][d], K[2][d], K[3][d]);
    if (n > bn) { bn = n; bd = d; }
  }
  const l = [K[0][bd] / bn, K[1][bd] / bn, K[2][bd] / bn, K[3][bd] / bn] as Q;
  const r: Q = [0, 0, 0, 0];
  for (let d = 0; d < 4; d++) r[d] = l[0] * K[0][d] + l[1] * K[1][d] + l[2] * K[2][d] + l[3] * K[3][d];
  const rn = Math.hypot(r[0], r[1], r[2], r[3]);
  for (let d = 0; d < 4; d++) r[d] /= rn;
  return { l, r };
}

function qpow(q: Q, t: number): Q {
  const vn = Math.hypot(q[1], q[2], q[3]);
  if (vn < 1e-12) return [1, 0, 0, 0];
  const th = Math.atan2(vn, q[0]);
  const s = Math.sin(t * th) / vn;
  return [Math.cos(t * th), q[1] * s, q[2] * s, q[3] * s];
}

/** Linear (unit-speed-in-t) interpolation between two rotations, taking the short way. */
export function rotSlerp(m: M4, target: M4, t: number): M4 {
  // relative rotation d with d * m = target
  const d = mul(target, transpose(m));
  let { l, r } = decompose(d);
  if (l[0] + r[0] < 0) { l = [-l[0], -l[1], -l[2], -l[3]]; r = [-r[0], -r[1], -r[2], -r[3]]; }
  return orthonormalize(mul(lrMat(qpow(l, t), qpow(r, t)), m));
}

/** Eased (smoothstep) interpolation between two rotations, t in 0..1. Short way, stays orthogonal. */
export function rotToward(m: M4, target: M4, t: number): M4 {
  const u = Math.min(1, Math.max(0, t));
  return rotSlerp(m, target, u * u * (3 - 2 * u));
}

/** persp/stereo: xyz * d / (d - w) (persp default d = 3, stereo default d = 1); ortho drops w. */
export function project(v: V4, mode: 'persp' | 'ortho' | 'stereo', d?: number): V3 {
  if (mode === 'ortho') return [v[0], v[1], v[2]];
  const dd = d ?? (mode === 'persp' ? 3 : 1);
  const den = dd - v[3];
  const s = dd / (Math.abs(den) < 1e-4 ? (den < 0 ? -1e-4 : 1e-4) : den);
  return [v[0] * s, v[1] * s, v[2] * s];
}

// small shared helpers
export const dot4 = (a: ArrayLike<number>, b: ArrayLike<number>): number =>
  a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
export const dist = (a: ArrayLike<number>, b: ArrayLike<number>): number => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2;
  return Math.sqrt(s);
};
