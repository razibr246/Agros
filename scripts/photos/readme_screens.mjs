// The README's pictures: opens every panel of the live site (or BASE=http://localhost:8080/) and saves one screen each in docs/screenshots/app/.
//   npm run photos:readme                 every page
//   npm run photos:readme -- today doctor only these names
// The pictures show what the site shows that day; people in them are the app's own samples. A page that fails keeps its old picture and is listed.
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const BASE = process.env.BASE ?? 'https://agroscongress.vercel.app/', OUT = fileURLToPath(new URL('../../docs/screenshots/app/', import.meta.url));
// Trade pages are photographed inside one sample account (the same one-tap samples as /login), so they show the page and not its sign-in box.
const SAMPLE = { 'agros:buyer:sample': 'buyer-dhaka-retail', 'agros:seller:sample': 'SHOP-godagari', 'agros:supply:view:coldstore': 'HS-godagari-1', 'agros:supply:view:driver': 'DRV-dhamrai-1', 'agros:supply:view:bank': 'BR-godagari' };
// name: [path, seconds to settle (maps and 3D need longer)]
export const PAGES = {
  home: ['/', 6], bazar: ['/bazar', 9], docs: ['/docs'], business: ['/business'], team: ['/team', 6], login: ['/login'], join: ['/join'], verify: ['/verify'], whitepaper: ['/whitepaper'],
  'farmer-home': ['/farmer', 6], plan: ['/farmer/plan', 6], today: ['/farmer/today', 6], doctor: ['/farmer/doctor'], farm: ['/farmer/farm', 9], field3d: ['/farmer/field3d', 10], voice: ['/farmer/voice'],
  signals: ['/farmer/signals', 6], future: ['/farmer/future', 6], harvest: ['/farmer/harvest', 6], support: ['/farmer/support'], land: ['/farmer/land', 6], sell: ['/farmer/sell'], krishidokan: ['/farmer/shop'],
  hatbazar: ['/farmer/hatbazar'], community: ['/farmer/community'], machines: ['/farmer/machines'], 'truck-book': ['/farmer/truck', 6], credit: ['/farmer/credit'], impact: ['/farmer/impact'], help: ['/farmer/help'],
  'off-home': ['/officer', 6], 'off-triage': ['/officer/triage', 9], 'off-map': ['/officer/map', 9], 'off-farmers': ['/officer/farmers', 8], 'off-requests': ['/officer/requests'], 'off-alerts': ['/officer/alerts'],
  'off-brief': ['/officer/brief', 6], 'off-exchange': ['/officer/exchange', 11], 'off-himagar': ['/officer/himagar'], 'off-finance': ['/officer/finance'], 'off-bazar': ['/officer/bazar'], 'off-land': ['/officer/land', 6],
  'off-accounts': ['/officer/accounts'], 'off-devices': ['/officer/devices'], 'off-radar': ['/officer/radar', 8], 'off-analytics': ['/officer/analytics', 6],
  buyer: ['/buyer', 6], 'buyer-lots': ['/buyer/lots'], 'buyer-orders': ['/buyer/orders'], 'buyer-truck': ['/buyer/truck'], seller: ['/seller'], 'seller-products': ['/seller/products'], 'seller-fertiliser': ['/seller/fertiliser'],
  cold: ['/coldstore'], 'cold-stockin': ['/coldstore/stock-in'], 'cold-lots': ['/coldstore/lots'], 'cold-farmers': ['/coldstore/farmers'], driver: ['/driver'], 'driver-trips': ['/driver/trips', 6], 'driver-requests': ['/driver/requests'], 'driver-earnings': ['/driver/earnings'],
  bank: ['/bank'], 'bank-escrow': ['/bank/escrow'], 'bank-loans': ['/bank/loans'], 'bank-ledger': ['/bank/ledger'], admin: ['/admin', 9], 'game-farm': ['/farm', 9], 'game-kids': ['/kids', 8],
};

const only = process.argv.slice(2), todo = Object.entries(PAGES).filter(([n]) => !only.length || only.includes(n)), bad = [];
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu'] });
await Promise.all(Array.from({ length: 4 }, async () => {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce', serviceWorkers: 'block', locale: 'en-GB', timezoneId: 'Asia/Dhaka' })).newPage();
  await page.addInitScript((sample) => {
    try {
      localStorage.setItem('agros.lang', 'en');
      const inside = /^#\/(buyer|seller|coldstore|driver|bank)\//.test(location.hash);
      for (const [k, id] of Object.entries(sample)) if (inside) sessionStorage.setItem(k, id); else sessionStorage.removeItem(k);
    } catch { /* blocked */ }
  }, SAMPLE);
  let errors = []; page.on('pageerror', (e) => errors.push(e.message));
  for (let next = todo.shift(); next; next = todo.shift()) {
    const [name, [path, settle = 4]] = next; errors = [];
    try {
      await page.goto('about:blank'); await page.goto(`${BASE}#${path}`, { waitUntil: 'domcontentloaded', timeout: 45_000 });
      await page.waitForFunction(() => document.querySelector('#root')?.innerText.length > 150 && !document.querySelector('.page-loading-shell'), null, { timeout: 45_000 });
      await page.waitForTimeout(settle * 1000);
      const at = new URL(page.url()).hash.slice(1).split('?')[0];
      if (errors.length || at !== path) throw new Error(errors[0] ?? `sent to ${at}`);
      await page.screenshot({ path: `${OUT}${name}.jpg`, type: 'jpeg', quality: 74 }); console.log(`✓ ${name}`);
    } catch (e) { bad.push(name); console.log(`✗ ${name}: ${e.message.split('\n')[0].slice(0, 140)}`); }
  }
}));
await browser.close();
if (bad.length) { console.log(`not taken, old picture kept: ${bad.join(', ')}`); process.exitCode = 1; }
