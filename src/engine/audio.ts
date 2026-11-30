// Procedural sound: a just-intoned drone on D with four axis voices (x, y, z, w), tuned for small speakers.
// - The drone is harmonics 2-5 of D2 (the pitch is heard from the overtones); D2 itself is a faint sine for headphones.
// - axis(i, cents) detunes voice i against a quiet pure reference partner: misalignment beats slowly, alignment stills.
// - ana(v) opens (v > 0) or closes (v < 0) the voices' lowpass (exponential, floored: never silent), bends the
//   w voice by up to a pure fifth, and pans it gently right (ana) or left (kata).
// - chime(degree) a struck small glass from the pentatonic set; at most one per 4 s (beat chimes).
// - tick() / thud() / print(n): short quiet event sounds plates may call freely (each rate-limited, ~80 ms).
// Output: master -> highpass 80 Hz -> compressor -> limiter -> destination.
// Nothing here throws: without Web Audio, or with ?mute=1, every call is a no-op.

const D2 = 73.416;
const PENTA = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3];
const ROOTS = [1, 9 / 8, 5 / 4, 4 / 3, 3 / 4, 5 / 6]; // tonal centres: all just-intoned relatives of D
const VOICE_RATIOS = [4, 6, 8, 10]; // 4:6:8:10 above D2: 294, 440, 587, 734 Hz
const ATTACK = 1.6;
const GAP = 0.08;                   // min seconds between events of one kind
const FIFTH_CENTS = 1200 * Math.log2(1.5);
// level knobs (linear)
const MASTER = 0.8, DRONE = 0.08, VOICE = 0.06, SUB = 0.015, REF = 0.3, SHIMMER = 0.012;

export interface Mood {
  level?: number;      // 0..1 overall drone level (default 0.7)
  voices?: number;     // how many axis voices sound, 0..4 (default 4)
  root?: number;       // ratio applied to the whole drone (1, 9/8, 3/2 …), glides
  bright?: number;     // 0..1 base filter opening (default 0.4)
}

interface Voice {
  main: OscillatorNode; oct: OscillatorNode; ref: OscillatorNode;
  gain: GainNode; pan: StereoPannerNode; base: number;
  appliedDet: number; appliedRef: number; appliedPan: number;
}

export class Audio {
  private ctx: AudioContext | null = null;
  private disabled: boolean;
  private master!: GainNode;
  private filter!: BiquadFilterNode;
  private voices: Voice[] = [];
  private drone: { osc: OscillatorNode; base: number }[] = [];
  private droneGain!: GainNode;
  private shimmer!: GainNode;
  private wet!: GainNode;
  private bus!: GainNode;
  private noise!: AudioBuffer;
  private lastChime = -1e9;
  private lastDegree = -1;
  private pendingChime: number | null = null;
  private last: Record<string, number> = {};
  private muted = false;
  private st: Required<Mood> = { level: 0.7, voices: 4, root: 1, bright: 0.4 };
  private rootIdx = 0;
  private anaV = 0;          // target set by the plates
  private anaCur = 0;         // smoothed in JS
  private cents = [0, 0, 0, 0];
  private centsCur = [0, 0, 0, 0];
  private cutApplied = 0;
  private flushT = 0;
  private nightT = 0;
  private sinceShift = 0;
  private nextShift = 120;

  constructor(opts: { mute?: boolean } = {}) {
    this.disabled = !!opts.mute || typeof window === 'undefined' || !('AudioContext' in window);
    if (!this.disabled && typeof document !== 'undefined') {
      // keep trying to unlock: any input retries resume() until the context runs
      const kick = () => { if (!this.running) this.start(); };
      for (const e of ['pointerdown', 'keydown', 'touchend', 'click']) document.addEventListener(e, kick, { capture: true, passive: true });
    }
  }

  get running(): boolean { return !!this.ctx && this.ctx.state === 'running'; }

