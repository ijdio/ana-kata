// Gentle gamepad rumble through the Gamepad API (dual-rumble). Feature-detected, never throws, off with ?haptics=0.
// Starting values come from research/r3-sound-haptics.md; they need tuning on the device.

type Effect = { duration: number; strongMagnitude: number; weakMagnitude: number };

class Haptics {
  private off: boolean;
  private last = -1e9;
  private fails = 0;
  private timers: number[] = [];

  constructor() {
    let off = typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function';
    try { if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('haptics') === '0') off = true; } catch { /* ignore */ }
    this.off = off;
  }

  private play(e: Effect, gap = 120): void {
    if (this.off || (typeof document !== 'undefined' && document.visibilityState !== 'visible')) return;
    const now = performance.now();
    if (now - this.last < gap) return;
    try {
      for (const g of navigator.getGamepads()) {
        const a = g?.vibrationActuator;
        if (!a || typeof a.playEffect !== 'function') continue;
        const eff = (a as { effects?: readonly string[] }).effects;
        if (eff && !eff.includes('dual-rumble')) continue;
        this.last = now;
        a.playEffect('dual-rumble', { startDelay: 0, ...e })
          .then(() => { this.fails = 0; }, () => { if (++this.fails >= 3) this.off = true; });
        return;
      }
    } catch { /* never throw into the render loop */ }
  }

  /** A wall: a soft low pat. */
  thud(): void { this.play({ duration: 90, strongMagnitude: 0.35, weakMagnitude: 0.08 }); }
  /** A quarter turn landing: a light click on the small motor. */
  tick(): void { this.play({ duration: 35, strongMagnitude: 0, weakMagnitude: 0.45 }); }
  /** A plate completing: a slow rise and fall, ~420 ms. */
  swell(): void {
    if (this.off) return;
    for (const id of this.timers) clearTimeout(id);
    this.timers = [0.04, 0.08, 0.12, 0.16, 0.2, 0.14].map((w, i) =>
      window.setTimeout(() => this.play({ duration: 70, strongMagnitude: w * 0.4, weakMagnitude: w }, 0), i * 70));
  }
}

export const haptics = new Haptics();
export type { Haptics };
