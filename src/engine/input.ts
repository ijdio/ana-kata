// Gamepad (standard mapping) + keyboard → one state, polled once per frame with update(dt).
// Axes: lx, ly, rx, ry in −1..1 with a radial deadzone; **ly and ry are +1 when the stick is pushed up**
// (W / ↑). Triggers lt, rt in 0..1 (Q / E). Buttons by name; pressed() is true for exactly one frame.

export type Button = 'a' | 'b' | 'x' | 'y' | 'lb' | 'rb' | 'start' | 'select' | 'up' | 'down' | 'left' | 'right' | 'l3' | 'r3';
export const BUTTONS: Button[] = ['a', 'b', 'x', 'y', 'lb', 'rb', 'start', 'select', 'up', 'down', 'left', 'right', 'l3', 'r3'];
// Standard mapping button indices (6/7 are the triggers, read as axes).
const PAD_INDEX: Record<Button, number> = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, select: 8, start: 9, l3: 10, r3: 11, up: 12, down: 13, left: 14, right: 15 };
const KEY_BUTTON: Record<string, Button> = {
  Space: 'a', Enter: 'a', NumpadEnter: 'a', Backspace: 'b', KeyX: 'x', KeyR: 'y', BracketLeft: 'lb', BracketRight: 'rb',
  Escape: 'start', Tab: 'start', KeyI: 'up', KeyK: 'down', KeyJ: 'left', KeyL: 'right',
};
const KEY_AXES = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyQ', 'KeyE']);

export interface InputInject {
  lx?: number; ly?: number; rx?: number; ry?: number; lt?: number; rt?: number;
  down?: Button[];     // held until the next inject that sets `down`
  press?: Button[];    // one-frame taps (down for one frame, with a pressed edge)
  clear?: boolean;     // drop all injected state
}

export class Input {
  lx = 0; ly = 0; rx = 0; ry = 0; lt = 0; rt = 0;
  /** Which glyph set to show. Starts as 'pad' (the target is a handheld; Chrome hides the pad until its first press).
   *  Becomes 'keys' only after two real key presses within 5 s, and goes back to 'pad' on any pad input. */
  device: 'pad' | 'keys' = 'pad';
  /** Called once on the first real user input (to start audio). */
  onFirst: (() => void) | null = null;
  private cur = new Set<Button>();
  private prev = new Set<Button>();
  private keys = new Set<string>();
  /** Keys pressed since the last update, so a tap shorter than one frame still counts. */
  private tapped = new Set<string>();
  private keyAxes = { lx: 0, ly: 0, rx: 0, ry: 0, lt: 0, rt: 0 };
  private inj: InputInject = {};
  private injDown = new Set<Button>();
  private injPress = new Set<Button>();
  private fired = false;
  private keyTaps: number[] = [];
  private latchedAxes = new Set<string>();
  private latchedBtn = new Set<Button>();

  constructor(target: Window = window) {
    target.addEventListener('keydown', (e) => {
      if (KEY_BUTTON[e.code] || KEY_AXES.has(e.code)) e.preventDefault();
      this.keys.add(e.code); this.first();
      if (!e.repeat) {
        this.tapped.add(e.code);
        const now = performance.now();
        this.keyTaps = this.keyTaps.filter((t) => now - t < 5000); this.keyTaps.push(now);
        if (this.keyTaps.length >= 2) this.device = 'keys';
      }
    });
    target.addEventListener('keyup', (e) => this.keys.delete(e.code));
    target.addEventListener('blur', () => { this.keys.clear(); this.tapped.clear(); });
    target.addEventListener('pointerdown', () => this.first());
  }

  private first(): void { if (!this.fired) { this.fired = true; this.onFirst?.(); } }

  down(b: Button): boolean { return this.cur.has(b); }
  pressed(b: Button): boolean { return this.cur.has(b) && !this.prev.has(b); }
  released(b: Button): boolean { return !this.cur.has(b) && this.prev.has(b); }
  /** Any button pressed this frame. */
  any(): boolean { for (const b of this.cur) if (!this.prev.has(b)) return true; return false; }

