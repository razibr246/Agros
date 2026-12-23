// Real photos of every crop the Crop Doctor offers, to measure whether it knows which crop a photo shows: iNaturalist
// research-grade observations (the species was agreed by people there), openly licensed, one photo from each observer.
// Writes scripts/eval/crop_photos.json (committed: id, crop, page, credit) and .cache/crop_photos/<id>.jpg (not committed).
// They are whole plants, flowers and fruit as well as leaves, mostly not from Bangladesh. A test: never train on them.
// Run: node scripts/fetch/crop_photos.mjs [per crop, default 12]
import fs from 'node:fs';

const ROOT = new URL('../../', import.meta.url).pathname, OUT = `${ROOT}scripts/eval/crop_photos.json`, DIR = `${ROOT}.cache/crop_photos/`;
const PER = Number(process.argv[2] ?? 12), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TAXA = { rice: 'Oryza sativa', wheat: 'Triticum aestivum', maize: 'Zea mays', tomato: 'Solanum lycopersicum', potato: 'Solanum tuberosum', eggplant: 'Solanum melongena', chili: 'Capsicum annuum',
  mango: 'Mangifera indica', banana: 'Musa', mustard: 'Brassica juncea', lentil: 'Vicia lens', jute: 'Corchorus olitorius', onion: 'Allium cepa', sugarcane: 'Saccharum officinarum', tea: 'Camellia sinensis',
  betel: 'Piper betle', papaya: 'Carica papaya', guava: 'Psidium guajava', lemon: 'Citrus', cauliflower: 'Brassica oleracea', bean: 'Lablab purpureus', okra: 'Abelmoschus esculentus', radish: 'Raphanus sativus',
  spinach: 'Spinacia oleracea', malabar: 'Basella alba', ashgourd: 'Benincasa hispida', luffa: 'Luffa aegyptiaca', taro: 'Colocasia esculenta', watermelon: 'Citrullus lanatus', turmeric: 'Curcuma longa',
  groundnut: 'Arachis hypogaea', blackgram: 'Vigna mungo', soybean: 'Glycine max', sunflower: 'Helianthus annuus', cotton: 'Gossypium', carambola: 'Averrhoa carambola', hogplum: 'Spondias' };
fs.mkdirSync(DIR, { recursive: true });
const get = async (u) => { for (let i = 0; i < 3; i++) { try { const r = await fetch(u, { headers: { 'User-Agent': 'agros-fetch (crop recognition test)' }, signal: AbortSignal.timeout(30000) }); if (r.ok) return r; } catch { /* retried */ } await sleep(1500 * (i + 1)); } return null; };
const photos = [], jobs = [];
for (const [crop, name] of Object.entries(TAXA)) {
  const seen = new Set(); let n = 0;
  for (const grade of ['quality_grade=research', 'captive=true&identifications=most_agree']) { // garden crops never reach research grade
    if (n >= PER) break;
    const r = await get(`https://api.inaturalist.org/v1/observations?taxon_name=${encodeURIComponent(name)}&${grade}&photos=true&photo_license=cc0,cc-by,cc-by-sa,cc-by-nc&per_page=60&order_by=votes`);
    for (const o of (await r?.json())?.results ?? []) {
      const p = o.photos?.[0]; if (!p || seen.has(o.user.id) || n >= PER || !(o.taxon?.name ?? '').startsWith(name.split(' ')[0])) continue;
      seen.add(o.user.id); n++;
      photos.push({ id: `inat-${p.id}`, crop, species: o.taxon.name, grade: o.quality_grade, page: o.uri, licence: p.license_code, credit: p.attribution });
      const file = `${DIR}inat-${p.id}.jpg`;
      if (!fs.existsSync(file)) jobs.push([p.url.replace('square', 'medium'), file]);
    }
    await sleep(700);
  }
  console.log(crop, n);
}
let failed = 0;
await Promise.all(Array.from({ length: 8 }, async () => {
  while (jobs.length) { const [u, file] = jobs.shift(); try { const r = await get(u); fs.writeFileSync(file, Buffer.from(await r.arrayBuffer())); } catch { failed++; } }
}));
fs.writeFileSync(OUT, `${JSON.stringify({ note: 'Test photos: never train on them. Written by scripts/fetch/crop_photos.mjs', photos }, null, 1)}\n`);
console.log(photos.length, 'photos; not downloaded:', failed);
