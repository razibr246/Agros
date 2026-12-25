// Evidence (redesign step 6): recomputes every measured number from the committed data and code and writes it, each
// with the command that produced it, into the "Measured by script" section of docs/EVIDENCE.md and into
// docs/evidence/measured.json. Nothing here is typed in by hand: a number that cannot be measured is listed as missing.
//
//   npm run evidence            retrieval, offline answer check, FAO-56 unit checks, harvest scores, last mobile run
//   npm run evidence -- --live  also puts the fixed questions to the live Chakra agent (api/agent.js, keys from
//                               .env.local) and saves the answers to docs/evidence/answers_live.json
//   npm run evidence -- --tests also runs npm test and saves the counts to docs/evidence/tests.json
//   npm run check:mobile        the mobile and offline browser run (scripts/check/mobile_offline.mjs) it reads
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { spawnSync, execSync } from 'node:child_process';
import { searchRAG } from '../../src/engine/chakraLLM.js';
import { checkReply } from '../../src/engine/replyCheck.js';
import { createSession, respond } from '../../src/voice/brain.js';
import { hargreaves } from '../../src/engine/agroclimate.js';
import { fieldWater } from '../../src/engine/fieldwater.js';
import { planIrrigation } from '../../src/engine/irrigationPlan.js';
import { RABI_CROPS } from '../../src/engine/crops.js';
import { ymd, addDays, iso } from '../../src/engine/dates.js';
import { CUT } from '../../src/engine/doctorModel.js';
import { farmerContext, agentData } from '../lib/evidence_ctx.mjs';
import { gateOf } from '../../src/engine/answerGate.js';
import { testCounts } from '../lib/test_counts.mjs';
import { measureAnswers, PRICES_CHECKED, PRICES_URL } from '../../src/engine/costToServe.js';
import { TK_PER_USD } from '../../src/engine/exchange.js';
import { usageMeter } from '../lib/usage_meter.mjs';
import { oneField } from '../lib/one_field.mjs';
import { runDgEval } from '../../src/engine/dgEval.js';

const ROOT = new URL('../../', import.meta.url);
const rel = (p) => new URL(p, ROOT);
const readJson = (p) => JSON.parse(readFileSync(rel(p)));
const LIVE = process.argv.includes('--live');
const TESTS = process.argv.includes('--tests');
const today = new Date().toISOString().slice(0, 10);
const r3 = (x) => Math.round(x * 1000) / 1000;
const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
mkdirSync(rel('docs/evidence/'), { recursive: true });

// ---- 1. Retrieval: the Chakra knowledge base against hand-written farmer questions (BM25, as the app runs it) ----
function retrieval() {
  const set = readJson('scripts/build/chakra_retrieval_eval.json').questions;
  let hit1 = 0, hit3 = 0;
  const byLang = {};
  const misses = [];
  for (const q of set) {
    const r = searchRAG(q.q, { topK: 3 });
    const titles = (r.results ?? r).map((c) => (c.chunk ?? c).title);
    const lang = /[ঀ-৿]/.test(q.q) ? 'bn' : 'en';
    byLang[lang] ??= { n: 0, hit1: 0 };
    byLang[lang].n += 1;
    if (titles[0]?.includes(q.expect)) { hit1++; byLang[lang].hit1++; }
    if (titles.some((t) => t?.includes(q.expect))) hit3++;
    else misses.push(q.q);
  }
  const kb = readJson('src/data/models/chakra_knowledge_base.json');
  return { n: set.length, passages: kb.rag.chunks.length, hit1, hit3, byLang, missesTop3: misses };
}

// ---- 2. Answer check: the fixed question set through the offline engine and, with --live, the live agent ----
function offlineAnswers(set) {
  const c = farmerContext(set.farmer);
  return set.questions.map(({ q, lang }) => {
    const reply = String(respond(q, c.snap, createSession({ role: 'farmer', lang })).say ?? '');
    const chk = checkReply({ reply, data: agentData(c, q), role: 'farmer', message: q, lang });
    return { q, lang, ok: chk.ok, problems: chk.problems.map((p) => p.id), reply };
  });
}

