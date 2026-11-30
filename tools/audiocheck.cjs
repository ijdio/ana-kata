// Audio measurement: node tools/audiocheck.cjs   (builds dist if missing)
// Loads the built page in headless Chromium, taps everything the page sends to ctx.destination through a
// ScriptProcessor, drives the Audio object through states and reports peak/RMS (dBFS), band shares, centroid.
const { chromium } = require('playwright');
const { execSync } = require('node:child_process');
const fs = require('node:fs'), http = require('node:http'), path = require('node:path');

const root = path.resolve(__dirname, '..'), dist = path.join(root, 'dist');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };

const TAP = () => {
  const orig = AudioNode.prototype.connect;
  window.__tap = { chunks: [], rec: false, sr: 48000 };
  AudioNode.prototype.connect = function (dest, ...a) {
    if (dest instanceof AudioDestinationNode && !this.__isTap) {
      const ctx = dest.context; window.__tap.sr = ctx.sampleRate;
      const sp = ctx.createScriptProcessor(4096, 2, 2); sp.__isTap = true;
      sp.onaudioprocess = (e) => {
        const l = e.inputBuffer.getChannelData(0), r = e.inputBuffer.getChannelData(1);
        e.outputBuffer.getChannelData(0).set(l); e.outputBuffer.getChannelData(1).set(r);
        if (window.__tap.rec) { const m = new Float32Array(l.length * 2); m.set(l); m.set(r, l.length); window.__tap.chunks.push(m); }
      };
      orig.call(this, sp); sp.connect(dest); window.__sp = sp; return dest;
    }
    return orig.call(this, dest, ...a);
  };
};

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2, xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}
const db = (x) => 20 * Math.log10(Math.max(x, 1e-9));

function analyse(chunks, sr, skip = 0) {
  const parts = chunks.map((m) => { const h = m.length / 2; return [m.subarray(0, h), m.subarray(h)]; });
  const n = parts.reduce((s, p) => s + p[0].length, 0);
  const mono = new Float32Array(n); let peak = 0, sum = 0, o = 0;
  for (const [l, r] of parts) for (let i = 0; i < l.length; i++) {
    peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i])); sum += (l[i] * l[i] + r[i] * r[i]) / 2; mono[o++] = (l[i] + r[i]) / 2;
  }
  const rms = Math.sqrt(sum / n);
  const N = 4096, bins = { lo: 0, mid: 0, hi: 0 }; let num = 0, den = 0;
  const re = new Float64Array(N), im = new Float64Array(N);
  for (let s = skip; s + N <= n; s += N) {
    for (let i = 0; i < N; i++) { re[i] = mono[s + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)); im[i] = 0; }
    fft(re, im);
    for (let k = 1; k < N / 2; k++) {
      const f = k * sr / N, p = re[k] * re[k] + im[k] * im[k];
      (f < 150 ? (bins.lo += p) : f < 3000 ? (bins.mid += p) : (bins.hi += p)); num += f * p; den += p;
    }
  }
  const tot = bins.lo + bins.mid + bins.hi || 1;
  return { peak: db(peak), rms: db(rms), lo: bins.lo / tot, mid: bins.mid / tot, hi: bins.hi / tot, centroid: num / (den || 1), silent: rms < 1e-4 };
}

