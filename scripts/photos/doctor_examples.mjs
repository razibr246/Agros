// Example photos for "Which one looks like yours?" on the Crop Doctor (src/engine/doctorCompare.js): real field photos whose
// licence allows use with credit (CC0, CC BY, CC BY-SA, public domain), picked by eye from scripts/eval/doctor_web_photos.json.
// The disease is the name given on the photo's own page, not a lab result. They are shown to people only: no model learns them.
// Usage: node scripts/photos/doctor_examples.mjs     (needs the photos: node scripts/eval/doctor_web_photos.mjs)
// Writes public/doctor/<crop>-<class>.webp and src/data/media/doctor_examples.json (author, licence, page; listed on /credits).
import sharp from 'sharp';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const ROOT = new URL('../../', import.meta.url).pathname;
const PICKS = {
  'rice-blast': 'inat-489992754', 'wheat-yellow_rust': 'inat-278455224', 'wheat-brown_rust': 'inat-294434313', 'wheat-black_rust': 'commons-1214935',
  'wheat-septoria': 'inat-97221579', 'wheat-smut': 'inat-485621529', 'wheat-fusarium_head_blight': 'inat-511969711', 'wheat-mildew': 'inat-177098092',
  'maize-common_rust': 'inat-556246366', 'maize-leaf_blight': 'inat-457992014', 'banana-sigatoka': 'inat-542158355', 'banana-cordana': 'inat-246389652',
  'mango-gall_midge': 'inat-224707689', 'mango-anthracnose': 'inat-234435267', 'mango-powdery_mildew': 'commons-12060032', 'mustard-aphid': 'inat-749397281', 'mustard-flea_beetle': 'inat-7681702',
  'eggplant-insect_pest': 'inat-93563658', 'potato-fungal': 'inat-534155675',
};
const LIC = { cc0: 'CC0', 'cc-by': 'CC BY 4.0', 'cc-by-sa': 'CC BY-SA 4.0' };
const list = JSON.parse(readFileSync(`${ROOT}scripts/eval/doctor_web_photos.json`, 'utf8')).photos;
const get = async (u) => { const r = await fetch(u, { headers: { 'User-Agent': 'photo-credit-script/1.0' } }); if (!r.ok) throw new Error(`${r.status} ${u}`); return r.json(); };
const of = Object.fromEntries(Object.entries(PICKS).map(([k, id]) => [k, list.find((p) => p.id === id)]));
const obs = Object.values(of).filter((p) => p.page.includes('inaturalist')).map((p) => p.page.split('/').pop());
const inat = Object.fromEntries((await get(`https://api.inaturalist.org/v1/observations?per_page=100&id=${obs.join(',')}`)).results.map((r) => [String(r.id), r]));

mkdirSync(`${ROOT}public/doctor`, { recursive: true });
const photos = {};
for (const [k, p] of Object.entries(of)) {
  let author, licence = LIC[p.licence] ?? p.licence;
  if (p.page.includes('inaturalist')) {
    const r = inat[p.page.split('/').pop()], ph = r?.photos.find((x) => `inat-${x.id}` === p.id);
    if (!ph?.license_code || !LIC[ph.license_code]) throw new Error(`${k}: licence changed to ${ph?.license_code}`);   // read again today, never assumed
    author = r.user.name || r.user.login; licence = LIC[ph.license_code];
  } else {
    const q = await get(`https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=extmetadata&pageids=${p.id.replace('commons-', '')}`);
    const m = Object.values(q.query.pages)[0].imageinfo[0].extmetadata;
    author = (m.Artist?.value ?? '').replace(/<[^>]+>/g, '').trim(); licence = m.LicenseShortName?.value ?? licence;
  }
  await sharp(`${ROOT}.cache/web_photos/photos/${p.id}.jpg`).rotate().resize(480, 480, { fit: 'cover', position: 'attention' }).webp({ quality: 78 }).toFile(`${ROOT}public/doctor/${k}.webp`);
  photos[k] = { author, licence, page: p.page };
}
writeFileSync(`${ROOT}src/data/media/doctor_examples.json`, `${JSON.stringify({ source: 'iNaturalist and Wikimedia Commons', fetched: new Date().toISOString().slice(0, 10), note: 'The disease is the name given on each photo page, not a lab result.', photos }, null, 1)}\n`);
console.log(Object.keys(photos).length, 'example photos');