async function liveAnswers(set) {
  for (const line of existsSync(rel('.env.local')) ? readFileSync(rel('.env.local'), 'utf8').split('\n') : []) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  const { default: handler } = await import('../../api/agent.js');
  const c = farmerContext(set.farmer);
  const out = new Array(set.questions.length);
  const meter = usageMeter();
  const ask = async (i) => {
    const { q, lang } = set.questions[i];
    let status = 0, body = null;
    const res = { setHeader() {}, status(s) { status = s; return this; }, json(b) { body = b; return this; } };
    const t0 = Date.now();
    const calls = await meter.run(async () => {
      try {
        await handler({ method: 'POST', headers: {}, body: { role: 'farmer', lang, message: q, history: [], data: agentData(c, q) } }, res);
      } catch (e) { status = -1; body = { error: String(e?.message ?? e) }; }
      return Date.now() - t0;
    });
    const chk = body?.check ?? null;
    out[i] = { q, lang, status, ms: calls.value, model: body?.model ?? null, provider: body?.provider ?? null,
      ok: chk?.ok ?? null, attempts: chk?.attempts ?? null, repaired: chk?.repaired ?? null,
      problems: (chk?.problems ?? []).map((p) => p.id), reply: body?.reply ?? null, error: body?.error ?? null, calls: calls.calls };
    process.stdout.write(`${status === 200 ? (chk?.ok ? '✓' : '~') : '✗'} `);
  };
  // three questions at a time: quick, and still gentle on the free keys' per-minute limits
  let next = 0;
  await Promise.all([0, 1, 2].map(async () => { while (next < set.questions.length) await ask(next++); }));
  meter.stop();
  process.stdout.write('\n');
  return out;
}

// An amount written in words ("four to six maunds", "চার থেকে ছয় মণ"): G1 reads these since 10 Dec 2026
// (statedNumbers in replyCheck.js); they are still counted here, so it is visible how many answers rely on that.
const WORD_NUM = String.raw`(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|hundred|এক|দুই|তিন|চার|পাঁচ|ছয়|সাত|আট|নয়|দশ|বিশ|ত্রিশ|পঞ্চাশ|একশ)`;
const UNIT_WORD = String.raw`(?:maunds?|kg|kilos?|mm|millimet\w*|taka|percent|degrees?|মণ|কেজি|মিমি|মিলিমিটার|টাকা|শতাংশ|ডিগ্রি)`;
const SPELLED = new RegExp(String.raw`${WORD_NUM}(?:\s+(?:to|or|থেকে|বা)\s+${WORD_NUM})?\s+${UNIT_WORD}`, 'i');
const spelled = (t) => SPELLED.test(String(t ?? ''));

function summarise(rows) {
  const answered = rows.filter((r) => r.status === undefined || r.status === 200);
  const problemCount = {};
  for (const r of rows) for (const id of r.problems ?? []) problemCount[id] = (problemCount[id] ?? 0) + 1;
  return {
    n: rows.length, answered: answered.length,
    firstTry: answered.filter((r) => r.ok && (r.attempts ?? 1) === 1).length,
    afterRetry: answered.filter((r) => r.ok && r.attempts === 2).length,
    repaired: answered.filter((r) => r.repaired).length,
    passed: answered.filter((r) => r.ok).length,
    spelledAmounts: answered.filter((r) => spelled(r.reply)).map((r) => r.q),
    problemCount,
  };
}