  /** Call at any scene change (the runner does so at every beat, card and plate change). Every analog axis and
   *  trigger then reads 0 until it has physically returned to rest (< 0.1), and every button held right now is
   *  ignored (neither down() nor pressed()) until it is released. */
  latch(): void {
    for (const k of ['lx', 'ly', 'rx', 'ry', 'lt', 'rt'] as const) { this.latchedAxes.add(k); this[k] = 0; }
    for (const b of this.cur) this.latchedBtn.add(b);
    this.cur = new Set();
  }

  inject(p: InputInject): void {
    if (p.clear) { this.inj = {}; this.injDown.clear(); this.injPress.clear(); }
    for (const k of ['lx', 'ly', 'rx', 'ry', 'lt', 'rt'] as const) if (p[k] !== undefined) this.inj[k] = p[k];
    if (p.down) this.injDown = new Set(p.down);
    if (p.press) for (const b of p.press) this.injPress.add(b);
  }

  update(dt: number): void {
    this.prev = this.cur; this.cur = new Set();
    // keyboard: analog ramps so key turns ease in and out
    const k = this.keys, ka = this.keyAxes, rate = Math.min(1, dt * 7);
    const tgt = (neg: string, pos: string) => (k.has(pos) ? 1 : 0) - (k.has(neg) ? 1 : 0);
    ka.lx += (tgt('KeyA', 'KeyD') - ka.lx) * rate; ka.ly += (tgt('KeyS', 'KeyW') - ka.ly) * rate;
    ka.rx += (tgt('ArrowLeft', 'ArrowRight') - ka.rx) * rate; ka.ry += (tgt('ArrowDown', 'ArrowUp') - ka.ry) * rate;
    ka.lt += ((k.has('KeyQ') ? 1 : 0) - ka.lt) * rate; ka.rt += ((k.has('KeyE') ? 1 : 0) - ka.rt) * rate;
    for (const code of [...k, ...this.tapped]) { const b = KEY_BUTTON[code]; if (b) this.cur.add(b); }
    this.tapped.clear();
    let lx = ka.lx, ly = ka.ly, rx = ka.rx, ry = ka.ry, lt = ka.lt, rt = ka.rt;

    // gamepads: merge every connected standard pad
    const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (!p || !p.connected) continue;
      const [plx, ply] = stick(p.axes[0] ?? 0, -(p.axes[1] ?? 0));
      const [prx, pry] = stick(p.axes[2] ?? 0, -(p.axes[3] ?? 0));
      const plt = trig(p.buttons[6]?.value ?? 0), prt = trig(p.buttons[7]?.value ?? 0);
      let active = Math.abs(plx) + Math.abs(ply) + Math.abs(prx) + Math.abs(pry) + plt + prt > 0;
      for (const b of BUTTONS) if (p.buttons[PAD_INDEX[b]]?.pressed) { this.cur.add(b); active = true; }
      if (active) { this.device = 'pad'; this.first(); }
      lx = pick(lx, plx); ly = pick(ly, ply); rx = pick(rx, prx); ry = pick(ry, pry);
      lt = Math.max(lt, plt); rt = Math.max(rt, prt);
    }

    // injected (automated drives)
    const j = this.inj;
    this.lx = j.lx ?? lx; this.ly = j.ly ?? ly; this.rx = j.rx ?? rx; this.ry = j.ry ?? ry;
    this.lt = j.lt ?? lt; this.rt = j.rt ?? rt;
    for (const b of this.injDown) this.cur.add(b);
    for (const b of this.injPress) this.cur.add(b);
    this.injPress.clear();

    // latch: held-through input stays silent until released
    for (const k of this.latchedAxes) {
      const key = k as 'lx' | 'ly' | 'rx' | 'ry' | 'lt' | 'rt';
      if (Math.abs(this[key]) < 0.1) this.latchedAxes.delete(k); else this[key] = 0;
    }
    for (const b of this.latchedBtn) { if (this.cur.has(b)) this.cur.delete(b); else this.latchedBtn.delete(b); }
  }
}

const DEAD = 0.16;
function stick(x: number, y: number): [number, number] {
  const m = Math.hypot(x, y);
  if (m < DEAD) return [0, 0];
  const s = Math.min(1, (m - DEAD) / (1 - DEAD)) / m;
  return [x * s, y * s];
}
const trig = (v: number) => (v < 0.06 ? 0 : Math.min(1, (v - 0.06) / 0.9));
const pick = (a: number, b: number) => (Math.abs(b) > Math.abs(a) ? b : a);
