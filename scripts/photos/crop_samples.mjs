// Real field photos for "try it with a sample photo" on the Crop Doctor (src/data/crop_samples.js). Picked by eye for a clear
// close-up BEFORE any model was run on them, and none is a photo our phone models learned from: the rice photos are from
// Gazipur, Bangladesh (Project AgML, CC BY 4.0), the rest from iNaturalist (CC0, CC BY, CC BY-SA). The problem named is the
// one given at the source, not a lab result. "Rice blast" photos on iNaturalist are on a wild grass (Leersia), so none is used.
// Usage: node scripts/photos/crop_samples.mjs     (a photo already in public/samples is kept; delete it to fetch it again)
// Writes public/samples/<id>.webp and src/data/media/crop_samples.json (author, licence, page; listed on /credits).
import sharp from 'sharp';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';

const ROOT = new URL('../../', import.meta.url).pathname;
const RICE = 'Project-AgML/rice_leaf_bacterial_fungal';
// id: [crop, name bn, name en, photo: a row of the rice set (its label) or an iNaturalist observation/photo (its taxon)]
const PICKS = {
  'rice-leaf-blight': ['rice', 'পাতা পোড়া (ব্যাকটেরিয়া)', 'Bacterial leaf blight', { row: 9, label: 'Bacterial Leaf Blight' }],
  'rice-brown-spot': ['rice', 'বাদামি দাগ', 'Brown spot', { row: 192, label: 'Brown Spot' }],
  'rice-hispa': ['rice', 'পামরি পোকা', 'Rice hispa', { row: 1351, label: 'Rice Hispa' }],
  'rice-sheath-blight': ['rice', 'খোল পোড়া', 'Sheath blight', { row: 1500, label: 'Sheath Blight' }],
  'rice-healthy': ['rice', 'সুস্থ পাতা', 'Healthy leaf', { row: 542, label: 'Healthy Rice Leaf' }],
  'potato-late-blight': ['potato', 'নাবি ধসা (মড়ক)', 'Late blight', { obs: 300611510, photo: 541657550, taxon: 'Phytophthora infestans' }],
  'potato-early-blight': ['potato', 'আগাম ধসা', 'Early blight', { photo: 534155675, taxon: 'Alternaria solani' }],
  'tomato-early-blight': ['tomato', 'আগাম ধসা', 'Early blight', { photo: 83645468, taxon: 'Alternaria solani' }],
  'tomato-septoria': ['tomato', 'সেপ্টোরিয়া পাতার দাগ', 'Septoria leaf spot', { photo: 343803521, taxon: 'Septoria lycopersici' }],
  'tomato-leaf-mold': ['tomato', 'পাতার ছাতা রোগ', 'Leaf mould', { photo: 546419563, taxon: 'Fulvia fulva' }],
  'eggplant-epilachna': ['eggplant', 'কাঁঠালে পোকা', 'Epilachna beetle', { photo: 93563658, taxon: 'Henosepilachna vigintioctopunctata' }],
  'taro-leaf-blight': ['taro', 'পাতা ধসা', 'Leaf blight', { obs: 161526205, photo: 279203152, taxon: 'Phytophthora colocasiae' }],
  'bean-rust': ['bean', 'মরিচা রোগ', 'Rust', { obs: 181404426, photo: 316107933, taxon: 'Uromyces appendiculatus' }],
  'maize-rust': ['maize', 'মরিচা রোগ', 'Common rust', { photo: 556246366, taxon: 'Puccinia sorghi' }],
  'wheat-yellow-rust': ['wheat', 'হলুদ মরিচা', 'Yellow rust', { photo: 36358386, taxon: 'Puccinia striiformis' }],
};
const LIC = { cc0: 'CC0', 'cc-by': 'CC BY 4.0', 'cc-by-sa': 'CC BY-SA 4.0' };
const get = async (u, read = (r) => r.json()) => {
  for (let t = 0; ; t += 1) {
    try {
      const r = await fetch(u, { headers: { 'User-Agent': 'photo-credit-script/1.0' }, signal: AbortSignal.timeout(45000) });
      if (!r.ok) throw new Error(`${r.status} ${u}`);
      return await read(r);
    } catch (e) { if (t === 3) throw e; await new Promise((ok) => setTimeout(ok, 1500 * (t + 1))); }
  }
};
const pages = Object.fromEntries(JSON.parse(readFileSync(`${ROOT}scripts/eval/doctor_web_photos.json`, 'utf8')).photos.map((p) => [p.id, p.page]));
const listed = JSON.parse(readFileSync(`${ROOT}notebooks/local/web_train_photos.json`, 'utf8')).rows;
const trained = new Set(listed.map((r) => r[0]));
const obsOf = (p) => String(p.obs ?? pages[`inat-${p.photo}`]?.split('/').pop());

