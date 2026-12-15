// Records slow scroll-through clips of app pages (English) for the video's browser frame.
// Writes public/rec/<name>.mp4, each starting once the page has loaded. Needs `npm run dev` in the repo root.
// Usage: PW_CORE=<path to playwright-core> node scripts/record-pages.cjs
const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');
const { chromium } = require(process.env.PW_CORE || 'playwright-core');

const ROOT = path.resolve(__dirname, '..');
const RAW = path.join(ROOT, 'assets', 'rec', 'pages');
const OUT = path.join(ROOT, 'public', 'rec');
const LOAD = 9;      // seconds to let a page load before the clip starts
const SCROLL = 10;   // seconds of slow scrolling
const PAGES = [
  ['home', '/'], ['farmer-home', '/farmer'], ['plan', '/farmer/plan'], ['myfield', '/farmer/farm'],
  ['field3d', '/farmer/field3d'], ['off-triage', '/officer/triage'], ['off-radar', '/officer/radar'], ['off-exchange', '/officer/exchange'],
];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const only = process.argv.slice(2);   // optional: names to record, e.g. plan field3d
  const browser = await chromium.launch({ headless: true, args: ['--use-angle=metal', '--enable-gpu'] });
  const queue = PAGES.filter(([n]) => !only.length || only.includes(n)).map(([n, r]) => [n, r, 0]);
  while (queue.length) {
    const [name, route, tries] = queue.shift();
    const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, recordVideo: { dir: RAW, size: { width: 1600, height: 900 } } });
    await ctx.addInitScript(() => { localStorage.setItem('agros.lang', 'en'); localStorage.setItem('fs-farmer-tour-seen', '1'); localStorage.setItem('agros.officerTourSeen', '1'); });
    const p = await ctx.newPage();
    let reloaded = false, T = 0;
    p.on('framenavigated', (fr) => { if (fr === p.mainFrame() && T && Date.now() - T > 3000) reloaded = true; });
    T = Date.now();
    await p.goto('http://localhost:5173/#' + route);
    await p.waitForTimeout(LOAD * 1000 - (Date.now() - T));
    const start = (Date.now() - T) / 1000;
    const H = await p.evaluate(() => document.scrollingElement.scrollHeight - innerHeight).catch(() => { reloaded = true; return 0; });
    const target = Math.min(H, 1400);
    const steps = SCROLL * 30;
    for (let i = 1; i <= steps; i++) {
      const e = i / steps; const y = target * (e < 0.5 ? 2 * e * e : 1 - Math.pow(-2 * e + 2, 2) / 2);
      await p.evaluate((v) => window.scrollTo(0, v), y).catch(() => { reloaded = true; });
      await p.waitForTimeout(1000 / 30);
    }
    await p.waitForTimeout(1500);
    if (reloaded) { console.log(name, 'page reloaded while recording: retrying'); await ctx.close(); if (tries < 3) queue.push([name, route, tries + 1]); continue; }
    const video = p.video();
    await ctx.close();
    const src = await video.path();
    execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-ss', String(start), '-i', src, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18',
      '-pix_fmt', 'yuv420p', '-r', '30', path.join(OUT, `${name}.mp4`)]);
    console.log(name, 'scroll', target, 'px, from', start.toFixed(1), 's');
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
