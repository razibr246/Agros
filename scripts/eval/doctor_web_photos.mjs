// Downloads openly licensed photos of crops whose disease is already named, from two public sources, so the crop doctor's
// phone models can be tested on pictures nobody prepared for a dataset:
//   iNaturalist (the organism named by its users; the label is the pathogen or insect) and Wikimedia Commons (search).
// Usage: node scripts/eval/doctor_web_photos.mjs [inat|commons|both]        -> .cache/web_photos/ (never committed)
// It writes candidates.json (source page, licence, search label) and numbered contact sheets in sheets/. A search label is
// NOT a diagnosis: a person looks at the sheets, and only the photos listed in scripts/eval/doctor_web_photos.json are used.
// Licences: CC0, CC BY, CC BY-SA, CC BY-NC, CC BY-NC-SA and public domain only; the photos are used for testing, not shown.
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import sharp from 'sharp';

const OUT = new URL('../../.cache/web_photos/', import.meta.url).pathname;
const UA = { 'user-agent': 'AgrosEval/1.0 (crop doctor evaluation; non-commercial)' };
const LICENCES = 'cc0,cc-by,cc-by-sa,cc-by-nc,cc-by-nc-sa';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const which = process.argv[2] ?? 'both';

// crop, class of that crop's model (null: the model has no such class), organism, words that narrow it to the host
const INAT = [
  ['rice', 'blast', 'Pyricularia oryzae'], ['rice', 'brown_spot', 'Bipolaris oryzae'], ['rice', 'sheath_blight', 'Rhizoctonia solani', 'Oryza'],
  ['rice', 'hispa', 'Dicladispa armigera'], ['rice', 'leaf_folder', 'Cnaphalocrocis medinalis', 'rice'],
  ['wheat', 'brown_rust', 'Puccinia triticina'], ['wheat', 'yellow_rust', 'Puccinia striiformis'], ['wheat', 'black_rust', 'Puccinia graminis', 'Triticum'],
  ['wheat', 'black_rust', 'Puccinia graminis', 'wheat'], ['wheat', 'mildew', 'Blumeria graminis', 'wheat'], ['wheat', 'mildew', 'Blumeria graminis', 'Triticum'],
  ['wheat', 'fusarium_head_blight', 'Fusarium graminearum'], ['wheat', 'septoria', 'Zymoseptoria tritici'], ['wheat', 'smut', 'Ustilago tritici'],
  ['maize', 'common_rust', 'Puccinia sorghi'], ['maize', 'gray_leaf_spot', 'Cercospora zeae-maydis'], ['maize', 'leaf_blight', 'Exserohilum turcicum'],
  ['potato', 'late_blight', 'Phytophthora infestans', 'potato'], ['potato', 'late_blight', 'Phytophthora infestans', 'Solanum tuberosum'], ['potato', 'fungal', 'Alternaria solani'],
  ['tomato', 'late_blight', 'Phytophthora infestans', 'tomato'], ['tomato', 'early_blight', 'Alternaria solani', 'tomato'], ['tomato', 'septoria', 'Septoria lycopersici'],
  ['tomato', 'leaf_mold', 'Passalora fulva'], ['banana', 'sigatoka', 'Pseudocercospora fijiensis'], ['banana', 'sigatoka', 'Pseudocercospora musae'],
  ['banana', 'cordana', 'Neocordana musae'], ['banana', 'panama_wilt', 'Fusarium oxysporum', 'banana'],
  ['mango', 'gall_midge', 'Procontarinia'], ['mango', 'anthracnose', 'Colletotrichum gloeosporioides', 'mango'], ['mango', 'anthracnose', 'Colletotrichum gloeosporioides', 'Mangifera'],
  ['mustard', 'aphid', 'Lipaphis erysimi'], ['mustard', 'flea_beetle', 'Phyllotreta', 'mustard'], ['eggplant', 'insect_pest', 'Henosepilachna', 'eggplant'],
  ['eggplant', 'insect_pest', 'Henosepilachna', 'Solanum melongena'], ['lentil', 'rust', 'Uromyces viciae-fabae', 'lentil'],
];
const COMMONS = [
  ['rice', 'blast', 'rice blast symptoms leaf'], ['rice', 'bacterial_leaf_blight', 'rice bacterial blight leaf'], ['rice', 'sheath_blight', 'rice sheath blight'],
  ['rice', 'tungro', 'rice tungro'], ['rice', 'brown_spot', 'rice brown spot disease'],
  ['wheat', 'brown_rust', 'wheat leaf rust'], ['wheat', 'yellow_rust', 'wheat stripe rust'], ['wheat', 'black_rust', 'wheat stem rust'],
  ['wheat', 'fusarium_head_blight', 'wheat fusarium head blight'], ['wheat', 'mildew', 'wheat powdery mildew'], ['wheat', 'smut', 'wheat loose smut'], ['wheat', 'blast', 'wheat blast disease'],
  ['maize', 'common_rust', 'corn common rust'], ['maize', 'gray_leaf_spot', 'corn gray leaf spot'], ['maize', 'leaf_blight', 'northern corn leaf blight'],
  ['maize', 'maize_streak_virus', 'maize streak virus'], ['maize', 'maize_lethal_necrosis', 'maize lethal necrosis'],
  ['potato', 'late_blight', 'potato late blight leaf'], ['potato', 'fungal', 'potato early blight leaf'], ['potato', 'viral', 'potato virus leaf symptoms'],
  ['mango', 'anthracnose', 'mango anthracnose'], ['mango', 'powdery_mildew', 'mango powdery mildew'], ['mango', 'sooty_mould', 'mango sooty mould'],
  ['banana', 'sigatoka', 'banana sigatoka'], ['banana', 'panama_wilt', 'banana fusarium wilt'], ['banana', 'moko', 'banana bacterial wilt'],
  ['chili', 'leaf_curl', 'chilli leaf curl'], ['chili', 'leaf_spot', 'pepper bacterial leaf spot'], ['eggplant', 'insect_pest', 'eggplant leaf pest'], ['eggplant', 'wilt', 'eggplant wilt'],
  ['lentil', 'rust', 'lentil rust'], ['lentil', 'ascochyta_blight', 'lentil ascochyta'], ['mustard', 'aphid', 'mustard aphid'],
  ['tomato', 'late_blight', 'tomato late blight'], ['tomato', 'early_blight', 'tomato early blight'], ['tomato', 'septoria', 'tomato septoria leaf spot'], ['tomato', 'leaf_curl', 'tomato yellow leaf curl'],
];

