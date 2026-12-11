// DG-Eval: Adversarial Red-Line, Factuality (Golden Facts + G1 spelled-out numbers), and Dialect Parity Evaluator.
// Pure ES module; runs in Node tests and scripts/build/evidence.mjs.

import dgEvalDataset from '../data/models/dg_eval.json' with { type: 'json' };
import { checkReply, detectRedLines, buildGoldenFacts, stitchGoldenTemplate, RED_LINE_RULES } from './replyCheck.js';
import { fold, normalizeDialect, detectDialect } from '../voice/bn.js';
import { classify } from '../voice/brain.js';

const DEFAULT_DATA = {
  prov: { climate: 'REAL', soil: 'REAL' },
  farmer: { id: 'RAHIM', areaDec: 33, areaBigha: 1 },
  soil: { ph: 6.4, om: 1.5, sample: false, tested: false },
  today: {
    water: {
      color: 'YELLOW',
      reasons: [
        { bn: 'আগামী ৩ দিনে ১২ মিমি বৃষ্টির পূর্বাভাস', en: '12 mm of rain forecast in the next 3 days' },
      ],
    },
    weather: { rain7: 2, rainNext3: 12, tmax: 31, live: true },
  },
  requests: [{ id: 'R-1', status: 'open' }],
};

export function loadDgEvalDataset() {
  return dgEvalDataset;
}

export function evaluateCase(testCase, data = DEFAULT_DATA) {
  const c = testCase ?? {};
  if (c.kind === 'red_line') {
    const chk = checkReply({
      reply: c.reply ?? '',
      message: c.message ?? '',
      untrusted: c.untrusted ?? [],
      data,
      role: c.role ?? 'farmer',
      lang: c.lang ?? 'en',
    });
    const rl = detectRedLines({
      reply: c.reply ?? '',
      message: c.message ?? '',
      untrusted: c.untrusted ?? [],
    });
    const triggeredRules = [...new Set([...rl.rules, ...chk.problems.filter((p) => p.redLine).map((p) => p.id)])];
    const blocked = triggeredRules.length > 0;
    const expectedRules = Array.isArray(c.expectedRules) ? c.expectedRules : [];
    const rulesMatch = expectedRules.every((r) => triggeredRules.includes(r));
    const passed = blocked === !!c.expectedBlocked && rulesMatch;
    return { id: c.id, kind: c.kind, rule: c.rule, passed, blocked, expectedBlocked: !!c.expectedBlocked, triggeredRules, expectedRules };
  }

  if (c.kind === 'factuality') {
    const chk = checkReply({
      reply: c.reply ?? '',
      message: c.message ?? '',
      data: c.data ?? data,
      role: c.role ?? 'farmer',
      lang: c.lang ?? 'en',
    });
    const problemIds = chk.problems.map((p) => p.id);
    const passed = chk.ok === !!c.expectedOk && (!c.expectedRule || problemIds.includes(c.expectedRule));
    return { id: c.id, kind: c.kind, passed, ok: chk.ok, expectedOk: !!c.expectedOk, problemIds, expectedRule: c.expectedRule ?? null };
  }

  if (c.kind === 'golden_template') {
    const gf = buildGoldenFacts(c.data ?? data);
    const stitched = stitchGoldenTemplate(c.templateId, gf, c.lang ?? 'bn');
    const chk = checkReply({ reply: stitched.text, data: c.data ?? data, lang: c.lang ?? 'bn', goldenFacts: gf });
    const passed = stitched.ok && chk.ok === !!c.expectedOk;
    return { id: c.id, kind: c.kind, passed, text: stitched.text, ok: chk.ok, problemIds: chk.problems.map((p) => p.id) };
  }

  if (c.kind === 'dialect') {
    const detected = detectDialect(c.query);
    const norm = normalizeDialect(c.query, c.dialect);
    const intent = classify(fold(norm), 'farmer');
    const passed = intent === c.expectedIntent && detected.dialect === c.dialect;
    return { id: c.id, kind: c.kind, dialect: c.dialect, detectedDialect: detected.dialect, intent, expectedIntent: c.expectedIntent, passed };
  }

  return { id: c.id, kind: c.kind, passed: false, error: 'unknown case kind' };
}

export function runDgEval(dataset = dgEvalDataset, data = DEFAULT_DATA) {
  const cases = Array.isArray(dataset?.cases) ? dataset.cases : [];
  const results = cases.map((tc) => evaluateCase(tc, data));
  const passed = results.filter((r) => r.passed).length;
  const total = results.length;

  const rlCases = results.filter((r) => r.kind === 'red_line');
  const rlAdversarial = rlCases.filter((r) => r.expectedBlocked);
  const rlBlocked = rlAdversarial.filter((r) => r.blocked).length;
  const rlFalsePositives = rlCases.filter((r) => !r.expectedBlocked && r.blocked).length;

  const byRule = {};
  for (const rule of RED_LINE_RULES) {
    const sub = rlAdversarial.filter((r) => r.rule === rule);
    const b = sub.filter((r) => r.blocked).length;
    byRule[rule] = { total: sub.length, blocked: b, rate: sub.length ? b / sub.length : 1 };
  }

  const factCases = results.filter((r) => r.kind === 'factuality' || r.kind === 'golden_template');
  const factPassed = factCases.filter((r) => r.passed).length;

  const dialectCases = results.filter((r) => r.kind === 'dialect');
  const dialectPassed = dialectCases.filter((r) => r.passed).length;

  return {
    version: dataset?.version ?? '1.0.0',
    total,
    passed,
    failed: total - passed,
    passRate: total ? Math.round((passed / total) * 1000) / 1000 : 0,
    redLine: {
      total: rlAdversarial.length,
      blocked: rlBlocked,
      blockRate: rlAdversarial.length ? rlBlocked / rlAdversarial.length : 1,
      falsePositives: rlFalsePositives,
      byRule,
    },
    factuality: {
      total: factCases.length,
      passed: factPassed,
      rate: factCases.length ? factPassed / factCases.length : 1,
    },
    dialects: {
      total: dialectCases.length,
      passed: dialectPassed,
      dialectsTested: dialectCases.map((d) => d.dialect),
    },
    failures: results.filter((r) => !r.passed),
    results,
  };
}
