// চক্র দল, এজেন্ট রূপে (Chakra Crew as agents): the crew's specialists (engine/crew.js) become tool-using agents run by
// a language model, and a coordinator that plans who works and merges what they found. Pure (no React, no network):
// the model is handed in as `llm(messages) -> Promise<string>`, so the same loop runs with the on-device model
// (src/ai/localLLM.js), a cloud model, or none at all (then it is exactly runCrew, the fixed rules).
//
//   runTeam({ role, ctx, tasks, question, llm, maxSteps }) -> { say, cites, facts, proposals, trace, mode, checks }
//
// What the model may do, and what it may not:
//   - it can only call tools in its own specialist's list; anything else is refused and logged;
//   - every tool is one of the app's own pure functions on the same context the rules use, so a tool result is data,
//     never something the model wrote;
//   - its final answer must cite the facts it used (`cite: [key]`); a key it never observed (AT1_UNKNOWN_FACT) or a
//     number that is in no observation (AT2_UNGROUNDED_NUMBER), or an answer that cites no observed fact at all
//     (AT5_NO_CITATION), rejects the answer and the fixed crew answers instead;
//   - it never acts: a cited fact that carries a taskId becomes a *proposal*, and only engine/chakra.js
//     gateFor/authorize (with the officer's approval where the policy asks) can turn that into an action.
// The protocol is one JSON object per model turn, small enough for a 1–2 B model on a phone:
//   {"call": "<tool>", "args": {...}}   or   {"final": "<answer>", "cite": ["<fact key>", ...]}

import { FARMER_CREW, OFFICER_CREW, route, runCrew } from './crew.js';
import { forecastYield } from './yieldForecast.js';

export const MAX_STEPS = 4;
const both = (bn, en) => ({ bn, en });
const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
export const toLatinDigits = (s) => String(s).replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));

/** First complete JSON object in a model reply (small models wrap JSON in prose or code fences). */
export function parseTurn(text) {
  const s = String(text ?? '');
  for (let i = s.indexOf('{'); i >= 0; i = s.indexOf('{', i + 1)) {
    let depth = 0, inStr = false, esc = false;
    for (let j = i; j < s.length; j++) {
      const c = s[j];
      if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
      if (c === '"') inStr = true;
      else if (c === '{') depth++;
      else if (c === '}' && --depth === 0) {
        try { const o = JSON.parse(s.slice(i, j + 1)); if (o && typeof o === 'object') return o; } catch { /* try the next brace */ }
        break;
      }
    }
  }
  return null;
}

/**
 * The tool a model turn names, matched to the specialist's own list only. Small models write the same name as
 * `check_weather()`, `"Check_Weather"` or with spaces; formatting is ignored, the name itself is not, so a tool outside
 * the list is still refused (AT3).
 */