/** One GET, waiting as long as the server asks when it says "too many requests". */
async function get(url, tries = 5) {
  for (let i = 0; i < tries; i++) {
    const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(40000) }).catch(() => null);
    if (r?.ok) return r;
    if (r && r.status !== 429 && r.status < 500) return null;
    await sleep(Math.max(Number(r?.headers.get('retry-after')) || 0, 5 * (i + 1)) * 1000);
  }
  return null;
}
const seen = new Map();
const add = (p) => { const k = `${p.id}|${p.crop}`; if (!seen.has(k)) seen.set(k, p); };

async function fromInat() {
  for (const [crop, label, taxon, q] of INAT) {
    const r = await get('https://api.inaturalist.org/v1/observations?' + new URLSearchParams({ taxon_name: taxon, photo_license: LICENCES, photos: 'true', per_page: '40', order_by: 'votes', ...(q ? { q } : {}) }));
    const j = r && await r.json();
    for (const o of j?.results ?? []) {
      const p = o.photos.find((x) => x.license_code); if (!p) continue;
      add({ id: `inat-${p.id}`, crop, label, source: 'iNaturalist', page: `https://www.inaturalist.org/observations/${o.id}`, licence: p.license_code, grade: o.quality_grade, url: p.url.replace('/square.', '/large.') });
    }
    console.log(crop, label, taxon, q ?? '', j?.total_results ?? 'refused');
    await sleep(1100);
  }
}
async function fromCommons() {
  for (const [crop, label, words] of COMMONS) {
    const r = await get('https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({ format: 'json', action: 'query', generator: 'search', gsrnamespace: '6', gsrlimit: '25', gsrsearch: `${words} filetype:bitmap`, prop: 'imageinfo', iiprop: 'url|mime|extmetadata', iiurlwidth: '1024' }));
    const pages = Object.values((r && await r.json())?.query?.pages ?? {});
    for (const p of pages) {
      const ii = p.imageinfo?.[0]; if (!/jpe?g|png/.test(ii?.mime ?? '')) continue;
      add({ id: `commons-${p.pageid}`, crop, label, source: 'Wikimedia Commons', title: p.title, page: ii.descriptionurl, licence: ii.extmetadata?.LicenseShortName?.value ?? '', url: ii.thumburl ?? ii.url });
    }
    console.log(crop, label, words, r ? pages.length : 'refused');
    await sleep(4000);
  }
}
async function download(list, gap, workers) {
  let i = 0;
  await Promise.all(Array.from({ length: workers }, async () => {
    while (i < list.length) {
      const p = list[i++]; p.file = `photos/${p.id}.jpg`;
      if (existsSync(OUT + p.file)) continue;
      // a slow photo must not stop the run: it is left out and picked up by the next run
      try { const r = await get(p.url, 3); if (!r) throw new Error('refused'); writeFileSync(OUT + p.file, Buffer.from(await r.arrayBuffer())); } catch { p.file = null; }
      await sleep(gap);
    }
  }));
}
const esc = (s) => s.replace(/[<>&]/g, '');
async function sheets(list) {
  const groups = {};
  for (const p of list) if (p.file) (groups[`${p.crop}_${p.label}`] ??= []).push(p);
  for (const [name, g] of Object.entries(groups)) for (let k = 0; k < g.length; k += 24) {
    const part = g.slice(k, k + 24), W = 256;
    const tiles = (await Promise.all(part.map(async (p, n) => {
      try {
        const im = await sharp(OUT + p.file).rotate().resize(W - 6, W - 28, { fit: 'contain', background: '#222' }).toBuffer();
        const t = Buffer.from(`<svg width="${W}" height="22"><rect width="100%" height="100%" fill="#fff"/><text x="4" y="16" font-size="14" font-family="Arial">${esc(p.id)}</text></svg>`);
        const left = (n % 6) * W, top = Math.floor(n / 6) * W;
        return [{ input: im, left: left + 3, top: top + 24 }, { input: t, left, top }];
      } catch { return []; }
    }))).flat();
    await sharp({ create: { width: 6 * W, height: Math.ceil(part.length / 6) * W, channels: 3, background: '#222' } }).composite(tiles).jpeg({ quality: 82 }).toFile(`${OUT}sheets/${name}_${k / 24}.jpg`);
  }
}

mkdirSync(OUT + 'photos', { recursive: true }); mkdirSync(OUT + 'sheets', { recursive: true });
const cand = OUT + 'candidates.json';
if (existsSync(cand)) for (const p of JSON.parse(readFileSync(cand, 'utf8'))) add(p);
await Promise.all([which !== 'commons' && fromInat(), which !== 'inat' && fromCommons()]);
const all = [...seen.values()];
writeFileSync(cand, JSON.stringify(all, null, 1));
await Promise.all([download(all.filter((p) => p.source === 'iNaturalist'), 150, 8), download(all.filter((p) => p.source !== 'iNaturalist'), 900, 1)]);
writeFileSync(cand, JSON.stringify(all, null, 1));
await sheets(all);
console.log(all.length, 'candidates,', all.filter((p) => p.file).length, 'downloaded, in', OUT);
