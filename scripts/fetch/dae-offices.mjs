// Every upazila agriculture office in Bangladesh, for "find your agriculture officer": the office phone and the head
// officer (the Upazila Agriculture Officer) exactly as the Department of Agricultural Extension's upazila page on the
// national portal publishes them (dae.<upazila>.<district>.gov.bd/pages/officers). Only the head officer is kept;
// no other staff, no photos. An email only when it is a .gov.bd address. The office point is the upazila
// headquarters from upazilas_bd.json, so it is approximate. A page that cannot be opened leaves the office with no
// contact rather than a guess. Idea from KrishiLoop's office builder (Apache-2.0); this script is our own.
// Writes src/data/region/agri_offices.json. Run: node scripts/fetch/dae-offices.mjs   (about 5 minutes)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { getGovBd, pool } from '../lib/govbd.mjs';
import { parseDaeOfficers } from '../../src/engine/agriOffices.js';

const ROOT = new URL('../../', import.meta.url);
const OUT = new URL('src/data/region/agri_offices.json', ROOT);
const UPZ = JSON.parse(readFileSync(new URL('src/data/region/upazilas_bd.json', ROOT), 'utf8')).upazilas;
const prev = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : { offices: [] };
const prevById = Object.fromEntries((prev.offices ?? []).map((o) => [o.id, o]));
const today = new Date().toISOString().slice(0, 10);

let done = 0;
const rows = await pool(UPZ, 8, async (u) => {
  // the DAE site usually shares the upazila portal's host name, but not always (dakop vs dacope): try both spellings
  const portal = u.portal && !/\/\/null$/.test(u.portal) ? new URL(u.portal).host : null;
  const district = portal?.split('.').slice(1, -2).join('.') || u.district.en.toLowerCase().replace(/[^a-z]/g, '');
  const hosts = [...new Set([portal, `${u.en.toLowerCase().replace(/[^a-z]/g, '')}.${district}.gov.bd`].filter(Boolean))];
  let url = null; let got = null;
  for (const h of hosts) {
    const tryUrl = `https://dae.${h}/pages/officers`;
    const html = await getGovBd(tryUrl, 2);
    const r = html ? parseDaeOfficers(html) : null;
    if (r) { url = tryUrl; got = r; break; }
  }
  if (++done % 50 === 0) console.log(`… ${done}/${UPZ.length}`);
  const base = {
    id: u.id, kind: u.kind, name: { bn: u.bn, en: u.en }, district: { bn: u.district.bn, en: u.district.en },
    division: { bn: u.division.bn, en: u.division.en }, at: u.hq, atFrom: u.hqFrom,
  };
  if (got) return { ...base, source: url, read: today, officer: got.head, officePhone: got.head?.officePhone ?? null };
  // the page did not open today: keep what an earlier run read, marked with its date, rather than lose it
  const p = prevById[u.id];
  if (p?.source) return { ...base, source: p.source, read: p.read, officer: p.officer, officePhone: p.officePhone, kept: true };
  return { ...base, source: null, read: null, officer: null, officePhone: null };
});

const stats = {
  offices: rows.length,
  withPage: rows.filter((o) => o.source).length,
  withOfficer: rows.filter((o) => o.officer?.name).length,
  withPhone: rows.filter((o) => o.officePhone || o.officer?.mobile).length,
  keptFromEarlier: rows.filter((o) => o.kept).length,
};
if (stats.withPage < 300) throw new Error(`only ${stats.withPage} DAE pages read; not overwriting ${OUT.pathname}`);
writeFileSync(OUT, `${JSON.stringify({
  provenance: {
    source: 'Department of Agricultural Extension upazila pages, Bangladesh National Portal (dae.<upazila>.<district>.gov.bd/pages/officers)',
    places: 'upazila headquarters from src/data/region/upazilas_bd.json (approximate office point)',
    retrieved: today, script: 'scripts/fetch/dae-offices.mjs', kept: 'head officer only, as published; email only if .gov.bd',
    callCentre: { phone: '16123', source: 'Agriculture Information Service, Krishi Call Centre' },
  },
  stats, offices: rows,
})}\n`);
console.log(stats);
