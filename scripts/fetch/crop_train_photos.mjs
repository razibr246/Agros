// Training photos for the crop check ("gate"): real plants of the 37 crops of the Crop Doctor and of other plants, from
// iNaturalist, openly licensed, one photo an observation and at most two of a photographer in each crop. Added to
// notebooks/local/web_train_photos.json as crop "gate" (class = the crop), which the Kaggle and Colab jobs download from.
// Every photographer in the two tests (scripts/eval/crop_photos.json, doctor_web_photos.json) is left out, so a test photo, or
// another photo of the same plant, never trains the model.
// Run: node scripts/fetch/crop_train_photos.mjs [per crop, default 150] [one crop or other_plant]     (about 3 minutes: iNaturalist asks for 1 request a second)
import fs from 'node:fs';

const ROOT = new URL('../../', import.meta.url).pathname, OUT = `${ROOT}notebooks/local/web_train_photos.json`, PER = Number(process.argv[2] ?? 150);
const read = (f) => JSON.parse(fs.readFileSync(`${ROOT}${f}`, 'utf8')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const LICENCES = 'cc0,cc-by,cc-by-sa,cc-by-nc,cc-by-nc-sa', API = 'https://api.inaturalist.org/v1/observations';
const TAXA = JSON.parse(fs.readFileSync(`${ROOT}scripts/fetch/crop_photos.mjs`, "utf8").match(/const TAXA = (\{[\s\S]*?\});/)[1].replace(/'/g, '"').replace(/([{,]\s*)(\w+):/g, '$1"$2":'));
const get = async (u) => { for (let i = 0; i < 4; i++) { try { const r = await fetch(u, { headers: { 'User-Agent': 'agros-fetch (crop recognition training list)' }, signal: AbortSignal.timeout(30000) }); if (r.ok) return await r.json(); } catch { /* retried */ } await sleep(2000 * (i + 1)); } throw new Error(`no answer: ${u.slice(0, 120)}`); };

const tests = [...read('scripts/eval/crop_photos.json').photos, ...read('scripts/eval/doctor_web_photos.json').photos];
const obs = [...new Set(tests.map((p) => /observations\/(\d+)/.exec(p.page ?? '')?.[1]).filter(Boolean))], banned = new Set(), found = new Set();
for (let i = 0; i < obs.length; i += 100) {
  for (const o of (await get(`${API}?id=${obs.slice(i, i + 100).join()}&per_page=200`)).results) { banned.add(o.user.id); found.add(String(o.id)); }
  await sleep(1000);
}
// a test observation we cannot trace to its photographer would leave a hole in the rule above
const lost = obs.filter((o) => !found.has(o));
console.log(`tests: ${obs.length} observations, ${banned.size} photographers left out, ${lost.length} observations no longer on iNaturalist`, lost.join());

const rows = [], taken = new Set();
async function collect(crop, query, ok, want) {
  const users = {}; let n = 0;
  for (const more of ['&quality_grade=research', '&captive=true']) for (let page = 1; page <= 4 && n < want; page++) {
    const r = await get(`${API}?${query}${more}&photos=true&photo_license=${LICENCES}&per_page=200&page=${page}&order_by=id`);
    for (const o of r.results) {
      const p = o.photos?.[0], ext = /\.(jpe?g|png)/i.exec(p?.url ?? '')?.[1];
      if (n >= want || !ext || !p.license_code || banned.has(o.user.id) || (users[o.user.id] ?? 0) >= 2 || taken.has(p.id) || !ok(o.taxon)) continue;
      users[o.user.id] = (users[o.user.id] ?? 0) + 1; taken.add(p.id); n++;
      rows.push([p.id, o.id, o.user.id, 'gate', crop, p.license_code, ext]);
    }
    await sleep(1000);
    if (r.results.length < 200) break;
  }
  console.log(crop, n);
}
const genera = new Set(Object.values(TAXA).map((t) => t.split(' ')[0]));
const ONLY = process.argv[3]; // one name: list it again and keep the other rows
for (const [crop, name] of Object.entries(TAXA)) if (!ONLY || ONLY === crop) await collect(crop, `taxon_name=${encodeURIComponent(name)}`, (t) => (t?.name ?? '').startsWith(name.split(' ')[0]), PER);
// other plants: whatever is photographed in India (many observers, much the same field plants), without the genera above
if (!ONLY || ONLY === 'other_plant') await collect('other_plant', 'taxon_id=47126&place_id=6681', (t) => t?.rank === 'species' && !genera.has(t.name.split(' ')[0]), PER * 3);
const old = read('notebooks/local/web_train_photos.json');
old.note = 'Training photos only. Every photographer who has a photo in scripts/eval/doctor_web_photos.json is left out, and for crop "gate" (scripts/fetch/crop_train_photos.mjs) those in crop_photos.json too. The class is the organism named on iNaturalist; not checked one by one.';
old.rows = [...old.rows.filter((r) => r[3] !== 'gate' || (ONLY && r[4] !== ONLY)), ...rows];
fs.writeFileSync(OUT, JSON.stringify(old));
console.log(rows.length, 'crop photos listed');
