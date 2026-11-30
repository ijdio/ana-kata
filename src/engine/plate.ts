// Plate and Beat types, and the runner that owns beat progression, the title card and the page turn.
import type { Audio } from './audio';
import type { Input } from './input';
import type { Renderer } from './render';
import type { Hint, UI } from './ui';

export interface Ctx {
  r: Renderer; input: Input; audio: Audio; ui: UI;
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
  minTime?: number;                             // seconds before done() is honoured (default 2.5)
}
export interface Plate<S> {
  id: string; numeral: string; title: string; epigraph?: { text: string; by: string };
  night?: boolean;
  init(c: Ctx): S;
  beats: Beat<S>[];
  update(s: S, c: Ctx): void;
  draw(s: S, c: Ctx): void;
  debug?(s: S): Record<string, unknown>;        // extra fields for window.__ak.state()
}
export type AnyPlate = Plate<any>;

const CARD_TIME = 4.2;   // seconds the title card stays unless A is pressed
const NEXT_DELAY = 1.4;  // seconds between a beat's chime and the next beat's text

export class PlateRunner<S = unknown> {
  readonly plate: Plate<S>;
  s: S;
  beat = 0;
  beatT = 0;           // seconds in the current beat
  complete = false;    // current beat's condition has held
  finished = false;    // all beats done: the plate is free play, A turns the page
  phase: 'card' | 'play' = 'play';
  private t = 0; private sinceDone = 0;
  onBeat: ((beat: number) => void) | null = null;
  onFinish: (() => void) | null = null;
  onTurn: (() => void) | null = null;

  constructor(plate: Plate<S>, c: Ctx, beat = 0, opts: { card?: boolean } = {}) {
    this.plate = plate;
    this.s = plate.init(c);
    this.beat = Math.max(0, Math.min(plate.beats.length - 1, beat));
    c.ui.clear();
    c.ui.corner(`<span class="sc">Plate ${plate.numeral}</span> · ${plate.title}`);
    plate.beats[this.beat]?.enter?.(this.s, c);
    if (opts.card ?? this.beat === 0) {
      this.phase = 'card';
      c.ui.title(plate.numeral, plate.title, plate.epigraph);
    } else this.show(c);
  }

  private show(c: Ctx): void {
    const b = this.plate.beats[this.beat];
    if (!b) return;
    c.ui.say(b.say);
    c.ui.margin(b.margin?.text ?? '', b.margin?.by);
    c.ui.hints(this.finished ? [...b.hints, { key: 'a', label: 'turn the page' }] : b.hints);
  }

  /** Jump to a beat (state is rebuilt by init + that beat's enter). */
  goto(beat: number, c: Ctx): void {
    this.s = this.plate.init(c);
    this.beat = Math.max(0, Math.min(this.plate.beats.length - 1, beat));
    this.beatT = 0; this.complete = false; this.finished = false; this.sinceDone = 0;
    this.plate.beats[this.beat]?.enter?.(this.s, c);
    if (this.phase === 'card') { this.phase = 'play'; c.ui.title(null); }
    this.show(c);
  }

  update(c: Ctx): void {
    this.t += c.dt;
    if (this.phase === 'card') {
      if (this.t > CARD_TIME || (this.t > 0.6 && c.input.pressed('a'))) {
        this.phase = 'play'; c.ui.title(null); this.show(c);
      }
      this.plate.update(this.s, c);
      return;
    }
    this.plate.update(this.s, c);
    const b = this.plate.beats[this.beat]!;
    this.beatT += c.dt;
    if (!this.complete && !this.finished) {
      if (this.beatT >= (b.minTime ?? 2.5) && b.done(this.s, c)) {
        this.complete = true; this.sinceDone = 0;
        c.audio.chime(this.beat);
      }
    } else if (this.complete && !this.finished) {
      this.sinceDone += c.dt;
      if (this.sinceDone >= NEXT_DELAY) {
        if (this.beat + 1 < this.plate.beats.length) {
          this.beat++; this.beatT = 0; this.complete = false;
          this.plate.beats[this.beat]!.enter?.(this.s, c);
          this.onBeat?.(this.beat);
        } else {
          this.finished = true;
          this.onFinish?.();
        }
        this.show(c);
      }
    } else if (this.finished && c.input.pressed('a')) {
      this.onTurn?.();
    }
  }

  draw(c: Ctx): void { this.plate.draw(this.s, c); }
}
