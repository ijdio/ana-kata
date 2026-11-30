// Plate and Beat types, and the runner that owns beat progression, the title card and the page turn.
import type { Audio } from './audio';
import type { Haptics } from './haptics';
import type { Input } from './input';
import type { Renderer } from './render';
import type { Hint, UI } from './ui';

export interface Ctx {
  r: Renderer; input: Input; audio: Audio; haptics: Haptics; ui: UI;
  time: number;   // idle clock in seconds: use it for idle motion; it does not advance with ?still=1
  dt: number;     // real frame time in seconds (clamped to 0.1); use it for eased responses to input
  still: boolean; // ?still=1: freeze any idle motion not driven by time
}
export interface Beat<S> {
  id: string;
  say: string;                                  // ≤ 2 short sentences; *italic*, "quotes", -- and --- are typeset
  margin?: { text: string; by?: string };       // optional history in the margin
  hints: Hint[];                                // controls live in this beat (keys: a b x y lb rb lb/rb lt rt lt/rt ls rs dpad start)
  enter?(s: S, c: Ctx): void;                   // must set every piece of state this beat needs (beats can be jumped to)
  done(s: S, c: Ctx): boolean;                  // fulfilled by playing
  minTime?: number;                             // seconds before done() is honoured (default 1.5 + 0.25 s per word of `say`, max 9)
  free?: boolean;                               // free play: never done (done() is not called). As the last beat it is the plate's
                                                // free play: the runner leaves A to the plate and Start turns the page.
                                                // (Legacy: a last free beat with id 'close' keeps the old behaviour, A turns the page.)
}
export interface Plate<S> {
  id: string; numeral: string; title: string; epigraph?: { text: string; by: string };
  night?: boolean;
  /** Closing line. When the last non-free beat completes, the runner shows this line alone, centred, then offers
   *  "A: turn the page". Trailing free beats are then not entered. */
  close?: string;
  init(c: Ctx): S;
  beats: Beat<S>[];
  update(s: S, c: Ctx): void;
  draw(s: S, c: Ctx): void;
  debug?(s: S): Record<string, unknown>;        // extra fields for window.__ak.state()
}
export type AnyPlate = Plate<any>;

const NEXT_MIN = 1.8;    // seconds between the goal being met and the next beat's text (at least)
const NUDGE = 35;        // seconds in a beat before the main hint pulses once
const GO_ON = 90;        // seconds before a small "A: go on" offers to skip the beat
const CLOSE_A = 4.8;     // seconds the closing line stands alone before "A: turn the page" is offered
const START_HINT = 12;   // seconds into a free last beat before the Start hint appears

const words = (t: string) => (t.replace(/\*/g, '').match(/\S+/g) ?? []).length;
/** Seconds the current line must stay up before the next replaces it. */
export const holdTime = (say: string) => Math.min(14, 1 + 0.45 * words(say));
export const minTimeFor = (say: string) => Math.min(9, 1.5 + 0.25 * words(say));
export const cardTime = (ep?: { text: string }) => Math.min(9, Math.max(4, 1.5 + 0.35 * words(ep?.text ?? '')));

export class PlateRunner<S = unknown> {
  readonly plate: Plate<S>;
  s: S;
  beat = 0;
  beatT = 0;           // seconds in the current beat
  lineT = 0;           // seconds since the current beat's narration appeared
  complete = false;    // current beat's condition has held
  finished = false;    // all goals met: free play, A (or Start, see startLeads) turns the page
  phase: 'card' | 'play' | 'close' = 'play';
  private t = 0; private doneT = 0; private skipped = false; private waitT = 0; private closeT = 0; private freeT = 0;
  private nudged = false; private goOn = false;
  onBeat: ((beat: number) => void) | null = null;
  onFinish: (() => void) | null = null;
  onTurn: (() => void) | null = null;

  constructor(plate: Plate<S>, c: Ctx, beat = 0, opts: { card?: boolean } = {}) {
    this.plate = plate;
    this.s = plate.init(c);
    this.beat = Math.max(0, Math.min(plate.beats.length - 1, beat));
    c.ui.clear();
    c.ui.corner(`<span class="sc">Plate ${plate.numeral}</span> · ${plate.title}`);
    this.enter(c);
    if (opts.card ?? this.beat === 0) {
      this.phase = 'card';
      c.ui.title(plate.numeral, plate.title, plate.epigraph);
    } else this.show(c);
  }

  private get last(): Beat<S> { return this.plate.beats[this.plate.beats.length - 1]!; }
  /** The last beat is free play that does not use the old 'close' id: A belongs to the plate, Start leads on. */
  get startLeads(): boolean { return this.finished && this.phase === 'play' && !!this.last.free && this.last.id !== 'close'; }
  private get goalEnd(): number { let k = this.plate.beats.length - 1; while (k > 0 && this.plate.beats[k]!.free) k--; return k; }

