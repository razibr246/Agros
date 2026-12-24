// Chakra council: the same question goes to every language model Agros can reach (Gemini, Claude, open models on
// Hugging Face, Meta, and Agros's own fine-tuned model once it is served), each answer is checked against the app data
// by engine/replyCheck.js, and the best checked answer is the one sent. No model is trusted on its own: an answer wins
// only by what the checks found in it. Pure apart from timers; api/agent.js supplies the providers.

// Points for one checked answer. Higher is better; a red line or an empty reply never wins over a usable answer.
//   passing the checks 100, minus 25 per problem that must be fixed and 4 per lesser note, plus up to 20 for the
//   check's confidence ceiling, 3 per cited passage (up to 3), 1 per web source (up to 3), minus 1 per 5 s taken,
//   minus 5 for a helper: when Agros's own model or the main online AI answers as well, theirs is the one sent.
export const WEIGHTS = { ok: 100, fix: 25, note: 4, ceiling: 20, cite: 3, source: 1, perSecond: 0.2, helper: 5 };

export function scoreAnswer({ reply = '', check = null, cites = [], sources = [], ms = 0, helper = false } = {}) {
  if (!String(reply).trim()) return -1e9;
  const problems = check?.problems ?? [];
  if (problems.some((p) => p.redLine)) return -1e6;
  const fix = problems.filter((p) => p.level === 'fix').length;
  const note = problems.length - fix;
  const ceiling = Number.isFinite(check?.ceiling) ? check.ceiling : 0;
  return (check?.ok ? WEIGHTS.ok : 0) - WEIGHTS.fix * fix - WEIGHTS.note * note + WEIGHTS.ceiling * ceiling
    + WEIGHTS.cite * Math.min(cites.length, 3) + WEIGHTS.source * Math.min(sources.length, 3)
    - WEIGHTS.perSecond * (ms / 1000) - (helper ? WEIGHTS.helper : 0);
}

// A clean answer: passes, with nothing noted against it.
export const isClean = (c) => Boolean(c?.check?.ok && !(c.check.problems ?? []).length && String(c.reply ?? '').trim());

// Best first; ties go to the faster answer, then to the order the providers were listed in.
export function rankCandidates(cands) {
  return cands
    .map((c, i) => ({ ...c, i, score: scoreAnswer(c) }))
    .sort((a, b) => b.score - a.score || (a.ms ?? 0) - (b.ms ?? 0) || a.i - b.i)
    .map(({ i, ...c }) => c);
}

// What the person may see about how the answer was chosen: no reply texts, only who answered and how it scored.
export const councilSummary = (ranked) => ranked.map((c) => ({
  provider: c.provider ?? c.name, model: c.model ?? null, ok: Boolean(c.check?.ok), score: Math.round(c.score * 10) / 10,
  ms: c.ms ?? null, problems: (c.check?.problems ?? []).map((p) => p.id),
}));

