import { describe, expect, it } from 'vitest';
import { apply, identity, mul, orthonormalize, project, rotPlane, rotToward, rotSlerp, transpose, type M4 } from '../src/engine/math4';

const near = (a: ArrayLike<number>, b: ArrayLike<number>, e = 1e-9) => {
  for (let i = 0; i < a.length; i++) expect(Math.abs(a[i] - b[i])).toBeLessThan(e);
};
const isOrtho = (m: M4) => near(mul(m, transpose(m)), identity(), 1e-9);
const det = (m: M4): number => {
  // cofactor expansion via Gaussian elimination
  const a = Array.from({ length: 4 }, (_, r) => Array.from({ length: 4 }, (_, c) => m[r * 4 + c]));
  let d = 1;
  for (let i = 0; i < 4; i++) {
    let p = i;
    for (let r = i + 1; r < 4; r++) if (Math.abs(a[r][i]) > Math.abs(a[p][i])) p = r;
    if (p !== i) { [a[p], a[i]] = [a[i], a[p]]; d = -d; }
    d *= a[i][i];
    for (let r = i + 1; r < 4; r++) { const f = a[r][i] / a[i][i]; for (let c = i; c < 4; c++) a[r][c] -= f * a[i][c]; }
  }
  return d;
};

describe('math4', () => {
  it('rotPlane turns i toward j', () => {
    near(apply(rotPlane(0, 3, Math.PI / 2), [1, 0, 0, 0]), [0, 0, 0, 1]);
    near(apply(rotPlane(3, 0, Math.PI / 2), [0, 0, 0, 1]), [1, 0, 0, 0]);
    near(apply(rotPlane(1, 2, 0.3), [0, 0, 1, 0]), [0, -Math.sin(0.3), Math.cos(0.3), 0]);
  });
  it('mul applies b first', () => {
    const a = rotPlane(0, 1, Math.PI / 2), b = rotPlane(1, 2, Math.PI / 2);
    near(apply(mul(a, b), [0, 1, 0, 0]), apply(a, apply(b, [0, 1, 0, 0])));
  });
  it('orthonormalize repairs drift', () => {
    let m = identity();
    const step = mul(rotPlane(0, 3, 0.01), rotPlane(1, 2, 0.013));
    for (let i = 0; i < 200; i++) { m = mul(step, m); for (let k = 0; k < 16; k++) m[k] *= 1.0003; }
    isOrtho(orthonormalize(m));
    near(mul(orthonormalize(m), transpose(orthonormalize(m))), identity(), 1e-12);
  });
  it('rotToward: endpoints, orthogonality, short way', () => {
    const a = mul(rotPlane(0, 1, 0.4), rotPlane(2, 3, -0.9));
    const b = mul(rotPlane(0, 3, 1.2), rotPlane(1, 2, 0.5));
    near(rotToward(a, b, 0), a, 1e-9);
    near(rotToward(a, b, 1), b, 1e-9);
    for (const t of [0.1, 0.37, 0.5, 0.9]) {
      const m = rotToward(a, b, t);
      isOrtho(m);
      expect(det(m)).toBeCloseTo(1, 9);
    }
    // 350 degrees apart is 10 degrees the short way: halfway must be a 5 degree step, not 175
    const p = rotPlane(0, 1, 0), q = rotPlane(0, 1, (350 * Math.PI) / 180);
    near(apply(rotSlerp(p, q, 0.5), [1, 0, 0, 0]), [Math.cos((-5 * Math.PI) / 180), Math.sin((-5 * Math.PI) / 180), 0, 0], 1e-9);
    // double rotation, halfway twice = full
    const d = mul(rotPlane(0, 1, 2.5), rotPlane(2, 3, 1.0));
    near(rotSlerp(rotSlerp(identity(), d, 0.5), rotSlerp(identity(), d, 0.5), 0), rotSlerp(identity(), d, 0.5));
    near(mul(rotSlerp(identity(), d, 0.5), rotSlerp(identity(), d, 0.5)), d, 1e-9);
  });
  it('project', () => {
    near(project([1, 2, 3, 0], 'persp'), [1, 2, 3]);
    near(project([1, 2, 3, 1.5], 'persp', 3), [2, 4, 6]);
    near(project([1, 2, 3, 1.5], 'ortho'), [1, 2, 3]);
    near(project([1, 0, 0, 0], 'stereo'), [1, 0, 0]);
    expect(Number.isFinite(project([1, 1, 1, 3], 'persp')[0])).toBe(true);
  });
});
