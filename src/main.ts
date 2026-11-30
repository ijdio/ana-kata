// Boot, loop, router (title → contents → plate → … → colophon), silent save, URL params, window.__ak.
import '@fontsource-variable/newsreader/opsz.css';
import '@fontsource-variable/newsreader/opsz-italic.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import './style.css';
import { Renderer } from './engine/render';
import { Input, type InputInject } from './engine/input';
import { Audio } from './engine/audio';
import { haptics } from './engine/haptics';
import { UI, glyph, smart } from './engine/ui';
import { PlateRunner, type Ctx } from './engine/plate';
import { drawPolytope } from './engine/draw4';
import { apply, mul, project, rotPlane, W, X, Y, Z } from './engine/math4';
import { tesseract } from './engine/polytopes';
import { contents, plateFor } from './plates/index';

// ---------------------------------------------------------------------------------------------- params
const q = new URLSearchParams(location.search);
const P = {
  plate: q.get('plate'),                 // 0..7, or title | contents | colophon
  beat: Number(q.get('beat') ?? 0) || 0,
  mute: q.get('mute') === '1',
  still: q.get('still') === '1',
  night: q.get('night') === '1',         // dev: force the night palette anywhere
  device: q.get('device'),               // dev: 'keys' | 'pad' glyphs from the start
  close: q.get('close'),                 // dev: give the opened plate this closing line (to test the close phase)
  fresh: q.get('fresh') === '1',         // dev: ignore the saved place (no resume)
};

// ---------------------------------------------------------------------------------------------- boot
const canvas = document.getElementById('c') as HTMLCanvasElement;
const r = new Renderer(canvas);
r.still = P.still;
const input = new Input();
if (P.device === 'keys' || P.device === 'pad') input.device = P.device;
const audio = new Audio({ mute: P.mute });
const ui = new UI(document.getElementById('ui')!, input);
ui.instant = P.still;
input.onFirst = () => audio.start();

const ctx: Ctx = { r, input, audio, haptics, ui, time: 0, dt: 0, still: P.still };

// ---------------------------------------------------------------------------------------------- save
interface Save { visited: number[]; finished: number[]; last: number; at?: { plate: number; beat: number } }
const KEY = 'ana-kata/v1';
function load(): Save {
  try { const s = JSON.parse(localStorage.getItem(KEY) ?? '') as Save; if (Array.isArray(s.visited)) return s; } catch { /* first run */ }
  return { visited: [], finished: [], last: 1 };
}
const save = load();
function store(): void { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* private mode: play on */ } }
const leave = () => { if (save.at) { delete save.at; store(); } };
const mark = (list: number[], n: number) => { if (!list.includes(n)) list.push(n); };

// ---------------------------------------------------------------------------------------------- router
type Page = 'title' | 'contents' | 'colophon' | 'plate';
let page: Page = 'title';
let runner: PlateRunner | null = null;
let plateN = -1;
let cursor = 0;            // contents selection, index into contents + colophon
let nightT = 0;
const tess = tesseract();

function el(html: string, cls: string): HTMLElement {
  const d = document.createElement('div'); d.className = cls; d.innerHTML = html; return d;
}

/** A glyph that follows the input device (re-drawn by syncGlyphs when the device changes). */
const gl = (key: string) => `<span class="gl" data-g="${key}">${glyph(key, input.device)}</span>`;
let glyphDevice = input.device;
function syncGlyphs(): void {
  if (input.device === glyphDevice) return;
  glyphDevice = input.device;
  document.querySelectorAll<HTMLElement>('#ui .gl[data-g]').forEach((e) => { e.innerHTML = glyph(e.dataset['g']!, input.device); });
}

function showTitle(): void {
  page = 'title'; runner = null; ui.clear(); leave(); input.latch();
  ui.page(el(`
    <header><h1>Ana Kata</h1>
    <p class="sub">${smart('Seven plates on the fourth dimension', { anaKata: false })}</p></header>
    <footer><span class="press">${gl('a')}<b>begin</b></span></footer>`, 'title-page'));
}

