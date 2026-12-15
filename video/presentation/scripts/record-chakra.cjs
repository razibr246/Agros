// Records the Chakra Agent answering in Bangla on the running dev server (npm run dev in the repo root).
// Usage: node scripts/record-chakra.cjs   (needs a playwright-core copy; path via PW_CORE)
const path = require('path');
const fs = require('fs');
const { chromium } = require(process.env.PW_CORE || 'playwright-core');

const OUT = path.resolve(__dirname, '..', 'assets', 'rec', 'chakra-final');
(async () => {
  fs.rmSync(OUT, { recursive: true, force: true });
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, recordVideo: { dir: OUT, size: { width: 1600, height: 900 } } });
  const p = await ctx.newPage();
  const T = Date.now(); const at = () => ((Date.now() - T) / 1000).toFixed(1);
  await p.goto('http://localhost:5173/#/farmer');
  await p.waitForTimeout(2500);
  await p.evaluate(() => localStorage.setItem('agros.lang', 'bn'));
  await p.reload();
  await p.waitForTimeout(7000);
  console.log('open', at());
  await p.locator('button.chakra-orb').last().click();
  await p.waitForTimeout(2500);
  console.log('ask', at());
  await p.getByRole('button', { name: 'আজ সেচ লাগবে?' }).first().click();
  for (let i = 0; i < 60; i++) {
    await p.waitForTimeout(1000);
    const t = await p.evaluate(() => document.querySelector('.chakra-panel')?.innerText || '');
    if (/Agros/.test(t) && !/ভাবছি…/.test(t)) { console.log('answered', at()); break; }
  }
  await p.waitForTimeout(7000);
  console.log('end', at());
  await ctx.close();
  await browser.close();
  console.log('saved', fs.readdirSync(OUT));
})().catch((e) => { console.error(e); process.exit(1); });
