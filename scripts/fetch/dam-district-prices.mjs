// Today's retail prices (দৈনিক বাজারদর, খুচরা) that each district office of the Department of Agricultural Marketing
// (DAM, কৃষি বিপণন অধিদপ্তর) posts on its portal (dam.<district>.gov.bd), for the districts of the seven upazilas.
// These are district prices, not one hat's: the app shows them beside each upazila's markets as the nearest
// published figure. Every item keeps the office's own words ("name (unit) : low - high ▲/▼/≃ change %") and its
// numbers as written; nothing is converted. The date is the one the office gives (or null when it gives none).
// Writes src/data/market/dam_district_prices.json. Run: node scripts/fetch/dam-district-prices.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import https from 'node:https';
import tls from 'node:tls';
import { parseTicker, dateOf } from '../../src/engine/hatBazar.js';

const ROOT = new URL('../../', import.meta.url);
const OUT = new URL('src/data/market/dam_district_prices.json', ROOT);
// district key (as in src/data/upazilas.js district.en, lower-cased) -> DAM office portal
const OFFICES = {
  dhaka: 'dam.dhaka.gov.bd', rajshahi: 'dam.rajshahi.gov.bd', chattogram: 'dam.chittagong.gov.bd',
  khulna: 'dam.khulna.gov.bd', barishal: 'dam.barisal.gov.bd', rangpur: 'dam.rangpur.gov.bd', sylhet: 'dam.sylhet.gov.bd',
};

const AIA = ['http://crt.sectigo.com/SectigoPublicServerAuthenticationCADVR36.crt'];
let extraCa = null;
async function intermediates() {
  if (extraCa) return extraCa;
  extraCa = [];
  for (const u of AIA) {
    const der = Buffer.from(await (await fetch(u, { signal: AbortSignal.timeout(20000) })).arrayBuffer());
    extraCa.push(`-----BEGIN CERTIFICATE-----\n${der.toString('base64').match(/.{1,64}/g).join('\n')}\n-----END CERTIFICATE-----\n`);
  }
  return extraCa;
}
async function viaHttps(url, hops = 4) {
  const ca = [...tls.rootCertificates, ...(await intermediates())];
  return new Promise((resolve, reject) => {
    const req = https.get(url, { ca, headers: { 'User-Agent': 'Mozilla/5.0 (Agros data refresh)' }, timeout: 40000 }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && hops > 0) {
        res.resume(); resolve(viaHttps(new URL(res.headers.location, url).href, hops - 1)); return;
      }
      const chunks = []; res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve(res.statusCode < 400 ? Buffer.concat(chunks).toString('utf8') : null));
    });
    req.on('timeout', () => req.destroy(new Error('timeout'))); req.on('error', reject);
  });
}
async function get(url) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Agros data refresh)' }, signal: AbortSignal.timeout(40000) });
      if (r.ok) return await r.text();
    } catch (e) {
      // gov.bd servers that leave Sectigo's intermediate out of the chain: add it from its AIA address and check again
      if (/certificate|UNABLE_TO_VERIFY/i.test(`${e.cause?.code} ${e.cause?.message}`)) { const t = await viaHttps(url).catch(() => null); if (t) return t; }
    }
    await new Promise((r) => setTimeout(r, 2000 * (i + 1)));
  }
  return null;
}

const ENT = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const text = (h) => h.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ' ')
  .replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => e[0] === '#'
    ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : (ENT[e] ?? m))
  .replace(/\s+/g, ' ').trim().normalize('NFC');
// the parser lives in the engine so the tests check the one the data was made with
const out = { provenance: { status: 'REAL', dataset: 'Daily district retail prices posted by each DAM district office (dam.<district>.gov.bd)', note: 'District prices, not a single hat’s; items and numbers as the office wrote them.', retrieved: new Date().toISOString().slice(0, 10) }, districts: {} };
let before = {};
try { before = JSON.parse(readFileSync(OUT, 'utf8')).districts ?? {}; } catch { /* first run */ }
for (const [key, host] of Object.entries(OFFICES)) {
  const url = `https://${host}/`;
  const h = await get(url);
  // the ticker is a block widget: <h3 class="block-widget-title">…বাজারদর…</h3> then <rt-renderer>…</rt-renderer>
  let found = null;
  for (const m of (h ?? '').matchAll(/<h3 class="block-widget-title">([\s\S]*?)<\/h3>[\s\S]*?<rt-renderer[^>]*>([\s\S]*?)<\/rt-renderer>/gi)) {
    const title = text(m[1]); const body = text(m[2]);
    if (!/বাজার\s?দর/u.test(title + body)) continue;
    const items = parseTicker(body.replace(/^.*?বাজার\s?দর[^:]*:/u, ''));
    if (items.length >= 8) { found = { title, date: dateOf(title) ?? dateOf(body.slice(0, 200)), items }; break; }
  }
  if (!found) {
    console.log(`${key}: no price list found${before[key] ? '; keeping the last one' : ''}`);
    if (before[key]) out.districts[key] = { ...before[key], stale: true };
    continue;
  }
  out.districts[key] = { office: host, url, heading: found.title, date: found.date, items: found.items };
  console.log(`${key}: ${found.items.length} items, dated ${found.date ?? 'not stated'}`);
}
if (Object.keys(out.districts).length < 5) throw new Error('fewer than 5 districts read; not writing');
writeFileSync(OUT, `${JSON.stringify(out, null, 1)}\n`);
console.log(`wrote ${OUT.pathname}`);