function contentsHtml(): string {
  const rows = contents.map((s, i) => {
    const st = !s.plate ? 'unbuilt' : save.visited.includes(s.n) ? 'visited' : 'built';
    const fin = save.finished.includes(s.n) ? '<i class="fin" title="finished"></i>' : '';
    return `<li class="${st}${i === cursor ? ' sel' : ''}"><span class="num">${s.numeral}</span>
      <span class="t">${smart(s.title, { anaKata: false })}${fin}</span><span class="idea">${smart(s.idea)}</span></li>`;
  }).join('');
  const col = `<li class="built colophon${cursor === contents.length ? ' sel' : ''}"><span class="num">❧</span><span class="t">Colophon</span><span class="idea">sources, and a last word</span></li>`;
  return `<h2>Contents</h2><ol>${rows}${col}</ol>
    <footer>${hintRow([['updown', 'choose'], ['a', 'open'], ['b', 'back']])}</footer>`;
}
const hintRow = (h: [string, string][]) => h.map(([k, l]) => `<span class="hint">${gl(k)}<b>${l}</b></span>`).join('');

let contentsEl: HTMLElement | null = null;
function showContents(): void {
  page = 'contents'; runner = null; ui.clear(); leave(); input.latch();
  // start on the last plate played, or the first unvisited one
  const ok = (i: number) => i === contents.length || !!contents[i]!.plate;
  const idx = contents.findIndex((s) => s.n === save.last);
  cursor = idx >= 0 && ok(idx) ? idx : Math.max(0, contents.findIndex((s) => s.plate && !save.visited.includes(s.n)));
  if (!ok(cursor)) cursor = contents.length;
  contentsEl = el(contentsHtml(), 'contents-page');
  ui.page(contentsEl);
  r.night(0);
}
function refreshContents(): void { if (contentsEl) contentsEl.innerHTML = contentsHtml(); }

const SOURCES: { yr: string; who: string; what: string }[] = [
  { yr: '1884', who: 'Edwin A. Abbott', what: '*Flatland*' },
  { yr: '1880–1904', who: 'C. H. Hinton', what: '“What is the Fourth Dimension?”, 1880/84; *Scientific Romances*, 1886; *A New Era of Thought*, 1888; *The Fourth Dimension*, 1904' },
  { yr: '1900', who: 'Alicia Boole Stott', what: '“On certain series of sections of the regular four-dimensional hypersolids”, Amsterdam' },
  { yr: '1984', who: 'Peter Turney', what: 'the 261 nets of the tesseract' },
  { yr: '1954', who: 'Salvador Dalí', what: '*Corpus Hypercubus*' },
  { yr: '1878', who: 'Friedrich Zöllner', what: '*Transcendental Physics*' },
  { yr: '1827', who: 'A. F. Möbius', what: '*Der barycentrische Calcul*' },
  { yr: '1768', who: 'Immanuel Kant', what: '“Von dem ersten Grunde des Unterschiedes der Gegenden im Raume”, on the two hands' },
  { yr: '1901', who: 'Ludwig Schläfli', what: '*Theorie der vielfachen Kontinuität*, written 1850–⁠52, printed 1901' },
  { yr: '1948', who: 'H. S. M. Coxeter', what: '*Regular Polytopes*' },
  { yr: '1990', who: 'Thomas Banchoff', what: '*Beyond the Third Dimension*' },
  { yr: '1967', who: 'A. Michael Noll', what: 'in *Communications of the ACM*' },
];
function showColophon(): void {
  page = 'colophon'; runner = null; ui.clear(); leave(); input.latch();
  const li = (e: typeof SOURCES[number]) => `<li><span class="yr">${e.yr}</span><span class="au">${smart(e.who, { anaKata: false })}</span><span class="wk">${smart(e.what, { anaKata: false })}</span></li>`;
  const half = Math.ceil(SOURCES.length / 2);
  ui.page(el(`<h2>Colophon</h2>
    <p class="lede">${smart('Ana Kata draws on these, in the order the plates meet them.', { anaKata: false })}</p>
    <div class="cols"><ul>${SOURCES.slice(0, half).map(li).join('')}</ul><ul>${SOURCES.slice(half).map(li).join('')}</ul></div>
    <div class="rule"><span></span><i></i><span></span></div>
    <p class="type">${smart('Set in *Newsreader*, by Production Type, and IBM Plex Mono, by IBM, both under the SIL Open Font License.', { anaKata: false })}</p>
    <p class="last">${smart('Nothing here was ever flat. It was only looked at that way.', { anaKata: false })}</p>
    <footer>${hintRow([['a', 'begin again'], ['b', 'back']])}</footer>`, 'colophon-page'));
}

