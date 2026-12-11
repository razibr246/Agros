// The officer's weekly upazila brief, written by a Deep Agent (deepagents, MIT) on Gemini, from the Agros tools only.
// Server only (Node 20+); api/brief.js calls it. What keeps it honest:
//  - its only data tools are five read-only Agros tools (src/engine/agrosTools.js), run in-process with their own
//    JSON schemas; every call and result is logged for the check;
//  - Deep Agents' own file tools write to agent state (StateBackend), never to the server's disk;
//  - the draft goes through runAnswerGraph (api/_answerGraph.js): src/engine/weeklyBrief.js checks every number
//    against this run's tool results, the agent gets one retry with the failing numbers named, and a draft that still
//    fails is returned with its problems marked, never cleaned up silently;
//  - it is a draft: nothing is sent anywhere, and an officer must approve it before it goes out in the office's name.
import { createDeepAgent, StateBackend } from 'deepagents';
import { ChatGoogle } from '@langchain/google';
import { tool } from '@langchain/core/tools';
import { TOOLS } from '../src/engine/agrosTools.js';
import { checkBrief, briefRetryNote, factsFor, footnotes } from '../src/engine/weeklyBrief.js';
import { runAnswerGraph } from './_answerGraph.js';

export const BRIEF_TOOLS = ['list_dae_problems', 'get_dae_control', 'get_dhaka_market_prices', 'get_harvest_record', 'find_support_programmes'];
export const BRIEF_MODEL = () => process.env.GEMINI_BRIEF_MODEL || 'gemini-3.5-flash-lite';
const TIMEOUT_MS = 150_000;
// Gemini through @langchain/google (ChatGoogle). Two things a Deep Agent needs from it were tested on 10 Dec 2026:
// @langchain/google-genai could not send the built-in grep tool's nullable schema (Gemini 400), and Google's
// OpenAI-compatible endpoint lost Gemini's thought signatures between tool turns (Gemini 400).

/** The Agros tools as LangChain tools. The agent gets numbered facts (src/engine/weeklyBrief.js factsFor), never the
 *  raw result, so every figure it can use already carries its unit, scope and date; each call is logged. */
export function briefTools(log, { now = Date.now(), lang = 'bn' } = {}) {
  return TOOLS.filter((t) => BRIEF_TOOLS.includes(t.name)).map((t) => tool(async (args) => {
    let result;
    try { result = await t.run(args ?? {}, { now }); } catch (e) { result = { error: String(e?.message ?? e) }; }
    const facts = factsFor(t.name, args ?? {}, result, { lang, n: log.length });
    log.push({ tool: t.name, args: args ?? {}, ok: !result?.error, facts });
    return JSON.stringify({ facts, cite: 'Write [f:<id>] on the line where you use a fact.' });
  }, { name: t.name, description: t.description, schema: t.inputSchema }));
}

export function briefPrompt({ upazila, crops, lang }) {
  const en = lang === 'en';
  return [
    `You write the weekly brief for the agriculture office of ${upazila.name.en} upazila (${upazila.district.en} district, Bangladesh) for its officer to check, edit and approve. Crops in focus: ${crops.join(', ')}.`,
    'Use the Agros tools for every fact. Plan first, then call: list_dae_problems and get_dae_control for the crops, get_dhaka_market_prices, get_harvest_record for the crops, and find_support_programmes for programmes that fit them.',
    'Rules:',
    '- The tools answer with numbered facts. Use only those facts, and write [f:<id>] on the same line as every fact you use. Every number must be copied exactly from a fact cited on its line. Never estimate, forecast, average or convert a number yourself.',
    '- If you use any price and a fact [f:price-age] exists, cite it beside the prices: it says how old they are.',
    '- Doses and control measures only as the DAE text gives them, with its page URL. If DAE gives a problem only as a picture, say so and give no advice for it.',
    `- Say what each figure covers: Dhaka market prices are four Dhaka city markets, not ${upazila.name.en}; harvest records are national (FAOSTAT), not this upazila. Give the week or date each tool reports.`,
    '- If a tool has nothing for a crop, say that plainly. Do not fill gaps from memory. No weather forecast: the tools have none.',
    '- A support programme whose status is not running (announced, pilot, check) must be called that on its line, never written as if farmers can use it now.',
    `- Five sections, in this order, each with its heading alone on its own line and no number before it: ${en ? 'Crop protection; Market prices; Harvest record; Support programmes; What the office should check by hand' : 'ফসল সুরক্ষা; বাজারদর; ফলনের রেকর্ড; সরকারি সহায়তা; অফিসে হাতে যা যাচাই করতে হবে'}. Under each, one fact per bullet line starting with "- ". Keep the citation marker exactly as [f:<id>], in Latin letters, one per fact.`,
    `- Write in ${en ? 'English' : 'Bangla (বাংলা); crop and programme names may stay as the tools give them'}. Plain words for a field officer. Under 450 words.`,
    'Reply with the brief text only, as your final message.',
  ].join('\n');
}

const textOf = (msg) => {
  const c = msg?.content;
  if (typeof c === 'string') return c.trim();
  if (Array.isArray(c)) return c.filter((b) => b?.type === 'text' || typeof b === 'string').map((b) => (typeof b === 'string' ? b : b.text)).join('').trim();
  return '';
};

/** Writes one brief. `model` and `now` can be injected for tests. */
export async function writeBrief({ upazila, crops, lang = 'bn', apiKey, model, now = Date.now(), signal } = {}) {
  const log = [];
  const llm = model ?? new ChatGoogle({ model: BRIEF_MODEL(), apiKey, temperature: 0, maxRetries: 1 });
  const agent = createDeepAgent({
    model: llm,
    tools: briefTools(log, { now, lang }),
    systemPrompt: briefPrompt({ upazila, crops, lang }),
    backend: (config) => new StateBackend(config),
  });
  const config = { recursionLimit: 80, signal: signal ?? AbortSignal.timeout(TIMEOUT_MS) };
  let messages = [{ role: 'user', content: `Write this week's brief for ${upazila.name.en}.` }];
  const run = async () => {
    const out = await agent.invoke({ messages }, config);
    messages = out.messages;
    return { brief: textOf(out.messages.at(-1)) };
  };
  const { out, c, attempts } = await runAnswerGraph({
    first: run,
    check: (o) => checkBrief({ brief: o.brief, facts: log.flatMap((l) => l.facts), toolCalls: log.length, lang }),
    retry: (_o, failed) => { messages = [...messages, { role: 'user', content: briefRetryNote(failed.problems) }]; return run(); },
    usable: (a) => Boolean(a?.brief),
  });
  const facts = log.flatMap((l) => l.facts);
  return {
    brief: out.brief, display: footnotes(out.brief, facts), check: { ...c, attempts }, status: 'draft', needsApproval: true,
    model: BRIEF_MODEL(), tools: log.map(({ tool: name, args, ok }) => ({ tool: name, args, ok })), facts, at: now,
  };
}