  /** Create or resume the context. Call from a user gesture (the runner does, on first input). Safe to call repeatedly. */
  start(): void {
    if (this.disabled) return;
    try {
      if (!this.ctx) this.build();
      else if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {});
    } catch { this.disabled = true; this.ctx = null; }
  }

  private cutoff(): number {
    return Math.max(450, Math.min(3000, 1000 * Math.pow(2, this.st.bright * 1.2 + 1.3 * this.anaCur)));
  }

  private build(): void {
    const ctx = new AudioContext({ latencyHint: 'playback' });
    this.ctx = ctx;
    ctx.addEventListener('statechange', () => {
      if (ctx.state !== 'running' && ctx.state !== 'closed') void ctx.resume().catch(() => {});
    });
    const t = ctx.currentTime;
    this.master = ctx.createGain(); this.master.gain.value = 0;
    this.master.gain.setTargetAtTime(this.muted ? 0 : MASTER, t, ATTACK / 3);
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 80; hp.Q.value = 0.7;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 3;
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.003; lim.release.value = 0.1;
    this.master.connect(hp).connect(comp).connect(lim).connect(ctx.destination);

    // reverb: pre-delayed, decaying, darkening noise impulse built at load (no files); highpassed so it never fills the lows
    const conv = ctx.createConvolver();
    const len = Math.floor(ctx.sampleRate * 2.5), pre = Math.floor(ctx.sampleRate * 0.02);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c); let lp = 0, hpS = 0;
      for (let i = pre; i < len; i++) {
        const x = (i - pre) / (len - pre);
        lp += (Math.random() * 2 - 1 - lp) * (0.5 - 0.42 * x);
        hpS += (lp - hpS) * 0.02; // slow one-pole: subtract to remove the lows
        d[i] = (lp - hpS) * Math.pow(1 - x, 2.6);
      }
    }
    conv.buffer = ir;
    this.wet = ctx.createGain(); this.wet.gain.value = 0.25;
    const dry = ctx.createGain(); dry.gain.value = 0.75;
    const bus = ctx.createGain(); this.bus = bus;
    bus.connect(dry).connect(this.master);
    bus.connect(conv).connect(this.wet).connect(this.master);

    // shared noise for transients
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const nd = this.noise.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

    this.filter = ctx.createBiquadFilter(); this.filter.type = 'lowpass'; this.filter.Q.value = 0.5;
    this.cutApplied = this.cutoff();
    this.filter.frequency.value = this.cutApplied;
    this.filter.connect(bus);
    // slow wander of the cutoff, 61 s
    const clfo = ctx.createOscillator(); clfo.frequency.value = 1 / 61;
    const clg = ctx.createGain(); clg.gain.value = 90; clfo.connect(clg).connect(this.filter.frequency); clfo.start();

    // drone: faint D2 for headphones, then harmonics 2-5; each breathes on its own incommensurate LFO
    this.droneGain = ctx.createGain(); this.droneGain.gain.value = 0;
    this.droneGain.connect(this.filter);
    [[1, SUB / DRONE, 0], [2, 0.5, 23], [3, 0.35, 31], [4, 0.25, 47], [5, 0.15, 59]].forEach(([h, a, period]) => {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = D2 * h!;
      const g = ctx.createGain(); g.gain.value = a!;
      if (period) {
        const lfo = ctx.createOscillator(); lfo.frequency.value = 1 / period;
        const lg = ctx.createGain(); lg.gain.value = a! * 0.35; lfo.connect(lg).connect(g.gain); lfo.start();
      }
      o.connect(g).connect(this.droneGain); o.start();
      this.drone.push({ osc: o, base: D2 * h! });
    });

    // four axis voices: sine + quiet sine octave, plus a quiet pure reference partner to beat against
    const lfoPeriods = [37, 43, 53, 67];
    VOICE_RATIOS.forEach((r, i) => {
      const base = D2 * r;
      const gain = ctx.createGain(); gain.gain.value = 0;
      const stage = ctx.createGain(); stage.gain.value = 1; // slow level wander
      const lfo = ctx.createOscillator(); lfo.frequency.value = 1 / lfoPeriods[i]!;
      const lg = ctx.createGain(); lg.gain.value = 0.25; lfo.connect(lg).connect(stage.gain); lfo.start();
      const pan = ctx.createStereoPanner(); pan.pan.value = [-0.35, 0.35, -0.15, 0.15][i]!;
      const main = ctx.createOscillator(), oct = ctx.createOscillator(), ref = ctx.createOscillator();
      main.frequency.value = base; oct.frequency.value = base * 2; ref.frequency.value = base;
      const og = ctx.createGain(); og.gain.value = 0.12;
      const rg = ctx.createGain(); rg.gain.value = REF;
      main.connect(stage); oct.connect(og).connect(stage); ref.connect(rg).connect(stage);
      stage.connect(gain).connect(pan).connect(this.filter);
      main.start(); oct.start(); ref.start();
      this.voices.push({ main, oct, ref, gain, pan, base, appliedDet: 0, appliedRef: 0, appliedPan: pan.pan.value });
    });
    this.applyVoices();
    this.applyDetune(true);

    // night shimmer: a high pure fifth, faint
    this.shimmer = ctx.createGain(); this.shimmer.gain.value = 0;
    [4, 6].forEach((r) => { const o = ctx.createOscillator(); o.frequency.value = D2 * r * 4; o.connect(this.shimmer); o.start(); });
    this.shimmer.connect(bus);
    this.night(this.nightT);
  }

  private applyVoices(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.voices.forEach((v, i) => v.gain.gain.setTargetAtTime(i < this.st.voices ? VOICE * this.st.level : 0, t, ATTACK / 2));
    this.droneGain.gain.setTargetAtTime(DRONE * this.st.level, t, ATTACK / 2);
  }

  mood(m: Mood): void {
    Object.assign(this.st, Object.fromEntries(Object.entries(m).filter(([, v]) => v !== undefined)));
    if (!this.ctx) return;
    this.applyVoices();
    this.retune(this.ctx.currentTime);
    this.cutApplied = 0; // force a cutoff refresh on the next flush
  }

  /** Base pitches follow the tonal centre (rare: slow glide). */
  private retune(t: number): void {
    const r = this.st.root;
    for (const d of this.drone) d.osc.frequency.setTargetAtTime(d.base * r, t, 3);
    for (const v of this.voices) {
      for (const [o, k] of [[v.main, 1], [v.oct, 2], [v.ref, 1]] as const) o.frequency.setTargetAtTime(v.base * r * k, t, 3);
    }
  }

  /** Detune, ref and pan from the JS-smoothed state; only touches a param when it moved enough. */
  private applyDetune(force = false): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.voices.forEach((v, i) => {
      const bend = i === 3 ? FIFTH_CENTS * this.anaCur : 0;
      const det = this.centsCur[i]! + bend;
      if (force || Math.abs(det - v.appliedDet) > 0.04) {
        v.main.detune.setTargetAtTime(det, t, 0.06); v.oct.detune.setTargetAtTime(det, t, 0.06); v.appliedDet = det;
      }
      if (force || Math.abs(bend - v.appliedRef) > 0.5) { v.ref.detune.setTargetAtTime(bend, t, 0.06); v.appliedRef = bend; }
    });
    const w = this.voices[3];
    if (w) {
      const p = this.anaCur * 0.6;
      if (force || Math.abs(p - w.appliedPan) > 0.01) { w.pan.pan.setTargetAtTime(p, t, 0.1); w.appliedPan = p; }
    }
    const c = this.cutoff();
    if (force || Math.abs(c / this.cutApplied - 1) > 0.005) { this.filter.frequency.setTargetAtTime(c, t, 0.15); this.cutApplied = c; }
  }

  /** Detune axis voice i (0..3 = x, y, z, w) by `cents` (clamped to ±6). 0 = pure, still. Cheap to call every frame. */
  axis(i: number, cents: number): void {
    if (i < 0 || i > 3) return;
    this.cents[i] = Math.max(-6, Math.min(6, cents));
  }

  /** Position along w, −1 (kata) .. +1 (ana). Cheap to call every frame. */
  ana(val: number): void {
    this.anaV = Math.max(-1, Math.min(1, val));
  }

  private quiet(kind: string, gap = GAP): boolean {
    const now = this.ctx!.currentTime;
    if (now - (this.last[kind] ?? -1e9) < gap) return true;
    this.last[kind] = now; return false;
  }

  /** Percussive envelope: fast linear attack, exponential-ish decay (tau), returns the gain node. */
  private env(t: number, peak: number, att: number, tau: number, to: AudioNode): GainNode {
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + att);
    g.gain.setTargetAtTime(0, t + att, tau);
    g.connect(to); return g;
  }

  private tone(f: number, t: number, dur: number, to: AudioNode, type: OscillatorType = 'sine'): OscillatorNode {
    const o = this.ctx!.createOscillator(); o.type = type; o.frequency.value = f; o.connect(to); o.start(t); o.stop(t + dur); return o;
  }

  private burst(t: number, dur: number, type: BiquadFilterType, freq: number, q: number, peak: number, tau: number, to: AudioNode): void {
    const ctx = this.ctx!;
    const s = ctx.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    s.connect(f).connect(this.env(t, peak, 0.002, tau, to));
    s.start(t, Math.random() * 0.5); s.stop(t + dur);
  }

  /** A struck small glass on pentatonic degree (0..4, higher wraps up an octave). At most one per 4 s; never the same twice. */
  chime(degree = 0): void {
    if (!this.ctx) return;
    let dg = Math.max(0, Math.floor(degree));
    if (dg === this.lastDegree) dg += 1;
    const now = this.ctx.currentTime;
    if (now - this.lastChime < 4) { this.pendingChime = dg; return; }
    this.lastChime = now; this.lastDegree = dg;
    const f = D2 * 8 * this.st.root * PENTA[dg % 5]! * Math.pow(2, Math.floor(dg / 5)); // around D5
    const p = this.ctx.createStereoPanner(); p.pan.value = (Math.random() - 0.5) * 0.5;
    p.connect(this.bus);
    // partials: ratio, level, decay tau, cents offset
    [[1, 1, 1.1, 0], [2.76, 0.35, 0.5, 4], [5.4, 0.1, 0.2, -3]].forEach(([r, a, tau, c]) => {
      const fr = f * r!;
      if (fr > 3400) return;
      const o = this.tone(fr, now, 7, this.env(now, 0.27 * a!, 0.008, tau!, p));
      o.detune.value = c!;
    });
    this.burst(now, 0.05, 'bandpass', Math.min(3000, f * 3), 1, 0.012, 0.006, p);
  }

  /** A quarter turn landing: a tiny dry glass tick. */
  tick(): void {
    if (!this.ctx || this.quiet('tick')) return;
    const t = this.ctx.currentTime, f = D2 * 12 * this.st.root;
    this.tone(f, t, 0.5, this.env(t, 0.3, 0.002, 0.035, this.bus));
    this.tone(f * 2.76, t, 0.3, this.env(t, 0.02, 0.002, 0.015, this.bus));
    this.burst(t, 0.03, 'bandpass', 2400, 1, 0.025, 0.006, this.bus);
  }

  /** Touching a wall: a soft felt pat (pitch drop, short noise); audible through overtones on small speakers. */
  thud(intensity = 1): void {
    if (!this.ctx || this.quiet('thud')) return;
    const t = this.ctx.currentTime, k = Math.max(0.3, Math.min(1, intensity));
    const o = this.tone(200 * 1.4, t, 0.5, this.env(t, 0.3 * k, 0.003, 0.07, this.bus), 'triangle');
    o.frequency.setTargetAtTime(200, t, 0.025);
    this.burst(t, 0.1, 'lowpass', 700, 0.7, 0.08 * k, 0.025, this.bus);
  }

  /** Ink landing (the n-th print): a soft dab whose pitch rises gently with n. */
  print(n = 0): void {
    if (!this.ctx || this.quiet('print')) return;
    const t = this.ctx.currentTime, dg = Math.max(0, Math.min(9, Math.floor(n)));
    const f = D2 * 8 * this.st.root * PENTA[dg % 5]! * Math.pow(2, Math.floor(dg / 5));
    this.tone(f, t, 0.6, this.env(t, 0.28, 0.004, 0.09, this.bus));
    this.burst(t, 0.08, 'bandpass', 2600, 0.8, 0.03, 0.02, this.bus);
  }

  /** 0 = paper, 1 = night plate: more air, a faint high shimmer. */
  night(t: number): void {
    this.nightT = t;
    if (!this.ctx) return;
    const n = this.ctx.currentTime;
    this.wet.gain.setTargetAtTime(0.25 + 0.2 * t, n, 2);
    this.shimmer.gain.setTargetAtTime(SHIMMER * t, n, ATTACK);
  }

  mute(b: boolean): void {
    this.muted = b;
    if (!this.ctx) return;
    this.master.gain.setTargetAtTime(b ? 0 : MASTER, this.ctx.currentTime, 0.5);
  }

  /** Called by the runner every frame: smooths ana/axis in JS, releases a held chime, makes the slow tonal-centre moves. */
  update(dt: number): void {
    if (this.ctx) {
      // JS smoothing; params are touched at most every 50 ms and only when they moved
      const ka = 1 - Math.exp(-dt / 0.25), kc = 1 - Math.exp(-dt / 0.2);
      this.anaCur += (this.anaV - this.anaCur) * ka;
      if (Math.abs(this.anaV - this.anaCur) < 1e-4) this.anaCur = this.anaV;
      for (let i = 0; i < 4; i++) {
        this.centsCur[i]! += (this.cents[i]! - this.centsCur[i]!) * kc;
        if (Math.abs(this.cents[i]! - this.centsCur[i]!) < 1e-3) this.centsCur[i] = this.cents[i]!;
      }
      this.flushT += dt;
      if (this.flushT >= 0.05) { this.flushT = 0; this.applyDetune(); }

      if (this.pendingChime !== null && this.ctx.currentTime - this.lastChime >= 4) {
        const d = this.pendingChime; this.pendingChime = null; this.chime(d);
      }
      this.sinceShift += dt;
      if (this.sinceShift > this.nextShift) {
        this.sinceShift = 0; this.nextShift = 90 + Math.random() * 90;
        this.shiftRoot();
      }
    }
  }

  /** Random walk over the just-intoned centres, never the same twice running. */
  private shiftRoot(): void {
    let k = this.rootIdx;
    while (k === this.rootIdx) k = Math.floor(Math.random() * ROOTS.length);
    this.rootIdx = k; this.st.root = ROOTS[k]!;
    if (this.ctx) this.retune(this.ctx.currentTime);
  }

  /** Dev/test: jump the tonal centre now. */
  debugShift(): void { this.shiftRoot(); }
}
