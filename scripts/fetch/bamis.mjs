// BAMIS (Bangladesh Agro-Meteorological Information System, run by the Department of Agricultural Extension):
// the disease pages (রোগ তথ্য) for 30 crops and the pest pages (বালাই তথ্য) for 32. Each disease has the weather that favours it, the control measures and the crop
// stages it attacks, in Bangla. The text is copied exactly as the page gives it (tags and spacing removed only), with
// the page URL, so the crop doctor can show "what the DAE page says" as the source's own words. Doses and trade names
// are DAE's, kept verbatim; nothing is added, shortened or translated. `reviewedBy` stays empty until a person checks
// an entry against the page.
// Writes src/data/knowledge/bamis_diseases.json and bamis_pests.json. Run: node scripts/fetch/bamis.mjs
import { writeFileSync } from 'node:fs';

const ROOT = new URL('../../', import.meta.url);
const SITE = 'https://www.bamis.gov.bd/';
// page id -> the crop key used in the app (src/engine/cropDoctor.js and the photo models); rice has four pages
const PAGES = {
  7: 'rice_aus', 74: 'rice_aman', 75: 'rice_boro', 76: 'rice', 8: 'maize', 9: 'wheat', 10: 'jute', 12: 'sugarcane',
  13: 'tomato', 15: 'eggplant', 16: 'pointed_gourd', 32: 'pumpkin', 34: 'groundnut', 36: 'soybean', 44: 'mustard',
  45: 'chili', 46: 'onion', 48: 'garlic', 52: 'potato', 57: 'mungbean', 58: 'lentil', 65: 'mango', 67: 'papaya',
  68: 'pineapple', 69: 'banana', 70: 'jackfruit', 71: 'guava', 72: 'jujube', 73: 'litchi', 96: 'cotton',
  14: 'bottle_gourd', 19: 'cucumber', 60: 'chickpea', 78: 'maize_kharif1',
};
// each kind lists the pages the site's own index links to (https://www.bamis.gov.bd/en/diseases, /en/pests)
const KINDS = [
  { kind: 'diseases', file: 'bamis_diseases.json', prefix: 'bamis', min: 50, title: 'রোগ তথ্য',
    ids: [7, 74, 75, 76, 8, 9, 10, 12, 13, 15, 16, 32, 34, 36, 44, 45, 46, 48, 52, 57, 58, 65, 67, 68, 69, 70, 71, 72, 73, 96] },
  { kind: 'pests', file: 'bamis_pests.json', prefix: 'bamis-pest', min: 40, title: 'বালাই তথ্য',
    ids: [7, 74, 75, 76, 8, 78, 9, 10, 12, 14, 15, 16, 19, 32, 34, 36, 44, 45, 48, 52, 57, 58, 60, 65, 67, 68, 69, 70, 71, 72, 73, 96] },
];
const LABELS = Object.fromEntries(Object.entries({ 'অনুকূল আবহাওয়া': 'weather', 'দমন ব্যবস্থা': 'control',
  'আক্রমণের ধাপ': 'stage', 'আক্রমনের ধাপ': 'stage' }).map(([k, v]) => [k.normalize('NFC'), v]));
// the header row of a control table ("common name and dose | trade name"), spelt many ways on the site: a short row
// naming নাম with মাত্রা, ট্র… or বানি…, and holding no number (a real control line always gives a dose)
const isHead = (t) => t.length < 70 && /নাম/u.test(t) && /(মাত্রা|ট্র|বানি)/u.test(t) && !/[০-৯0-9]/u.test(t);
const HEAD = { test: isHead };

const ENT = { nbsp: ' ', deg: '°', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const text = (h) => h.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '')
  .replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => e[0] === '#'
    ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : (ENT[e] ?? m))
  .replace(/\s+/g, ' ').trim().normalize('NFC');
const rows = (h) => [...h.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)]
  .map((r) => [...r[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((c) => text(c[1])).filter(Boolean))
  .filter((r) => r.length);

export function parsePage(html) {
  const crop = text((html.match(/(?:রোগ|বালাই) তথ্য\s*-\s*([^<]+)</) ?? [])[1] ?? '');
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
  for (const K of KINDS) {
    const entries = [];
    const imageOnly = [];   // items whose page gives only a picture (the advice is in the image, not text)
    for (const id of [...K.ids].sort((a, b) => a - b)) {   // ascending, so entry ids stay put
      const key = PAGES[id];
      const url = `${SITE}${K.kind}/1/all/${id}`;
      const r = await fetch(url);
      if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
      const { crop, diseases } = parsePage(await r.text());
      if (!diseases.length) throw new Error(`${url}: nothing found; the page layout may have changed`);
      diseases.forEach((d, i) => d.textless ? imageOnly.push({ crop: key, name: d.name, url })
        : entries.push({ id: `${K.prefix}-${id}-${i + 1}`, crop: key, cropBn: crop, ...d, url, reviewedBy: null }));
    }
    const out = {
      source: `BAMIS, Department of Agricultural Extension (DAE), Bangladesh: ${K.title} pages`,
      url: `${SITE}en/${K.kind}`,
      fetched: new Date().toISOString().slice(0, 10),
      note: 'Text copied exactly from each page (tags and spacing removed). Doses and trade names are DAE\'s own. reviewedBy is set only after a person checks an entry against its page.',
      entries,
      imageOnly,
    };
    if (entries.length < K.min) throw new Error(`${K.kind}: only ${entries.length} with text; the page layout may have changed`);
    writeFileSync(new URL(`src/data/knowledge/${K.file}`, ROOT), JSON.stringify(out, null, 1) + '\n');
    console.log(`${K.kind}: ${entries.length} with text, ${imageOnly.length} picture-only, from ${K.ids.length} pages`);
  }
}
