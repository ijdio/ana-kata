// Plays plates III and IV start to finish with injected pad input, like a player, asserting every beat completes
// and the closing line shows; saves a screenshot per beat plus mid-turn, mid-roll and three stages of the fold.
//   node tools/drive/p34.cjs <outdir>        (GPU=1 for the real GPU; DIST=<dir> to serve another build)
// rAF is stubbed so only __ak.step advances the game: timings are exact, whatever the machine.
const { chromium } = require('playwright');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const dist = path.resolve(process.env.DIST || path.join(root, 'dist'));
const out = path.resolve(process.argv[2] || '.');
fs.mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png' };
let failures = 0;
const ok = (cond, msg) => { console.log((cond ? '  ok   ' : '  FAIL ') + msg); if (!cond) failures++; return cond; };
const NAMES = ['Vesper', 'Idus', 'Lar', 'Velum', 'Tela', 'Pluvium', 'Mala', 'Margo'];

(async () => {
  const server = http.createServer((req, res) => {
    let p = path.join(dist, decodeURIComponent(req.url.split('?')[0]));
    if (!p.startsWith(dist)) { res.writeHead(403).end(); return; }
    if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
    if (!fs.existsSync(p)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': types[path.extname(p)] ?? 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const browser = await chromium.launch({ args: process.env.GPU ? ['--use-angle=vulkan', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];

  async function open(params) {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1200 }, deviceScaleFactor: 1 });
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.addInitScript(() => {     // drop the game's first rAF: its loop never starts, only __ak.step advances it
      const raf = window.requestAnimationFrame.bind(window); let n = 0;
      window.requestAnimationFrame = (f) => (n++ === 0 ? 0 : raf(f));
    });
    await page.goto(`http://127.0.0.1:${port}/index.html?${params}`);
    await page.waitForTimeout(600);
    const st = () => page.evaluate(() => window.__ak.state());
    const step = (s) => page.evaluate((s) => window.__ak.step(s), s);
    const inject = (p) => page.evaluate((p) => window.__ak.inject(p), p);
    const shot = async (name) => { await step(1 / 60); await page.waitForTimeout(650); await page.screenshot({ path: path.join(out, name) }); console.log('  shot ' + name); };
    // flick the right stick (camera-relative) until the plate's choice is `want`; the angle that worked is tried
    // first next time. A second flick the same way reaches a face lined up behind another on screen.
    const aimAt = new Map();
    const flick = async (a) => {
      await inject({ rx: Math.cos(a), ry: Math.sin(a) }); await step(0.05);
      await inject({ rx: 0, ry: 0 }); await step(0.02);
      return (await st()).sel;
    };
    const choose = async (want) => {
      const angles = [...Array(16).keys()].map((k) => (k / 16) * Math.PI * 2);
      if (aimAt.has(want)) angles.unshift(aimAt.get(want));
      for (const a of angles) {
        if (await flick(a) === want || await flick(a) === want) { aimAt.set(want, a); return true; }
      }
      return false;
    };
    const press = async (b, t = 0.1) => { await inject({ press: [b] }); await step(t); };
    const settle = async (max = 6) => { for (let t = 0; t < max; t += 0.1) { const s = await st(); if (!s.moving && !(s.hold > 0) && !(s.queue >= 0)) return; await step(0.1); } };
    const waitBeat = async (b, max = 20) => { for (let t = 0; t < max; t += 0.5) { if ((await st()).beat >= b) return true; await step(0.5); } return (await st()).beat >= b; };
    const waitClose = async (max = 20) => { for (let t = 0; t < max; t += 0.5) { if ((await st()).phase === 'close') return true; await step(0.5); } return false; };
    const closer = () => page.evaluate(() => { const e = document.querySelector('.closer'); return e && e.classList.contains('on') ? e.textContent : ''; });
    const hints = () => page.evaluate(() => Array.from(document.querySelectorAll('.hint')).map((e) => (e.classList.contains('main') ? '*' : '') + e.textContent));
    const label = (id) => page.evaluate((t) => Array.from(document.querySelectorAll('.label.on')).map((e) => e.textContent).filter((x) => x.includes(t)), id);
    return { page, st, step, inject, shot, choose, press, settle, waitBeat, waitClose, closer, hints, label };
  }

  // ------------------------------------------------------------------ plate III
  {
    console.log('Plate III');
    const g = await open('plate=3&beat=0&mute=1&still=1&fresh=1');
    let s = await g.st();
    ok(s.beat === 0 && s.hereName === 'Mala', 'starts at beat 0 with Mala here');
    await g.step(1.2);
    await g.shot('p3-b0-rest.png');
    await g.inject({ lx: 1 }); await g.step(0.4); await g.inject({ lx: 0 }); await g.step(0.3);
    ok((await g.st()).beat === 0, 'a brush of the stick does not finish the look beat');
    await g.inject({ lx: 1 }); await g.step(1.4); await g.inject({ lx: -0.0 }); await g.step(0.4);
    await g.inject({ lx: -1 }); await g.step(1.2); await g.inject({ lx: 0 });
    ok(await g.waitBeat(1), 'look (>= 90 deg) -> beat 1');
    await g.step(1);
    await g.shot('p3-b1-start.png');
    await g.press('a', 0.5);
    ok((await g.st()).turns === 0 && !(await g.st()).moving, 'A with no face chosen does nothing');
    ok(await g.choose(0), 'right stick chooses a face');
    s = await g.st();
    ok(s.beyond === s.beyondAll[0], `the cube beyond previews: ${NAMES[s.beyond]}`);
    ok((await g.label(NAMES[s.beyond].toUpperCase())).length >= 1, 'its tag is named');
    await g.shot('p3-b1-chosen.png');
    await g.press('a', 0.5);
    s = await g.st();
    ok(s.moving && s.turnDur >= 1.8 && s.turnDur <= 2.2, `a turn takes ${s.turnDur} s`);
    await g.shot('p3-turn-early.png');
    await g.step(0.5);
    await g.shot('p3-mid-turn.png');
    await g.step(0.5);
    await g.shot('p3-turn-late.png');
    ok((await g.st()).moving, 'still turning at 1.5 s');
    await g.step(0.55);
    s = await g.st();
    ok(!s.moving && s.hold > 0 && s.hereCell !== 6 && s.turns === 1, `landed, held still: ${s.hereName} is here`);
    ok(await g.waitBeat(2), 'one turn -> beat 2');
    await g.settle();
    await g.shot('p3-b2-start.png');
    // queue a second turn while the first is under way, then undo both
    const before = (await g.st()).hereCell;
    ok(await g.choose(2), 'choose another face'); await g.press('a', 0.8);
    ok(await g.choose(4), 'choose a third face mid-turn'); await g.press('a', 0.1);
    ok((await g.st()).queue === 4, 'the next turn is queued during a turn');
    await g.step(1.6);
    s = await g.st();
    ok(s.moving && s.queue === -1, 'the queued turn starts after the stillness');
    await g.settle();
    await g.press('b', 0.1); await g.settle();
    await g.press('b', 0.1); await g.settle();
    ok((await g.st()).hereCell === before, 'B undoes two turns');
    // meet all eight: prefer a neighbour not yet met; the opposite one is two turns away
    for (let i = 0; i < 20 && (await g.st()).met < 8; i++) {
      s = await g.st();
      let d = s.beyondAll.findIndex((c) => !s.metCells.includes(c));
      if (d < 0) d = i % 6;
      ok(await g.choose(d), `choose face ${d} (brings ${NAMES[s.beyondAll[d]]})`); await g.press('a'); await g.settle();
    }
    s = await g.st();
    ok(s.met === 8, `met all eight (${s.metCells})`);
    ok(await g.waitBeat(3), 'all eight -> beat 3');
    await g.step(1.5);
    await g.shot('p3-b3-fetch.png');
    for (let i = 0; i < 12 && (await g.st()).reqI < 3; i++) {
      s = await g.st();
      const want = NAMES.indexOf(s.req[s.reqI]);
      let d = s.beyondAll.indexOf(want);
      const two = d < 0;
      if (two) d = s.beyondAll.findIndex((c) => c !== (s.hereCell ^ 1));
      console.log(`  asked for ${s.req[s.reqI]} (here ${s.hereName})${two ? ': the opposite cube, two turns' : ''}`);
      ok(await g.choose(d), `choose face ${d}`); await g.press('a'); await g.settle();
    }
    ok((await g.st()).reqI === 3, 'three fetched');
    ok(await g.waitClose(), 'the plate closes');
    await g.page.waitForTimeout(1500);
    const line = await g.closer();
    ok(/Alicia Boole/.test(line), `the close line shows: "${line.slice(0, 40)}…"`);
    await g.shot('p3-close.png');
    await g.step(5.5);
    ok((await g.hints()).some((h) => /turn the page/.test(h)), 'then "A: turn the page"');
    await g.press('a', 0.3);
    ok((await g.st()).plate === 4, 'A turns to plate IV');
    await g.page.close();
  }

  // ------------------------------------------------------------------ plate IV
  {
    console.log('Plate IV');
    const g = await open('plate=4&beat=0&mute=1&still=1&fresh=1');
    await g.step(1);
    await g.shot('p4-b0-start.png');
    ok(await g.choose(0), 'choose an edge of the die');
    await g.press('a', 0.7);
    let s = await g.st();
    ok(s.moving && s.rollDur >= 1.2 && s.rollDur <= 1.6, `a roll takes ${s.rollDur} s`);
    await g.shot('p4-mid-roll-die.png');
    await g.settle();
    s = await g.st();
    ok(s.prints === 2 && s.rolls === 1, 'die rolled and printed');
    ok(await g.waitBeat(1), 'one roll -> beat 1');
    // wipe, idle for the nudge, then roll +x +x +x +z: five printed and boxed in
    await g.press('y', 1.2);
    ok((await g.st()).prints === 1 && (await g.st()).wipes === 1, 'Y wipes the page (the resting face prints again)');
    await g.step(26);
    s = await g.st();
    ok(s.nudgeDir >= 0 && s.verdicts[s.nudgeDir] === 'print', `after 25 s idle the printing roll pulses (edge ${s.nudgeDir})`);
    await g.shot('p4-b1-nudge.png');
    ok(await g.choose(0), 'choose +x'); await g.press('a', 0.6);
    await g.press('a', 0.1);
    ok((await g.st()).queue === 0, 'a second roll queued during the first');
    await g.settle(4);
    ok((await g.st()).prints === 3, 'queued roll printed too (quicker when repeated)');
    // undo once, roll again
    await g.press('b', 0.1); await g.settle();
    ok((await g.st()).prints === 2 && (await g.st()).undos === 1, 'B undoes a roll and lifts its print');
    await g.press('a'); await g.settle();
    await g.press('a'); await g.settle();
    ok(await g.choose(2), 'choose +z'); await g.press('a'); await g.settle();
    s = await g.st();
    ok(s.prints === 5 && s.boxed && s.boxedSeen === 1, `five printed and boxed in (${s.verdicts.join(' ')})`);
    await g.page.waitForTimeout(700);
    ok((await g.label('no roll from here')).length === 1, 'the caption says so');
    ok((await g.hints()).some((h) => h.startsWith('*') && /undo/.test(h)), 'the undo hint becomes the main one (and pulses)');
    await g.shot('p4-b1-boxed.png');
    // a refused roll: back toward the first print turned
    const ref = s.verdicts.findIndex((v) => v === 'refuse');
    if (ok(ref >= 0, 'a refusal is on offer')) {
      ok(await g.choose(ref), `choose edge ${ref}`); await g.press('a', 0.5);
      const t = await g.st();
      ok(t.refusals === 1 && t.prints === 5 && t.pos === s.pos, `refused (${t.flash}): nothing printed, nothing moved`);
      await g.step(0.6);
      await g.page.waitForTimeout(500);
      ok((await g.label('(')).some((x) => /already|printed there|turned/.test(x)), 'the refusal caption stands by the old print');
      await g.shot('p4-b1-refused.png');
      await g.step(1.6);
      ok((await g.label('(')).some((x) => /already|printed there|turned/.test(x)), 'and is still there 2.5 s later');
      await g.settle();
    }
    await g.step(6.5);
    s = await g.st();
    ok(s.nudgeDir >= 0 && s.verdicts[s.nudgeDir] === 'back', `after a pause the way out pulses: back across the page (edge ${s.nudgeDir})`);
    await g.shot('p4-b1-wayout.png');
    for (let i = 0; i < 6 && (await g.st()).prints < 6; i++) {
      s = await g.st();
      ok(await g.choose(s.nudgeDir), `follow the pulse: edge ${s.nudgeDir}`); await g.press('a'); await g.settle();
    }
    s = await g.st();
    ok(s.prints === 6 && s.netOk === true, `six faces printed, legal net (${s.netWhy || 'ok'})`);
    await g.step(0.5);
    await g.shot('p4-b1-net.png');
    ok(await g.waitBeat(2), 'six -> beat 2 (the tesseract)');
    await g.step(1.2);
    await g.shot('p4-b2-start.png');
    const go = async (d, t) => { ok(await g.choose(d), `choose face ${d}`); await g.press('a', t ?? 0.1); if (t === undefined) await g.settle(); };
    await go(2, 0.7);
    await g.shot('p4-mid-roll-tess.png');
    await g.settle();
    ok(await g.waitBeat(3), 'one roll -> beat 3');
    // roll the cross (+y column, arms about the second cube), with an undo and a refusal on the way
    await go(0); await go(1);
    await go(1); await go(0); await go(4);
    await g.press('b'); await g.settle();
    ok((await g.st()).prints === 4, 'B undoes in the room');
    await go(4);
    await g.step(0.3);
    await g.shot('p4-b3-mid.png');
    await go(5); await go(5);
    s = await g.st();
    const ref2 = s.verdicts.findIndex((v) => v === 'refuse');
    if (ref2 >= 0) {
      await go(ref2, 0.5);
      const t = await g.st();
      ok(t.refusals >= 1 && t.prints === s.prints, 'refused roll in the room');
      await g.step(0.5);
      await g.shot('p4-b3-refused.png');
      await g.settle();
    }
    await go(4); await go(2); await go(2);
    s = await g.st();
    ok(s.prints === 8 && s.netOk === true, `eight cells printed, legal net (${s.cells})`);
    ok(s.cross === true, 'the net is the cross');
    await g.step(0.4);
    await g.shot('p4-b3-net.png');
    ok(await g.waitBeat(4), 'eight -> beat 4 (fold)');
    await g.step(2);
    await g.shot('p4-b4-framed.png');
    const foldTo = async (f) => { await g.inject({ rt: 1 }); for (let i = 0; i < 200 && (await g.st()).fold < f; i++) await g.step(0.1); await g.inject({ rt: 0 }); await g.step(0.05); };
    await foldTo(0.22);
    await g.shot('p4-fold-1.png');
    await foldTo(0.5);
    s = await g.st();
    await g.shot('p4-fold-2.png');
    await g.inject({ lt: 1 }); await g.step(0.4); await g.inject({ lt: 0 }); await g.step(0.1);
    ok((await g.st()).fold < s.fold, 'LT unfolds');
    await foldTo(0.8);
    await g.shot('p4-fold-3.png');
    await foldTo(1);
    s = await g.st();
    ok(s.fold === 1, 'folded shut');
    await g.step(0.3);
    await g.shot('p4-folded.png');
    ok(await g.waitClose(), 'the plate closes');
    await g.page.waitForTimeout(1500);
    const line = await g.closer();
    ok(/Ana, they\scan/.test(line), `the close line shows: "${line.slice(0, 40)}…"`);
    await g.shot('p4-close.png');
    await g.page.close();
  }

  await browser.close(); server.close();
  if (errors.length) { console.log('console errors/warnings:\n' + [...new Set(errors)].join('\n')); failures++; }
  console.log(failures ? `${failures} FAILED` : 'ALL OK');
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