  private show(c: Ctx): void {
    const b = this.plate.beats[this.beat];
    if (!b) return;
    this.lineT = 0;
    c.ui.say(b.say);
    c.ui.margin(b.margin?.text ?? '', b.margin?.by, 1500);
    c.ui.hints(this.hintList(b));
  }

  private hintList(b: Beat<S>): Hint[] {
    if (this.phase === 'close') return this.closeT > CLOSE_A ? [{ key: 'a', label: 'turn the page', main: true }] : [];
    if (this.finished) {
      if (this.startLeads) return this.freeT > START_HINT ? [...b.hints, { key: 'start', label: 'turn the page' }] : b.hints;
      return [...b.hints, { key: 'a', label: 'turn the page' }];
    }
    return this.goOn ? [...b.hints, { key: 'a', label: 'go on', main: true }] : b.hints;
  }

  private enter(c: Ctx): void {
    const b = this.plate.beats[this.beat]!;
    this.beatT = 0; this.lineT = 0; this.complete = false; this.doneT = 0; this.waitT = 0; this.skipped = false;
    this.nudged = false; this.goOn = false;
    c.input.latch();
    c.ui.resetUse();
    b.enter?.(this.s, c);
    if (b.free && this.beat === this.plate.beats.length - 1 && !this.finished) { this.finished = true; this.freeT = 0; this.onFinish?.(); }
  }

  /** Jump to a beat (state is rebuilt by init + that beat's enter). */
  goto(beat: number, c: Ctx): void {
    this.s = this.plate.init(c);
    this.beat = Math.max(0, Math.min(this.plate.beats.length - 1, beat));
    this.finished = false; this.phase = 'play'; c.ui.closing(null);
    this.enter(c);
    c.ui.title(null);
    this.show(c);
  }

  /** The player leaves the plate (A on "turn the page", or Start in a free last beat). */
  turn(): void { this.onTurn?.(); }

  update(c: Ctx): void {
    this.t += c.dt;
    if (this.phase === 'card') {
      if (this.t > cardTime(this.plate.epigraph) || (this.t > 0.6 && c.input.pressed('a'))) {
        this.phase = 'play'; c.input.latch(); c.ui.title(null); this.show(c);
      }
      this.plate.update(this.s, c);
      return;
    }
    this.plate.update(this.s, c);

    if (this.phase === 'close') {
      const was = this.closeT; this.closeT += c.dt;
      if (was <= CLOSE_A && this.closeT > CLOSE_A) c.ui.hints(this.hintList(this.plate.beats[this.beat]!));
      if (this.closeT > CLOSE_A && c.input.pressed('a')) this.turn();
      return;
    }

    const b = this.plate.beats[this.beat]!;
    this.beatT += c.dt; this.lineT += c.dt;
    if (!this.complete && !this.finished) {
      if (this.beatT > NUDGE && !this.nudged) { this.nudged = true; c.ui.pulseHints(); }
      if (this.beatT > GO_ON && !this.goOn) { this.goOn = true; c.ui.hints(this.hintList(b)); }
      const skip = this.goOn && c.input.pressed('a');
      if (skip || (!b.free && this.beatT >= (b.minTime ?? minTimeFor(b.say)) && b.done(this.s, c))) {
        this.complete = true; this.doneT = 0; this.skipped = skip;
        if (!skip) c.audio.chime(this.beat);   // the chime is immediate; the words wait
      }
    } else if (this.complete && !this.finished) {
      this.doneT += c.dt;
      const ready = this.skipped ? this.doneT >= 0.5 : this.doneT >= NEXT_MIN && this.lineT >= holdTime(b.say);
      // do not swap the words under a thumb that is busy (at most 2 s extra)
      const busy = Math.hypot(c.input.lx, c.input.ly) > 0.3 || Math.hypot(c.input.rx, c.input.ry) > 0.3 || c.input.lt > 0.3 || c.input.rt > 0.3;
      if (ready && busy && this.waitT < 2) { this.waitT += c.dt; return; }
      if (ready) this.advance(c);
    } else if (this.finished) {
      if (this.startLeads) {
        const was = this.freeT; this.freeT += c.dt;
        if (was <= START_HINT && this.freeT > START_HINT) c.ui.hints(this.hintList(b));
      } else if (c.input.pressed('a')) this.turn();
    }
  }

  private advance(c: Ctx): void {
    if (this.plate.close && this.beat === this.goalEnd) {
      this.finished = true; this.phase = 'close'; this.closeT = 0;
      c.input.latch();
      c.haptics.swell();
      this.onFinish?.();
      c.ui.hints([]);
      c.ui.closing(this.plate.close);
      return;
    }
    if (this.beat + 1 < this.plate.beats.length) {
      this.beat++;
      this.enter(c);
      this.onBeat?.(this.beat);
    } else {
      this.finished = true;
      c.haptics.swell();
      this.onFinish?.();
    }
    this.show(c);
  }

  draw(c: Ctx): void { this.plate.draw(this.s, c); }
}
