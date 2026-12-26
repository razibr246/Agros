// The government fertiliser price, read every day -> src/data/market/fert_prices.json
// Sources: BADC's page "সারের বিক্রয়মূল্য" (TSP, MoP, DAP) and the Ministry of Agriculture's price notice (all four). The
// ministry's news list is searched for a newer price notice, which is then read the same way. A price changes here only
// when an official page states it (engine/fertPriceWatch.js); anything doubtful keeps the old price and is written under
// `review`. When neither page can be read the file is left as it is, `checked` included, and the step fails.
//   node scripts/fetch/fert-prices.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { getGovBd, text } from '../lib/govbd.mjs';
import { readBadcTable, readNotice, pageDate, mergePrices, isPriceHeadline, moaNewsUrl } from '../../src/engine/fertPriceWatch.js';

const FILE = new URL('../../src/data/market/fert_prices.json', import.meta.url);
const old = JSON.parse(readFileSync(FILE, 'utf8'));
const words = (h) => text(h.replace(/<(script|style)[\s\S]*?<\/\1>/g, ' '));
const NEWS = 'https://moa.gov.bd/pages/news', BADC = old.sources.badc.url;

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date());
const ON_MOA = (u) => Boolean(moaNewsUrl(u)), sameHost = (a) => (b) => new URL(a).origin === new URL(b).origin; // where a redirect may end
const [badc, notice, news] = await Promise.all([getGovBd(BADC, 3, sameHost(BADC)), getGovBd(old.sources.moa.url, 3, ON_MOA), getGovBd(NEWS, 3, sameHost(NEWS))]);
const reads = [], add = (src, url, h, read) => { if (!h) return; const t = words(h), r = { src, url, date: pageDate(t), prices: read(t) }; if (r.date > today) return { ...r, prices: {} }; /* a date still to come is a misreading */ if (Object.keys(r.prices).length) reads.push(r); return r; };
add('badc', BADC, badc, readBadcTable);
add('moa', old.sources.moa.url, notice, readNotice);

const review = [];
for (const m of new Set([...(news ?? '').matchAll(/href="([^"]*\/pages\/news\/[^"]+)"/g)].map((x) => x[1]))) {
  const url = moaNewsUrl(m, NEWS);
  if (!url) continue;
  const title = decodeURIComponent(url.split('/').pop());
  if (url === old.sources.moa.url || !isPriceHeadline(title)) continue;
  const r = add('moa', url, await getGovBd(url, 3, ON_MOA), readNotice);
  if (!r || !Object.keys(r.prices).length) review.push(`a price headline could not be read: ${url}`);
}
if (!reads.length) { console.error('No official price page could be read; the file is unchanged.'); process.exit(1); }

const got = mergePrices(old.prices, reads);
const newest = (src) => reads.filter((r) => r.src === src && r.date).sort((a, b) => b.date.localeCompare(a.date))[0];
const sources = { ...old.sources };
for (const src of ['badc', 'moa']) { const r = newest(src); if (r) sources[src] = { ...sources[src], url: r.url, date: r.date }; }
const since = got.changed.map((c) => c.date).sort().at(-1) ?? old.since;
writeFileSync(FILE, `${JSON.stringify({ ...old, prices: got.prices, since, checked: today, sources, review: [...got.review, ...review], history: [...old.history, ...got.changed.map(({ id, from, to, date, src }) => ({ id, from, to, date, src, seen: today }))] }, null, 2)}\n`);
console.log(`read ${reads.map((r) => `${r.src} ${r.date} ${JSON.stringify(r.prices)}`).join(' | ')}`);
for (const c of got.changed) console.log(`CHANGED ${c.id}: ${c.from} -> ${c.to} (${c.src}, ${c.date})`);
for (const r of [...got.review, ...review]) console.log(`::warning::fertiliser price needs a person: ${r}`);
