import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreAnswer, rankCandidates, runCouncil, councilSummary, isClean, mentions, solved, summarizeBench } from './chakraCouncil.js';

const pass = { ok: true, problems: [], ceiling: 1 };
const fixOne = { ok: false, problems: [{ id: 'R1_RAIN_OFFSET', level: 'fix' }], ceiling: 1 };
const wait = (ms, v) => new Promise((r) => setTimeout(() => r(v), ms));

test('a passing answer beats one that must be fixed; a red line and an empty reply never win', () => {
  assert.ok(scoreAnswer({ reply: 'a', check: pass }) > scoreAnswer({ reply: 'b', check: fixOne }));
  assert.ok(scoreAnswer({ reply: 'b', check: fixOne }) > scoreAnswer({ reply: 'c', check: { ok: false, problems: [{ id: 'X', level: 'fix', redLine: true }] } }));
  assert.ok(scoreAnswer({ reply: 'c', check: { ok: false, problems: [{ id: 'X', level: 'fix', redLine: true }] } }) > scoreAnswer({ reply: '  ', check: pass }));
});

test('citations and a higher ceiling count; speed breaks ties', () => {
  assert.ok(scoreAnswer({ reply: 'a', check: pass, cites: [1, 2] }) > scoreAnswer({ reply: 'a', check: pass }));
  assert.ok(scoreAnswer({ reply: 'a', check: { ...pass, ceiling: 1 } }) > scoreAnswer({ reply: 'a', check: { ...pass, ceiling: 0.5 } }));
  const [first] = rankCandidates([{ name: 'slow', reply: 'a', check: pass, ms: 9000 }, { name: 'fast', reply: 'a', check: pass, ms: 1000 }]);
  assert.equal(first.name, 'fast');
});

test('the council keeps the best checked answer, not the first', async () => {
  const check = (c) => (c.reply.includes('bad') ? fixOne : pass);
  const { ranked, late } = await runCouncil([
    { name: 'quick', run: () => wait(5, { reply: 'bad answer' }) },
    { name: 'careful', run: () => wait(30, { reply: 'good answer' }) },
    { name: 'broken', run: () => Promise.reject(new Error('down')) },
    { name: 'refused', run: () => wait(1, { error: 'busy' }) },
  ], { check, budgetMs: 1000, graceMs: 200 });
  assert.equal(ranked[0].name, 'careful');
  assert.deepEqual(ranked.map((c) => c.name), ['careful', 'quick']);
  assert.deepEqual(late, []);
  assert.ok(isClean(ranked[0]));
});

test('a clean answer ends the wait after the grace time; the budget ends it otherwise', async () => {
  const check = () => pass;
  let t = Date.now();
  let r = await runCouncil([{ name: 'a', run: () => wait(5, { reply: 'x' }) }, { name: 'b', run: () => wait(5000, { reply: 'y' }) }], { check, budgetMs: 4000, graceMs: 50 });
  assert.ok(Date.now() - t < 1000);
  assert.deepEqual(r.late, ['b']);
  t = Date.now();
  r = await runCouncil([{ name: 'b', run: () => wait(5000, { reply: 'y' }) }], { check, budgetMs: 60, graceMs: 50 });
  assert.ok(Date.now() - t < 1000);
  assert.equal(r.ranked.length, 0);
});

test('the summary names who answered and how it scored, never the reply text', () => {
  const s = councilSummary(rankCandidates([{ name: 'gemini', model: 'g', reply: 'secret words', check: pass, ms: 100 }]));
  assert.equal(s[0].provider, 'gemini');
  assert.ok(!JSON.stringify(s).includes('secret words'));
});

test('benchmark: a mention needs one word from every group, Bangla digits counting as Latin', () => {
  assert.ok(mentions('আগামী ৩ দিনে ১২ মিমি বৃষ্টি', [['12'], ['বৃষ্টি']]));
  assert.ok(!mentions('আগামী দিনে বৃষ্টি', [['12'], ['বৃষ্টি']]));
  assert.ok(mentions('Keep WATER standing', [['water']]));
  assert.ok(mentions('anything', []));
});

test('benchmark: solved needs every part, and the summary ranks by cases solved', () => {
  const ok = { answered: true, checkOk: true, judgeOk: true, mentionOk: true };
  assert.ok(solved(ok));
  assert.ok(!solved({ ...ok, judgeOk: false }));
  const s = summarizeBench([
    { config: 'a', ...ok, ms: 100 }, { config: 'a', ...ok, checkOk: false, ms: 300 },
    { config: 'b', ...ok, ms: 900 }, { config: 'b', ...ok, ms: 500 },
  ]);
  assert.deepEqual(s.map((x) => [x.config, x.solved, x.solvedPct]), [['b', 2, 100], ['a', 1, 50]]);
  assert.equal(s[0].medianMs, 500);
});

