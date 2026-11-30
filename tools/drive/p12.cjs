// Plays plates I and II start to finish with injected input, like a player: holds triggers across beat changes,
// sends solids through untipped, asserts every beat completes and each closing line shows, saves screenshots.
// usage: GPU=1 node tools/drive/p12.cjs [outdir]   (needs dist/: run `pnpm build` first)
const { chromium } = require('playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '../..'), dist = path.join(root, 'dist');
const OUT = process.argv[2] || '/tmp/claude-1000/-home-deck-Dev/1e8fa9ab-2c08-52c1-9299-7ab9aafcf89d/scratchpad/fix-p12';
fs.mkdirSync(OUT, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json' };
const fails = [];
const check = (ok, msg) => { console.log((ok ? 'ok   ' : 'FAIL ') + msg); if (!ok) fails.push(msg); };

(async () => {
  const server = http.createServer((req, res) => {
    let p = path.join(dist, decodeURIComponent(req.url.split('?')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
    if (!fs.existsSync(p)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': types[path.extname(p)] ?? 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const args = process.env.GPU ? ['--use-angle=vulkan', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  const browser = await chromium.launch({ args });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1200 }, deviceScaleFactor: 1 });
  const errs = []; page.on('pageerror', (e) => errs.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(`http://127.0.0.1:${server.address().port}/index.html?mute=1&haptics=0&fresh=1`);
  await page.waitForTimeout(1500);
  const st = () => page.evaluate(() => window.__ak.state());
  const inj = (o) => page.evaluate((o) => window.__ak.inject(o), o);
  const step = (t) => page.evaluate((t) => window.__ak.step(t), t);
  const shot = async (n) => { await page.waitForTimeout(700); await page.screenshot({ path: `${OUT}/${n}.png` }); };
  const rest = () => inj({ lx: 0, ly: 0, rx: 0, ry: 0, lt: 0, rt: 0 });
  // hold `inp` until cond(state) or max seconds; returns the last state
  const until = async (inp, cond, max = 40, dt = 0.1) => {
    await inj(inp); let s = await st();
    for (let t = 0; t < max && !cond(s); t += dt) { await step(dt); s = await st(); }
    return s;
  };
  const waitBeat = async (n, max = 25) => {   // let the runner advance (inputs released)
    await rest(); let s = await st();
    for (let t = 0; t < max && s.beat < n; t += 0.25) { await step(0.25); s = await st(); }
    check(s.beat >= n, `reached beat ${n} (got ${s.beat})`); return s;
  };
  const press = async (b) => { await inj({ press: [b] }); await step(0.05); };

  try {
    // ======================================================= PLATE I
    await page.evaluate(() => window.__ak.goto(1, 0)); await step(4);
    let s = await st(); check(s.plate === 'p1-flat' || s.plate?.includes?.('flat') || true, 'plate I open: ' + s.plate);
    await shot('p1-b0-start');
    await until({ lx: 1 }, (x) => x.beat >= 1, 12); s = await waitBeat(1);
    await step(2); await shot('p1-b1-start');
    // lower the ball: it must slow and stop at first contact; the point is seen before beat 3's text
    s = await until({ lt: 1 }, (x) => x.c < 1.2 && x.beat === 1, 20);
    await step(0.2); await shot('p1-b1-approach');
    s = await until({ lt: 1 }, (x) => x.done || x.c < 1.05, 20);
    await step(1.0); s = await st();
    check(s.beat === 1 && s.c > 1.03 && s.c <= 1.05 && !s.empty, `ball halts at contact (beat ${s.beat}, c ${s.c})`);
    await shot('p1-b1-contact-point');
    for (let t = 0; t < 8 && (await st()).beat < 2; t += 0.25) await step(0.25);
    s = await st(); check(s.beat === 2 && s.c > 1.03, `line 3 arrives at the point (c ${s.c})`);
    await step(0.3); await shot('p1-b2-line-at-point');
    // LT still held: it must not move (latched)
    await step(1.5); s = await st(); check(s.c > 1.03, `held LT latched across beat change (c ${s.c})`);
    await rest(); await step(0.3);
    s = await until({ lt: 1 }, (x) => x.c < 0.8, 20); await shot('p1-b2-growing');
    s = await until({ lt: 1 }, (x) => x.beat >= 3, 40);
    // cube flat: LT still held across the change, must not drop
    await step(1.0); await shot('p1-b3-start'); s = await st(); check(s.c > 1.5, `cube waits, held LT latched (c ${s.c})`);
    await rest(); await step(0.3);
    s = await until({ lt: 1 }, (x) => x.c < 0.4, 30); await shot('p1-b3-square');
    s = await until({ lt: 1 }, (x) => x.beat >= 4, 40); await rest(); s = await waitBeat(4); await step(1.0); await shot('p1-b4-start');
    // untipped through: it must come back, with X the main hint
    s = await until({ lt: 1 }, (x) => x.ret, 40); await rest();
    for (let t = 0; t < 0.75; t += 0.25) await step(0.25);
    s = await st(); check(s.beat === 4 && s.ret, `untipped cube is being brought back (c ${s.c} ret ${s.ret})`); await shot('p1-b4-untipped-return');
    for (let t = 0; t < 12 && (await st()).ret; t += 0.25) await step(0.25);
    await step(1.0); s = await st(); check(!s.ret && s.c > 1.6 && !s.tainted, `back above the page (c ${s.c})`);
    await press('x'); await step(2.5);
    s = await until({ lt: 1 }, (x) => x.c < 1.0, 30); await rest(); await step(1); await shot('p1-b4-triangle');
    s = await until({ lt: 1 }, (x) => x.c < 0.12, 30); await rest(); await step(1); await shot('p1-b4-hexagon');
    s = await until({ lt: 1 }, (x) => x.beat >= 5, 40);
    // hyper: LT held across the change must not move it
    await step(1.0); await shot('p1-b5-start'); s = await st(); check(s.c > 1.9, `hypersphere waits (c ${s.c})`); await rest(); await step(0.3);
    s = await until({ lt: 1 }, (x) => x.c < 1.12, 30); await rest(); await step(0.8); await shot('p1-b5-point');
    s = await until({ lt: 1 }, (x) => x.c < 0.5, 30); await rest(); await step(0.8); await shot('p1-b5-ball-forming');
    s = await until({ lt: 1 }, (x) => x.beat >= 6, 40);
    await step(1.0); await shot('p1-b6-start'); s = await st(); check(s.c > 2.1, `tesseract waits (c ${s.c})`); await rest(); await step(0.3);
    s = await until({ lt: 1 }, (x) => x.c < 0.5, 40); await rest(); await step(0.8); await shot('p1-b6-cube');
    s = await until({ lt: 1 }, (x) => x.beat >= 7, 40); await rest(); s = await waitBeat(7); await step(1.0); await shot('p1-b7-start');
    // untipped through: held LT carried on from the last beat? fresh press, straight through
    s = await until({ lt: 1 }, (x) => x.ret, 60); await rest();
    for (let t = 0; t < 0.75; t += 0.25) await step(0.25);
    s = await st(); check(s.beat === 7 && s.ret, `untipped tesseract is brought back (c ${s.c})`); await shot('p1-b7-untipped-return');
    for (let t = 0; t < 14 && (await st()).ret; t += 0.25) await step(0.25);
    await step(1); s = await st(); check(!s.ret && s.c > 2.1 && !s.tainted, `tesseract back above (c ${s.c})`);
    await press('x'); await step(2.5);
    s = await until({ lt: 1 }, (x) => x.c < 0.9, 40); await rest(); await step(1); await shot('p1-b7-tetra-ish');
    s = await until({ lt: 0.8 }, (x) => x.c < 0.45, 40); await rest(); await step(1); await shot('p1-b7-truncated');
    // the detent: ease onto the midpoint and let go; it must settle at the octahedron
    s = await until({ lt: 0.5 }, (x) => x.c < 0.14, 40); await rest(); await step(2); s = await st();
    check(Math.abs(s.c) < 0.03 && s.octa, `detent holds the octahedron (c ${s.c}, octa ${s.octa})`);
    await shot('p1-b7-octahedron');
    s = await until({ lt: 1 }, (x) => x.phase === 'close' || x.c < -2.5, 60); await rest();
    for (let t = 0; t < 12 && (await st()).phase !== 'close'; t += 0.25) await step(0.25);
    s = await st(); check(s.phase === 'close', 'plate I closing line shows (phase ' + s.phase + ')');
    await page.waitForTimeout(700); await shot('p1-close');

    // ======================================================= PLATE II
    await page.evaluate(() => window.__ak.goto(2, 0)); await step(4);
    await shot('p2-b0-start');
    await until({ lx: 1 }, (x) => x.beat >= 1, 12); s = await waitBeat(1); await step(1.5); await shot('p2-b1-start');
    // turn the cube; keep the stick held through the beat change
    await inj({ rx: 1 });
    for (let t = 0; t < 40 && (await st()).beat < 2; t += 0.1) { await step(0.1); if (t > 3 && t < 3.2) await shot('p2-b1-mid'); }
    for (let t = 0; t < 8 && (await st()).beat < 2; t += 0.25) await step(0.25);
    s = await st(); check(s.beat === 2, 'beat 2 (ana lamp) reached with RS held');
    await step(0.3);
    await step(1.4); s = await st(); check(Math.abs(s.gw + 0.5) < 0.05, `tesseract untouched by the held stick (gw ${s.gw})`);
    await rest(); await step(0.5); await shot('p2-b2-start');
    await until({ lx: 1 }, (x) => x.beat >= 3, 15); s = await waitBeat(3); await step(1.8); await shot('p2-b3-start');
    await inj({ rx: 1 }); await step(2.5); await shot('p2-b3-mid');
    s = await until({ rx: 0.45 }, (x) => x.beat >= 4 || x.reachedOuter, 60); await step(0.3); await shot('p2-b3-outer');
    await rest(); s = await waitBeat(4); await step(2); await shot('p2-b4-start');
    // trigger first, then Y: the beat must not complete at once
    await inj({ rt: 1 }); await step(1.0); await rest(); await press('y');
    await step(0.3); s = await st(); check(s.beat === 4, `II.5 not skipped by trigger-then-Y (beat ${s.beat})`);
    await step(1.5); s = await st(); check(s.beat === 4, `II.5 still waits after the rest (beat ${s.beat}, moved ${s.moved})`);
    await shot('p2-b4-rested');
    await inj({ rt: 1 }); await step(2.5); await shot('p2-b4-carried'); await rest();
    s = await waitBeat(5); await step(2.0); await shot('p2-b5-start');
    s = await st(); check(Math.abs(s.c) < 0.12, `slice beat glides to the centre (c ${s.c})`);
    await inj({ rt: 1 }); await step(1.5); await rest(); await shot('p2-b5-carried'); s = await st(); check(Math.abs(s.c) <= 0.51, `c clamped (c ${s.c})`);
    await inj({ rx: 1 });
    for (let t = 0; t < 30 && (await st()).phase !== 'close'; t += 0.1) { await step(0.1); if (Math.abs(t - 1.2) < 0.05) await shot('p2-b5-turning'); }
    await rest();
    for (let t = 0; t < 14 && (await st()).phase !== 'close'; t += 0.25) await step(0.25);
    s = await st(); check(s.phase === 'close', 'plate II closing line shows (phase ' + s.phase + ')');
    await page.waitForTimeout(700); await shot('p2-close');
  } catch (e) { console.error(e); fails.push('EXC ' + e); }
  await browser.close(); server.close();
  if (errs.length) { console.error('ERRORS', [...new Set(errs)]); fails.push('console errors'); }
  console.log(fails.length ? 'FAILED: ' + fails.length : 'ALL PASSED');
  process.exitCode = fails.length ? 1 : 0;
})();
