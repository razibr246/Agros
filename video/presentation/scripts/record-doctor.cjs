// Records the Crop Doctor at work on the running dev server (npm run dev in the repo root): pick a sample leaf,
// run the offline check, scroll to the answer. Writes public/rec/doctor.mp4 (from the moment the page has loaded).
// Usage: PW_CORE=<path to playwright-core> node scripts/record-doctor.cjs
const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');
const { chromium } = require(process.env.PW_CORE || 'playwright-core');

const RAW = path.resolve(__dirname, '..', 'assets', 'rec', 'doctor');
const OUT = path.resolve(__dirname, '..', 'public', 'rec', 'doctor.mp4');
const LOAD = 8;

const smoothTo = async (p, sel, frames = 45) => {
  const from = await p.evaluate(() => scrollY);
  const to = await p.evaluate((s) => { const el = [...document.querySelectorAll('span,button,h1,h2,h3,p,div')].reverse().find((e) => e.textContent?.trim() === s || e.textContent?.trim().endsWith(s) && e.children.length < 3);
    return el ? Math.max(0, el.getBoundingClientRect().top + scrollY - 140) : scrollY; }, sel);
  for (let i = 1; i <= frames; i++) {
    const e = i / frames; const y = from + (to - from) * (e < 0.5 ? 2 * e * e : 1 - Math.pow(-2 * e + 2, 2) / 2);
    await p.evaluate((v) => scrollTo(0, v), y); await p.waitForTimeout(1000 / 30);
  }
};

(async () => {
  fs.rmSync(RAW, { recursive: true, force: true });
  const browser = await chromium.launch({ headless: true, args: ['--use-angle=metal', '--enable-gpu'] });
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, recordVideo: { dir: RAW, size: { width: 1600, height: 900 } } });
  await ctx.addInitScript(() => { localStorage.setItem('agros.lang', 'en'); localStorage.setItem('fs-farmer-tour-seen', '1'); localStorage.setItem('agros.officerTourSeen', '1'); });
  const p = await ctx.newPage();
  const T = Date.now(); const at = () => ((Date.now() - T) / 1000).toFixed(1);
  await p.goto('http://localhost:5173/#/farmer/doctor');
  await p.waitForTimeout(LOAD * 1000);
  const start = (Date.now() - T) / 1000;
  await p.waitForTimeout(1500);
  await smoothTo(p, 'Try the form with a sample illustration:');
  await p.waitForTimeout(1200);
  await p.getByText('Try the form with a sample illustration:').locator('xpath=ancestor::div[2]').locator('button').first().click();
  console.log('picked', at());
  await p.waitForTimeout(2500);
  await smoothTo(p, 'Check offline');
  await p.waitForTimeout(800);
  await p.getByRole('button', { name: 'Check offline' }).first().click();
  console.log('checking', at());
  await p.waitForTimeout(4000);
  // glide down through the answer
  const from = await p.evaluate(() => scrollY);
  for (let i = 1; i <= 150; i++) { await p.evaluate((v) => scrollTo(0, v), from + (i / 150) * 650); await p.waitForTimeout(1000 / 30); }
  await p.waitForTimeout(3000);
  console.log('end', at());
  const video = p.video();
  await ctx.close(); await browser.close();
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-ss', String(start), '-i', await video.path(), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18',
    '-pix_fmt', 'yuv420p', '-r', '30', OUT]);
  console.log('saved', OUT, 'from', start.toFixed(1));
})().catch((e) => { console.error(e); process.exit(1); });
