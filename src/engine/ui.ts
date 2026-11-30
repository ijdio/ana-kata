// DOM overlay: title cards, narration, marginalia, control hints, following labels, full pages.
// Text goes through smart(): curly quotes, dashes, ellipses, *italic*, and the words "ana"/"kata"
// set in their colours (ana solid, kata with a dotted rule) so the two are never told apart by hue alone.
import type { Input } from './input';

/** `main: true` marks the one control that matters in the beat: the 35 s nudge pulses only those. */
export interface Hint { key: string; label: string; main?: boolean }
export type LabelTone = 'ink' | 'soft' | 'ana' | 'kata' | 'gold';

const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);

/** Typographer's quotes and dashes; *italic*; ana/kata coloured. Returns HTML. */
export function smart(text: string, opts: { anaKata?: boolean } = {}): string {
  let s = esc(text)
    .replace(/\.\.\./g, '…')
    .replace(/---/g, '—').replace(/--/g, '–')
    .replace(/(^|[\s([{—–])"/g, '$1“').replace(/"/g, '”')
    .replace(/(^|[\s([{—–])'/g, '$1‘').replace(/'/g, '’')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>');
  if (opts.anaKata !== false) s = s.replace(/\b(ana|kata)\b/gi, (m) => `<span class="${m.toLowerCase()}">${m}</span>`);
  // keep the last two words together (no widows)
  s = s.replace(/ (\S+)$/, ' $1');
  return s;
}

// ---------------------------------------------------------------------------------------------- glyphs
// Drawn controller and keyboard glyphs, as inline SVG in the current text colour.
const svg = (w: number, body: string) =>
  `<svg class="glyph" viewBox="0 0 ${w} 28" aria-hidden="true">${body}</svg>`;
const T = (x: number, y: number, s: string, size = 11) =>
  `<text x="${x}" y="${y}" font-size="${size}" text-anchor="middle" dominant-baseline="central">${s}</text>`;
const face = (l: string) => svg(28, `<circle cx="14" cy="14" r="11"/>${T(14, 14.5, l, 12)}`);
const bumper = (l: string) => svg(36, `<path d="M4 20 V12 Q4 7 10 7 H26 Q32 7 32 12 V20 Z"/>${T(18, 14.5, l, 10)}`);
const trigger = (l: string, tone: string) => svg(30, `<path class="${tone}" d="M6 23 V10 Q6 4 15 4 Q24 4 24 10 V23 Z"/>${T(15, 15, l, 10)}`);
const stickG = (l: string) => svg(30, `<circle cx="15" cy="14" r="11"/><circle cx="15" cy="14" r="6" class="thin"/>${T(15, 14.5, l, 9)}` +
  `<path class="thin" d="M15 0.5 l-2 2 h4z M15 27.5 l-2 -2 h4z M1.5 14 l2 -2 v4z M28.5 14 l-2 -2 v4z"/>`);
const dpad = () => svg(28, `<path d="M10.5 3 H17.5 V10.5 H25 V17.5 H17.5 V25 H10.5 V17.5 H3 V10.5 H10.5 Z"/>`);
const startG = () => svg(30, `<rect x="4" y="7" width="22" height="14" rx="7"/><path class="thin" d="M10 11.5 H20 M10 14 H20 M10 16.5 H20"/>`);
const cap = (l: string, tone = '') => {
  const w = Math.max(26, 12 + l.length * 7.4);
  return svg(w, `<rect class="${tone}" x="1.5" y="3" width="${w - 3}" height="22" rx="4"/><path class="thin" d="M4 22.5 H${w - 4}"/>${T(w / 2, 13.5, l, 11)}`);
};
const PAD: Record<string, () => string> = {
  a: () => face('A'), b: () => face('B'), x: () => face('X'), y: () => face('Y'),
  lb: () => bumper('LB'), rb: () => bumper('RB'), 'lb/rb': () => bumper('LB') + bumper('RB'),
  lt: () => trigger('LT', 'kata'), rt: () => trigger('RT', 'ana'), 'lt/rt': () => trigger('LT', 'kata') + trigger('RT', 'ana'),
  ls: () => stickG('L'), rs: () => stickG('R'), dpad, updown: dpad, start: startG, select: startG,
};
const KEYS: Record<string, () => string> = {
  a: () => cap('Space'), b: () => cap('⌫'), x: () => cap('X'), y: () => cap('R'),
  lb: () => cap('['), rb: () => cap(']'), 'lb/rb': () => cap('[') + cap(']'),
  lt: () => cap('Q', 'kata'), rt: () => cap('E', 'ana'), 'lt/rt': () => cap('Q', 'kata') + cap('E', 'ana'),
  ls: () => cap('W') + cap('A') + cap('S') + cap('D'), rs: () => cap('←') + cap('↑') + cap('↓') + cap('→'),
  dpad: () => cap('I') + cap('J') + cap('K') + cap('L'), updown: () => cap('↑') + cap('↓'), start: () => cap('Esc'), select: () => cap('Tab'),
};
/** Glyph HTML for a hint key: a b x y lb rb lb/rb lt rt lt/rt ls rs dpad updown start. */
export function glyph(key: string, device: 'pad' | 'keys'): string {
  const f = (device === 'pad' ? PAD : KEYS)[key];
  return f ? f() : cap(key);
}

// ---------------------------------------------------------------------------------------------- UI
export class UI {
  readonly root: HTMLElement;
  private input: Input | null;
  private card: HTMLElement; private sayEls: HTMLElement[]; private sayIdx = 0; private sayText = '';
  private marginEl: HTMLElement; private marginKey = '';
  private hintEl: HTMLElement; private hintKey = ''; private hintList: Hint[] = []; private hintDevice = '';
  private useAt: (number | undefined)[] = []; private used: boolean[] = [];
  private closerEl: HTMLElement;
  private labelLayer: HTMLElement; private labels = new Map<string, { el: HTMLElement; text: string; seen: boolean }>();
  private frames = new Map<string, { el: HTMLElement; key: string; seen: boolean }>();
  private pageEl: HTMLElement; private pageCur: HTMLElement | null = null;
  private cornerEl: HTMLElement;

  constructor(root: HTMLElement, input: Input | null = null) {
    this.root = root; this.input = input;
    root.innerHTML = `
      <div class="labels"></div>
      <div class="corner"></div>
      <aside class="margin"></aside>
      <div class="say"><p></p><p></p></div>
      <nav class="hints"></nav>
      <div class="pages"></div>
      <section class="card"></section>
      <section class="closer"><p></p></section>`;
    const q = (s: string) => root.querySelector(s) as HTMLElement;
    this.card = q('.card'); this.marginEl = q('.margin'); this.hintEl = q('.hints');
    this.labelLayer = q('.labels'); this.pageEl = q('.pages'); this.cornerEl = q('.corner'); this.closerEl = q('.closer');
    this.sayEls = Array.from(root.querySelectorAll('.say p')) as HTMLElement[];
  }

  /** The title card: "Plate IV", the title, an optional epigraph. title(null) fades it away. */
  title(numeral: string | null, title = '', epigraph?: { text: string; by: string } | string): void {
    if (numeral === null) { this.card.classList.remove('on'); return; }
    const ep = typeof epigraph === 'string' ? { text: epigraph, by: '' } : epigraph;
    this.card.innerHTML = `
      <div class="numeral">${numeral ? `Plate ${esc(numeral)}` : ''}</div>
      <h1>${smart(title, { anaKata: false })}</h1>
      <div class="rule"><span></span><i></i><span></span></div>
      ${ep ? `<blockquote><p>${smart(ep.text, { anaKata: false })}</p>${ep.by ? `<cite>${smart(ep.by, { anaKata: false })}</cite>` : ''}</blockquote>` : ''}`;
    this.card.classList.add('on');
  }
  get titleShown(): boolean { return this.card.classList.contains('on'); }

  /** Narration, bottom centre; crossfades from the previous line. '' fades it out. */
  say(text: string): void {
    if (text === this.sayText) return;
    this.sayText = text;
    const old = this.sayEls[this.sayIdx]!; old.classList.remove('on');
    this.sayIdx ^= 1;
    const el = this.sayEls[this.sayIdx]!;
    el.innerHTML = smart(text);
    if (text) el.classList.add('on');
  }

  /** A small italic historical note in the right margin; '' clears it. */
  margin(text: string, by?: string, delay = 0): void {
    const key = text + '|' + (by ?? '');
    if (key === this.marginKey) return;
    this.marginKey = key;
    this.marginEl.classList.remove('on');
    const show = () => {
      if (this.marginKey !== key) return;
      this.marginEl.innerHTML = text ? `<p>${smart(text, { anaKata: false })}</p>${by ? `<cite>${smart(by, { anaKata: false })}</cite>` : ''}` : '';
      if (text) this.marginEl.classList.add('on');
    };
    if (delay > 0) setTimeout(show, delay + (this.marginEl.innerHTML ? 450 : 0));
    else if (this.marginEl.innerHTML) setTimeout(show, 450); else show();
  }

  /** The controls live in this beat (glyphs follow input.device). */
  hints(list: Hint[]): void {
    const key = list.map((h) => h.key + ':' + h.label).join('|');
    if (key === this.hintKey) return;
    this.hintKey = key; this.hintList = list; this.hintDevice = '';
    this.resetUse();
    this.renderHints();
  }
  /** Forget which controls have been used (hints return to full strength). The runner calls it at each beat. */
  resetUse(): void { this.useAt = []; this.used = []; this.hintEl.querySelectorAll('.hint.used').forEach((e) => e.classList.remove('used')); }
  private trackUse(): void {
    const i = this.input; if (!i) return;
    const ax = (...v: number[]) => v.some((x) => Math.abs(x) > 0.35);
    const now = performance.now();
    const els = this.hintEl.children;
    this.hintList.forEach((h, n) => {
      const k = h.key;
      const b = (x: string) => i.down(x as never);
      const on = k === 'ls' ? ax(i.lx, i.ly) : k === 'rs' ? ax(i.rx, i.ry) : k === 'lt' ? i.lt > 0.3 : k === 'rt' ? i.rt > 0.3
        : k === 'lt/rt' ? i.lt > 0.3 || i.rt > 0.3 : k === 'lb/rb' ? b('lb') || b('rb')
        : k === 'dpad' || k === 'updown' ? b('up') || b('down') || b('left') || b('right') : b(k);
      const analog = k === 'ls' || k === 'rs' || k === 'lt' || k === 'rt' || k === 'lt/rt';
      if (on) { this.useAt[n] ??= now; if (!analog || now - this.useAt[n]! > 350) this.used[n] = true; }
      else this.useAt[n] = undefined;
      els[n]?.classList.toggle('used', !!this.used[n]);
    });
  }
  private renderHints(): void {
    const dev = this.input?.device ?? 'pad';
    if (dev === this.hintDevice) return;
    this.hintDevice = dev;
    this.hintEl.classList.remove('on');
    const html = this.hintList.map((h) => `<span class="hint${h.main ? ' main' : ''}">${glyph(h.key, dev)}<b>${esc(h.label)}</b></span>`).join('');
    setTimeout(() => { this.hintEl.innerHTML = html; if (html) this.hintEl.classList.add('on'); }, this.hintEl.innerHTML ? 260 : 0);
  }

  /** A label that follows a point on screen (CSS px from toScreen). null hides it. Labels not set in a frame fade out. */
  label(id: string, text: string, xy: [number, number] | null, tone: LabelTone = 'soft'): void {
    let l = this.labels.get(id);
    if (!l) {
      const el = document.createElement('span'); el.className = 'label'; this.labelLayer.appendChild(el);
      l = { el, text: '', seen: false }; this.labels.set(id, l);
    }
    if (l.text !== text) { l.el.innerHTML = smart(text, { anaKata: false }); l.text = text; }
    l.el.dataset['tone'] = tone;
    if (xy) {
      l.el.style.transform = `translate(${xy[0].toFixed(1)}px, ${xy[1].toFixed(1)}px)`;
      l.el.classList.add('on'); l.seen = true;
    } else l.el.classList.remove('on');
  }

  /** A hairline frame around an inset viewport (screen fractions, top-left origin) with an italic caption.
   *  Like labels, frames not set in a frame fade out. inset() in helpers.ts calls this for you. */
  frame(id: string, vp: [number, number, number, number] | null, caption = ''): void {
    let f = this.frames.get(id);
    if (!f) {
      const el = document.createElement('div'); el.className = 'frame'; this.labelLayer.appendChild(el);
      f = { el, key: '', seen: false }; this.frames.set(id, f);
    }
    if (!vp) { f.el.classList.remove('on'); return; }
    const key = vp.join(',') + '|' + caption;
    if (key !== f.key) {
      f.key = key;
      Object.assign(f.el.style, { left: `${vp[0] * 100}%`, top: `${vp[1] * 100}%`, width: `${vp[2] * 100}%`, height: `${vp[3] * 100}%` });
      f.el.innerHTML = caption ? `<span>${smart(caption, { anaKata: false })}</span>` : '';
    }
    f.el.classList.add('on'); f.seen = true;
  }

  /** Pulse the hints once (the runner does this after 35 s in a beat): only those marked `main`, else all.
   *  Hints that had faded after use return to full strength. */
  pulseHints(): void {
    this.resetUse();
    const all = Array.from(this.hintEl.children) as HTMLElement[];
    const some = all.filter((e) => e.classList.contains('main'));
    for (const e of all) e.classList.remove('pulse');
    void this.hintEl.offsetWidth;
    for (const e of some.length ? some : all) e.classList.add('pulse');
  }

  /** The closing line, alone and centred over a veil; null removes it. Narration, margin note, labels fade away. */
  closing(text: string | null): void {
    this.root.classList.toggle('closing', text !== null);
    if (text !== null) this.closerEl.firstElementChild!.innerHTML = smart(text);
    this.closerEl.classList.toggle('on', text !== null);
  }

  /** Small running head, top left (e.g. "Plate II · The Shadow"). */
  corner(html: string): void { if (this.cornerEl.innerHTML !== html) this.cornerEl.innerHTML = html; this.cornerEl.classList.toggle('on', !!html); }

  /** Show a full page (title screen, contents, colophon) over the canvas, or null to remove it. */
  page(el: HTMLElement | null): void {
    const old = this.pageCur;
    if (old === el) return;
    if (old) { old.classList.remove('on'); setTimeout(() => old.remove(), 700); }
    this.pageCur = el;
    if (el) { el.classList.add('page'); this.pageEl.appendChild(el); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on'))); }
  }

  /** Night plate: the overlay follows the inversion. */
  setNight(t: number): void { this.root.classList.toggle('night', t > 0.5); }

  /** Call once per frame after the plate has drawn: labels not set this frame fade, hint glyphs follow the device. */
  update(): void {
    for (const l of this.labels.values()) { if (!l.seen) l.el.classList.remove('on'); l.seen = false; }
    for (const f of this.frames.values()) { if (!f.seen) f.el.classList.remove('on'); f.seen = false; }
    this.renderHints();
    this.trackUse();
    this.guardLabels();
  }

  /** A label never prints over narration, margin note or hints: it fades while it would. */
  private guardLabels(): void {
    const boxes: DOMRect[] = [];
    const say = this.sayEls[this.sayIdx]!;
    if (say.classList.contains('on')) boxes.push(say.getBoundingClientRect());
    if (this.marginEl.classList.contains('on')) boxes.push(this.marginEl.getBoundingClientRect());
    if (this.hintEl.classList.contains('on')) boxes.push(this.hintEl.getBoundingClientRect());
    for (const l of this.labels.values()) {
      if (!l.el.classList.contains('on')) { l.el.classList.remove('clash'); continue; }
      const r = l.el.getBoundingClientRect();
      const hit = boxes.some((b) => r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top);
      l.el.classList.toggle('clash', hit);
    }
  }

  /** Clear narration, margin, hints and labels (not pages). */
  clear(): void {
    this.say(''); this.margin(''); this.hints([]); this.title(null); this.corner(''); this.closing(null);
    for (const l of this.labels.values()) l.el.remove();
    this.labels.clear();
    for (const f of this.frames.values()) f.el.remove();
    this.frames.clear();
  }

  /** Make transitions instant (for ?still=1 screenshots). */
  set instant(b: boolean) { this.root.classList.toggle('instant', b); }
}
