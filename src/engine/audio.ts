// Procedural sound: a just-intoned drone on D with four axis voices (x, y, z, w).
// - axis(i, cents) detunes voice i against its pure ratio: misalignment is heard as slow beating.
// - ana(v) opens (v > 0) or closes (v < 0) the voices' lowpass, bends the w voice by up to a pure fifth,
//   and pans it gently right (ana) or left (kata).
// - chime(degree) one soft two-partial glass tone from the pentatonic set; at most one per 4 s.
// Nothing here throws: without Web Audio, or with ?mute=1, every call is a no-op.

const D2 = 73.416;
const PENTA = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3];
const VOICE_RATIOS = [2, 3, 4, 5]; // 1/1, 3/2, 2/1, 5/2 above D3
const ATTACK = 1.6;

export interface Mood {
  level?: number;      // 0..1 overall drone level (default 0.7)
  voices?: number;     // how many axis voices sound, 0..4 (default 4)
  root?: number;       // ratio applied to the whole drone (1, 9/8, 3/2 …), glides
  bright?: number;     // 0..1 base filter opening (default 0.4)
}

export class Audio {
  private ctx: AudioContext | null = null;
  private disabled: boolean;
  private master!: GainNode;
  private filter!: BiquadFilterNode;
  private voices: { osc: OscillatorNode[]; gain: GainNode; pan: StereoPannerNode; base: number }[] = [];
  private drone: { osc: OscillatorNode; base: number }[] = [];
  private droneGain!: GainNode;
  private shimmer!: GainNode;
  private wet!: GainNode;
  private bus!: GainNode;
  private lastChime = -1e9;
  private lastDegree = -1;
  private pendingChime: number | null = null;
  private muted = false;
  private st: Required<Mood> = { level: 0.7, voices: 4, root: 1, bright: 0.4 };
  private anaV = 0;
  private nightT = 0;
  private sinceShift = 0;
  private nextShift = 120;

  constructor(opts: { mute?: boolean } = {}) {
    this.disabled = !!opts.mute || typeof window === 'undefined' || !('AudioContext' in window);
  }

  get running(): boolean { return !!this.ctx && this.ctx.state === 'running'; }

  /** Create or resume the context. Call from a user gesture (the runner does, on first input). */
  start(): void {
    if (this.disabled) return;
    try {
      if (!this.ctx) this.build();
      else if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch { this.disabled = true; this.ctx = null; }
  }

  private build(): void {
    const ctx = new AudioContext();
    this.ctx = ctx;
    const t = ctx.currentTime;
    this.master = ctx.createGain(); this.master.gain.value = 0;
    this.master.gain.setTargetAtTime(this.muted ? 0 : 0.5, t, ATTACK / 3);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.ratio.value = 3;
    this.master.connect(comp).connect(ctx.destination);

    // reverb: decaying, lowpassed noise impulse built at load (no files)
    const conv = ctx.createConvolver();
    const len = Math.floor(ctx.sampleRate * 2.5), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c); let lp = 0;
      for (let i = 0; i < len; i++) { lp += (Math.random() * 2 - 1 - lp) * 0.25; d[i] = lp * Math.pow(1 - i / len, 2.6); }
    }
    conv.buffer = ir;
    this.wet = ctx.createGain(); this.wet.gain.value = 0.25;
    const dry = ctx.createGain(); dry.gain.value = 0.75;
    const bus = ctx.createGain(); this.bus = bus;
    bus.connect(dry).connect(this.master);
    bus.connect(conv).connect(this.wet).connect(this.master);

    this.filter = ctx.createBiquadFilter(); this.filter.type = 'lowpass'; this.filter.Q.value = 0.5;
    this.filter.frequency.value = this.cutoff();
    this.filter.connect(bus);

    // drone: 1/1 and 3/2 low, breathing on incommensurate LFOs (23, 31, 47 s)
    this.droneGain = ctx.createGain(); this.droneGain.gain.value = 0;
    this.droneGain.gain.setTargetAtTime(0.16 * this.st.level, t, ATTACK);
    this.droneGain.connect(this.filter);
    [[1, 23], [1.5, 31], [2, 47]].forEach(([r, period]) => {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = D2 * r!;
      const g = ctx.createGain(); g.gain.value = r === 1 ? 0.6 : 0.3;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 1 / period!;
      const lg = ctx.createGain(); lg.gain.value = 0.18; lfo.connect(lg).connect(g.gain);
      o.connect(g).connect(this.droneGain); o.start(); lfo.start();
      this.drone.push({ osc: o, base: D2 * r! });
    });

    // four axis voices: sine + quiet triangle an octave up
    VOICE_RATIOS.forEach((r, i) => {
      const base = D2 * r;
      const gain = ctx.createGain(); gain.gain.value = 0;
      const pan = ctx.createStereoPanner(); pan.pan.value = [-0.35, 0.35, -0.15, 0.15][i]!;
      const a = ctx.createOscillator(); a.type = 'sine'; a.frequency.value = base;
      const b = ctx.createOscillator(); b.type = 'triangle'; b.frequency.value = base * 2;
      const bg = ctx.createGain(); bg.gain.value = 0.12;
      a.connect(gain); b.connect(bg).connect(gain);
      gain.connect(pan).connect(this.filter);
      a.start(); b.start();
      this.voices.push({ osc: [a, b], gain, pan, base });
    });
    this.applyVoices();

