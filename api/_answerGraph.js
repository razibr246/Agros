// The Chakra agent's answer pipeline as a LangGraph state graph (@langchain/langgraph): answer -> check -> (one retry
// while there is time) -> check -> end. api/agent.js runs it for every provider (Gemini, Claude), so the rule
// "every AI answer is checked against the app data it was sent, asked for once more if it fails, then repaired"
// lives in one place. The graph never repairs or sends: api/agent.js does that with the result, as before.
// Server only: @langchain/core needs Node 20+, and nothing in src/ may import this file.
//
//   runAnswerGraph({ first, retry, check, canRetry, usable, merge, deadline })
//     first()            -> the first answer, or { stop: true, ... } to end at once (an error or a refusal)
//     check(out)         -> replyCheck result { ok, problems, ... }
//     canRetry(out, c)   -> whether this answer may be asked for again (time, tool state)
//     retry(out, c)      -> the second answer (null when it failed)
//     usable(again)      -> whether the second answer replaces the first
//     merge(out, again)  -> the answer kept (e.g. the first's sources when the second has none)
//   resolves to { out, c, attempts, stopped, path }
import { StateGraph, StateSchema, START, END } from '@langchain/langgraph';
import * as z from 'zod';

// LangSmith tracing is opt-in. LangChain turns it on from LANGSMITH_TRACING alone, which would send farmers' questions
// and field data to api.smith.langchain.com the day someone sets that variable (tested: it does). So this process
// traces only when AGROS_LANGSMITH=1 is also set, and even then inputs and outputs are hidden unless
// AGROS_LANGSMITH_CONTENT=1: a trace then shows the graph's steps and timings, not what anyone said.
export const TRACING_SWITCHES = ['LANGSMITH_TRACING', 'LANGSMITH_TRACING_V2', 'LANGCHAIN_TRACING_V2', 'LANGCHAIN_TRACING'];
export function tracingPolicy(env = process.env) {
  if (env.AGROS_LANGSMITH !== '1') {
    for (const k of TRACING_SWITCHES) delete env[k];
    return 'off';
  }
  if (env.AGROS_LANGSMITH_CONTENT !== '1') { env.LANGSMITH_HIDE_INPUTS = 'true'; env.LANGSMITH_HIDE_OUTPUTS = 'true'; return 'steps only'; }
  return 'with content';
}
tracingPolicy();

const State = new StateSchema({
  out: z.any(),
  c: z.any(),
  attempts: z.number().default(0),
  stopped: z.boolean().default(false),
  path: z.array(z.string()).default(() => []),
});

/** Builds the graph for one request; the provider's functions are closed over, so nothing is shared between requests. */
export function answerGraph({ first, retry, check, canRetry = () => true, usable = Boolean, merge = (_o, a) => a }) {
  return new StateGraph(State)
    .addNode('answer', async (s) => {
      const out = await first();
      return { out, attempts: 1, stopped: Boolean(out?.stop), path: [...s.path, 'answer'] };
    })
    .addNode('check', (s) => ({ c: check(s.out), path: [...s.path, 'check'] }))
    .addNode('retry', async (s) => {
      const again = await Promise.resolve().then(() => retry(s.out, s.c)).catch(() => null);
      // a failed or unusable second answer leaves the first in place; attempts counts answers actually checked
      return usable(again)
        ? { out: merge(s.out, again), attempts: 2, path: [...s.path, 'retry'] }
        : { attempts: 2, c: { ...s.c, retryFailed: true }, path: [...s.path, 'retry'] };
    })
    .addEdge(START, 'answer')
    .addConditionalEdges('answer', (s) => (s.stopped ? END : 'check'))
    .addConditionalEdges('check', (s) => {
      if (s.c?.ok || s.attempts >= 2 || s.c?.retryFailed) return END;
      return canRetry(s.out, s.c) ? 'retry' : END;
    })
    .addConditionalEdges('retry', (s) => (s.c?.retryFailed ? END : 'check'))
    .compile();
}

export async function runAnswerGraph(fns) {
  const s = await answerGraph(fns).invoke({});
  const { retryFailed, ...c } = s.c ?? {};
  // attempts reports answers that were checked, as api/agent.js always has: a failed retry does not count
  return { out: s.out, c: s.c ? c : s.c, attempts: retryFailed ? 1 : s.attempts, stopped: s.stopped, path: s.path };
}