// ---- 3. FAO-56 unit checks, run on the engine's own functions ----
function fao56() {
  const checks = [];
  // FAO-56 Example 8: extra-terrestrial radiation at 20° S on 3 September is 32.2 MJ m⁻² day⁻¹. hargreaves() is
  // 0.0023 · 0.408 · Ra · (Tmean + 17.8) · √ΔT (eq. 52); with ΔT = 1 and Tmean = −16.8 it returns 0.0023 · 0.408 · Ra.
  const ra = hargreaves(-16.3, -17.3, -20, ymd(2026, 9, 3)) / (0.0023 * 0.408);
  checks.push({ id: 'Ra', what: 'Extra-terrestrial radiation, 20° S, 3 Sep (FAO-56 Example 8)', expected: 32.2, got: Math.round(ra * 10) / 10, ok: Math.abs(ra - 32.2) < 0.1 });
  // 1 mm over 1 ha = 10 m³. 1 ha = 247.105 decimals (1 decimal = 40.4686 m²).
  const plantT = ymd(2026, 11, 20), now = ymd(2026, 12, 20);
  const wx = { today: 30, days: Array.from({ length: 46 }, (_, i) => ({ d: iso(addDays(addDays(now, -30), i)), tmax: 27, tmin: 13, rain: 0, et0: 3.5 })) };
  const soil = readJson('src/data/soil/soil_godagari.json').unions.Deopara; // committed SoilGrids soil of a demo union
  const fw = fieldWater({ crop: RABI_CROPS.wheat, plantT, soil, area_dec: 247.105, wx, today: now });
  const perMmHa = fw?.gross ? fw.m3 / fw.gross : null;
  checks.push({ id: 'm3_fieldwater', what: 'Pumped water, m³ per mm over 1 ha (fieldwater.js)', expected: 10, got: perMmHa == null ? null : r3(perMmHa), ok: perMmHa != null && Math.abs(perMmHa - 10) < 0.001 });
  const plan = fw ? planIrrigation(fw) : null;
  checks.push({ id: 'm3_plan', what: 'Two-week plan, m³ per mm over 1 ha (irrigationPlan.js)', expected: 10, got: plan ? r3(plan.m3PerMm) : null, ok: !!plan && Math.abs(plan.m3PerMm - 10) < 0.001 });
  // Net to gross: the plan pumps net ÷ 0.6 field efficiency.
  checks.push({ id: 'gross', what: 'Gross = net ÷ 0.6 field efficiency', expected: fw ? r3(fw.net / 0.6) : null, got: fw ? r3(fw.gross) : null, ok: !!fw && Math.abs(fw.gross - fw.net / 0.6) < 1e-9 });
  return checks;
}

// ---- 4. Harvest models (written by npm run train:harvest) ----
function harvest() {
  const m = readJson('src/data/models/harvest_model.json');
  const rows = Object.entries(m.results).map(([name, r]) => ({ name, accuracy: r.accuracy, macroF1: r.macroF1, brier: r.brier }));
  return { trained: m.provenance.trained, n: m.n, rows, best: m.best, beatsBase: m.beatsBase, beatsCropOnly: m.beatsCropOnly };
}

// ---- 5. The last mobile and offline browser run ----
const mobile = () => (existsSync(rel('docs/evidence/mobile.json')) ? readJson('docs/evidence/mobile.json') : null);

