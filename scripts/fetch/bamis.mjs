// BAMIS (Bangladesh Agro-Meteorological Information System, run by the Department of Agricultural Extension):
// the disease pages for 30 crops. Each disease has the weather that favours it, the control measures and the crop
// stages it attacks, in Bangla. The text is copied exactly as the page gives it (tags and spacing removed only), with
// the page URL, so the crop doctor can show "what the DAE page says" as the source's own words. Doses and trade names
// are DAE's, kept verbatim; nothing is added, shortened or translated. `reviewedBy` stays empty until a person checks
// an entry against the page.
// Writes src/data/knowledge/bamis_diseases.json. Run: node scripts/fetch/bamis.mjs
import { writeFileSync } from 'node:fs';

const ROOT = new URL('../../', import.meta.url);
const BASE = 'https://www.bamis.gov.bd/diseases/1/all/';
// page id -> the crop key used in the app (src/engine/cropDoctor.js and the photo models); rice has four pages
const PAGES = {
  7: 'rice_aus', 74: 'rice_aman', 75: 'rice_boro', 76: 'rice', 8: 'maize', 9: 'wheat', 10: 'jute', 12: 'sugarcane',
  13: 'tomato', 15: 'eggplant', 16: 'pointed_gourd', 32: 'pumpkin', 34: 'groundnut', 36: 'soybean', 44: 'mustard',
  45: 'chili', 46: 'onion', 48: 'garlic', 52: 'potato', 57: 'mungbean', 58: 'lentil', 65: 'mango', 67: 'papaya',
  68: 'pineapple', 69: 'banana', 70: 'jackfruit', 71: 'guava', 72: 'jujube', 73: 'litchi', 96: 'cotton',
};
const LABELS = Object.fromEntries(Object.entries({ 'অনুকূল আবহাওয়া': 'weather', 'দমন ব্যবস্থা': 'control',
  'আক্রমণের ধাপ': 'stage', 'আক্রমনের ধাপ': 'stage' }).map(([k, v]) => [k.normalize('NFC'), v]));
// the header row of a control table ("common name and dose | trade name"), spelt several ways on the site
const HEAD = /^(সাধার[ণন] নাম (এবং|ও) মাত্রা)?\s*(বানিজ্যি?ক\s*(\(ট্রেড\))?\s*নাম\)?)?$/u;

const ENT = { nbsp: ' ', deg: '°', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const text = (h) => h.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '')
  .replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => e[0] === '#'
    ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : (ENT[e] ?? m))
  .replace(/\s+/g, ' ').trim().normalize('NFC');
const rows = (h) => [...h.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)]
  .map((r) => [...r[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((c) => text(c[1])).filter(Boolean))
  .filter((r) => r.length);

export function parsePage(html) {
  const crop = text((html.match(/রোগ তথ্য[\s\S]*?-\s*([^<]+)</) ?? [])[1] ?? '');
  const out = [];
  for (const block of html.split('<table class="table table-bordered').slice(1)) {
    const name = text((block.match(/<th[^>]*>([\s\S]*?)<\/th>/i) ?? [])[1] ?? '');
    const inner = block.indexOf('<table', 1) > 0 ? block.slice(block.indexOf('<table', 1)) : '';
    if (!name) continue;
    const d = { name, weather: '', control: [], stage: '' };
    let field = null;
    for (const r of rows(inner)) {
      if (LABELS[r[0]]) {
        field = LABELS[r[0]];
        const v = r.slice(1).join(' ');
        if (field === 'control') { if (v && !HEAD.test(v)) d.control.push({ text: v }); } else d[field] = v;
      } else if (field === 'control') {
        if (!HEAD.test(r.join(' ').normalize('NFC'))) d.control.push(r.length > 1 ? { text: r[0], trade: r.slice(1).join(' ') } : { text: r[0] });
      } else if (field && !d[field]) d[field] = r.join(' ');   // the label sat alone in its row; its value is the next row
    }
    if (!d.weather && !d.control.length && !d.stage) { out.push({ name, textless: true }); continue; }
    const img = (block.match(/href="([^"]+\.(?:png|jpe?g))"/i) ?? [])[1];
    out.push({ ...d, ...(img ? { image: img } : {}) });
  }
  return { crop, diseases: out };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const entries = [];
  const imageOnly = [];   // diseases whose page gives only a picture (the advice is in the image, not text)
  for (const [id, key] of Object.entries(PAGES)) {
    const url = BASE + id;
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
    const { crop, diseases } = parsePage(await r.text());
    if (!diseases.length) throw new Error(`${url}: no diseases found; the page layout may have changed`);
    diseases.forEach((d, i) => d.textless ? imageOnly.push({ crop: key, name: d.name, url })
      : entries.push({ id: `bamis-${id}-${i + 1}`, crop: key, cropBn: crop, ...d, url, reviewedBy: null }));
  }
  const out = {
    source: 'BAMIS, Department of Agricultural Extension (DAE), Bangladesh: রোগ তথ্য pages',
    url: 'https://www.bamis.gov.bd/en/diseases',
    fetched: new Date().toISOString().slice(0, 10),
    note: 'Text copied exactly from each page (tags and spacing removed). Doses and trade names are DAE\'s own. reviewedBy is set only after a person checks an entry against its page.',
    entries,
    imageOnly,
  };
  if (entries.length < 50) throw new Error(`only ${entries.length} diseases with text; the page layout may have changed`);
  writeFileSync(new URL('src/data/knowledge/bamis_diseases.json', ROOT), JSON.stringify(out, null, 1) + '\n');
  console.log(`${entries.length} diseases with text, ${imageOnly.length} picture-only, from ${Object.keys(PAGES).length} pages`);
}
