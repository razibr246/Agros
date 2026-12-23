// Agros's own learning loop: every half hour (launchd: scripts/learn/install.sh) it follows its training runs and does ONE other
// job: look online for new openly licensed photos of a disease, measure a phone model on the web test photos, check Chakra's
// search (RAG), set Chakra its daily exam, or check the live site. When a crop has enough new photos and Kaggle has free GPU hours it
// starts a training run. Rules in plan.js. It never touches this folder's files (other agents work here): it works under .cache/learn and
// .cache/kaggle_out, and a photo model that passes mayApply() is committed from a clean copy of the live branch, after all tests and
// the build pass there (git revert undoes one). Chakra's knowledge base itself is rebuilt and published every half hour by the Agros Bot.
//   node scripts/learn/agros_learn.mjs [--job photos|measure|search|exam|site] [--status] [--follow <kaggle run name>]
import fs from 'node:fs';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { SEEK, usable, nextJob, trainNext, mayApply } from './plan.js';

const ROOT = new URL('../../', import.meta.url).pathname, DIR = `${ROOT}.cache/learn/`, OUT = `${ROOT}.cache/kaggle_out/`, USER = 'razibr246';
fs.mkdirSync(DIR, { recursive: true });
const read = (f, or) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return or; } };
const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const st = read(`${DIR}state.json`, { last: {}, turn: {}, runs: {}, scores: {}, trainedAt: {}, usedIn: {} });
const save = () => { fs.writeFileSync(`${DIR}state.json.tmp`, JSON.stringify(st, null, 1)); fs.renameSync(`${DIR}state.json.tmp`, `${DIR}state.json`); };
const log = (job, note, more = {}) => { fs.appendFileSync(`${DIR}log.jsonl`, `${JSON.stringify({ at: new Date().toISOString(), job, note, ...more })}\n`); console.log(new Date().toISOString().slice(0, 16), job, note); };
const sh = (cmd, args, { timeout = 300e3, env, cwd = ROOT } = {}) => { const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', timeout, env: { ...process.env, ...env }, maxBuffer: 1 << 26 }); return { ok: r.status === 0, out: `${r.stdout ?? ''}${r.stderr ?? ''}`.trim() }; };
const API = 'https://api.inaturalist.org/v1/observations', sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = async (u) => { for (let i = 0; i < 3; i++) { try { const r = await fetch(u, { headers: { 'User-Agent': 'agros-fetch (crop photo list)' }, signal: AbortSignal.timeout(30e3) }); if (r.ok) return r.json(); } catch { /* again */ } await sleep(2000 * (i + 1)); } return null; };
const REPO_LIST = `${ROOT}notebooks/local/web_train_photos.json`, NEW_LIST = `${DIR}new_photos.json`;

/** Every photographer of a test photo: none of their photos may train a model. Kept for a week. */
async function testPhotographers() {
  const kept = read(`${DIR}test_photographers.json`, null);
  const obs = [...new Set(['crop_photos', 'doctor_web_photos'].flatMap((f) => read(`${ROOT}scripts/eval/${f}.json`, { photos: [] }).photos).map((p) => /observations\/(\d+)/.exec(p.page ?? '')?.[1]).filter(Boolean))];
  if (kept && kept.obs === obs.length && Date.now() - kept.at < 7 * 86400e3) return new Set(kept.ids);
  const ids = new Set();
  for (let i = 0; i < obs.length; i += 100) {
    const r = await get(`${API}?id=${obs.slice(i, i + 100).join()}&per_page=200`);
    if (!r) return null; // never go on with half a list: a test photographer could slip into training
    r.results.forEach((o) => ids.add(o.user.id)); await sleep(1000);
  }
  fs.writeFileSync(`${DIR}test_photographers.json`, JSON.stringify({ at: Date.now(), obs: obs.length, ids: [...ids] }));
  return ids;
}

const JOBS = {
  async photos() {
    const seek = SEEK[(st.turn.photos ?? 0) % SEEK.length]; st.turn.photos = (st.turn.photos ?? 0) + 1;
    const banned = await testPhotographers(); if (!banned) return log('photos', 'iNaturalist did not answer; nothing added');
    // sample photos shown on the Crop Doctor page stay unseen too
    const shown = Object.values(read(`${ROOT}src/data/media/crop_samples.json`, { photos: {} }).photos).map((p) => Number(p.page.split('/').pop()));
    const mine = read(NEW_LIST, []), known = new Set([...read(REPO_LIST, { rows: [] }).rows, ...mine].map((r) => r[0]));
    const page = Math.floor((st.turn.photos - 1) / SEEK.length) % 3 + 1;
    const r = await get(`${API}?taxon_name=${encodeURIComponent(seek.taxon)}&photos=true&quality_grade=research&photo_license=cc0,cc-by,cc-by-sa,cc-by-nc,cc-by-nc-sa&per_page=200&page=${page}&order_by=id`);
    if (!r) return log('photos', 'iNaturalist did not answer; nothing added');
    const rows = usable(r.results.filter((o) => !shown.includes(o.id)), seek, { banned, known, waiting: mine });
    fs.writeFileSync(NEW_LIST, JSON.stringify([...mine, ...rows]));
    log('photos', `${seek.crop} ${seek.cls}: ${rows.length} new photos (${mine.length + rows.length} waiting in all)`);
  },
  measure() {
    const crops = [...new Set(read(`${ROOT}scripts/eval/doctor_web_photos.json`, { photos: [] }).photos.map((p) => p.crop))];
    const crop = crops[(st.turn.measure ?? 0) % crops.length]; st.turn.measure = (st.turn.measure ?? 0) + 1;
    const s = webScore(crop); if (!s) return log('measure', `${crop}: could not be scored`);
    const was = st.scores[crop]; st.scores[crop] = s.right / s.n;
    log('measure', `${crop}: first guess right on ${s.right} of ${s.n} web photos${was != null && s.right / s.n < was - 0.02 ? ' — LOWER than last time, look at it' : ''}`, s);
  },
  search() { // the newest app data into the knowledge base and its neural search vectors, then the search questions
    const t = tree(); if (!t) return log('search', 'no clean copy of the live branch');
    const made = sh('node', ['scripts/build/train_chakra_brain.mjs'], { cwd: t }).ok && sh('node', ['scripts/build/chakra_embed.mjs'], { cwd: t, timeout: 600e3 }).ok;
    if (!made) return log('search', 'Chakra’s knowledge base could not be rebuilt, look at it', { ok: false });
    const r = sh('node', ['--test', 'src/engine/chakraRetrieval.test.js', 'src/engine/semanticSearch.test.js'], { timeout: 240e3, cwd: t });
    log('search', r.ok ? 'Chakra’s knowledge base rebuilt from today’s data; it finds the right passages (search tests pass)' : 'Chakra’s search tests FAIL, look at it', { ok: r.ok });
  },
  exam() { // Chakra answers the bench questions through the live AI; the marks are kept, never a claim about models not tested
    const t = tree(); if (!t) return log('exam', 'no clean copy of the live branch');
    const r = sh('node', [`--env-file-if-exists=${ROOT}.env.local`, 'scripts/eval/chakra_bench.mjs'], { cwd: t, timeout: 900e3 });
    const b = r.ok ? read(`${t}src/data/models/chakra_bench.json`, null) : null;
    if (!b?.summary?.length) return log('exam', `not taken: ${r.out.slice(-160)}`, { ok: false });
    log('exam', b.summary.map((s) => `${s.config}: ${s.solved} of ${s.cases} solved`).join('; '), { missed: b.rows.filter((x) => !(x.answered && x.checkOk && x.judgeOk && x.mentionOk)).map((x) => x.case) });
  },
  async site() {
    const bad = [];
    for (const p of ['', 'api/health', 'vendor/ort/ort.wasm.min.mjs', 'models/doctor/rice_doctor.onnx']) {
      try { const r = await fetch(`https://agroscongress.vercel.app/${p}`, { method: p.endsWith('onnx') ? 'HEAD' : 'GET', signal: AbortSignal.timeout(20e3) }); if (!r.ok) bad.push(`${p || 'home'} ${r.status}`); } catch { bad.push(`${p || 'home'} no answer`); }
    }
    log('site', bad.length ? `PROBLEM: ${bad.join(', ')}` : 'live site, its API and its models answer', { ok: !bad.length });
  },
};

/** First guesses right on one crop's web test photos, with the shipped model or a candidate in `dir`. */
function webScore(crop, dir = null) {
  const f = `${DIR}score_${crop}${dir ? '_new' : ''}.json`;
  const r = sh('node', ['scripts/eval/doctor_web_score.mjs', '--fast', '--crop', crop, '--json', f], { timeout: 240e3, env: dir ? { DOCTOR_MODEL_DIR: dir } : {} });
  const rows = r.ok ? read(f, null)?.rows : null;
  const right = (h) => rows.filter((x) => (!h || x.split === h) && x.views.centre.said === x.want).length;
  return rows?.length ? { crop, right: right(), n: rows.length, halves: { tune: right('tune'), held: right('held') }, file: f } : null;
}

const sha = (f) => createHash('sha256').update(fs.readFileSync(f)).digest('hex');
/** A clean copy of the live branch of its own (.cache/learn/live), so nobody's unfinished work is read, changed or published. */
function tree() {
  const t = `${DIR}live/`;
  if (!sh('git', ['fetch', '-q', 'agros', 'main'], { timeout: 600e3 }).ok) return null;
  if (!fs.existsSync(`${t}.git`) && !sh('git', ['worktree', 'add', '--detach', t, 'agros/main']).ok) return null;
  if (!sh('git', ['checkout', '-q', '--detach', '-f', 'agros/main'], { cwd: t }).ok) return null;
  if (!fs.existsSync(`${t}node_modules`)) fs.symlinkSync(`${ROOT}node_modules`, `${t}node_modules`);
  fs.mkdirSync(`${t}.cache`, { recursive: true });
  if (!fs.existsSync(`${t}.cache/transformers`) && fs.existsSync(`${ROOT}.cache/transformers`)) fs.symlinkSync(`${ROOT}.cache/transformers`, `${t}.cache/transformers`);
  return t;
}
/** Puts a model that passed mayApply() into the live branch: gate again, record its training photos, all tests, build, commit, push. */
function apply(name, dir, crop, old, fresh, gate) {
  const t = tree(); if (!t) return 'no clean copy of the live branch';
  const onnx = `public/models/doctor/${crop}_doctor.onnx`;
  const may = mayApply({ gate, old, fresh, sameShipped: fs.existsSync(t + onnx) && sha(t + onnx) === sha(ROOT + onnx) });
  if (!may.ok) return may.why;
  const p = sh('node', ['scripts/ml/promote_doctor.mjs', dir, '--apply', '--kernel', `${USER}/agros-doctor-phone-${name}`, '--web', old.file, fresh.file], { cwd: t });
  if (!/1 model\(s\) promoted/.test(p.out)) return 'the gate refused it on the live branch';
  const used = read(`${OUT}${name}/web_list.json`, null), f = `${t}notebooks/local/web_train_photos.json`, list = read(f, null);
  if (used && list) { const have = new Set(list.rows.map((r) => r[0])); fs.writeFileSync(f, JSON.stringify({ ...list, rows: [...list.rows, ...used.rows.filter((r) => r[3] === crop && !have.has(r[0]))] })); }
  for (const s of ['test', 'build']) if (!sh('npm', ['run', s], { cwd: t, timeout: 1500e3 }).ok) return `npm run ${s} fails with it: not applied`;
  sh('git', ['add', 'public/models/doctor', 'src/data/models/colab', 'src/data/models/doctor_registry.json', 'notebooks/local/web_train_photos.json'], { cwd: t });
  if (!sh('git', ['commit', '-q', '-m', `Crop doctor learned: a better ${crop} model (${may.why})`, '-m', `Trained on Kaggle (${name}) and applied by scripts/learn after the promotion gate, all tests and the build passed.`], { cwd: t }).ok) return 'could not be committed';
  return sh('git', ['push', 'agros', 'HEAD:main'], { cwd: t, timeout: 900e3 }).ok ? `APPLIED: ${may.why}` : 'passed everything, but the push was refused: a person must apply it';
}

/** Follows each training run on Kaggle; a finished one is downloaded and compared with the shipped model, never applied. */
function follow() {
  let running = 0;
  for (const [name, run] of Object.entries(st.runs)) {
    if (run.done) continue;
    const s = /KernelWorkerStatus\.(\w+)/.exec(sh('kaggle', ['kernels', 'status', `${USER}/agros-doctor-phone-${name}`], { timeout: 60e3 }).out)?.[1];
    if (!s || s === 'RUNNING' || s === 'QUEUED') { running++; if (run.seen !== s) { run.seen = s; log('train', `${name}: ${s ?? 'Kaggle did not answer'}`); } continue; }
    if (s !== 'COMPLETE') { run.done = s; log('train', `${name}: ended as ${s}`); continue; }
    const d = `${OUT}${name}`; fs.mkdirSync(d, { recursive: true });
    if (!sh('kaggle', ['kernels', 'output', `${USER}/agros-doctor-phone-${name}`, '-p', d], { timeout: 1500e3 }).ok) { log('train', `${name}: finished, download failed; tried again next time`); continue; }
    run.done = 'COMPLETE';
    for (const sub of fs.readdirSync(d)) {
      const crop = fs.existsSync(`${d}/${sub}/`) && fs.statSync(`${d}/${sub}`).isDirectory() ? /doctor_([a-z]+)_results/.exec(fs.readdirSync(`${d}/${sub}`).join(' '))?.[1] : null;
      if (!crop) continue;
      const old = webScore(crop), fresh = old && webScore(crop, `${d}/${sub}`);
      const check = sh('node', ['scripts/ml/promote_doctor.mjs', `${d}/${sub}`, ...(fresh ? ['--web', old.file, fresh.file] : [])]);
      fs.writeFileSync(`${d}/${sub}/promotion_check.txt`, check.out);
      log('train', `${name}/${sub}: ${crop} ${fresh ? `web photos ${old.right} -> ${fresh.right} of ${old.n}; ` : ''}${fresh ? apply(name, `${d}/${sub}`, crop, old, fresh, check.out) : 'a person decides'} (.cache/kaggle_out/${name}/${sub}/promotion_check.txt)`);
    }
  }
  return running;
}

function train(running) {
  const mine = read(NEW_LIST, []), fresh = {};
  mine.forEach((r, i) => { if (i >= (st.usedIn[r[3]] ?? 0)) fresh[r[3]] = (fresh[r[3]] ?? 0) + 1; });
  const quota = running ? null : /^GPU\s+[\d.]+h\s+([\d.]+)h/m.exec(sh('kaggle', ['quota'], { timeout: 60e3 }).out)?.[1];
  const pick = trainNext({ fresh, scores: st.scores, running, quotaH: quota == null ? null : Number(quota), trainedAt: st.trainedAt, now: Date.now() });
  if (!pick.crop) { if (st.why !== pick.why) { st.why = pick.why; log('train', `no new run: ${pick.why}`); } return; }
  const list = read(REPO_LIST, null), merged = `${DIR}train_list.json`, name = `l${new Date().toISOString().slice(2, 10).replace(/-/g, '')}${pick.crop}`;
  const have = new Set(list.rows.map((r) => r[0]));
  fs.writeFileSync(merged, JSON.stringify({ ...list, rows: [...list.rows, ...mine.filter((r) => !have.has(r[0]))] }));
  const r = sh('python3', ['notebooks/kaggle/push_round4.py', name, '3.5', pick.crop], { env: { WEB_LIST: merged } });
  if (!/successfully pushed/.test(r.out)) return log('train', `${name}: not started: ${r.out.slice(-160)}`);
  fs.mkdirSync(`${OUT}${name}`, { recursive: true }); fs.copyFileSync(merged, `${OUT}${name}/web_list.json`);
  st.runs[name] = { crop: pick.crop, at: Date.now() }; st.trainedAt[pick.crop] = Date.now(); st.usedIn[pick.crop] = mine.length; st.why = null;
  log('train', `${name}: training ${pick.crop} on Kaggle (${pick.why})`);
}

if (process.argv.includes('--status')) {
  const lines = fs.existsSync(`${DIR}log.jsonl`) ? fs.readFileSync(`${DIR}log.jsonl`, 'utf8').trim().split('\n').slice(-20).map(JSON.parse) : [];
  console.log('web test scores:', Object.fromEntries(Object.entries(st.scores).map(([k, v]) => [k, `${Math.round(v * 100)}%`])), '\nnew photos waiting:', read(NEW_LIST, []).length, '\nruns:', st.runs);
  lines.forEach((l) => console.log(l.at.slice(0, 16), l.job.padEnd(8), l.note)); process.exit(0);
}
if (arg('--follow')) { st.runs[arg('--follow')] ??= { at: Date.now() }; save(); }
const LOCK = `${DIR}lock`; // one copy at a time; a lock left by a crash is ignored after two hours
if (fs.existsSync(LOCK) && Date.now() - fs.statSync(LOCK).mtimeMs < 2 * 3600e3) { console.log('another copy is running'); process.exit(0); }
fs.writeFileSync(LOCK, String(process.pid));
try {
  const job = arg('--job') ?? nextJob(st.last, Date.now(), { busy: os.loadavg()[0] > os.cpus().length });
  if (JOBS[job]) { st.last[job] = Date.now(); save(); await JOBS[job](); save(); }
  const running = follow(); save(); train(running);
} catch (e) { log('error', String(e?.message ?? e).slice(0, 200)); } finally { save(); fs.rmSync(LOCK, { force: true }); }
