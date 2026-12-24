// Fetches the free models, textures and skies the home page's 3D films are built from into .cache/film3d (git-ignored), and
// draws the office's sign. home_films.mjs runs it; files already there are kept. Sources: docs/DATA_SOURCES.md, "Home page films".
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const CACHE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../.cache/film3d'), A = path.join(CACHE, 'assets');
const get = async (u) => { const r = await fetch(u, { headers: { 'User-Agent': 'asset-fetch/1.0' } }); if (!r.ok) throw new Error(`${r.status} ${u}`); return r; };
const save = async (u, p) => { if (existsSync(p)) return; const b = Buffer.from(await (await get(u)).arrayBuffer()); mkdirSync(path.dirname(p), { recursive: true }); writeFileSync(p, b); console.log('fetched', path.relative(CACHE, p)); };

// Poly Haven, CC0
const SKIES = ['belfast_sunset_puresky', 'kloofendal_48d_partly_cloudy_puresky', 'kloofendal_overcast_puresky', 'kloppenheim_06_puresky', 'qwantani_late_afternoon_puresky'];
const TEXTURES = ['bamboo_wall', 'brown_mud_03', 'brown_mud_dry', 'farm_soil', 'grass_path_2', 'leafy_grass', 'mud_cracked_dry_03', 'painted_plaster_wall', 'palm_bark', 'rusty_corrugated_iron', 'sparse_grass', 'thatch_roof_angled', 'wood_planks_dirt'];
const PLANTS = ['searsia_burchellii', 'searsia_lucida', 'shrub_02'];
// CC BY 4.0 (Josué Boisvert, by way of the Objaverse set) and NASA
const FILES = {
  'open/cow_a.glb': 'https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/000-042/99d333e3b4e4470a8d7d38436489c001.glb',
  'open/landsat8.glb': 'https://raw.githubusercontent.com/nasa/NASA-3D-Resources/master/3D%20Models/Landsat%208/Landsat%208.glb',
};
const LAND = path.join(A, 'earth/land.jpg'), LAND_AT = 'NASA Blue Marble, August 2004: world.topo.bathy.200408.3x5400x2700.jpg';

export async function assets() {
  const files = (n) => get(`https://api.polyhaven.com/files/${n}`).then((r) => r.json());
  for (const n of SKIES) { const p = path.join(A, 'hdri', `${n}.hdr`); if (!existsSync(p)) await save((await files(n)).hdri['4k'].hdr.url, p); }
  for (const n of TEXTURES) {
    if (existsSync(path.join(A, 'tex', `${n}_Diffuse.jpg`))) continue; const f = await files(n), k = n === 'palm_bark' ? '1k' : '2k';
    for (const m of ['nor_gl', 'Rough', 'Displacement', 'Diffuse']) if (f[m]) await save(f[m][k].jpg.url, path.join(A, 'tex', `${n}_${m}.jpg`));
  }
  for (const n of PLANTS) {
    const p = path.join(A, 'model', n, `${n}.gltf`); if (existsSync(p)) continue; const g = (await files(n)).gltf['1k'].gltf;
    for (const [k, v] of Object.entries(g.include)) await save(v.url, path.join(A, 'model', n, k)); await save(g.url, p);
  }
  for (const [p, u] of Object.entries(FILES)) await save(u, path.join(A, p));
  if (!existsSync(LAND)) throw new Error(`Put ${LAND_AT} (visibleearth.nasa.gov) at ${LAND}: its host does not answer scripts reliably.`);
  const sign = path.join(CACHE, 'sign.png');
  if (!existsSync(sign)) {
    const { default: sharp } = await import('sharp'), font = 'font-family="Bangla Sangam MN, Kohinoor Bangla, Noto Sans Bengali" text-anchor="middle"';
    await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1680" height="258"><rect width="1680" height="258" fill="#f3efe0"/><rect x="10" y="10" width="1660" height="238" fill="none" stroke="#1f5a43" stroke-width="7"/><text x="840" y="128" ${font} font-weight="700" font-size="104" fill="#1f5a43">উপজেলা কৃষি অফিস</text><text x="840" y="212" ${font} font-size="56" fill="#8a3324">(নমুনা · Sample)</text></svg>`)).png().toFile(sign);
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await assets();