    // night shimmer: a high pure fifth, faint
    this.shimmer = ctx.createGain(); this.shimmer.gain.value = 0;
    [4, 6].forEach((r) => { const o = ctx.createOscillator(); o.frequency.value = D2 * r * 2; o.connect(this.shimmer); o.start(); });
    this.shimmer.connect(bus);
    this.night(this.nightT);
  }

  private cutoff(): number { return 500 + 1300 * this.st.bright + 1100 * this.anaV; } // stays under ~3 kHz

  private applyVoices(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.voices.forEach((v, i) => v.gain.gain.setTargetAtTime(i < this.st.voices ? 0.07 * this.st.level : 0, t, ATTACK / 2));
    this.droneGain.gain.setTargetAtTime(0.16 * this.st.level, t, ATTACK / 2);
  }

  mood(m: Mood): void {
    Object.assign(this.st, Object.fromEntries(Object.entries(m).filter(([, v]) => v !== undefined)));
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.applyVoices();
    this.retune(t);
    this.filter.frequency.setTargetAtTime(this.cutoff(), t, 0.6);
  }

  private retune(t: number): void {
    const r = this.st.root;
    for (const d of this.drone) d.osc.frequency.setTargetAtTime(d.base * r, t, 3);
    this.voices.forEach((v, i) => {
      const f = v.base * r * (i === 3 ? Math.pow(1.5, this.anaV) : 1);
      v.osc[0]!.frequency.setTargetAtTime(f, t, i === 3 ? 0.4 : 3);
      v.osc[1]!.frequency.setTargetAtTime(f * 2, t, i === 3 ? 0.4 : 3);
    });
  }

  /** Detune axis voice i (0..3 = x, y, z, w) by `cents` (clamped to ±6). 0 = pure, still. */
  axis(i: number, cents: number): void {
    const v = this.voices[i]; if (!v || !this.ctx) return;
    const c = Math.max(-6, Math.min(6, cents));
    const t = this.ctx.currentTime;
    v.osc[0]!.detune.setTargetAtTime(c, t, 0.25); v.osc[1]!.detune.setTargetAtTime(-c, t, 0.25);
  }

  /** Position along w, −1 (kata) .. +1 (ana). */
  ana(val: number): void {
    this.anaV = Math.max(-1, Math.min(1, val));
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.filter.frequency.setTargetAtTime(this.cutoff(), t, 0.3);
    this.voices[3]?.pan.pan.setTargetAtTime(this.anaV * 0.6, t, 0.4);
    this.retune(t);
  }

  /** A soft glass tone on pentatonic degree (0..4, higher wraps up an octave). At most one per 4 s; never the same twice. */
  chime(degree = 0): void {
    if (!this.ctx) return;
    let dg = Math.max(0, Math.floor(degree));
    if (dg === this.lastDegree) dg += 1;
    const now = this.ctx.currentTime;
    if (now - this.lastChime < 4) { this.pendingChime = dg; return; }
    this.lastChime = now; this.lastDegree = dg;
    const f = D2 * 8 * this.st.root * PENTA[dg % 5]! * Math.pow(2, Math.floor(dg / 5)); // around D5
    const g = this.ctx.createGain(); g.gain.value = 0;
    g.gain.setTargetAtTime(0.09, now, 0.06);
    g.gain.setTargetAtTime(0, now + 0.25, 0.9);
    [[1, 1], [2.76, 0.28]].forEach(([r, a]) => {
      const o = this.ctx!.createOscillator(); o.frequency.value = Math.min(2900, f * r!);
      const og = this.ctx!.createGain(); og.gain.value = a!;
      o.connect(og).connect(g); o.start(now); o.stop(now + 5);
    });
    const p = this.ctx.createStereoPanner(); p.pan.value = (Math.random() - 0.5) * 0.5;
    g.connect(p).connect(this.bus);
  }

  /** 0 = paper, 1 = night plate: more air, a faint high shimmer. */
  night(t: number): void {
    this.nightT = t;
    if (!this.ctx) return;
    const n = this.ctx.currentTime;
    this.wet.gain.setTargetAtTime(0.25 + 0.2 * t, n, 2);
    this.shimmer.gain.setTargetAtTime(0.012 * t, n, ATTACK);
  }

  mute(b: boolean): void {
    this.muted = b;
    if (!this.ctx) return;
    this.master.gain.setTargetAtTime(b ? 0 : 0.5, this.ctx.currentTime, 0.5);
  }

  /** Called by the runner every frame: releases a held chime and makes the slow chord shifts. */
  update(dt: number): void {
    if (!this.ctx) return;
    if (this.pendingChime !== null && this.ctx.currentTime - this.lastChime >= 4) {
      const d = this.pendingChime; this.pendingChime = null; this.chime(d);
    }
    this.sinceShift += dt;
    if (this.sinceShift > this.nextShift) {
      this.sinceShift = 0; this.nextShift = 90 + Math.random() * 90;
      this.st.root = this.st.root === 1 ? (Math.random() < 0.5 ? 9 / 8 : 3 / 4) : 1;
      this.retune(this.ctx.currentTime);
    }
  }
}