export function toolName(call, tools) {
  const norm = (x) => String(x ?? '').trim().replace(/^[`'"]+|[`'"]+$/g, '').replace(/\(\s*\)$/, '').trim().toLowerCase();
  const want = norm(call);
  return Object.keys(tools ?? {}).find((k) => norm(k) === want) ?? null;
}

/**
 * The tools each specialist may call. A tool runs one crew member's rules (its notes become facts with their keys)
 * or, when `knowledge` is given, searches the app's knowledge base. Returns { [specialistId]: { [toolName]: tool } }.
 */
export function toolsFor(role, ctx, tasks = [], { knowledge = null, yields = null } = {}) {
  const crew = role === 'officer' ? OFFICER_CREW : FARMER_CREW;
  const book = {};
  // The weather watch writes facts others read (book.rainSoon …), so it runs first for everyone, as in runCrew.
  const memberNotes = (m) => {
    if (m.id !== 'weather' && role === 'farmer') FARMER_CREW[0].run(ctx, book, tasks);
    return (m.run(ctx, book, tasks) ?? []).map((n) => ({ key: n.key, text: n.text, tags: n.tags, taskId: n.taskId ?? null, nav: n.nav ?? null, weight: n.weight }));
  };
  const out = {};
  for (const m of crew) {
    const tools = {
      [`check_${m.id}`]: {
        desc: `${m.goal.en}. Reads: ${m.reads.en}.`,
        args: {},
        run: () => memberNotes(m),
      },
    };
    if (knowledge) {
      tools.search_knowledge = {
        desc: 'Search the app’s knowledge base (crop guides, diseases, support programmes) for passages on a topic.',
        args: { query: 'string' },
        run: ({ query } = {}) => (knowledge(String(query ?? '').slice(0, 200)) ?? []).slice(0, 3)
          .map((p, i) => ({ key: `kb-${p.id ?? i}`, text: both(p.bn ?? p.text ?? '', p.en ?? p.text ?? ''), tags: ['RECORD'], title: p.title })),
      };
    }
    // The market watch can forecast next year's national yield of a crop from its FAOSTAT record (engine/yieldForecast.js).
    if (yields && m.id === 'market') {
      tools.forecast_yield = {
        desc: 'Next year\'s national yield (t/ha) of a crop, with its 95% range, from the FAOSTAT record. National, not this field.',
        args: { crop: 'string' },
        run: ({ crop } = {}) => {
          const id = String(crop ?? ctx.harvest?.crop?.id ?? ctx.plan?.crop?.id ?? '').toLowerCase().trim();
          const c = yields[id];
          const f = c && forecastYield(c.records);
          if (!f) return [];
          const name = c.name ?? { bn: id, en: id };
          const sure = f.sure ? '' : ' (range only: this crop has been hard to forecast)';
          return [{ key: `yield-${id}`, tags: f.tags, taskId: null, weight: 1,
            text: both(`${name.bn}: ${f.year} সালে দেশের গড় ফলন আনুমানিক ${f.forecast} টন/হেক্টর (৯৫% সীমা ${f.low}–${f.high})${f.sure ? '' : ', নিশ্চিত নয়, সীমাটি ধরুন'}।`,
              `${name.en}: national yield in ${f.year} about ${f.forecast} t/ha (95% range ${f.low}-${f.high})${sure}.`) }];
        },
      };
    }
    out[m.id] = { member: m, tools };
  }
  return out;
}

const factLine = (f, lang) => `[${f.key}] ${(lang === 'bn' ? f.text?.bn : f.text?.en) || f.text?.en || f.text?.bn || ''}`;

function specialistPrompt(spec, question, lang) {
  const tools = Object.entries(spec.tools).map(([name, t]) => `- ${name}(${Object.keys(t.args).map((a) => `${a}: ${t.args[a]}`).join(', ')}): ${t.desc}`).join('\n');
  return [
    { role: 'system', content: `You are "${spec.member.name.en}", one specialist in a farm advice team for a Bangladeshi smallholder. `
      + `Your job: ${spec.member.goal.en}.\nTools you may call (no others):\n${tools}\n`
      + 'Reply with ONE JSON object and nothing else: {"call": "<tool>", "args": {...}} to use a tool, or '
      + '{"final": "<answer in at most two short sentences>", "cite": ["<fact key>"]} when done. '
      + 'Use only facts from tool results, cite their keys, and copy numbers exactly. Every answer must cite at least one key; an answer that cites nothing is discarded.'
      + ` Answer in ${lang === 'bn' ? 'Bangla' : 'English'}.` },
    { role: 'user', content: question || 'What should the farmer know today?' },
  ];
}

/** Every number in `text` must appear in some observed fact (digits normalised; small counts up to 3 are exempt). */
export function ungroundedNumbers(text, facts) {
  const seen = new Set();
  for (const f of facts) for (const v of [f.text?.bn, f.text?.en]) for (const n of toLatinDigits(v ?? '').match(/\d+(?:\.\d+)?/g) ?? []) seen.add(String(+n));
  return (toLatinDigits(text).match(/\d+(?:\.\d+)?/g) ?? []).filter((n) => +n > 3 && !seen.has(String(+n)));
}

/** One specialist's tool loop. Returns { final, cite, facts, steps }. */
export async function runSpecialist(spec, { question, llm, lang = 'bn', maxSteps = MAX_STEPS }) {
  const messages = specialistPrompt(spec, question, lang);
  const facts = [], steps = [];
  for (let step = 0; step < maxSteps; step++) {
    const reply = await llm(messages);
    const turn = parseTurn(reply);
    if (!turn) { steps.push({ step, error: 'AT0_NOT_JSON' }); messages.push({ role: 'assistant', content: String(reply).slice(0, 400) }, { role: 'user', content: 'Reply with one JSON object only.' }); continue; }
    if (typeof turn.final === 'string') {
      const cite = Array.isArray(turn.cite) ? turn.cite.map(String) : [];
      // An answer must rest on a fact it saw. If it saw some but cited none, remind it once (it still costs a step).
      if (!cite.length && facts.length && step < maxSteps - 1 && !steps.some((x) => x.error === 'AT5_NO_CITATION')) {
        steps.push({ step, final: turn.final, error: 'AT5_NO_CITATION' });
        messages.push({ role: 'assistant', content: JSON.stringify(turn) },
          { role: 'user', content: `Cite the keys of the facts your answer uses, from: ${facts.map((f) => f.key).join(', ')}. Reply with the same JSON and a non-empty "cite".` });
        continue;
      }
      steps.push({ step, final: turn.final });
      return { final: turn.final, cite, facts, steps };
    }
    const name = toolName(turn.call, spec.tools);
    const tool = name ? spec.tools[name] : null;
    if (tool) turn.call = name;
    if (!tool) { steps.push({ step, refused: String(turn.call), error: 'AT3_TOOL_NOT_ALLOWED' }); messages.push({ role: 'assistant', content: JSON.stringify(turn) }, { role: 'user', content: `"${turn.call}" is not one of your tools. Use one of: ${Object.keys(spec.tools).join(', ')}.` }); continue; }
    let found = [];
    try { found = tool.run(turn.args ?? {}) ?? []; } catch (e) { steps.push({ step, call: turn.call, error: String(e?.message ?? e) }); }
    for (const f of found) if (!facts.some((x) => x.key === f.key)) facts.push(f);
    steps.push({ step, call: turn.call, args: turn.args ?? {}, got: found.map((f) => f.key) });
    messages.push({ role: 'assistant', content: JSON.stringify(turn) },
      { role: 'user', content: found.length ? `Tool result:\n${found.map((f) => factLine(f, lang)).join('\n')}` : 'Tool result: nothing found.' });
  }
  return { final: null, cite: [], facts, steps, error: 'AT4_OUT_OF_STEPS' };
}

/** The coordinator's plan: which specialists to ask. The model proposes; ids not in the team are dropped. */
export async function planTeam(role, question, llm) {
  const crew = role === 'officer' ? OFFICER_CREW : FARMER_CREW;
  const fallback = route(crew, question).map((m) => m.id);
  if (!llm) return { team: fallback, by: 'rules' };
  const list = crew.map((m) => `- ${m.id}: ${m.goal.en}`).join('\n');
  const reply = await llm([
    { role: 'system', content: `You coordinate a farm advice team. Specialists:\n${list}\nReply with ONE JSON object: {"team": ["<id>", ...]} naming the one to three specialists needed for the question.` },
    { role: 'user', content: question || 'What should the farmer know today?' },
  ]);
  const ids = (parseTurn(reply)?.team ?? []).map(String).filter((id) => crew.some((m) => m.id === id));
  return ids.length ? { team: [...new Set(ids)].slice(0, 3), by: 'model' } : { team: fallback, by: 'rules (model plan unusable)' };
}

/**
 * The whole team. Without `llm`, the fixed crew answers (runCrew). With it: plan, run each chosen specialist's tool
 * loop, check every answer against what the tools returned, then merge. A failed check drops that answer; if none
 * survive, the fixed crew answers, so the farmer always gets the rules' answer rather than an unchecked one.
 */
export async function runTeam({ role = 'farmer', ctx, tasks = [], question = '', llm = null, lang = 'bn', knowledge = null, yields = null, maxSteps = MAX_STEPS }) {
  const crewAnswer = () => runCrew(role, ctx, { question, tasks });
  if (!llm) { const c = crewAnswer(); return { say: c.say, cites: c.top.map((n) => n.key), facts: c.notes, proposals: c.top.filter((n) => n.taskId).map((n) => ({ taskId: n.taskId, key: n.key })), trace: c.trace, mode: 'rules', checks: [] }; }
  const specs = toolsFor(role, ctx, tasks, { knowledge, yields });
  const plan = await planTeam(role, question, llm);
  const trace = [{ coordinator: plan }];
  const parts = [], checks = [], allFacts = [];
  for (const id of plan.team) {
    const r = await runSpecialist(specs[id], { question, llm, lang, maxSteps });
    trace.push({ member: id, steps: r.steps, error: r.error ?? null });
    for (const f of r.facts) if (!allFacts.some((x) => x.key === f.key)) allFacts.push({ ...f, member: id });
    if (!r.final) { checks.push({ member: id, rule: r.error ?? 'AT4_OUT_OF_STEPS', ok: false }); continue; }
    const unknown = r.cite.filter((k) => !r.facts.some((f) => f.key === k));
    const loose = ungroundedNumbers(r.final, r.facts);
    const uncited = !r.cite.some((k) => r.facts.some((f) => f.key === k));
    const ok = !unknown.length && !loose.length && !uncited;
    checks.push({ member: id, ok, ...(uncited ? { rule: 'AT5_NO_CITATION' } : {}), ...(unknown.length ? { rule: 'AT1_UNKNOWN_FACT', unknown } : {}), ...(loose.length ? { rule: 'AT2_UNGROUNDED_NUMBER', numbers: loose } : {}) });
    if (ok) parts.push({ member: id, text: r.final, cite: r.cite });
  }
  if (!parts.length) {
    const c = crewAnswer();
    return { say: c.say, cites: c.top.map((n) => n.key), facts: c.notes, proposals: c.top.filter((n) => n.taskId).map((n) => ({ taskId: n.taskId, key: n.key })), trace: [...trace, ...c.trace], mode: 'rules (no model answer passed the checks)', checks };
  }
  const cites = [...new Set(parts.flatMap((p) => p.cite))];
  const text = parts.map((p) => p.text.trim()).join(' ');
  return {
    say: lang === 'bn' ? both(text, '') : both('', text),
    cites, facts: allFacts,
    proposals: allFacts.filter((f) => f.taskId && cites.includes(f.key)).map((f) => ({ taskId: f.taskId, key: f.key, member: f.member })),
    trace, mode: 'agents', checks,
  };
}