// Run every provider at once. Resolves when all have answered, when budgetMs runs out, or graceMs after the first
// clean answer (a slower model gets that long to beat it). A provider that throws or returns an error just drops out.
// mainMs: a helper's clean answer is kept in hand that long while a main model is still working, and a main model's clean answer
// ends the wait at once, unless another main model is still working (then graceMs). (24 Dec 2026, live: a small model answered in 1.2 s and its weaker words were sent on 5 of 14 questions,
// because the main model needed a moment longer.)
//   entries: [{ name, run: () => Promise<answer | { error }>, after: ms }]   `after`: a helper that starts then, or at once when an
//            earlier model fails or its answer does not pass clean; a clean answer before that means it is never asked
//   check:   (answer) => checkReply result
// → { ranked: [best first], tried: [names], late: [names still running], missed: [{ name, status }] that failed, so a dead model is seen }
export function runCouncil(entries, { check, cites = () => [], budgetMs = 20_000, graceMs = 3_000, mainMs = null, now = () => Date.now() } = {}) {
  const t0 = now();
  return new Promise((resolve) => {
    const got = [], missed = [];
    const running = new Set(entries.map((e) => e.name));
    const waiting = new Map(); // helpers not started yet: entry -> timer
    let done = false, grace = null, budget = null, cleanAt = null;
    const mainBusy = () => entries.some((e) => !e.helper && running.has(e.name));
    // called when a model has finished: how much longer is it worth waiting?
    const settle = () => {
      if (done || cleanAt === null) return;
      clearTimeout(grace);
      const left = got.some((c) => !c.helper && isClean(c)) ? (mainBusy() ? cleanAt + graceMs - now() : 0) : cleanAt + (mainBusy() ? Math.max(mainMs, graceMs) : graceMs) - now();
      if (left <= 0) end(); else grace = setTimeout(end, left);
    };
    const end = () => {
      if (done) return;
      done = true;
      clearTimeout(grace); clearTimeout(budget);
      waiting.forEach((t, e) => { clearTimeout(t); running.delete(e.name); }); waiting.clear();
      resolve({ ranked: rankCandidates(got), tried: entries.map((e) => e.name), late: [...running], missed });
    };
    if (!entries.length) { end(); return; }
    budget = setTimeout(end, budgetMs);
    const helpNow = () => { if (!done) [...waiting.keys()].forEach((e) => { clearTimeout(waiting.get(e)); waiting.delete(e); start(e); }); };
    const start = (e) => {
      Promise.resolve().then(e.run).then((out) => {
        running.delete(e.name);
        if (done) return;
        if (out && !out.error && String(out.reply ?? '').trim()) {
          const c = { ...out, name: e.name, helper: Boolean(e.helper), provider: out.provider ?? e.name, ms: now() - t0 };
          c.check = check(c);
          c.cites = cites(c);
          got.push(c);
          if (mainMs !== null) { if (cleanAt === null && isClean(c)) cleanAt = now(); }
          else if (!grace && isClean(c)) { if (graceMs <= 0) { end(); return; } grace = setTimeout(end, graceMs); }
        }
        else missed.push({ name: e.name, status: out?.status ?? null });
        if (!grace && cleanAt === null) helpNow();
        settle();
        if (!running.size) end();
      }, () => { running.delete(e.name); missed.push({ name: e.name, status: null }); settle(); if (!done && !running.size) end(); else if (cleanAt === null) helpNow(); });
    };
    for (const e of entries) if (e.after > 0) waiting.set(e, setTimeout(() => { waiting.delete(e); start(e); }, e.after)); else start(e);
  });
}

// Benchmark (scripts/eval/chakra_bench.mjs). An answer mentions what it must when it has one word from every group
// (Bangla or Latin digits count alike). A case is solved when the answer came, passed replyCheck, passed the judge's
// checks and mentioned what it must.
const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
const latinDigits = (s) => String(s ?? '').replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));
export function mentions(text, groups = []) {
  const t = latinDigits(text).toLowerCase();
  return groups.every((g) => g.some((w) => t.includes(latinDigits(w).toLowerCase())));
}
export const solved = (row) => Boolean(row.answered && row.checkOk && row.judgeOk && row.mentionOk);

// One line per configuration: how many of the cases it solved, answered and passed, and its median time.
export function summarizeBench(rows) {
  const by = new Map();
  for (const r of rows) { if (!by.has(r.config)) by.set(r.config, []); by.get(r.config).push(r); }
  return [...by].map(([config, rs]) => {
    const n = rs.length;
    const ms = rs.filter((r) => r.answered).map((r) => r.ms).sort((a, b) => a - b);
    const rate = (f) => Math.round((rs.filter(f).length / n) * 1000) / 10;
    return {
      config, cases: n, solved: rs.filter(solved).length, solvedPct: rate(solved), answeredPct: rate((r) => r.answered),
      checkPct: rate((r) => r.checkOk), judgePct: rate((r) => r.judgeOk), mentionPct: rate((r) => r.mentionOk),
      medianMs: ms.length ? ms[Math.floor((ms.length - 1) / 2)] : null,
    };
  }).sort((a, b) => b.solved - a.solved || (a.medianMs ?? Infinity) - (b.medianMs ?? Infinity));
}
