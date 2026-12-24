// Main roads of Bangladesh from OpenStreetMap, in six overlapping tiles, by the HOT raw-data API (Overpass bans this machine).
//   node scripts/fetch/osm_roads.mjs [dir=.cache/osm_roads]     tiles already there are kept; a tile can take several minutes
// Read by scripts/build/build_roads.mjs and build_roads_fine.mjs. © OpenStreetMap contributors, ODbL 1.0. Needs `unzip`.
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const dir = process.argv[2] ?? '.cache/osm_roads', api = 'https://api-prod.raw-data.hotosm.org/v1', UA = { 'user-agent': 'roads-build-script' };
const LAT = [20.55, 22.75, 24.75, 26.7], LON = [88.0, 90.35, 92.75], O = 0.06;
const KINDS = ['motorway', 'trunk', 'primary', 'secondary'].flatMap((k) => [k, `${k}_link`]);
mkdirSync(dir, { recursive: true });
const jobs = [];
for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) jobs.push([LON[j] - O, LAT[i] - O, LON[j + 1] + O, LAT[i + 1] + O]);
async function tile([w, s, e, n], k) {
  if (existsSync(join(dir, `t${k}.geojson`))) return;
  const body = { geometry: { type: 'Polygon', coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]] }, outputType: 'geojson', fileName: `t${k}`, geometryType: ['line'], filters: { tags: { line: { join_or: { highway: KINDS } } }, attributes: { line: ['highway', 'ref'] } } };
  const r = await fetch(`${api}/snapshot/`, { method: 'POST', headers: { ...UA, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`tile ${k}: ${r.status} ${await r.text()}`);
  const { task_id } = await r.json();
  for (let i = 0; i < 180; i++) {
    const t = await (await fetch(`${api}/tasks/status/${task_id}/`, { headers: UA })).json();
    if (t.status === 'FAILURE') throw new Error(`tile ${k} failed`);
    if (t.status === 'SUCCESS') {
      const zip = join(dir, `t${k}.zip`); writeFileSync(zip, Buffer.from(await (await fetch(t.result.download_url)).arrayBuffer()));
      execFileSync('unzip', ['-oq', zip, `t${k}.geojson`, '-d', dir]); rmSync(zip); console.log(`t${k} ok`); return;
    }
    await new Promise((ok) => setTimeout(ok, 5000));
  }
  throw new Error(`tile ${k}: still waiting, run again`);
}
// the service drops a job now and then: each tile gets three tries of its own
const done = await Promise.allSettled(jobs.map(async (b, k) => { for (let n = 1; ; n++) try { return await tile(b, k); } catch (e) { console.log(String(e.message)); if (n === 3) throw e; } }));
if (done.some((d) => d.status === 'rejected')) process.exit(1);