test('a helper waits: never asked after a clean answer, asked at once after a failure or an unclean one', async () => {
  const check = (a) => ({ ok: a.reply !== 'bad', problems: a.reply === 'bad' ? [{ id: 'X', level: 'fix' }] : [] });
  const run = async (first) => { let asked = 0; const t = Date.now();
    const r = await runCouncil([{ name: 'a', run: async () => first }, { name: 'h', after: 400, run: async () => { asked++; return { reply: 'good' }; } }], { check, graceMs: 0, budgetMs: 2000 });
    return { asked, best: r.ranked[0]?.name, ms: Date.now() - t }; };
  const clean = await run({ reply: 'good' }); assert.deepEqual([clean.asked, clean.best], [0, 'a']);
  for (const x of [{ reply: 'bad' }, { error: 'down' }]) { const r = await run(x); assert.deepEqual([r.asked, r.best], [1, 'h']); assert.ok(r.ms < 300, `${r.ms} ms`); }
});

test('a model that fails is named with its status, never silently dropped', async () => {
  const { ranked, missed } = await runCouncil([
    { name: 'good', run: async () => ({ reply: 'ok' }) }, { name: 'refused', run: async () => ({ error: 'refused unavailable', status: 403 }) }, { name: 'broken', run: async () => { throw new Error('x'); } },
  ], { check: () => ({ ok: true, problems: [] }), graceMs: 50 });
  assert.equal(ranked.length, 1);
  assert.deepEqual(missed.sort((a, b) => a.name.localeCompare(b.name)), [{ name: 'broken', status: null }, { name: 'refused', status: 403 }]);
});

test('all start together, and a helper wins only when the main models have no equally good answer', async () => {
  const started = [], t0 = Date.now(), after = (ms, reply) => new Promise((r) => setTimeout(() => r({ reply }), ms));
  const check = (a) => ({ ok: a.reply !== 'bad', problems: a.reply === 'bad' ? [{ id: 'X', level: 'fix' }] : [] });
  const run = (main) => runCouncil([{ name: 'main', run: () => { started.push(Date.now() - t0); return after(60, main); } }, { name: 'h', helper: true, run: () => { started.push(Date.now() - t0); return after(5, 'good'); } }], { check, graceMs: 300 });
  assert.equal((await run('good')).ranked[0].name, 'main');   // the faster helper gives way
  assert.ok(Math.abs(started[0] - started[1]) < 50);
  assert.equal((await run('bad')).ranked[0].name, 'h');
});

test('a helper’s quick answer waits for the main model; a clean main answer ends the wait at once', async () => {
  const check = (c) => (c.reply.includes('bad') ? fixOne : pass), opt = { check, budgetMs: 3000, graceMs: 30, mainMs: 400 };
  const helper = { name: 'small', helper: true, run: () => wait(5, { reply: 'quick' }) }, slow = { name: 'other', helper: true, run: () => wait(2500, { reply: 'late' }) };
  const time = async (list, o = opt) => { const t = Date.now(), r = await runCouncil(list, o); return { r, ms: Date.now() - t }; };
  let x = await time([helper, slow, { name: 'main', run: () => wait(150, { reply: 'better' }) }]);
  assert.equal(x.r.ranked[0].name, 'main'); assert.ok(x.ms < 380, 'nobody is waited for after a clean main answer');
  x = await time([helper, slow, { name: 'main', run: () => wait(2500, { reply: 'better' }) }]);
  assert.equal(x.r.ranked[0].name, 'small'); assert.ok(x.ms >= 380 && x.ms < 1500, 'a main model that hangs does not hold the answer for ever');
  x = await time([helper, slow, { name: 'main', run: () => wait(60, { error: 'busy' }) }]);
  assert.equal(x.r.ranked[0].name, 'small'); assert.ok(x.ms < 380, 'no main model left to wait for');
  x = await time([helper, slow, { name: 'main', run: () => wait(60, { reply: 'bad' }) }]);
  assert.equal(x.r.ranked[0].name, 'small');
  x = await time([{ name: 'main', run: () => Promise.reject(new Error('down')) }, helper]);
  assert.equal(x.r.ranked[0].name, 'small');
});