(async () => {
  if (!fs.existsSync(path.join(dist, 'index.html'))) execSync('pnpm build', { cwd: root, stdio: 'inherit' });
  const server = http.createServer((req, res) => {
    let p = path.join(dist, decodeURIComponent(req.url.split('?')[0]));
    if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
    if (!p.startsWith(dist) || !fs.existsSync(p)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': types[path.extname(p)] ?? 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 800, height: 500 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(TAP);
  await page.goto(`http://127.0.0.1:${server.address().port}/index.html?plate=0&still=1`);
  await page.waitForFunction(() => window.__ak && window.__ak.audio);
  await page.evaluate(() => window.__ak.audio.start());
  const sleep = (ms) => page.waitForTimeout(ms);
  // keep calling update() like the game loop does (headless rAF is fine, but be explicit via the ak stepper)
  const ev = (code) => page.evaluate(code);
  const record = async (name, setup, ms, kind, skipMs = 0) => {
    await ev(setup); await sleep(skipMs);
    await ev('window.__tap.chunks = []; window.__tap.rec = true');
    await sleep(ms);
    await ev('window.__tap.rec = false');
    const chunks = await ev('window.__tap.chunks.map((c) => Array.from(c))');
    const sr = await ev('window.__tap.sr');
    return { name, kind, ...analyse(chunks.map((c) => Float32Array.from(c)), sr) };
  };
  const A = 'window.__ak.audio';
  const bed = (a, ax = [0, 0, 0, 0], night = 0) => `${A}.ana(${a}); ${ax.map((c, i) => `${A}.axis(${i},${c})`).join(';')}; ${A}.night(${night})`;
  const rows = [];
  await sleep(6000); // fade-in
  rows.push(await record('rest', bed(0), 3000, 'bed', 500));
  rows.push(await record('full ana', bed(1), 3000, 'bed', 2500));
  rows.push(await record('full kata', bed(-1), 3000, 'bed', 2500));
  rows.push(await record('detuned 6c', bed(0, [6, 6, 6, 6]), 3000, 'bed', 2500));
  rows.push(await record('night', bed(0, [0, 0, 0, 0], 1), 3000, 'bed', 4000));
  await ev(bed(0));
  await sleep(4000);
  rows.push(await record('chime', `${A}.chime(2)`, 3000, 'event'));
  rows.push(await record('tick', `${A}.tick()`, 800, 'event'));
  rows.push(await record('thud', `${A}.thud()`, 1000, 'event'));
  rows.push(await record('print(0)', `${A}.print(0)`, 1000, 'event'));
  rows.push(await record('print(9)', `${A}.print(9)`, 1000, 'event'));
  rows.push(await record('worst: chime+tick', `${A}.chime(4);${A}.tick()`, 1500, 'event'));
  rows.push(await record('worst: chime+thud', `${A}.chime(1);${A}.thud()`, 1500, 'event'));
  await browser.close(); server.close();

  const pc = (x) => (100 * x).toFixed(0).padStart(3) + '%';
  console.log('state                      peak    rms    <150   150-3k  >3k   centroid');
  let bad = 0; const issues = [];
  for (const r of rows) {
    console.log(`${r.name.padEnd(24)} ${r.peak.toFixed(1).padStart(7)} ${r.rms.toFixed(1).padStart(6)}  ${pc(r.lo)}   ${pc(r.mid)}   ${pc(r.hi)}  ${r.centroid.toFixed(0).padStart(6)} Hz`);
    if (r.silent) issues.push(`${r.name}: silent`);
    if (r.peak > -1) issues.push(`${r.name}: peak above -1 dBFS`);
    if (r.kind === 'bed') {
      if (r.rms < -28 || r.rms > -20) issues.push(`${r.name}: rms ${r.rms.toFixed(1)} outside -28..-20`);
      if (r.peak > -3) issues.push(`${r.name}: peak ${r.peak.toFixed(1)} over -3`);
      if (r.mid < 0.7) issues.push(`${r.name}: only ${pc(r.mid)} in 150-3k`);
    } else if (r.peak > -6) issues.push(`${r.name}: event peak ${r.peak.toFixed(1)} over -6`);
  }
  const bedPeak = Math.max(...rows.filter((x) => x.kind === 'bed').map((x) => x.peak));
  for (const r of rows.filter((x) => x.kind === 'event' && !x.name.startsWith('worst'))) if (r.peak < bedPeak + 3) issues.push(`${r.name}: not clearly above the bed`);
  if (errors.length) issues.push('page errors: ' + errors.join('; '));
  console.log(issues.length ? '\nISSUES:\n  ' + issues.join('\n  ') : '\nall targets met');
  process.exit(issues.length ? 1 : 0);
})();
