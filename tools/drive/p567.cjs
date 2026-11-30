// Plays plates V, VI and VII start to finish with injected input, like a player, and asserts every beat completes
// and the closing lines show. Saves a screenshot per beat and the key mid-motion moments.
//   GPU=1 DIST=<built dir> OUT=<dir> node tools/drive/p567.cjs
const { chromium } = require('playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const dist = process.env.DIST || path.resolve(__dirname, '../../dist');
const OUT = (process.env.OUT || '/tmp/p567-shots') + '/';
fs.mkdirSync(OUT, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
(async () => {
  const server = http.createServer((req, res) => {
    let p = path.join(dist, decodeURIComponent(req.url.split('?')[0]));
    if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
    if (!fs.existsSync(p)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': types[path.extname(p)] ?? 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const args = process.env.GPU ? ['--use-angle=vulkan', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  const browser = await chromium.launch({ args });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1200 }, deviceScaleFactor: 1 });
  const errors = []; page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', (e) => errors.push(String(e)));
  let fails = 0;
  const check = (ok, msg) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`); if (!ok) fails++; };
  const st = () => page.evaluate(() => window.__ak.state());
  const inj = (o) => page.evaluate((o) => window.__ak.inject(o), o);
  const step = (s) => page.evaluate((s) => window.__ak.step(s), s);
  const rel = () => inj({ lx: 0, ly: 0, rx: 0, ry: 0, lt: 0, rt: 0 });
  const shot = async (name) => { await page.waitForTimeout(450); await page.screenshot({ path: OUT + name + '.png' }); };
  const text = () => page.evaluate(() => document.body.innerText);
  const hints = () => page.evaluate(() => [...document.querySelectorAll('.hint')].map((e) => e.innerText.trim().toLowerCase()));
  /** Hold `inp` in 0.1 s frames until pred(state) or `max` seconds. Returns the state. */
  const until = async (inp, pred, max = 30) => { await inj(inp); let s = await st(); for (let t = 0; t < max && !pred(s); t += 0.1) { await step(0.1); s = await st(); } return s; };
  const beatIs = async (plate, k, why, max = 30) => { await rel(); let s = await st(); for (let t = 0; t < max && s.beat !== k; t += 0.2) { await step(0.2); s = await st(); } check(s.plate === plate && s.beat === k, `plate ${plate}: ${why} -> beat ${k} (at ${s.beat})${s.beat !== k ? ' ' + JSON.stringify(s) : ''}`); return s; };
  const start = async (n) => { await page.goto(`http://127.0.0.1:${port}/index.html?plate=${n}&mute=1&still=1&fresh=1`); await page.waitForFunction(() => window.__ak); await page.waitForTimeout(600); await step(0.5); };
  const closing = async (plate, needle) => {
    await rel(); let s = await st(); for (let t = 0; t < 40 && s.phase !== 'close'; t += 0.5) { await step(0.5); s = await st(); }
    check(s.phase === 'close' && s.finished, `plate ${plate}: closing phase reached ${s.phase === 'close' ? '' : JSON.stringify(s)}`);
    await page.waitForTimeout(1500);
    check((await text()).includes(needle), `plate ${plate}: close line shows ("${needle}")`);
  };

  // ======================================================================= V
  await start(5);
  await shot('v-b0-start');
  await inj({ lx: 1 });
  let s = await until({ lx: 1 }, (x) => x.beat >= 1, 12);
  check(s.beat === 1, 'V: pushed the walls (stick held across the beat change)');
  await rel(); await step(0.5); await shot('v-b1-start');
  await inj({ rt: 1 }); await step(1.3); await inj({ rt: 0, lx: 1 }); await step(0.8); await shot('v-b1-carried');
  await inj({ lx: 1, lt: 1 }); await step(0.4); await inj({ lt: 1 });
  // set down outside, stick held across the change into the glass box
  s = await until({ lx: 1, lt: 1 }, (x) => x.beat >= 2, 20); await inj({ lx: 1, lt: 0 });
  check(s.beat === 2, 'V: set the bead down outside');
  await step(3.5); s = await st();
  check(s.beat === 2 && s.pushT < 0.3, `V: glass beat not completed by a stick held through the change (beat ${s.beat}, pushT ${s.pushT})`);
  await rel(); await step(0.6); await shot('v-b2-glass');
  s = await until({ lx: 1 }, (x) => x.beat >= 3, 20);
  check(s.beat === 3, 'V: pushed the glass wall after releasing');
  await rel(); await step(0.5); await shot('v-b3-start');
  await inj({ rt: 1 }); await step(0.35); await inj({ rt: 0 }); await step(0.1);
  await inj({ rt: 1 }); await step(0.9); await shot('v-b3-ghost-ana-in-box');     // ghost over the floor of the box
  await inj({ rt: 0 }); await step(1.5); await shot('v-b3-ghost-ana-in-box-b');
  await inj({ rt: 1, lx: 1 }); await step(1.6); await inj({ rt: 0, lx: 1 }); await step(2.2); await shot('v-b3-ghost-past-wall');
  await inj({ lx: 0 }); await step(0.3); await shot('v-b3-ghost-past-wall-b');
  await inj({ lt: 1 }); { for (let t = 0; t < 8; t++) { await step(0.2); const x = await st(); if (x.w < 0.1) break; } } await inj({ lt: 0 });
  // kata for the dashed blue ghost (inside the room first)
  await rel(); s = await beatIs(5, 4, 'back in the room, outside the box', 12);
  await step(1); await shot('v-b4-start');
  await inj({ lt: 1 }); await step(1.4); await inj({ lt: 0 }); await step(0.4); await shot('v-b4-kata-ghost');
  await inj({ rt: 1 }); { for (let t = 0; t < 8; t++) { await step(0.2); const x = await st(); if (x.w > -0.1) break; } } await inj({ rt: 0 }); await step(0.5);
  await inj({ rt: 1 }); await step(1.5); await inj({ rt: 0, lx: -1 }); await step(1.8); await inj({ lx: 0 }); await step(0.2); await shot('v-b4-over-box');
  await inj({ lt: 1 }); { for (let t = 0; t < 8; t++) { await step(0.2); const x = await st(); if (x.w < 0.1) break; } } await inj({ lt: 0 }); await step(3);
  s = await st(); check(s.entered, 'V: carried ana over the box, set it down inside, then back out');
  await inj({ rt: 1 }); await step(1.5); await inj({ rt: 0, lx: 1 }); await step(2.5); await inj({ lx: 0 });
  await inj({ lt: 1 }); { for (let t = 0; t < 8; t++) { await step(0.2); const x = await st(); if (x.w < 0.1) break; } } await inj({ lt: 0 });
  await shot('v-b4-outside-again');
  await closing(5, 'A sealed room');
  await shot('v-close');

  // ======================================================================= VI
  await start(6);
  await shot('vi-b0-start');
  await inj({ lx: 1, ly: -1 }); await step(2); await rel(); await step(0.5);
  s = await st(); check(s.travel === 0 && s.beat === 0, `VI: the look stick does nothing on the page (travel ${s.travel})`);
  for (let k = 0; k < 4; k++) { await inj({ press: ['rb'] }); await step(0.2); if (k === 1) await shot('vi-b0-spinning'); await step(0.4); }
  await beatIs(6, 1, 'spun a full turn');
  await shot('vi-b1-start');
  await inj({ lx: -1 }); await step(1.5); await rel(); await step(0.3);
  s = await st(); check(s.travel === 0, `VI: look stick still does nothing while turning over (travel ${s.travel})`);
  const t0 = Date.now();
  await inj({ ry: 1 }); let simT = 0;
  for (; simT < 1.0; simT += 0.1) await step(0.1);
  await shot('vi-b1-flip-mid');
  for (; simT < 1.6; simT += 0.1) await step(0.1);
  await rel(); await step(0.3); await shot('vi-b1-flip-released');   // released past half way: it goes on by itself
  let fitT = 0; s = await st();
  for (; !s.fit && fitT < 6; fitT += 0.1) { await step(0.1); s = await st(); }
  check(s.fit && simT + 0.3 + fitT >= 1.5, `VI: the turn-over is watchable (${(simT + 0.3 + fitT).toFixed(2)} s of simulated time, hard push)`);
  await shot('vi-b1-fits');
  await beatIs(6, 2, 'turned over');
  await shot('vi-b2-start');
  // orbit the left hand a long way, then confirm the beat
  s = await until({ lx: 1 }, (x) => x.beat >= 3, 20);
  await rel(); await shot('vi-b3-start-after-look'); await step(2.5);
  await shot('vi-b3-framing-restored');
  check(s.beat === 3, 'VI: looked at the left hand');
  // a hard long push, released far past a quarter: must settle on a multiple of pi, never edge-on
  s = await until({ rx: 1 }, (x) => x.th > 1.5, 6); await shot('vi-b3-turning-quarter');
  await inj({ rx: 1 }); await step(0.5); s = await st(); await rel(); await step(0.25); await shot('vi-b3-released-midturn');
  await step(2); s = await st(); const kpi = Math.round(s.th / Math.PI);
  check(Math.abs(s.th - kpi * Math.PI) < 0.02, `VI: released mid-turn settles at a half turn (th ${s.th} = ${kpi} pi)`);
  if (s.parity !== 1) { s = await until({ rx: 1 }, (x) => x.th > 2.1, 6); await rel(); await step(2.5); }
  await beatIs(6, 4, 'turned to a right hand'); s = await st();
  await shot('vi-b4-start');
  await step(2); await shot('vi-b4-margin');
  s = await until({ rx: -1 }, (x) => x.th < 1.0, 8); await rel(); await step(2.5);
  s = await until({ rx: 1 }, (x) => x.th > 2.2, 8); await rel(); await step(2.5);
  await closing(6, 'your left hand is a right hand');
  await shot('vi-close');

  // ======================================================================= VII
  await start(7);
  await shot('vii-b0-start');
  await inj({ press: ['rb'] }); await step(1);
  await beatIs(7, 1, 'moved on from Bern'); await step(1.2);
  for (let k = 0; k < 5; k++) { await inj({ press: ['rb'] }); await step(1.7); if (k === 3) await shot('vii-b1-120cell'); }
  await beatIs(7, 2, 'saw all six');
  await shot('vii-b2-start');
  await inj({ press: ['x'] }); await step(5); await shot('vii-b2-double-turn');
  await step(6);
  await beatIs(7, 3, 'watched the double turn', 20);
  await step(1.5); await shot('vii-b3-start');
  await inj({ press: ['a'] }); await step(1.5); await shot('vii-b3-sliced');
  await inj({ rt: 1 }); await step(1.2); await shot('vii-b3-ana-carry-120');
  s = await until({ rt: 1 }, (x) => x.c > 0.6, 8); await rel(); await step(0.5); await shot('vii-b3-ana-far');
  await inj({ lt: 1 }); await step(1.5); await shot('vii-b3-kata-carry'); await rel();
  s = await until({ lt: 1 }, (x) => x.c < -0.6 || x.beat >= 4, 10); await shot('vii-b3-kata-far'); await inj({ lt: 0 });
  await beatIs(7, 4, 'carried through the 120-cell');
  await step(1.5); s = await st();
  check(!s.sliceOn, 'VII: slice is off on the last beats');
  await step(2.5); s = await st();
  check(Math.abs(s.c) < 0.08, `VII: shape is back at the centre (c ${s.c})`);
  await shot('vii-b4-noll');
  await step(8);
  await beatIs(7, 5, 'read Noll and watched');
  await page.waitForTimeout(1200);
  s = await st(); check(s.finished, 'VII: free play reached');
  let hs = await hints(); check(hs.some((h) => h.includes('turn the page')), `VII: Start hint is in the hint row at once (${JSON.stringify(hs)})`);
  await step(4); await shot('vii-end');
  await step(10); await page.waitForTimeout(1200);
  hs = await hints(); check(hs.filter((h) => h.includes('turn the page')).length === 1, `VII: exactly one Start hint after 12 s (${hs.length} hints)`);
  await shot('vii-end-after12');
  await inj({ press: ['start'] }); await step(0.3); await page.waitForTimeout(1500);
  s = await st(); check(s.page === 'colophon', `VII: Start leads on to the colophon (page ${s.page})`);
  await shot('colophon');

  await browser.close(); server.close();
  if (errors.length) { console.log('ERRORS', [...new Set(errors)]); fails++; }
  console.log(fails ? `${fails} FAILURES` : 'ALL BEATS COMPLETED');
  process.exit(fails ? 1 : 0);
})();