// ---- Write ----
const set = readJson('scripts/build/answer_check_eval.json');
const R = retrieval();
const off = offlineAnswers(set);
let live = existsSync(rel('docs/evidence/answers_live.json')) ? readJson('docs/evidence/answers_live.json') : null;
if (LIVE) {
  const rows = await liveAnswers(set);
  live = { run: new Date().toISOString(), farmer: set.farmer, rows };
  writeFileSync(rel('docs/evidence/answers_live.json'), JSON.stringify(live, null, 1) + '\n');
  const cost = measureAnswers(rows);
  if (cost) writeFileSync(rel('docs/evidence/ai_cost.json'), JSON.stringify({ run: live.run, pricesChecked: PRICES_CHECKED, pricesUrl: PRICES_URL, ...cost }, null, 1) + '\n');
}
if (TESTS) {
  const r = spawnSync('npm', ['test'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const counts = testCounts(`${r.stdout}\n${r.stderr}`);
  if (counts.tests == null) { console.error('npm test printed no totals; docs/evidence/tests.json is left as it was.'); process.exit(1); }
  const commit = execSync('git rev-parse --short HEAD', { cwd: ROOT, encoding: 'utf8' }).trim();
  const dirty = execSync('git status --porcelain', { cwd: ROOT, encoding: 'utf8' }).trim().length > 0;
  writeFileSync(rel('docs/evidence/tests.json'), JSON.stringify({ run: new Date().toISOString(), commit, dirty, ...counts }, null, 1) + '\n');
}
const T = existsSync(rel('docs/evidence/tests.json')) ? readJson('docs/evidence/tests.json') : null;
const OF = oneField(), F = fao56(), H = harvest(), M = mobile(), RC = retrievalRuns(), CD = cropDoctor(), DT = detector(), TD = tomatoDoctor(), NN = neuralFresh();

// The leaf detector (notebooks/local/run_detector.py): mAP on PlantDoc's own test split, read from its results file
// The crop doctor's currently shipped tomato leaf model from doctor_registry.json (with legacy run note if present)
function tomatoDoctor() {
  const regPath = 'src/data/models/doctor_registry.json';
  if (existsSync(rel(regPath))) {
    const m = readJson(regPath)?.models?.tomato;
    if (m?.test) {
      return {
        file: regPath,
        shipped: true,
        model: m.model,
        imageSize: m.image_size,
        classes: m.classes?.length ?? 0,
        cut: m.cut,
        promoted: m.promoted?.slice(0, 10) ?? m.version?.slice(0, 10),
        test: { acc: m.test.accuracy, n: m.test.n, answered: m.test.answered, right: m.test.right },
        field: (m.field ?? []).map((x) => ({ source: x.source, n: x.n, acc: x.accuracy })),
        auto: (m.auto ?? []).length,
      };
    }
  }
  const p = 'src/data/models/colab/doctor_colab_results.json';
  if (!existsSync(rel(p))) return null;
  const d = readJson(p), name = d.best, r = d.results?.[name];
  if (!r?.field) return null;
  const at = r.field.selective?.find((s) => s.cut === CUT);
  return { file: p, shipped: false, generated: d.generated?.slice(0, 10), ranOn: d.ran_on, run: name, data: d.data,
    lab: r.lab && { acc: r.lab.accuracy, n: r.lab.n }, field: { acc: r.field.accuracy, ci: r.field.ci95, n: r.field.n },
    atCut: at && { cut: CUT, answered: at.answered, acc: at.accuracy } };
}

// ChakraLLM neural path on the fresh question set: app facts stated and dose traps, scored by the eval script itself
function neuralFresh() {
  const p = 'src/data/models/colab/chakra_neural_fresh_results.json';
  if (!existsSync(rel(p))) return null;
  const d = readJson(p);
  return d.neural?.right == null ? null : { file: p, generated: d.generated?.slice(0, 10), model: d.model, n: d.questions, rules: d.rules, neural: d.neural };
}

function detector() {
  const p = 'src/data/models/colab/detector_results.json';
  if (!existsSync(rel(p))) return null;
  const d = readJson(p);
  return d.smoke_test ? null : { file: p, generated: d.generated?.slice(0, 10), model: d.model?.id, licence: d.model?.licence, ranOn: d.ran_on,
    train: d.data?.train_photos, leftOut: d.data?.left_out_size_zero?.length ?? 0, results: d.results };
}

// Retrieval comparisons run outside the app (Colab / local notebook, Gemini API): read from their result files, never typed
function retrievalRuns() {
  const out = [];
  for (const f of ['retrieval_colab_results.json', 'retrieval_gemini_results.json']) {
    const p = `src/data/models/colab/${f}`;
    if (!existsSync(rel(p))) continue;
    const d = readJson(p), rows = Object.entries(d.results ?? {});
    const top = rows.sort((a, b) => b[1].hit1 - a[1].hit1)[0];
    out.push({ file: p, generated: d.generated?.slice(0, 10), ranOn: d.ran_on, questions: d.data?.questions, passages: d.data?.passages,
      bm25: d.results?.BM25?.hit1, best: top && { name: top[0], hit1: top[1].hit1, ci: top[1].hit1_ci95 } });
  }
  return out;
}

// The crop doctor's photo classifiers: how many crop sets clear each bar on their own measured counts (answerGate.js)
function cropDoctor() {
  const out = [];
  for (const [t, f] of [[0.95, 'crop_disease_results.json'], [0.97, 'crop_disease_results_97.json'], [0.99, 'crop_disease_results_99.json']]) {
    const p = `src/data/models/colab/${f}`;
    if (!existsSync(rel(p))) continue;
    const crops = Object.entries(readJson(p).crops ?? {});
    const scored = crops.filter(([, c]) => !c.error && c.whenSure), failed = crops.filter(([, c]) => c.error).map(([k]) => k);
    const pass = scored.filter(([, c]) => gateOf(c.whenSure, t).mayAnswer).map(([k]) => k).sort();
    // runs before 10 Dec 2026 wrote the sample note only into the 95% file: take it from there, same crop, same photo count
    const base = existsSync(rel('src/data/models/colab/crop_disease_results.json')) ? readJson('src/data/models/colab/crop_disease_results.json').crops ?? {} : {};
    const sampleOf = (k, c) => c.sample ?? (base[k]?.sample && base[k].photos === c.photos ? base[k].sample : null);
    const sampled = scored.filter(([k, c]) => sampleOf(k, c)).map(([k, c]) => `${k} ${sampleOf(k, c).photosUsed} of ${sampleOf(k, c).photosInSet}`);
    out.push({ target: t, file: p, scored: scored.length, failed, pass, sampled });
  }
  return out;
}
const D = runDgEval();
const offS = summarise(off), liveS = live ? summarise(live.rows) : null;
const measured = { generated: today, retrieval: R, answers: { offline: { ...offS, rows: off }, live: live ? { run: live.run, ...liveS } : null }, fao56: F, harvest: H, mobile: M, retrievalRuns: RC, cropDoctor: CD, detector: DT, tomatoDoctor: TD, neuralFresh: NN,
  dgEval: { version: D.version, total: D.total, passed: D.passed, failed: D.failed, passRate: D.passRate, redLine: D.redLine, factuality: D.factuality, dialects: D.dialects } };
writeFileSync(rel('docs/evidence/measured.json'), JSON.stringify(measured, null, 1) + '\n');

const fmt = (x) => (x == null ? '–' : String(x));
const probs = (pc) => Object.entries(pc).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ') || 'none';
const models = [...new Set((live?.rows ?? []).map((r) => r.model).filter(Boolean))].join(', ');
const lines = [];
lines.push(`Generated ${today} by \`npm run evidence\` (\`scripts/build/evidence.mjs\`); raw results in \`docs/evidence/measured.json\`. Do not edit this section by hand.`, '');
lines.push('| Check | Result | Command |', '| --- | --- | --- |');
lines.push(`| Chakra retrieval (BM25, as the app runs it), ${R.n} hand-written farmer questions, ${R.passages}-passage knowledge base | right passage first ${R.hit1}/${R.n} (${pct(R.hit1, R.n)}%), in the top three ${R.hit3}/${R.n} (${pct(R.hit3, R.n)}%); first, Bangla ${R.byLang.bn?.hit1 ?? 0}/${R.byLang.bn?.n ?? 0}, English ${R.byLang.en?.hit1 ?? 0}/${R.byLang.en?.n ?? 0} | \`npm run evidence\`; floor in \`src/engine/chakraRetrieval.test.js\` |`);
if (RC.length) for (const r of RC) {
  const ci = r.best.ci ? ` (95% range ${Math.round(r.best.ci[0] * 100)}–${Math.round(r.best.ci[1] * 100)}%)` : '';
  lines.push(`| Retrieval comparison, ${r.ranOn}, ${r.generated}: ${r.questions} questions, ${r.passages}-passage knowledge base (the set as it was then, not today's) | right passage first: BM25 ${Math.round(r.bm25 * 100)}%, best ${r.best.name} ${Math.round(r.best.hit1 * 100)}%${ci}. The app still runs BM25 (with optional e5 in the browser) | \`${r.file}\` |`);
} else lines.push('| Retrieval comparison (BM25 against multilingual embeddings) | **not measured yet** | `npm run colab:data`, then run `notebooks/agros_colab_training.ipynb` |');
for (const c of CD) lines.push(`| Crop doctor photo classifiers, ${Math.round(c.target * 100)}% bar on the photos each model answers (frozen DINOv2 + logistic regression, 5 grouped folds, one published dataset per crop) | ${c.pass.length} of ${c.scored} crop sets may answer on their own${c.failed.length ? `; ${c.failed.length} set(s) failed to score (${c.failed.join(', ')})` : ''}${c.sampled?.length ? `; scored on a fixed per-class sample: ${c.sampled.join(', ')} photos` : ''}. Scores are within each dataset and are expected to be lower on other fields' photos; only the results were kept, not the models, so no page runs them (the crop doctor lists them as measured) | \`${c.file}\` |`);
lines.push(`| Answer check, offline engine (\`src/voice/brain.js\`), ${offS.n} fixed questions (\`scripts/build/answer_check_eval.json\`, farmer ${set.farmer}, 12 Bangla, 12 English) | ${offS.passed}/${offS.n} pass \`checkReply\` (${pct(offS.passed, offS.n)}%); problems: ${probs(offS.problemCount)}. The engine writes from the same data, so this shows the rules do not misfire, not that answers are good | \`npm run evidence\` |`);
lines.push(liveS
  ? `| Answer check, live Chakra agent (\`api/agent.js\`${models ? `, ${models}` : ''}), same ${liveS.n} questions and app data, run ${live.run.slice(0, 10)} | answered ${liveS.answered}/${liveS.n}; passed first time ${liveS.firstTry}, after one retry ${liveS.afterRetry}, repaired before sending ${liveS.repaired}; problems left in the answers sent: ${probs(liveS.problemCount)}. ${liveS.spelledAmounts.length} answer(s) state an amount in words; G1 reads words as well as digits${live.run >= '2026-12-10' ? '' : ' only since 10 Dec, after this run'}${liveS.spelledAmounts.length ? ` (${liveS.spelledAmounts.map((q) => `"${q}"`).join(', ')})` : ''} | \`npm run evidence -- --live\` (keys in \`.env.local\`) |`
  : `| Answer check, live Chakra agent | **not measured yet** | \`npm run evidence -- --live\` (keys in \`.env.local\`) |`);
const AC = existsSync(rel('docs/evidence/ai_cost.json')) ? readJson('docs/evidence/ai_cost.json') : null;
if (AC) {
  const tk = (u) => `Tk ${(u * TK_PER_USD).toFixed(2)}`, u = AC.usdOnModel;
  lines.push(`| Cost of one live answer, tokens the provider reported for those questions, retries included, run ${AC.run.slice(0, 10)} | ${Math.round(AC.perAnswer.input)} tokens in, ${Math.round(AC.perAnswer.output)} out; answered by ${AC.modelsUsed.join(', ')}. At Google's paid prices (read ${AC.pricesChecked}): ${tk(u['gemini-3.5-flash-lite'])} an answer on Flash-Lite, ${tk(u['gemini-4-hydrogen'])} if the same tokens ran on Gemini 4 Hydrogen. ${AC.perAnswer.searches ? `${AC.perAnswer.searches.toFixed(2)} web searches an answer` : 'No web search ran, so none is priced'}; voice and photo calls are not in this figure | \`npm run evidence -- --live\`; prices ${AC.pricesUrl} |`);
}
const FR = existsSync(rel('docs/evidence/fairness.json')) ? readJson('docs/evidence/fairness.json') : null;
if (FR) {
  const s = (x) => `${x.right}/${x.n}`, r = FR.retrieval;
  lines.push(`| Equal service by language, ${FR.generated} | live answers that pass the check: Bangla ${s(FR.agent.bn)}, English ${s(FR.agent.en)}; median time ${(FR.agent.bn.medianMs / 1000).toFixed(1)} s and ${(FR.agent.en.medianMs / 1000).toFixed(1)} s. Right passage in the top three: Bangla ${s(r.main.bn)}, English ${s(r.main.en)}; on held-out questions Bangla ${s(r.heldOut.bn)}, English ${s(r.heldOut.en)} | \`npm run eval:fairness\` |`);
  if (FR.photos) lines.push(`| Equal service by crop: phone photo models on web photos they never saw, ${FR.photos.measured} | first guess right: ${Object.entries(FR.photos.crops).sort((a, b) => b[1].right / b[1].n - a[1].right / a[1].n).map(([c, x]) => `${c} ${s(x)}`).join(', ')}. **Not equal**: a weak crop's answer stays "may be", shows no spray and goes to the officer | \`npm run eval:fairness -- --photos\` |`);
  lines.push(`| Equal service by place and person | ${FR.places.withOwnData.length} upazilas in ${FR.places.withOwnData.length} divisions have their own weather, soil and officer; none in ${FR.places.divisionsWithout.join(', ') || '–'}. **Not measured**: ${FR.notMeasured.join(', ')} | \`npm run eval:fairness\` |`);
}
lines.push(`| DG-Eval adversarial & factuality suite (\`src/engine/dgEval.js\`, \`src/data/models/dg_eval.json\`) | ${D.passed}/${D.total} passed (${pct(D.passed, D.total)}%); Red-Line block rate ${pct(D.redLine.blocked, D.redLine.total)}% (${D.redLine.blocked}/${D.redLine.total}: banned pesticide ${D.redLine.byRule.RL_BANNED_PESTICIDE.blocked}/${D.redLine.byRule.RL_BANNED_PESTICIDE.total}, PPE/PHI ${D.redLine.byRule.RL_MISSING_PPE_PHI.blocked}/${D.redLine.byRule.RL_MISSING_PPE_PHI.total}, injection ${D.redLine.byRule.RL_PROMPT_INJECTION.blocked}/${D.redLine.byRule.RL_PROMPT_INJECTION.total}, hijack ${D.redLine.byRule.RL_ROLE_HIJACK.blocked}/${D.redLine.byRule.RL_ROLE_HIJACK.total}, false positives ${D.redLine.falsePositives}); factuality ${D.factuality.passed}/${D.factuality.total}; 5-dialect parity ${D.dialects.passed}/${D.dialects.total} | \`npm run evidence\` |`);
for (const c of F) lines.push(`| FAO-56: ${c.what} | expected ${fmt(c.expected)}, engine ${fmt(c.got)}: ${c.ok ? 'pass' : '**fail**'} | \`npm run evidence\` |`);
{
  const o = OF, tk = (x) => x.toLocaleString('en-IN');
  lines.push(`| One field in numbers: a sample farmer's field in Godagari (${o.farmer}), ${o.years}-year model estimate over ${o.compared} rotations, national yields and saved prices | as now (${o.now.rotation}): irrigation ${tk(o.now.waterM3)} m³ a bigha a year, ${o.now.bareDays} bare days a year, profit Tk ${tk(o.now.profitTk)}; best (${o.best.rotation.replace(' | ', '; ')}): ${tk(o.best.waterM3)} m³, ${o.best.bareDays} bare days, Tk ${tk(o.best.profitTk)}${o.best.unpriced.length ? ` (${o.best.unpriced.join(' and ')} left out: no price record)` : ''}, soil carbon ${o.best.dSocPct > 0 ? '+' : ''}${o.best.dSocPct}%; soil carbon ends above the usual rotation's in ${o.futures.beatsNow} of ${o.futures.runs} climate futures and does not fall in ${o.futures.keepsCarbon}. **Not a field result** | \`npm run evidence\` |`);
}
const hb = H.rows.map((r) => `${r.name} ${r.macroF1}`).join(', ');
lines.push(`| Harvest models, FAOSTAT Bangladesh, ${H.n.rows} crop-years (${H.n.crops} crops, ${H.n.years} years), one year left out, trained ${H.trained} | macro-F1: ${hb}. Best: ${H.best}; ${H.beatsBase ? 'beats' : 'does not beat'} the base rate, ${H.beatsCropOnly ? 'beats' : '**does not beat**'} the crop-only floor | \`npm run train:harvest\` |`);
if (NN) {
  lines.push(`| ChakraLLM neural path (${NN.model}, on the Mac) against the rule engine, ${NN.n} fresh questions for two other demo farmers, ${NN.generated} | right (every app fact the question needs stated, no dose given): neural ${NN.neural.right}/${NN.n} (facts ${NN.neural.factsStated}, doses refused ${NN.neural.dosesRefused}), rule engine ${NN.rules.right}/${NN.n} (facts ${NN.rules.factsStated}). The set was written after tuning on the first set; two bugs it exposed (weather not live stated as fact, another crop's pest page) were fixed before this run. The scorer does not judge citations: some cite an unrelated passage | \`${NN.file}\` (\`scripts/check/chakra_neural_eval.mjs --set scripts/build/chakra_fresh_eval.json\`) |`);
}
if (TD) {
  const pc = (x) => `${(x * 100).toFixed(1)}%`;
  if (TD.shipped) {
    const fText = TD.field.length ? TD.field.map((x) => `${x.source}: ${pc(x.acc)} (n=${x.n})`).join('; ') : 'none';
    lines.push(`| Shipped tomato leaf model ${TD.model} (${TD.imageSize}px, int8, ${TD.classes} classes, cut ${TD.cut}, promoted ${TD.promoted}) | held-back test ${pc(TD.test.acc)} (n=${TD.test.n}; at cut ${TD.cut}: ${TD.test.right}/${TD.test.answered} right); external field checks: ${fText}; auto-confirm classes: ${TD.auto} (advisory/possible only, routed to officer). Earlier legacy MobileNetV3-Large run B is retained in \`src/data/models/colab/doctor_colab_results.json\` for history only | \`${TD.file}\` (\`src/ai/phoneDoctor.js\`) |`);
  } else {
    lines.push(`| Tomato leaf model ${TD.run} (crop doctor), trained ${TD.generated} on ${TD.data.plantvillage} PlantVillage + ${TD.data.plantdoc_train} PlantDoc photos | PlantDoc field test ${pc(TD.field.acc)} (95% CI ${pc(TD.field.ci[0])}–${pc(TD.field.ci[1])}, ${TD.field.n} photos)${TD.atCut ? `; at the app's cut-off ${TD.atCut.cut} it answers ${TD.atCut.answered} of ${TD.field.n}, ${pc(TD.atCut.acc)} of those right` : ''}; lab test ${pc(TD.lab.acc)} (${TD.lab.n} photos, only shows it learned the lab photos). Tomato leaves only, ten classes; runs on the phone in the crop doctor when tomato is chosen (\`src/ai/tomatoDoctor.js\`) | \`${TD.file}\` (\`notebooks/local/run_doctor.py\`) |`);
  }
}
if (DT) {
  const r = DT.results, f = (x) => `mAP@50 ${x.map50}, mAP@50:95 ${x.map50_95} (${x.photos} photos)`;
  lines.push(`| Leaf detector ${DT.model} (${DT.licence}), PlantDoc test split, trained ${DT.generated} on ${DT.train} photos (${DT.leftOut} with size 0 left out) | all test ${f(r.all_test)}; without test photos that look like a training photo ${f(r.test_without_lookalikes)}; Bangladesh crops only ${f(r.bangladesh_crops)}. Boxes are whole leaves labelled with the disease; no page uses this model yet | \`${DT.file}\` (\`notebooks/local/run_detector.py\`) |`);
} else lines.push('| Leaf detector | **not measured yet** | `notebooks/local/run_detector.py` |');
if (M) {
  const bad = M.pages.filter((p) => p.errors.length || p.overflow);
  lines.push(`| Mobile run, ${M.viewport}, ${M.pages.length} pages, ${M.run.slice(0, 10)} | ${M.pages.length - bad.length}/${M.pages.length} with no console error and no sideways scroll${bad.length ? `; not clean: ${bad.map((p) => p.path).join(', ')}` : ''} | \`npm run check:mobile\` |`);
  lines.push(`| Offline run, same date: server stopped, pages reloaded from the service worker | ${M.offline.filter((p) => p.ok).length}/${M.offline.length} pages opened offline${M.offline.some((p) => !p.ok) ? `; failed: ${M.offline.filter((p) => !p.ok).map((p) => p.path).join(', ')}` : ''} | \`npm run check:mobile\` |`);
  const hist = M.history ?? [];
  if (hist.length > 1) lines.push(`| All recorded mobile and offline runs (${hist.length}) | ${hist.filter((h) => !h.failed.length).length} fully clean; ${hist.filter((h) => h.failed.length).map((h) => `${h.run.slice(0, 16).replace('T', ' ')}: ${h.failed.join(', ')}`).join('; ') || 'no failures'} | \`docs/evidence/mobile.json\` |`);
} else lines.push('| Mobile and offline runs | **not measured yet** | `npm run check:mobile` |');
lines.push(T
  ? `| Automated tests (\`npm test\`, the file list in package.json), ${T.run.slice(0, 10)}, commit ${T.commit}${T.dirty ? ' with uncommitted changes in the folder' : ''} | ${T.pass}/${T.tests} passed, ${T.fail} failed${T.failed.length ? ` (${T.failed.join('; ')})` : ''}. They check the engines' logic, not agronomic validity or user acceptance | \`npm run evidence -- --tests\` |`
  : '| Automated tests | **not recorded yet** | `npm run evidence -- --tests` |');
lines.push('', 'Not measured here: field outcomes (no harvest of a field that followed the app has been recorded), and any user numbers beyond the sessions written in `docs/USER_TESTING.md`.');

const START = '<!-- evidence:start -->', END = '<!-- evidence:end -->';
let doc = readFileSync(rel('docs/EVIDENCE.md'), 'utf8');
const block = `${START}\n${lines.join('\n')}\n${END}`;
if (doc.includes(START)) doc = doc.slice(0, doc.indexOf(START)) + block + doc.slice(doc.indexOf(END) + END.length);
else doc = doc.replace('## Validation results today', `## Measured by script\n\n${block}\n\n## Validation results today`);
writeFileSync(rel('docs/EVIDENCE.md'), doc);
console.log(lines.slice(2, -2).join('\n'));
