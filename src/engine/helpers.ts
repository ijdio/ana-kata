// Shared plate helpers: an eased orbit camera that counts travel, a camera-relative direction picker,
// and framed inset views with a caption.
import type { V3 } from './math4';
import type { Input } from './input';
import type { CameraOpts, Renderer } from './render';
import type { UI } from './ui';

/** Left-stick orbit with easing. `travel` is the running total of orbit in degrees (yaw and pitch),
 *  so a "look" beat can require `cam.travel >= 90` (call resetTravel() in the beat's enter). */
export class OrbitCam {
  yaw: number; pitch: number; dist: number; target: V3; fov: number;
  minPitch = -0.25; maxPitch = 1.2;
  speed = 1.7;            // rad/s at full stick
  travel = 0;             // degrees
  private vy = 0; private vp = 0;

  constructor(o: { yaw?: number; pitch?: number; dist?: number; target?: V3; fov?: number } = {}) {
    this.yaw = o.yaw ?? -0.3; this.pitch = o.pitch ?? 0.3; this.dist = o.dist ?? 6;
    this.target = o.target ?? [0, 0, 0]; this.fov = o.fov ?? 30;
  }

  /** Ease toward the stick; idleSpin (rad/s) turns slowly while the stick rests (pass 0 when still). */
  update(input: Input, dt: number, idleSpin = 0): void {
    const k = Math.min(1, dt * 5);
    this.vy += (input.lx * this.speed - this.vy) * k;
    this.vp += (input.ly * this.speed * 0.7 - this.vp) * k;
    const dy = this.vy * dt + (input.lx === 0 ? idleSpin * dt : 0);
    const p0 = this.pitch;
    this.yaw += dy;
    this.pitch = Math.max(this.minPitch, Math.min(this.maxPitch, this.pitch + this.vp * dt));
    this.travel += (Math.abs(this.vy * dt) + Math.abs(this.pitch - p0)) * (180 / Math.PI);
  }
  resetTravel(): void { this.travel = 0; }

  opts(extra: Partial<CameraOpts> = {}): CameraOpts {
    return { yaw: this.yaw, pitch: this.pitch, dist: this.dist, target: this.target, fov: this.fov, ...extra };
  }
  /** r.camera() with this orbit. */
  apply(r: Renderer, extra: Partial<CameraOpts> = {}): void { r.camera(this.opts(extra)); }
}

/** Choose one of several world directions with a stick, relative to the current camera (call after r.camera).
 *  Compares the stick vector with each candidate's on-screen direction from `origin`; keeps `prevIndex` unless
 *  another candidate is clearly better (hysteresis). Returns -1 while the stick is at rest. */
export function pickDirection(r: Renderer, stickX: number, stickY: number, origin: V3, candidates: V3[], prevIndex = -1): number {
  const m = Math.hypot(stickX, stickY);
  if (m < 0.5) return -1;
  const sx = stickX / m, sy = -stickY / m;        // screen y grows downward; stick up is +1
  const o = r.toScreen(origin);
  if (!o) return -1;
  let best = -1, bestScore = -Infinity, prevScore = -Infinity;
  candidates.forEach((d, i) => {
    const p = r.toScreen([origin[0] + d[0], origin[1] + d[1], origin[2] + d[2]]);
    if (!p) return;
    const vx = p[0] - o[0], vy = p[1] - o[1], l = Math.hypot(vx, vy);
    if (l < 6) return;                            // pointing at or away from the eye: not choosable on screen
    const score = (vx * sx + vy * sy) / l;
    if (i === prevIndex) prevScore = score;
    if (score > bestScore) { bestScore = score; best = i; }
  });
  if (prevIndex >= 0 && prevScore > -Infinity && prevScore >= bestScore - 0.2) return prevIndex;
  return best;
}

/** Draw into a framed sub-viewport with a small caption ("what the page sees", "from the side").
 *  viewport is in screen fractions (x, y, w, h; top-left origin). The view is opaque (paper) and is
 *  composed over the main view. The previous camera is restored afterwards. */
export function inset(r: Renderer, ui: UI, id: string, viewport: [number, number, number, number], caption: string,
  cam: Omit<CameraOpts, 'viewport' | 'inset'>, draw: () => void): void {
  const prev = r.cameraOpts;
  r.camera({ ...cam, viewport, inset: true });
  draw();
  r.camera(prev);
  ui.frame(id, viewport, caption);
}
