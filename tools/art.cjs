// Steam library art from the game's own title screen. Headless Chrome on the real GPU.
// usage: node tools/art.cjs [outdir=steamos/art] [builddir=dist]
const { chromium } = require('playwright');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const out = path.resolve(process.argv[2] ?? path.join(root, 'steamos/art'));
const dist = path.resolve(process.argv[3] ?? path.join(root, 'dist'));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json' };
fs.mkdirSync(out, { recursive: true });

// The wordmark: Newsreader (the game's own bundled face), ink on the cream plate.
const mark = (px, sub) => `<div id="mark" style="position:fixed;left:0;right:0;top:${sub ? '9%' : '50%'};transform:${sub ? 'none' : 'translateY(-50%)'};
  text-align:center;font-family:var(--serif);font-optical-sizing:auto;font-weight:400;font-size:${px}px;letter-spacing:.005em;color:#1C1A17;line-height:1">Ana Kata
  ${sub ? `<div style="font-style:italic;font-size:${Math.round(px / 4.6)}px;color:#5B5448;margin-top:.5em;letter-spacing:.01em">Seven plates on the fourth dimension</div>` : ''}</div>`;

(async () => {
  const server = http.createServer((req, res) => {
    let p = path.join(dist, decodeURIComponent(req.url.split('?')[0]));
    if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
    if (!p.startsWith(dist) || !fs.existsSync(p)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': types[path.extname(p)] ?? 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/index.html?plate=title&mute=1`;
  const args = process.env.GPU === '0' ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=vulkan', '--ignore-gpu-blocklist'];
  const browser = await chromium.launch({ args });
  const errors = [];

  // name, w, h, mark size (0 = none), subtitle, seconds of turning, canvas zoom
  const shots = [
    { name: 'grid.jpg', w: 600, h: 900, px: 118, sub: true, t: 9 },
    { name: 'wide.jpg', w: 920, h: 430, px: 82, sub: false, t: 14, left: true, cx: 0.28 },
    { name: 'hero.jpg', w: 1920, h: 620, px: 0, t: 22, cx: 0.68 },
    { name: 'icon.png', w: 256, h: 256, px: 0, t: 9 },
  ];
  for (const s of shots) {
    const W = s.cx ? Math.round(s.w * 1.8) : s.w;
    const x0 = s.cx ? Math.round(W / 2 - s.cx * s.w) : 0;
    const page = await browser.newPage({ viewport: { width: W, height: s.h }, deviceScaleFactor: 1 });
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(base);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(500);
    await page.evaluate((t) => window.__ak.step(t), s.t);
    // keep the engraved frame, drop the title page text and hint
    await page.evaluate(() => { const u = document.getElementById('ui'); [...u.children].forEach((c) => c.remove()); });
    if (s.cx) await page.addStyleTag({ content: '#ui::before,#ui::after{display:none}' });
    if (s.cx) await page.evaluate(([x, w, h]) => { // our own engraved frame at the cropped edges
      const f = (i, a) => `<div style="position:fixed;left:${x + i}px;top:${i}px;width:${w - 2 * i}px;height:${h - 2 * i}px;box-sizing:border-box;border:1px solid rgba(91,84,72,${a});pointer-events:none"></div>`;
      document.body.insertAdjacentHTML('beforeend', f(26, .45) + f(32, .22));
    }, [x0, s.w, s.h]);
    if (s.px) await page.evaluate((h) => document.body.insertAdjacentHTML('beforeend', h), mark(s.px, s.sub));
    if (s.left && s.px) await page.addStyleTag({ content: `#mark{left:${x0}px!important;right:auto!important;width:${Math.round(s.w * 0.95)}px;text-align:right!important;top:50%!important;transform:translateY(-50%)!important}` });
    await page.waitForTimeout(300);
    const png = s.name.endsWith('png');
    await page.screenshot({ path: path.join(out, s.name), clip: { x: x0, y: 0, width: s.w, height: s.h }, ...(png ? {} : { type: 'jpeg', quality: 90 }) });
    await page.close();
  }

  // Logo: transparent wordmark.
  const page = await browser.newPage({ viewport: { width: 1280, height: 400 }, deviceScaleFactor: 1 });
  await page.goto(base);
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => {
    document.body.innerHTML = '<div id="m">Ana Kata</div>';
    document.documentElement.style.background = document.body.style.background = 'transparent';
    Object.assign(document.getElementById('m').style, { fontFamily: "'Newsreader Variable',Newsreader,Georgia,serif", fontSize: '230px', color: '#1C1A17', textAlign: 'center', lineHeight: '400px', textShadow: '0 0 18px rgba(241,233,216,.9),0 0 4px rgba(241,233,216,.9)' });
  });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(out, 'logo.png'), omitBackground: true });
  await browser.close();
  server.close();
  if (errors.length) { console.error('ERRORS:\n' + [...new Set(errors)].join('\n')); process.exit(1); }
  console.log('art in', out);
})().catch((e) => { console.error(e); process.exit(1); });
