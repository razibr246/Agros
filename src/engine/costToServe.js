// What one AI answer costs to serve, from tokens measured on real calls (docs/evidence/ai_cost.json, written by
// `npm run evidence -- --live`) and each provider's published price. Pure; no React.
// Prices: Gemini Developer API, paid tier, US dollars per million tokens, output includes thinking tokens. Read on
// PRICES_CHECKED at the URL below; re-check them, never change one from memory.
import { TK_PER_USD } from './exchange.js';

export const PRICES_CHECKED = '2026-12-23';
export const PRICES_URL = 'https://ai.google.dev/gemini-api/docs/pricing';
export const PRICES = {
  'gemini-3.5-flash-lite': { input: 0.30, cached: 0.03, output: 2.50 },
  'gemini-4-hydrogen': { input: 1.50, cached: 0.075, output: 7.50 },
  'gemini-4-neon': { input: 3.00, cached: 0.15, output: 15.00 },
};
// Google Search grounding: per 1,000 requests after the free monthly allowance (same page).
export const SEARCH_USD_PER_1000 = 14;
// Published price list of one Bangladeshi bulk SMS seller (non-masking), Tk per SMS part, by volume.
export const SMS_TK = { low: 0.25, high: 0.34, checked: '2026-12-23', url: 'https://www.mimsms.com/non-masking-sms' };

export function callUsd({ model, input = 0, cached = 0, output = 0 }, price = PRICES[model]) {
  if (!price) return null;
  return ((input - cached) * price.input + cached * price.cached + output * price.output) / 1e6;
}

/** Every call each question made (retries and hedged calls too) -> the average answer, priced on each listed model. */
export function measureAnswers(rows = []) {
  const answered = rows.filter((r) => r.status === 200 && r.calls?.length);
  if (!answered.length) return null;
  const calls = answered.flatMap((r) => r.calls), billed = calls.filter((c) => c.input || c.output), n = answered.length;
  const sum = (k) => billed.reduce((a, c) => a + (c[k] ?? 0), 0);
  const perAnswer = { input: sum('input') / n, cached: sum('cached') / n, output: sum('output') / n, billedCalls: billed.length / n, searches: sum('searches') / n };
  const used = [...new Set(billed.map((c) => c.model))];
  const real = billed.map((c) => callUsd(c));
  const usd = Object.fromEntries(Object.keys(PRICES).map((m) => [m, callUsd({ model: m, ...perAnswer })]));
  return { answers: n, perAnswer, modelsUsed: used, usdAsRun: real.includes(null) ? null : real.reduce((a, b) => a + b, 0) / n, usdOnModel: usd };
}

/** One farmer's season: how many AI answers and SMS parts, at measured and published prices. The counts are inputs. */
export function seasonCost({ usdPerAnswer, answers = 20, smsParts = 12, smsTk = SMS_TK.high, tkPerUsd = TK_PER_USD }) {
  const aiTk = Math.max(0, answers) * usdPerAnswer * tkPerUsd, sms = Math.max(0, smsParts) * smsTk;
  return { aiTk, smsTk: sms, totalTk: aiTk + sms, totalUsd: (aiTk + sms) / tkPerUsd };
}

/** Farmers one yearly office fee can serve, after the fixed cost of that office (visits, support). null = never covers. */
export function farmersCovered({ feeTk, fixedTk = 0, perFarmerTk }) {
  return perFarmerTk > 0 && feeTk > fixedTk ? Math.floor((feeTk - fixedTk) / perFarmerTk) : feeTk > fixedTk ? Infinity : null;
}