function openPlate(n: number, beat = 0, card?: boolean): void {
  const p = plateFor(n);
  if (!p) { showContents(); return; }
  ui.page(null);
  if (P.close) p.close = P.close;
  page = 'plate'; plateN = n;
  ctx.time = 0;
  runner = new PlateRunner(p, ctx, beat, { card: card ?? (beat === 0 && !P.still) });
  if (n > 0) { mark(save.visited, n); save.last = n; save.at = { plate: n, beat: runner.beat }; store(); }
  runner.onBeat = (b) => { if (n > 0 && save.at) { save.at.beat = b; store(); } };
  runner.onFinish = () => { if (n > 0) { mark(save.finished, n); leave(); store(); } };
  runner.onTurn = () => {
    leave();
    const next = contents.find((s) => s.n > n && s.plate);
    if (next) openPlate(next.n); else showColophon();   // after the last plate the way leads to the colophon
  };
}

function route(where: string | number, beat = 0): void {
  if (where === 'title') showTitle();
  else if (where === 'contents') showContents();
  else if (where === 'colophon') showColophon();
  else openPlate(Number(where), beat);
}

// ---------------------------------------------------------------------------------------------- frame
let idle = 0;
function frame(dt: number, render = true): void {
  input.update(dt);
  ctx.dt = dt;
  if (!P.still) idle += dt;
  if (page !== 'plate') ctx.time = idle;
  audio.update(dt);

  syncGlyphs();
  if (input.pressed('start') && page === 'plate' && runner?.startLeads) runner.turn();
  else if (input.pressed('start') && page !== 'contents') { showContents(); }
  else if (page === 'title') { if (input.pressed('a')) showContents(); }
  else if (page === 'contents') {
    const n = contents.length + 1;
    const step = (d: number) => {
      let c = cursor;
      for (let k = 0; k < n; k++) { c = (c + d + n) % n; if (c === contents.length || contents[c]!.plate) break; }
      cursor = c; refreshContents();
    };
    const v = Math.abs(input.ly) > Math.abs(input.ry) ? input.ly : input.ry;
    if (input.pressed('down') || flick(v, -1)) step(1);
    if (input.pressed('up') || flick(v, 1)) step(-1);
    if (input.pressed('a')) { if (cursor === contents.length) showColophon(); else if (contents[cursor]!.plate) openPlate(contents[cursor]!.n); }
    else if (input.pressed('b')) showTitle();
  } else if (page === 'colophon') { if (input.pressed('b') || input.pressed('a')) showContents(); }   // A: begin again
  else if (runner) {
    if (!P.still) ctx.time += dt;
    runner.update(ctx);
  }

  // night: eased, only on the night plate (or ?night=1)
  const nightGoal = P.night || (page === 'plate' && runner?.plate.night) ? 1 : 0;
  // into night slowly; back to paper quickly (leaving plate VII)
  nightT += (nightGoal - nightT) * Math.min(1, dt * (P.still ? 60 : nightGoal === 0 && page !== 'plate' ? 2.6 : 0.8));
  if (Math.abs(nightGoal - nightT) < 1e-3) nightT = nightGoal;
  audio.night(nightT);
  ui.setNight(nightT);

  if (!render) return;
  r.begin(dt);
  r.night(nightT);
  if (page === 'plate' && runner) runner.draw(ctx);
  else drawBackdrop();
  r.end();
  ui.update();
}