const card = await get(`https://huggingface.co/datasets/${RICE}/raw/main/README.md`, (r) => r.text());
if (!/^license: cc-by-4\.0$/m.test(card)) throw new Error('the rice set\'s licence changed');   // read again today, never assumed
const names = Object.fromEntries([...card.matchAll(/'(\d)': (.+)/g)].map((m) => [m[2].trim(), Number(m[1])]));
const inat = Object.fromEntries((await get(`https://api.inaturalist.org/v1/observations?per_page=100&id=${Object.values(PICKS).map((p) => p[3]).filter((p) => p.photo).map(obsOf).join(',')}`)).results.map((r) => [String(r.id), r]));

mkdirSync(`${ROOT}public/samples`, { recursive: true });
const photos = {};
const todo = Object.entries(PICKS);
const one = async ([id, [crop, bn, en, p]]) => {
  let url, credit;
  if (p.label) {
    const row = (await get(`https://datasets-server.huggingface.co/rows?dataset=${RICE}&config=raw&split=train&offset=${p.row}&length=1`)).rows[0].row;
    if (row.label !== names[p.label]) throw new Error(`${id}: row ${p.row} is no longer ${p.label}`);
    url = row.image.src;
    credit = { author: 'Project AgML', licence: 'CC BY 4.0', page: `https://huggingface.co/datasets/${RICE}`, place: { bn: 'গাজীপুর, বাংলাদেশ', en: 'Gazipur, Bangladesh' } };
  } else {
    if (trained.has(p.photo)) throw new Error(`${id}: a phone model learned from this photo`);
    const r = inat[obsOf(p)], ph = r?.photos.find((x) => x.id === p.photo);
    if (!ph || !LIC[ph.license_code]) throw new Error(`${id}: licence is now ${ph?.license_code}`);
    if (r.taxon.name !== p.taxon) throw new Error(`${id}: the page now says ${r.taxon.name}`);
    url = ph.url.replace('square', 'large');
    credit = { author: r.user.name || r.user.login, licence: LIC[ph.license_code], page: `https://www.inaturalist.org/observations/${r.id}` };
  }
  // the whole photo, not a crop: the models must see what the photographer saw. Location data is dropped by sharp.
  const out = `${ROOT}public/samples/${id}.webp`;
  if (!existsSync(out)) await sharp(Buffer.from(await get(url, (r) => r.arrayBuffer()))).rotate().resize(900, 900, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toFile(out);
  photos[id] = { crop, bn, en, ...credit };
};
await Promise.all([1, 2, 3, 4].map(async () => { for (let e = todo.shift(); e; e = todo.shift()) await one(e); }));
const ordered = Object.fromEntries(Object.keys(PICKS).map((k) => [k, photos[k]]));
writeFileSync(`${ROOT}src/data/media/crop_samples.json`, `${JSON.stringify({ source: 'Project AgML (Gazipur, Bangladesh) and iNaturalist', fetched: new Date().toISOString().slice(0, 10), note: 'The problem is the name given at the source, not a lab result. No phone model learned from these photos.', photos: ordered }, null, 1)}\n`);
console.log(Object.keys(ordered).length, 'sample photos');
