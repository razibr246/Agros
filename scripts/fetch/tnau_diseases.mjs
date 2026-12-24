// What causes each crop disease the photo models name, and how it is managed: the TNAU Agritech Portal's crop
// protection pages (Tamil Nadu Agricultural University, agritech.tnau.ac.in), one page per disease plus its "Other
// Management" page. Copied as the pages word them (name, pathogen, symptoms, spread, favourable weather, management),
// with each page's URL and the date fetched, into src/data/knowledge/tnau_diseases.json. Nothing here writes advice:
// engine/diseaseCard.js decides what a farmer is shown (a spray or dose from this Indian source is never shown on its
// own; the DAE/BAMIS text comes first, and the rest goes to the officer). Run: node scripts/fetch/tnau_diseases.mjs
// One crop only, keeping the others as they are: node scripts/fetch/tnau_diseases.mjs --only tomato
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const OUT = path.join(ROOT, 'src/data/knowledge/tnau_diseases.json');
const BASE = 'https://agritech.tnau.ac.in/crop_protection/';
// the ten Crop Doctor crops that TNAU covers (lentil is not grown in Tamil Nadu: BAMIS covers it)
const CROPS = {
  rice: 'crop_prot_crop diseases_cereals_rice_main.html', wheat: 'crop_prot_crop diseases_cereals_wheat_main.html',
  maize: 'crop_prot_crop diseases_cereals_maize.html', mustard: 'crop_prot_crop diseases_oilseeds_rapeseed and mustard.html',
  potato: 'crop_prot_crop diseases_veg_potato.html', eggplant: 'crop_prot_crop diseases_veg_brinjal.html',
  chili: 'crop_prot_crop diseases_veg_chilli.html', mango: 'crop_prot_crop diseases_fruits_mango.html',
  banana: 'crop_prot_crop diseases_fruits_banana.html', tomato: 'crop_prot_crop diseases_veg_tomato.html',
};
const NAV = /about_us|contact|farm_|success|index\.html|tnau_publish|disclaimer|\.css|\/ta\/|_ta\.html|^http|^#|^\.\.\/\.\.\//;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(encodeURI(decodeURI(url)), { headers: { 'User-Agent': 'agros-fetch (crop doctor knowledge)' } });
      if (r.status === 404) return null;
      if (r.ok) return await r.text();
    } catch { /* retried */ }
    await sleep(1500 * (i + 1));
  }
  return null;
}
const text = (h) => h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<br\s*\/?>/gi, '\n')
  .replace(/<\/(p|div|tr|li|h\d)>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
  .replace(/&#39;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/&deg;/g, '°').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
const links = (h) => [...h.matchAll(/href="([^"]+\.html?)"/gi)].map((m) => m[1]).filter((u) => !NAV.test(u));

// the page's headings, in the order TNAU uses them; a section runs to the next heading
// (horticulture pages write a heading on its own line with no colon; cereal pages write "Heading:")
const HEADS = ['Symptoms', 'Symptom s', 'Symptom', 'Pathogen', 'Causal [Oo]rganism', 'Casual [Oo]rganism', 'Survival and [Mm]ode of spread',
  'Survival and spread', 'Mode of spread', 'Epidemiology', 'Favourable [Cc]onditions', 'Management', 'MANAGEMENT', 'SYMPTOMS', 'Control [Mm]easures',
  'Source of information', 'Acknowledgements'];
const KEY = (h) => { const k = h.toLowerCase();
  return k.startsWith('symptom') ? 'symptoms' : /organism|pathogen/.test(k) ? 'pathogen' : /spread|survival/.test(k) ? 'spread'
    : /favourable|epidemiology/.test(k) ? 'favourable' : /management|control/.test(k) ? 'management' : k.replace(/ /g, '_'); };
function sections(t) {
  const out = {}; const re = new RegExp(`(?:^|\\s)(${HEADS.join('|')})(?:\\s*:|\\s*\\n)`, 'g'); const hits = [...t.matchAll(re)];
  hits.forEach((m, i) => {
    const key = KEY(m[1]);
    const body = t.slice(m.index + m[0].length, hits[i + 1]?.index ?? t.length).replace(/Home \| About Us[\s\S]*$/, '')
      .replace(/\s*(Source of [Ii]nformation|Acknowledgements?\b|Integrated Disease\s*$)[\s\S]*$/, '').trim(); // credits and the next menu's title are not advice
    if (body && !out[key]) out[key] = body.replace(/\s*\n\s*/g, ' ').trim();
  });
  return out;
}

const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : null;
if (only && !CROPS[only]) throw new Error(`unknown crop ${only}`);
const today = new Date().toISOString().slice(0, 10), kept = only ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : null;
const entries = kept?.entries.filter((e) => e.crop !== only) ?? []; const missing = [];
for (const [crop, page] of Object.entries(CROPS)) {
  if (only && crop !== only) continue;
  const idx = await get(BASE + page);
  if (!idx) { missing.push({ crop, url: BASE + page }); continue; }
  const dir = page.includes('/') ? page.slice(0, page.lastIndexOf('/') + 1) : '';
  const diseasePages = [...new Set(links(idx).filter((u) => /\d|diseases?_/i.test(u) && u !== page && !/cotton/i.test(u)))]; // the tomato list links one cotton page by mistake
  for (const rel of diseasePages) {
    const url = new URL(rel, BASE + dir).href; const h = await get(url); await sleep(300);
    if (!h) { missing.push({ crop, url }); continue; }
    const t = text(h);
    // "Agricultural crops :: Cereals :: Rice Blast : Magnaporthe oryzae ..." -> name and the pathogen named in the title
    const head = (t.split('::').pop() ?? '').split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 3).join(' ');
    const title = head.replace(/^(Rice|Wheat|Maize|Mustard|Rapeseed and Mustard|Potato|Tomato|Brinjal|Chilli|Mango|Banana)\s+/i, '')
      .replace(/\s*(Other Management|Symptom\s?s?\b)[\s\S]*$/i, '').trim();
    let [name, ...rest] = title.split(/\s+:\s+|\s*:\s*/);
    name = (name ?? '').replace(/^(diseases|Other Methods)\s+/i, '').replace(/\s+(Causal|Casual)\s+organism$/i, '').replace(/\s+/g, ' ').trim();
    const sec = sections(t);
    const more = links(h).find((u) => /another|other|manage/i.test(u));
    let moreUrl = null;
    if (more) {
      moreUrl = new URL(more, url).href; const h2 = await get(moreUrl); await sleep(300);
      if (h2) for (const [k, v] of Object.entries(sections(text(h2)))) if (!sec[k]) sec[k] = v;
    }
    if (!name || name.length > 90 || entries.some((e) => e.crop === crop && e.name.toLowerCase() === name.toLowerCase())) continue;
    // the pathogen as named in the title; else the page's own "Causal organism" line when it is a name, not a description
    const named = rest.join(': ').replace(/\s+/g, ' ').trim();
    const fromSec = (sec.pathogen ?? '').replace(/^(Causal|Casual) organism\s*:?\s*/i, '');
    const isName = (x) => x && x.length < 140 && !/mycelium|conidi|hyphae|spores?\b|populations|produces/i.test(x);
    // "Blast : Magnaporthe oryzae (Syn: ...)" in the page text, when the title lines did not carry it
    const inText = t.match(new RegExp(`${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*:\\s*([A-Z][a-z]+ [a-z][^\\n]{0,90}?)(?=\\s+(?:Other Management|Symptoms?\\b))`));
    const clean = (x) => x?.replace(/^(Causal|Casual) organism\s*:?\s*/i, '').replace(/\s+(Other|Field Diagnostic)$/, '').trim();
    const pathogen = clean([named, inText?.[1], fromSec].find(isName)) || null;
    entries.push({ id: `tnau-${crop}-${entries.filter((e) => e.crop === crop).length + 1}`, crop, name,
      ...sec, pathogenNote: sec.pathogen ?? null, pathogen, url, moreUrl, reviewedBy: null, ...(only ? { fetched: today } : {}) });
  }
  console.log(crop, entries.filter((e) => e.crop === crop).map((e) => e.name).join(' | '));
}
fs.writeFileSync(OUT, JSON.stringify({
  source: 'TNAU Agritech Portal, Crop Protection: Crop Diseases (Tamil Nadu Agricultural University)', url: BASE + 'crop_prot_crop_diseases.html',
  fetched: kept?.fetched ?? today,
  note: 'Copied as published. Indian recommendations: varieties and sprays named here are not Bangladesh advice; the app shows causes and conditions, and leaves sprays to the DAE text and the officer.',
  entries, missing,
}, null, 1) + '\n');
console.log('saved', entries.length, 'entries;', missing.length, 'pages not reached', OUT);
