// Real-photo check of the online crop doctor (api/doctor.js): openly licensed field photos from Wikimedia Commons,
// each labelled by its Commons category, sent to the doctor with the crop and its known-problem list.
//   node scripts/check/doctor_web_eval.mjs <photoDir>      (GEMINI_API_KEYS from the environment or .env.local)
// The photos are downloaded into <photoDir> (not committed); only the titles kept below are used. They were picked by
// eye on 11 Dec 2026 from 62 downloads: drawings, micrographs, a protein model, photos with the answer written in
// them, and photos of another host (potato, wheat blast, cabbage, broccoli, penny-cress) were left out.
// Writes src/data/models/doctor_web_eval.json. A label is a Commons category, not an expert's diagnosis; the sample is small.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const ROOT = new URL('../../', import.meta.url);
const dir = process.argv[2];
if (!dir) { console.error('usage: node scripts/check/doctor_web_eval.mjs <photoDir>'); process.exit(1); }
const envFile = new URL('.env.local', ROOT);
if (!process.env.GEMINI_API_KEYS && existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split('\n')) {
    const m = line.match(/^GEMINI_API_KEYS=(.*)$/); if (m) process.env.GEMINI_API_KEYS = m[1].replace(/^["']|["']$/g, '');
  }
}
const CATEGORIES = [
  ['tomato', 'late_blight', 'Late blight in tomatoes caused by Phytophthora infestans'],
  ['tomato', 'early_blight', 'Alternaria solani'],
  ['aman', 'blast', 'Pyricularia oryzae'],
  ['aman', 'bph', 'Nilaparvata lugens'],
  ['aman', 'false_smut', 'Ustilaginoidea virens'],
  ['aman', 'stem_borer', 'Scirpophaga incertulas'],
  ['aman', 'rice_bug', 'Leptocorisa oratorius'],
  ['wheat', 'leaf_rust', 'Puccinia triticina'],
  ['mustard', 'aphid', 'Lipaphis erysimi'],
  ['mustard', 'white_rust', 'Albugo candida'],
  ['mustard', 'alternaria', 'Alternaria brassicae'],
  ['mustard', 'orobanche', 'Orobanche aegyptiaca'],
];
const KEEP = new Set(["File:TomateBlattPhytophthorainfestans.jpg", "File:TomateTrossKrautundBraunfäulePhytophtorainfestans.jpg", "File:Tomaat Phytophthora.jpg", "File:Phytophthora infestans (late blight) on tomato.jpg", "File:Alternaria solani - leaf lesions.jpg", "File:Alternaria solani - stem lesions.jpg", "File:Early blight on tomato leaves (7871930010).jpg", "File:Rice blast.jpg", "File:Rice blast Magnaporthe grisea.jpg", "File:Rice blast symptoms.jpg", "File:Penyakit Karah (Reput Tangkai).jpg", "File:Nilaparvata lugens - Brown planthopper - UGA5190055.jpg", "File:Nilaparvata lugens 439634058.jpg", "File:Nilaparvata lugens 439632934.jpg", "File:U.Virens.jpg", "File:Rice false smut.jpg", "File:Ustilaginoidea virens 20151031-2.jpg", "File:Ustilaginoidea virens 20151031-3.jpg", "File:Ustilaginoidea virens 20151031-1.jpg", "File:Rice grains infected with false smut.jpg", "File:Scirpophaga incertulas.jpg", "File:Scirpophaga incertulas - moth.jpg", "File:Foto Penggerek Batang Padi (Scirpopaga Incertulas).jpg", "File:Scirpophaga incertulas (10.3897-BDJ.9.e73997) Figure 28e.jpg", "File:Alydidae at Kadavoor.jpg", "File:Leptocorisa oratorius-Kadavoor-2016-02-07-001.jpg", "File:Bruine roest op tarwe (Puccinia recondita f.sp. tritici on Triticum aestivum).jpg", "File:Wheat leaf rust on wheat.jpg", "File:Puccinia recondita f.sp. tritici on Triticum aestivum, Bruine roest op gewone tarwe.jpg", "File:Puccinia recondita f.sp. tritici on Triticum aestivum, Bruine roest op gewone tarwe uredosori.jpg", "File:Lipaphis erysimi.jpg", "File:Lipaphis erysimi 2.jpg", "File:Lipaphis erysimi - Mustard aphid - Hardal biti 02.jpg", "File:Lipaphis erysimi - Mustard aphid - Hardal biti 01.jpg", "File:Mustard- White rust.jpg", "File:Mustard- White rust - 2.jpg", "File:Mustard- White rust - 3.jpg", "File:Rucola Alternaria Befall.jpg", "File:Orobanche aegyptiaca 67.JPG", "File:Egyptian broomrape imported from iNaturalist photo 18391573 on 28 February 2024.jpg", "File:Egyptian broomrape imported from iNaturalist photo 28865432 on 28 February 2024.jpg"]);
const UA = { 'user-agent': 'AgrosEval/1.0 (crop doctor evaluation; non-commercial)' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function commons(params) {
  for (let i = 0; i < 6; i++) {
    const t = await (await fetch('https://commons.wikimedia.org/w/api.php?format=json&' + new URLSearchParams(params), { headers: UA })).text();
    try { return JSON.parse(t); } catch { await sleep(8000 * (i + 1)); }
  }
  throw new Error('Commons API kept refusing');
}

mkdirSync(dir, { recursive: true });
const photos = [];
for (const [crop, key, cat] of CATEGORIES) {
  await sleep(2500);
  const j = await commons({ action: 'query', generator: 'categorymembers', gcmtitle: 'Category:' + cat, gcmtype: 'file', gcmlimit: '60', prop: 'imageinfo', iiprop: 'url|mime|extmetadata', iiurlwidth: '1024' });
  for (const p of Object.values(j.query?.pages ?? {})) {
    if (!KEEP.has(p.title)) continue;
    const ii = p.imageinfo[0];
    const file = `${dir}/${p.pageid}.jpg`;
    if (!existsSync(file)) { await sleep(1500); const r = await fetch(ii.thumburl, { headers: UA }); if (!r.ok) continue; writeFileSync(file, Buffer.from(await r.arrayBuffer())); }
    photos.push({ crop, label: key, title: p.title, page: ii.descriptionurl, licence: ii.extmetadata?.LicenseShortName?.value ?? '', file });
  }
}

const { default: handler } = await import(new URL('api/doctor.js', ROOT));
const { CROP_PROBLEMS } = await import(new URL('src/data/crop_problems.js', ROOT));
const { namedFinding } = await import(new URL('src/engine/cropDoctor.js', ROOT));
const rows = [];
for (const ph of photos) {
  // JPEG, longest side 1024, as the app sends it (sips on macOS; the file is used as is elsewhere)
  try { execFileSync('sips', ['-s', 'format', 'jpeg', '-Z', '1024', ph.file, '--out', ph.file], { stdio: 'ignore' }); } catch { /* not macOS */ }
  const image = readFileSync(ph.file).toString('base64');
  const known = CROP_PROBLEMS[ph.crop].map((p) => ({ key: p.key, en: p.en }));
  let status = 0, json = null;
  const res = { setHeader() {}, status(s) { status = s; return this; }, json(v) { json = v; return this; } };
  await handler({ method: 'POST', headers: {}, socket: { remoteAddress: '127.0.0.1' }, body: JSON.stringify({ image, crop: ph.crop, lang: 'en', known, context: {} }) }, res);
  const rep = json?.report ?? null;
  const named = rep ? namedFinding(rep, ph.crop) : null;
  const keys = (rep?.findings ?? []).map((f) => f.key);
  rows.push({ title: ph.title, page: ph.page, licence: ph.licence, crop: ph.crop, label: ph.label, status, model: json?.model ?? null,
    findings: (rep?.findings ?? []).map((f) => ({ key: f.key, likelihood: f.likelihood })), named: named?.key ?? null,
    top1: keys[0] === ph.label, top3: keys.includes(ph.label) });
  console.log(ph.crop, ph.label, '->', keys.join(','), named ? '(named)' : '(not sure)');
  await sleep(3000);
}
const ok = rows.filter((r) => r.status === 200);
const named = ok.filter((r) => r.named);
const out = {
  generated: new Date().toISOString().slice(0, 10), script: 'scripts/check/doctor_web_eval.mjs',
  note: 'Labels are Wikimedia Commons categories, not an expert diagnosis; a small sample of open photos.',
  n: ok.length, failed: rows.length - ok.length,
  top1: ok.filter((r) => r.top1).length, top3: ok.filter((r) => r.top3).length,
  named: named.length, namedRight: named.filter((r) => r.named === r.label).length,
  rows,
};
writeFileSync(new URL('src/data/models/doctor_web_eval.json', ROOT), JSON.stringify(out, null, 1) + '\n');
console.log(`n ${out.n}  top-1 ${out.top1}  top-3 ${out.top3}  named ${out.named}, right ${out.namedRight}`);
