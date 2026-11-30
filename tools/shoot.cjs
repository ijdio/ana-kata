// Headless screenshot: node tools/shoot.cjs "<url-params>" out.png [waitMs]
// Builds dist if missing, serves it on a free localhost port, loads /?<params>, waits, saves a
// 1920x1200 PNG (deviceScaleFactor 1). Exits non-zero on console errors or page errors.
// GPU: headless Chrome uses SwiftShader by default (fine for review shots). Set GPU=1 for the real GPU.
const { chromium } = require('playwright');
const { execSync } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const [params = '', out = 'shot.png', waitArg] = process.argv.slice(2);
const waitMs = Number(waitArg ?? 2000);
const root = path.resolve(__dirname, '..');
const dist = path.join(root, 'dist');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };

(async () => {
  if (!fs.existsSync(path.join(dist, 'index.html'))) execSync('pnpm build', { cwd: root, stdio: 'inherit' });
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
  const args = process.env.GPU ? ['--use-angle=vulkan', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  const browser = await chromium.launch({ args });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1200 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); else console.log(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${port}/index.html${params ? '?' + params : ''}`);
  await page.waitForTimeout(waitMs);
  await page.screenshot({ path: out });
  await browser.close();
  server.close();
  if (errors.length) { console.error('ERRORS:\n' + [...new Set(errors)].join('\n')); process.exit(1); }
  console.log('shot', out);
})().catch((e) => { console.error(e); process.exit(1); });