// Stick flicks act like d-pad presses on menu pages.
let flickArmed = true;
function flick(v: number, dir: number): boolean {
  if (Math.abs(v) < 0.3) { flickArmed = true; return false; }
  if (flickArmed && Math.sign(v) === dir && Math.abs(v) > 0.6) { flickArmed = false; return true; }
  return false;
}

// The title and contents pages are drawn as a plate too: a slowly turning tesseract.
/** Dev: min/max screen extent of the backdrop figure over time (window.__ak.bounds). */
const bounds = { on: false, x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9 };
function drawBackdrop(): void {
  if (page === 'colophon') return;
  const t = ctx.time;
  const title = page === 'title';
  // The figure stays out of the way: on the title it sits below the subtitle (y > 340); on the contents it stays
  // in the right half (x > 1000), clear of the list and the frame.
  r.camera({ yaw: 0.6, pitch: 0.3, dist: title ? 8 : 7.4, fov: 28, target: title ? [0, 0.4, 0] : [-1.45, -0.5, 0] });
  // the camera stays put (an off-centre target would swing the figure across the page); the figure itself turns
  const rot = mul(rotPlane(X, Z, t * 0.02), mul(rotPlane(X, W, 0.6 + t * 0.11), mul(rotPlane(Y, Z, 0.35), rotPlane(Y, W, 0.25 + t * 0.07))));
  // 4D perspective swells the figure as it turns: normalise its projected radius so it never grows past a fixed circle
  const p3 = tess.verts.map((v) => project(apply(rot, v), 'persp'));
  const c: [number, number, number] = [0, 0, 0];
  for (const q of p3) { c[0] += q[0] / p3.length; c[1] += q[1] / p3.length; c[2] += q[2] / p3.length; }
  let rad = 1e-6; for (const q of p3) rad = Math.max(rad, Math.hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2]));
  const sc = (title ? 1.05 : 1.05) / rad;
  const pts = drawPolytope(r, tess, rot, { width: title ? 1.6 : 1.3, alpha: title ? 1 : 0.55, scale: sc, offset: [-c[0] * sc, -c[1] * sc, -c[2] * sc] });
  if (bounds.on) for (const p of pts) { const q = r.toScreen(p); if (q) { bounds.x0 = Math.min(bounds.x0, q[0]); bounds.x1 = Math.max(bounds.x1, q[0]); bounds.y0 = Math.min(bounds.y0, q[1]); bounds.y1 = Math.max(bounds.y1, q[1]); } }
  if (title) r.ground(-1.05, 2.6);
}

// ---------------------------------------------------------------------------------------------- loop
let last = performance.now();
function loop(now: number): void {
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  frame(dt);
  requestAnimationFrame(loop);
}

// ---------------------------------------------------------------------------------------------- __ak
declare global { interface Window { __ak: unknown } }
window.__ak = {
  state: () => ({
    page, plate: page === 'plate' ? plateN : null, beat: runner?.beat ?? null, beatCount: runner?.plate.beats.length ?? 0,
    done: runner?.complete ?? false, beatT: runner?.beatT ?? 0, lineT: runner?.lineT ?? 0, finished: runner?.finished ?? false, phase: runner?.phase ?? null,
    night: nightT, audio: audio.running, haptics: true, device: input.device, save,
    ...(runner?.plate.debug ? runner.plate.debug(runner.s) : {}),
  }),
  audio, bounds, input,
  goto: (plate: number | string, beat = 0) => route(plate, beat),
  inject: (p: InputInject) => input.inject(p),
  /** Advance the simulation by `seconds` in 1/60 s steps, synchronously; renders the last step. */
  step: (seconds: number) => {
    const n = Math.max(1, Math.round(seconds * 60));
    for (let k = 0; k < n; k++) frame(1 / 60, k === n - 1);
  },
};

// ---------------------------------------------------------------------------------------------- start
const resume = !P.plate && !P.fresh ? save.at : undefined;
if (resume && plateFor(resume.plate)) openPlate(resume.plate, resume.beat, false);
else route(P.plate ?? 'title', P.beat);
requestAnimationFrame(loop);
