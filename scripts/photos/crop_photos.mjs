// Crop photos for crop pickers and market cards: one freely licensed Wikimedia Commons photo per crop, showing the crop
// itself (no people), chosen by eye from Commons searches on 14 Dec 2026. Fetches each file's author, licence and page
// through the Commons API, keeps only CC0 / public domain / CC BY / CC BY-SA, and writes 960 px and 480 px WebP copies
// to public/crops/ and the credits to src/data/media/crop_photos.json. Run: npm run photos:crops
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'public/crops');
const DATA = path.join(ROOT, 'src/data/media/crop_photos.json');
const UA = { 'User-Agent': 'AgrosCropPhotos/1.0 (open-source farm app; build script)' };

export const PICKS = {
  rice: 'File:A Paddy Field in Bangladesh.jpg',
  wheat: 'File:Ripe wheat ears.jpg',
  tomato: 'File:20160722-AMS-LSC-0077 (28241046000).jpg',
  lentil: 'File:A mix of split lentils, masoor dal India.jpg',
  mustard: 'File:Mustard Flower Field- Bangladesh -2026.jpg',
  mungbean: 'File:Green Mung Beans.jpg',
  sesame: 'File:Tilalu (Telugu- తిలలు) (1964304178).jpg',
  jute: 'File:Jute Field.jpg',
  maize: 'File:Corn on the cob (sweet corn).jpg',
  potato: 'File:Solanales - Solanum tuberosum - 3.jpg',
  onion: 'File:Red Onion on White.JPG',
  brinjal: 'File:Solanum melongena 24 08 2012 (1).JPG',
  chilli: 'File:VitorJubini MercadoDaVilaRubim Vitoria ES (39182859020) (square crop).jpg',
};
const OK_LICENCE = /^(CC0|Public domain|CC BY(-SA)? [0-9.]+)/i;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const strip = (html) => String(html ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

async function get(url, binary) {
  for (let a = 0; a < 5; a++) {
    const r = await fetch(url, { headers: UA });
    if (r.ok) return binary ? Buffer.from(await r.arrayBuffer()) : r.json();
    await sleep(4000 * (a + 1));
  }
  throw new Error(`fetch failed: ${url}`);
}

fs.mkdirSync(OUT, { recursive: true });
const credits = {};
for (const [id, title] of Object.entries(PICKS)) {
  await sleep(1500);
  const u = `https://commons.wikimedia.org/w/api.php?action=query&format=json&titles=${encodeURIComponent(title)}&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=1280`;
  const j = await get(u);
  const ii = Object.values(j.query.pages)[0]?.imageinfo?.[0];
  if (!ii) throw new Error(`${id}: ${title} not found`);
  const m = ii.extmetadata;
  const licence = m.LicenseShortName?.value ?? '';
  if (!OK_LICENCE.test(licence)) throw new Error(`${id}: licence ${licence} not allowed`);
  await sleep(1200);
  const src = await get(ii.thumburl, true);
  for (const w of [960, 480]) {
    await sharp(src).resize(w, Math.round(w * 0.625), { fit: 'cover', position: 'attention' }).webp({ quality: 80 }).toFile(path.join(OUT, `${id}-${w}.webp`));
  }
  credits[id] = {
    title: title.replace(/^File:/, ''), author: strip(m.Artist?.value) || 'Unknown', licence,
    licenceUrl: m.LicenseUrl?.value ?? null, page: ii.descriptionurl,
  };
  console.log(id, '←', title, `[${licence}]`);
}
fs.mkdirSync(path.dirname(DATA), { recursive: true });
fs.writeFileSync(DATA, `${JSON.stringify({ source: 'Wikimedia Commons', fetched: new Date().toISOString().slice(0, 10), photos: credits }, null, 2)}\n`);
console.log('wrote', DATA);
