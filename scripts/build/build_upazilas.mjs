// Every upazila of Bangladesh, for officer accounts (any upazila, not only the seven sample ones) and the national
// exchange.  node scripts/build/build_upazilas.mjs <hdx geojson dir> <bangladesh-geocode dir>
// Inputs (not committed):
//   OCHA COD-AB Bangladesh (HDX "cod-ab-bgd", CC BY-IGO): bgd_admincapitals.geojson — each upazila's headquarters
//     point with its BBS code, district and division; bgd_adminpoints.geojson — a point inside each upazila.
//   nuhil/bangladesh-geocode (GitHub, MIT): Bangla names and the upazila's gov.bd portal, joined on the BBS code.
// Output: src/data/region/upazilas_bd.json. Where the two sources disagree or a name is missing, the English name
// from OCHA is kept and `bn` is null — never a guessed spelling.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [hdx, geo] = process.argv.slice(2);
if (!hdx || !geo) { console.error('usage: node scripts/build/build_upazilas.mjs <hdxDir> <geocodeDir>'); process.exit(1); }
const OUT = new URL('../../src/data/region/upazilas_bd.json', import.meta.url);
const read = (p) => JSON.parse(readFileSync(p, 'utf8'));
const table = (d) => (Array.isArray(d) ? d.find((x) => x && x.type === 'table')?.data ?? d : d);

const capAll = read(join(hdx, 'bgd_admincapitals.geojson')).features;
const caps3 = new Map(capAll.filter((f) => f.properties.adm_p_lvl === 3).map((f) => [f.properties.adm3_pcode, f]));
const caps2 = new Map(capAll.filter((f) => f.properties.adm_p_lvl === 2).map((f) => [f.properties.adm2_pcode, f]));
const admin3 = read(join(hdx, 'bgd_admin3.geojson')).features.map((f) => f.properties);
const pts = new Map(read(join(hdx, 'bgd_adminpoints.geojson')).features.filter((f) => f.properties.level === 3).map((f) => [f.properties.srcid, f.geometry.coordinates]));
// Headquarters: the upazila's own capital point; a Sadar upazila's headquarters is its district town (filed as the
// district capital); a new upazila without either gets the point inside it. City corporations are urban, not upazilas.
const hqOf = (p) => {
  const own = caps3.get(p.adm3_srcid); if (own) return { at: own.geometry.coordinates, from: 'upazila HQ' };
  if (/Sadar|City Corporation/.test(p.adm3_name)) { const d = caps2.get(p.adm2_srcid); if (d) return { at: d.geometry.coordinates, from: 'district town' }; }
  const pt = pts.get(p.adm3_srcid); return pt ? { at: pt, from: 'point inside the upazila' } : null;
};
const gUp = table(read(join(geo, 'upazilas.json'))), gDi = table(read(join(geo, 'districts.json'))), gDv = table(read(join(geo, 'divisions.json')));
const byCode = new Map(gUp.map((u) => [u.bbs_code, u]));
const distByCode = new Map(gDi.map((d) => [d.bbs_code, d]));
const divByCode = new Map(gDv.map((d) => [d.bbs_code, d]));

const r5 = (x) => Math.round(x * 1e5) / 1e5;
const slug = (s) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
let bnMatched = 0, portal = 0;
const rows = admin3.map((p) => {
  const code = p.adm3_srcid, hq = hqOf(p);
  if (!hq) throw new Error(`no location for ${p.adm3_name}`);
  const [lon, lat] = hq.at;
  const g = byCode.get(code), d = distByCode.get(p.adm2_srcid), v = divByCode.get(p.adm1_srcid);
  if (g?.bn_name) bnMatched++;
  if (g?.url) portal++;
  const label = pts.get(code);
  return {
    id: slug(`${p.adm2_name}-${p.adm3_name}`),
    code,
    en: p.adm3_name, bn: g?.bn_name ?? null,
    kind: /City Corporation/.test(p.adm3_name) ? 'city_corporation' : 'upazila',
    district: { en: p.adm2_name, bn: d?.bn_name ?? null, code: p.adm2_srcid },
    division: { en: p.adm1_name, bn: v?.bn_name ?? null, code: p.adm1_srcid },
    hq: [r5(lat), r5(lon)], hqFrom: hq.from,
    areaKm2: Math.round(Number(p.area_sqkm) || 0),
    label: label ? [r5(label[1]), r5(label[0])] : null,
    portal: g?.url ? `https://${g.url.replace(/^https?:\/\//, '')}` : null,
  };
}).sort((a, b) => a.division.en.localeCompare(b.division.en) || a.district.en.localeCompare(b.district.en) || a.en.localeCompare(b.en));

const ids = new Set(); for (const r of rows) { if (ids.has(r.id)) r.id = `${r.id}-${r.code.slice(-4)}`; ids.add(r.id); }
const out = {
  sources: [
    'OCHA COD-AB Bangladesh, HDX cod-ab-bgd (CC BY-IGO): upazila headquarters, BBS codes, district and division',
    'nuhil/bangladesh-geocode (MIT): Bangla names and gov.bd portal addresses, joined on the BBS code',
  ],
  generated: new Date().toISOString().slice(0, 10),
  script: 'scripts/build/build_upazilas.mjs',
  stats: { units: rows.length, upazilas: rows.filter((r) => r.kind === 'upazila').length, cityCorporations: rows.filter((r) => r.kind === 'city_corporation').length, districts: new Set(rows.map((r) => r.district.code)).size, divisions: new Set(rows.map((r) => r.division.code)).size, banglaNames: bnMatched, portals: portal },
  upazilas: rows,
};
writeFileSync(OUT, JSON.stringify(out, null, 0) + '\n');
console.log(out.stats);
