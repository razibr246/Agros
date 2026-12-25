// Krishoker Janala (কৃষকের জানালা, krishokerjanala.gov.bd), the Bangladesh government's picture guide to crop problems:
// for each crop, each problem's signs, what to do, and what to do and not to do afterwards, in Bangla. The site states no
// licence, so its text is not copied into the repo: this reads the pages into .cache/krishoker_janala and checks that every
// step in src/data/knowledge/disease_remedies.js (the app's own words) is on the page of that same problem.
// Run: node scripts/fetch/krishoker_janala.mjs --check [--fresh]     (--fresh asks the site again)
import fs from 'node:fs';
import path from 'node:path';
import { REMEDIES, STEPS } from '../../src/data/knowledge/disease_remedies.js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const CACHE = path.join(ROOT, '.cache/krishoker_janala');
const SITE = 'https://krishokerjanala.gov.bd';
const FRESH = process.argv.includes('--fresh');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(CACHE, { recursive: true });

async function page(p) {
  const file = path.join(CACHE, `${p.replace(/\//g, '_')}.html`);
  if (!FRESH && fs.existsSync(file)) return fs.readFileSync(file, 'utf8');
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(`${SITE}/${p}`, { headers: { 'User-Agent': 'agros-fetch (crop doctor knowledge)' }, signal: AbortSignal.timeout(30000) });
      if (r.status === 404) return null;
      if (r.ok) { const h = await r.text(); fs.writeFileSync(file, h); await sleep(250); return h; }
    } catch { /* retried */ }
    await sleep(1500 * (i + 1));
  }
  return null;
}
const ENT = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", deg: '°' };
const unescape = (s) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => (e[0] === '#'
  ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m));
/** One line per paragraph of the page. */
export const lines = (h) => unescape(h.replace(/<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/gi, ' ').replace(/\s+/g, ' ')
  .replace(/<br\s*\/?>|<\/(p|div|li|tr|h\d)>/gi, '\n').replace(/<[^>]+>/g, ''))
  .normalize('NFC').split('\n').map((s) => s.replace(/[\s\u200b\ufeff]+/g, ' ').trim()).filter(Boolean);

// the guide's own headings; a line that is only a heading starts a section
const HEAD = [['signs', /^(ক্ষতির|রোগের|আক্রমণের|আক্রমনের)?\s*(লক্ষণ|লক্ষন|ধরণ|ধরন)\s*[:ঃ।]?$/u],
  ['dont', /^পরবর্তীতে যা যা করবেন না\s*[:ঃ।]?$/u], ['after', /^পরবর্তীতে যা যা করবেন\s*[:ঃ।]?$/u],
  ['remedy', /^(এর\s*)?(সমন্বিত\s*)?(ব্যবস্থাপনা|ব্যাবস্থাপনা|প্রতিকার|দমন ব্যবস্থা(পনা)?|সমাধান|করণীয়)\s*(হল|হলো)?\s*[:ঃ।]*$/u],
  [null, /^কৃষকের আচরণগত পরিবর্তন/u]].map(([k, r]) => [k, new RegExp(r.source.normalize('NFC'), 'u')]);
export function parseProblem(html) {
  const out = { signs: [], remedy: [], dont: [], after: [], other: [] }; let at = 'other';
  for (const l of lines(html)) {
    const h = HEAD.find(([, re]) => re.test(l));
    if (h) { at = h[0] ?? 'other'; continue; }
    out[at].push(l);
  }
  return out;
}

/** Every problem of the guide, from the cache or, for a page not kept yet, from the site. */
export async function readGuide() {
  const crops = new Map();
  for (let c = 1; c <= 6; c++) {
    const h = await page(`category/${c}`); if (!h) continue;
    for (const m of h.matchAll(/href="[^"]*\/crop\/(\d+)"[\s\S]*?<div class="card-footer[^"]*">([\s\S]*?)<\/div>/g)) crops.set(+m[1], { name: lines(m[2]).join(' '), category: c });
  }
  const entries = [];
  const ids = [...crops.keys()];
  await Promise.all([0, 1, 2].map(async (w) => {   // three polite readers
    for (let i = w; i < ids.length; i += 3) {
      const h = await page(`crop/${ids[i]}/list`); if (!h) { console.log('no page', ids[i]); continue; }
      const cards = h.split('<div class="card-header"').slice(1);
      cards.forEach((c, k) => {
        const name = lines((c.match(/<strong>([\s\S]*?)<\/strong>/) ?? [])[1] ?? '').join(' ');
        const body = (c.match(/<div class="card-body">([\s\S]*?)<div class="row mt-3">/) ?? [])[1] ?? '';
        const photos = [...c.matchAll(/<img src="([^"]+\/storage\/problems\/[^"]+)"/g)].map((m) => m[1]);
        if (name) entries.push({ id: `kj-${ids[i]}-${k + 1}`, cropId: ids[i], cropName: crops.get(ids[i]).name, name, ...parseProblem(body), photos: photos.length, photoUrls: [...new Set(photos)], url: `${SITE}/crop/${ids[i]}/list` });
      });
    }
  }));
  entries.sort((a, b) => a.cropId - b.cropId || a.id.localeCompare(b.id, 'en', { numeric: true }));
  if (entries.length < 300) throw new Error(`only ${entries.length} problems read; the site may have changed.`);
  entries.crops = crops.size;
  return entries;
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const entries = await readGuide();
  const nfc = (x) => x.normalize('NFC'), rx = (r) => new RegExp(nfc(r.source), 'u');
  const KIND = { fungus: /ছত্রাক|ছক্রাক/, bacterium: /ব্যাকটেরিয়া/, virus: /ভাইরাস/, pest: /পোকা|মাকড়|মাছি|উইভিল|বিটল|এফিড/ };
  const SPRAY = rx(/স্প্রে|গ্রাম|মি\.? ?লি|নাশক|শোধন/);
  const bad = []; let steps = 0, pages = 0;
  for (const [crop, { cropId, of }] of Object.entries(REMEDIES)) for (const [id, r] of Object.entries(of)) {
    const e = entries.find((x) => x.cropId === cropId && nfc(x.name) === nfc(r.page)); pages++;
    if (!e) { bad.push(`${crop}/${id}: no page "${r.page}"`); continue; }
    const advice = [...e.remedy, ...e.after, ...e.dont, ...(e.remedy.length ? [] : e.other)].join(' ');
    for (const k of [...r.now, ...r.next]) { steps++; if (!STEPS[k]) bad.push(`${crop}/${id}: unknown step ${k}`); else if (!rx(STEPS[k].on).test(advice)) bad.push(`${crop}/${id}: "${k}" is not on the page`); }
    if (r.kind && !rx(KIND[r.kind]).test([e.name, ...e.signs, ...e.other].join(' '))) bad.push(`${crop}/${id}: the page does not say ${r.kind}`);
    if (SPRAY.test(advice) !== r.spray) bad.push(`${crop}/${id}: spray should be ${!r.spray}`);
  }
  console.log(`${entries.crops} crops and ${entries.length} problems on the site; ${pages} used here with ${steps} steps; ${bad.length} not supported by their page`);
  bad.forEach((b) => console.log(' -', b));
  if (bad.length) process.exitCode = 1;
}
