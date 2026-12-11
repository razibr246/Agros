// POST /api/brief — the officer's weekly upazila brief, drafted by a Deep Agent from the Agros tools
// (api/_briefAgent.js), every figure cited to a fact the tools gave (src/engine/weeklyBrief.js).
// Body: { upazila: one of UPAZILA_IDS, crops: ['rice', 'potato', ...] (1-4), lang: 'bn' | 'en' }
// Answer: { brief, display: { text, notes }, check, facts, tools, status: 'draft', needsApproval: true, model, at }.
// It is a draft: nothing is sent or stored, and the office's name goes on it only after an officer approves it.
// Gemini keys come from the pool (api/_keypool.js), one key at a time: a key that is out of quota rests and the next
// one is tried. Shares api/body.js and api/rateLimit.js with the other AI endpoints; tested in api/brief.test.js.
import { parseBody } from './_body.js';
import { rateLimitResponse } from './_rateLimit.js';
import { poolCall, geminiKeys } from './_keypool.js';
import { UPAZILAS, UPAZILA_IDS } from '../src/data/upazilas.js';

const CROP = /^[a-z_0-9]{2,30}$/;
const TIMEOUT_MS = 160_000;

/** The status a failed run means for the key pool: 429 rests the key, 401/403 retire it, 400 stops trying others. */
export function statusOf(e) {
  const s = Number(e?.status ?? e?.response?.status);
  if (Number.isFinite(s) && s >= 400) return s;
  const m = String(e?.message ?? '').match(/\b(400|401|403|429|500|502|503|504)\b/);
  if (m) return Number(m[1]);
  return e?.name === 'TimeoutError' || e?.name === 'AbortError' ? 504 : 502;
}

export default async function handler(req, res, { write } = {}) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'method not allowed' }); }
  const parsed = parseBody(req.body);
  if (!parsed.ok) return res.status(400).json({ error: 'bad json' });
  const b = parsed.value ?? {};
  const upazila = UPAZILA_IDS.includes(b.upazila) ? UPAZILAS[b.upazila] : null;
  const crops = Array.isArray(b.crops) ? [...new Set(b.crops)].filter((c) => typeof c === 'string' && CROP.test(c)) : [];
  if (!upazila) return res.status(400).json({ error: 'unknown upazila', allowed: UPAZILA_IDS });
  if (!crops.length || crops.length > 4 || crops.length !== b.crops.length) return res.status(400).json({ error: 'crops: 1 to 4 crop keys such as rice, potato' });
  const lang = b.lang === 'en' ? 'en' : 'bn';
  if (!geminiKeys().length) return res.status(503).json({ error: 'brief not configured' });

  const blocked = await rateLimitResponse(req, res, { scope: 'brief', limit: 12, windowSeconds: 3600 });
  if (blocked) return blocked;

  // the agent is loaded only here, so the rest of the API never pays for it (deepagents + LangChain, Node 20+)
  const writeBrief = write ?? (await import('./_briefAgent.js')).writeBrief;
  const { BRIEF_MODEL } = write ? { BRIEF_MODEL: () => 'test' } : await import('./_briefAgent.js');
  const out = await poolCall(`brief:${BRIEF_MODEL()}`, async (key, _i, signal) => {
    try { return { status: 200, value: await writeBrief({ upazila, crops, lang, apiKey: key, signal }) }; }
    catch (e) { return { status: statusOf(e), error: String(e?.message ?? e).slice(0, 200) }; }
  }, { timeoutMs: TIMEOUT_MS });
  if (!out.ok) {
    const status = out.status === 429 ? 429 : out.status === 504 ? 504 : out.status === 503 ? 503 : 502;
    return res.status(status).json({ error: status === 429 ? 'every key is busy; try again later' : status === 504 ? 'the brief took too long' : 'AI service error' });
  }
  return res.status(200).json(out.value);
}
