// Ties চক্র এজেন্ট (engine/chakra.js) to the app: the tasks it sees from the store, the actions it takes on its own in
// agent mode, the officer's verdict queue, and the conversation (Claude through api/agent.js when it is switched on,
// otherwise the app's own voice brain), spoken both ways through the browser.
import { historyKey, chatMemory, relatedPast } from '../../engine/chatMemory';
import { threadsKey, normaliseThreads, upsertThread, deleteThread as dropThread, renameThread as nameThread, allMessages, importThreads, threadsToCSV, threadsToJSON, emptyThreads } from '../../engine/chatThreads';
import { photoReply } from '../../engine/photoReply';
import { findField, fieldsForChat, fieldSay } from '../../engine/myFields';
import { smallTalk, LOOKING } from '../../engine/smallTalk';
import { appWatch } from '../../engine/watchman';
import { officerRoute, officerRequest } from '../../engine/doctorRouting';
import { diseaseCard } from '../../engine/diseaseCard';
import { baseCrop } from '../../engine/cropModels';
import { photoSolution } from '../../engine/cropLadder';
import { solutionForChat } from '../../engine/cropSolution';
import { saveToRememberedFolder } from './historyFiles';
import { STORAGE_PREFIX } from '../../config/brand.js';
import { trimHistory, estTokens } from '../../engine/chakraLimits';
import { memoryOfChats } from '../../engine/chatCloud';
import { useAccounts } from '../../accounts/AccountsProvider';
import { useChatCloud } from './useChatCloud';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useStore, soilData, demo } from '../../store';
import { runCrew } from '../../engine/crew';
import { cases as problemCases, checkBackTasks } from '../../engine/path';
import { runGoal, understand } from '../../engine/goal';
import { knowledgePack } from '../../engine/knowledge';
import { farmerTasks, officerTasks, problemTask, messageTask, officerMessage, gateFor, authorize, autoCountToday, sanitize, DAILY_AUTO_LIMIT, verifyAudit } from '../../engine/chakra';
import { weatherAlerts } from '../../engine/water';
import { harvestPriceHistory } from '../../engine/glut';
import { daysBetween } from '../../engine/dates';
import { replyTemplate, advisoryText } from '../../engine/advice';
import { unionsOf } from '../../data/demo';
import { createSession, greeting, respond } from '../../voice/brain';
import { farmerSnapshot, officerSnapshot } from '../../voice/snapshot';
import { createRecognizer, sttSupported, recorderSupported, createAudioRecorder, transcribeVoiceTurn, speakNatural, prefetchNatural, playKept, stopSpeaking, warmAudio } from '../../voice/speech';
import { searchRAG, correctiveSearch, mayRead } from '../../engine/chakraLLM';
import knowledgeBase from '../../data/models/chakra_knowledge_base.json';
import { hybridHits } from '../../engine/semanticSearch';
import { loadEncoder, encodeQuery } from './semanticEncoder';
import { libraryHits } from './library';
import { answerNeural } from '../../engine/chakraNeural';
import { stripCitations, citationsOf } from '../../engine/replyCheck';

let uid = 0;
// ids unique across visits (the conversation is saved), with the time each message was made
const SESSION = Date.now().toString(36);
const mk = (who, text, extra = {}) => ({ id: `c${SESSION}-${++uid}`, who, text, at: new Date().toISOString(), ...extra });
// "What should I do today?" and the like: the crew answers at once from the app's own numbers (no AI call, no quota).
// A season goal is said with a wish word: "... চাই", "... লাগুক", "... হোক".
const GOAL_Q = /চাই|লাগুক|হোক|লক্ষ্য|কীভাবে|কিভাবে|i want|goal|how can i|how do i/i;
const both = (bn, en) => ({ bn, en });
const BRIEF_Q = /আজ(কে)? কী (কী )?কর|কী করা (উচিত|দরকার)|কী করতে হবে|আজকের কাজ|সব (ঠিক|ভালো) আছে|কী অবস্থা|পরামর্শ দি|what should i do|what to do|today|briefing|how is my field/i;
const YES = /^(হ্যাঁ|হা|জি|ঠিক আছে|পাঠান|পাঠাও|yes|ok|send)/i;
const NO = /^(না|থাক|no|cancel)/i;
// Problems advice.js answers with field practice the farmer can follow today (the rest are the officer's own words).
const PRACTICE = new Set(['bph', 'stem_borer', 'blast', 'sheath_blight', 'rodent', 'aphid', 'leaf_spot', 'cold']);
const adviceFn = (r) => (PRACTICE.has(r.symptom) ? { bn: replyTemplate(r, (b) => b), en: replyTemplate(r, (b, e) => e) } : null);

/** p's result, or `other` when it takes longer than ms or fails: a slow helper must not hold up an answer. */
const within = (p, ms, other) => Promise.race([Promise.resolve(p).catch(() => other), new Promise((r) => setTimeout(() => r(other), ms))]);

export function useChakra(role) {
  const store = useStore();
  const { s, dispatch, T, toast } = store;
  const ref = useRef(store);
  ref.current = store;
  const mode = s.chakra?.mode?.[role] ?? 'manual';
  const handled = useMemo(() => new Set(s.chakra?.handled ?? []), [s.chakra?.handled]);
  const audit = s.chakra?.audit ?? [];

  // ── what the agent sees ──
  const officerUnions = useMemo(() => unionsOf(store.officerUpazila.id).map((u) => u.id), [store.officerUpazila.id]);
  // The farmer's context, shared by চক্র এজেন্ট's tasks and the crew (engine/crew.js), which also reads the weather numbers.
  const fctx = useMemo(() => {
    if (role !== 'farmer') return null;
    const { farmer: f, chosen, weather, water, today, daysAfter, confirmedPlan, upazila, unreadAdvisories, hazards, activeParcel } = store;
    const hw = chosen.hw;
    const plan = { crop: { id: chosen.crop.id, ...chosen.crop.name }, confirmed: !!confirmedPlan, daysToPlant: -daysAfter };
    return {
      farmer: f, today, officer: upazila.officer, water, alerts: weatherAlerts({ tmax: weather.tmax, rainNext3: weather.rainNext3 }),
      weather: { rain7: weather.rain7, rainNext3: weather.rainNext3, tmax: weather.tmax },
      plan,
      // shown and not done in time: passed to the office (engine/watchman.js)
      overdue: appWatch({ farmerId: f.id, field: activeParcel?.name ?? null, hazards: hazards?.hazards ?? [], hazardLog: s.hazardLog ?? [], actionLog: s.actionLog ?? [], requests: s.requests, plan, today }),
      harvest: hw ? { daysTo: daysBetween(today, hw.start), glut: chosen.glut?.level, hold: harvestPriceHistory(chosen.crop.id, hw)?.hold ?? null, crop: { id: chosen.crop.id, ...chosen.crop.name } } : null,
      requests: s.requests.filter((r) => r.farmerId === f.id), unread: unreadAdvisories,
    };
  }, [role, store, s.requests, s.hazardLog, s.actionLog]);
  // চক্র পথ: every problem of this farmer (or of the officer's unions) on its path, replayed from the saved data.
  const caseList = useMemo(() => {
    const mine = role === 'farmer' ? s.requests.filter((r) => r.farmerId === store.farmer.id) : s.requests.filter((r) => officerUnions.includes(r.union));
    const advisories = role === 'farmer' ? [...(store.myAdvisories ?? []), ...s.advisories] : s.advisories;
    return problemCases(mine, { advisories, escalations: s.escalations, today: store.today });
  }, [role, s.requests, s.advisories, s.escalations, store.farmer.id, store.myAdvisories, store.today, officerUnions]);
  const all = useMemo(() => {
    if (role === 'farmer') return [...farmerTasks(fctx), ...checkBackTasks(caseList, { farmer: fctx.farmer, today: fctx.today })];
    const mine = new Set(officerUnions);
    const hotspots = store.hotspots.flatMap((h) => {
      const members = h.members.filter((m) => mine.has(m.union));
      if (members.length < 2) return [];
      const memberUnions = [...new Set(members.map((m) => m.union))];
      const metas = memberUnions.map((id) => store.unionsAll[id]?.meta).filter(Boolean);
      if (!metas.length) return [];
      const local = { ...h, members, villages: [...new Set(members.map((m) => m.village))] };
      const meta = { ...metas[0], bn: metas.map((x) => x.bn).join(' ও '), en: metas.map((x) => x.en).join(' and ') };
      return [{ ...local, recipients: [...new Set(members.map((m) => m.farmerId))], draft: { bn: advisoryText(local, meta, 'bn'), en: advisoryText(local, meta, 'en') }, sent: s.advisories.some((a) => a.cluster === h.id) }];
    });
    return officerTasks({
      unions: officerUnions, today: store.today, requests: s.requests, hotspots, lang: s.lang,
      replyFn: (r) => ({ bn: replyTemplate(r, (b) => b), en: replyTemplate(r, (b, e) => e) }), farmerName: (id) => store.farmerOf(id)?.name,
    });
  }, [role, store, fctx, caseList, s.requests, s.advisories, s.lang, officerUnions]);
  const tasks = useMemo(() => all.filter((t) => !handled.has(t.id)).map((t) => ({ ...t, gate: gateFor(role, mode, t) })), [all, handled, role, mode]);
  // চক্র দল: the whole crew's briefing on the current state (questions run it again with only the members they need).
  const crew = useMemo(() => runCrew(role, fctx ?? { today: store.today }, { tasks }), [role, fctx, store.today, tasks]);
  const verdicts = tasks.filter((t) => t.gate === 'verdict');

  // ── doing things ──
  const scope = useCallback(() => {
    const c = ref.current;
    return role === 'farmer'
      ? { farmerId: c.farmer.id, union: c.farmer.union, requestOf: (id) => c.s.requests.find((r) => r.id === id) }
      : { unions: officerUnions, unionOf: (id) => c.s.requests.find((r) => r.id === id)?.union, farmerUnionOf: (id) => c.farmerOf(id)?.union };
  }, [role, officerUnions]);
  const who = role === 'farmer' ? store.farmer.id : `UAO-${store.officerUpazila.id}`;
  const log = useCallback((task, action, gate, result) => dispatch({ type: 'chakraLog', task, entry: { at: Date.now(), role, who, task, action, gate, result } }), [dispatch, role, who]);

  // Every effect passes authorize() first; one refused effect stops the whole task.
  const run = useCallback((task, gate, edited) => {
    const effects = task.effects.filter((e) => e.type !== 'notify').map((e) => (edited && e.type === 'addAdvisory' ? { ...e, adv: { ...e.adv, text: edited } } : e));
    for (const e of effects) {
      const ok = authorize(role, e, scope());
      if (!ok.ok) { log(task.id, e.type, gate, `refused: ${ok.reason}`); toast('চক্র এজেন্ট: অনুমতি নেই, কাজটি হয়নি', `Chakra Agent: not allowed (${ok.reason})`); return false; }
    }
    for (const e of effects) {
      if (e.type === 'addRequest') dispatch({ type: 'addRequest', req: e.req });
      else if (e.type === 'addAdvisory') dispatch({ type: 'addAdvisory', adv: { ...e.adv, from: who } });
      else if (e.type === 'updateRequest') dispatch({ type: 'updateRequest', ids: e.ids, patch: e.patch });
      else if (e.type === 'escalate' || e.type === 'followUp') dispatch({ type: 'escalate', esc: e.esc });
      else if (e.type === 'closeRequest') dispatch({ type: 'updateRequest', ids: [e.id], patch: { status: 'resolved', resolvedAt: Date.now() } });
      else if (e.type === 'setPriority' && !ref.current.s.priorities.includes(e.id)) dispatch({ type: 'togglePriority', id: e.id });
    }
    log(task.id, effects.map((e) => e.type).join('+') || 'notify', gate, 'done');
    return true;
  }, [dispatch, log, role, scope, toast, who]);
  const approve = useCallback((task, edited) => { if (run(task, 'verdict', edited)) toast('ডেমো কাজটি সম্পন্ন হয়েছে; বাইরের কাউকে পাঠানো হয়নি', 'Demo action completed; nothing was sent externally'); }, [run, toast]);
  const act = useCallback((task) => { if (run(task, task.gate ?? 'confirm')) toast('ডেমো কাজটি সম্পন্ন হয়েছে; বাইরের কাউকে পাঠানো হয়নি', 'Demo action completed; nothing was sent externally'); }, [run, toast]);
  const reject = useCallback((task, why = '') => log(task.id, 'reject', task.gate, `rejected${why ? `: ${sanitize(why, 120)}` : ''}`), [log]);
  const dismiss = useCallback((task) => log(task.id, 'dismiss', task.gate, 'seen'), [log]);
  const setMode = useCallback((m) => { dispatch({ type: 'chakraMode', role, mode: m }); log(null, `mode:${m}`, 'person', 'set'); }, [dispatch, log, role]);

  // Agent mode: the farmer's agent reports and chases on its own, within the daily limit; each step is logged.
  useEffect(() => {
    if (mode !== 'agent') return;
    const t = tasks.find((x) => x.gate === 'auto' && x.effects.some((e) => e.type !== 'notify'));
    if (!t) return;
    if (autoCountToday(audit, role, store.today) >= DAILY_AUTO_LIMIT) return;
    if (run(t, 'auto')) toast(`চক্র এজেন্ট: ${t.title.bn}`, `Chakra Agent: ${t.title.en}`);
  }, [mode, tasks, audit, role, run, toast, store.today]);

  // ── conversation ──
  const brainRole = role === 'farmer' ? 'farmer' : 'uao'; // the voice brain's name for the upazila officer
  const session = useRef(null);
  if (!session.current || session.current.role !== brainRole) session.current = createSession({ role: brainRole, lang: s.lang });
  useEffect(() => { if (session.current) session.current.lang = s.lang; }, [s.lang]);
  const [messages, setMessages] = useState([]);
  // Saved chats (engine/chatThreads.js), one list per person and role, kept in this browser like ChatGPT's chat list:
  // the open chat is saved after every message; the whole open chat (up to ~440K tokens, engine/chakraLimits.js) goes
  // to the AI with each question, and a short summary of all chats (chat_memory) too, unless the person turns memory off.
  const personId = role === 'farmer' ? store.farmer?.id : (store.officerUpazila?.id ?? 'office');
  // A signed-in person has a list of their own: on a shared phone nobody's chats go into another person's account.
  const { me, mode: accountMode } = useAccounts();
  const account = accountMode === 'live' && me?.id ? me.id : null;
  const listOwner = account ? `${personId || 'guest'}@${account}` : personId;
  const histKey = historyKey(STORAGE_PREFIX, role, listOwner); // the old single history, read once and moved
  const thKey = threadsKey(STORAGE_PREFIX, role, listOwner);
  const memKey = `${STORAGE_PREFIX}.chakra-memory-off`;
  const readThreads = useCallback(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(thKey) || 'null');
      const legacy = raw ? null : JSON.parse(localStorage.getItem(histKey) || '[]');
      return normaliseThreads(raw, { legacy });
    } catch { return emptyThreads(); }
  }, [thKey, histKey]);
  const [threads, setThreads] = useState(readThreads);
  const newThreadId = () => `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const [threadId, setThreadId] = useState(newThreadId);
  const threadIdRef = useRef(threadId);
  threadIdRef.current = threadId;
  const [memoryOn, setMemoryOnState] = useState(() => { try { return localStorage.getItem(memKey) !== '1'; } catch { return true; } });
  const setMemoryOn = useCallback((on) => { setMemoryOnState(on); try { on ? localStorage.removeItem(memKey) : localStorage.setItem(memKey, '1'); } catch { /* blocked */ } }, [memKey]);
  const persist = useCallback((next) => {
    // a full phone keeps the newest chats: the oldest leave this copy until it fits (a signed-in person still has them in the account)
    for (let list = next.threads; ; list = list.slice(0, Math.floor(list.length * 0.8))) {
      try { localStorage.setItem(thKey, JSON.stringify({ ...next, threads: list })); localStorage.removeItem(histKey); return; } catch (e) { if (e?.name !== 'QuotaExceededError' || list.length < 2) return; /* blocked: kept for this visit */ }
    }
  }, [thKey, histKey]);
  const shownKey = useRef(thKey);
  useEffect(() => {
    if (shownKey.current !== thKey) { shownKey.current = thKey; const id = newThreadId(); threadIdRef.current = id; setThreadId(id); setMessages([]); } else setThreadId(newThreadId());
    setThreads(readThreads());
  }, [readThreads, thKey]);
  const applyThreads = useCallback((fn) => setThreads((st) => { const next = fn(st); persist(next); return next; }), [persist]);
  const cloud = useChatCloud({ account, role, person: personId ?? 'office', listKey: thKey, threads, apply: applyThreads, openId: threadId, lang: s.lang });
  // chats made on this phone before signing in: brought into the account only when the person asks
  const guestKey = threadsKey(STORAGE_PREFIX, role, personId);
  const guestChats = useMemo(() => { if (!account) return 0; try { const mine = new Set(threads.threads.map((t) => t.id)); return normaliseThreads(JSON.parse(localStorage.getItem(guestKey) || 'null')).threads.filter((t) => !mine.has(t.id)).length; } catch { return 0; } }, [account, guestKey, threads]);
  const bringGuestChats = useCallback(() => { try { const g = normaliseThreads(JSON.parse(localStorage.getItem(guestKey) || 'null')); applyThreads((st) => importThreads(st, threadsToJSON(g)).store ?? st); } catch { /* nothing to bring */ } }, [applyThreads, guestKey]);
  const exportFiles = useCallback((store_ = null) => {
    const st = store_ ?? threadsRef.current;
    const base = `chakra-chats-${role}-${personId || 'guest'}`;
    return [
      { name: `${base}.csv`, type: 'text/csv;charset=utf-8', text: threadsToCSV(st) },
      { name: `${base}.json`, type: 'application/json', text: threadsToJSON(st, { role, person: personId ?? null }) },
    ];
  }, [role, personId]);
  const threadsRef = useRef(threads);
  threadsRef.current = threads;
  useEffect(() => {
    if (!messages.length) return;
    setThreads((st) => {
      const next = upsertThread(st, threadIdRef.current, messages, { lang: ref.current?.s?.lang });
      if (next !== st) {
        persist(next);
        // keep the chosen folder up to date when the browser still allows it (never asks here)
        try { if (localStorage.getItem(`${STORAGE_PREFIX}.chakra-folder-auto`) === '1') saveToRememberedFolder(exportFiles(next)).catch(() => {}); } catch { /* blocked */ }
      }
      return next;
    });
  }, [messages, persist, exportFiles]);
  const openThread = useCallback((id) => {
    const t = threadsRef.current.threads.find((x) => x.id === id);
    if (!t) return;
    threadIdRef.current = id;
    setThreadId(id);
    // a question left without an answer (the page was reloaded or closed too soon) can be asked again with one tap
    const last = t.messages.at(-1);
    setMessages([...(!t.messages.length && t.summary ? [mk('bot', ref.current.s.lang === 'en' ? `The words of this chat were kept for four months. In short: ${t.summary.text}` : `এই কথার বার্তাগুলো চার মাস রাখা হয়েছিল। সংক্ষেপে: ${t.summary.text}`, { greeting: true })] : []), ...t.messages.map((m) => ({ ...m })), ...(last?.who === 'user' && last.text
      ? [mk('bot', ref.current.s.lang === 'en' ? 'This question did not get its answer. Tap below to ask it again.' : 'এই প্রশ্নের উত্তর আসেনি। নিচে চেপে আবার জিজ্ঞেস করুন।', { greeting: true, chips: [last.text] })] : [])]);
  }, []);
  // an answer still on its way is not cancelled: it is saved in the chat it belongs to (reply's `home`)
  const newChat = useCallback(() => { const id = newThreadId(); threadIdRef.current = id; setThreadId(id); setMessages([]); }, []);
  const deleteThread = useCallback((id) => {
    setThreads((st) => { const next = dropThread(st, id); persist(next); return next; });
    cloud.forget(id).then((ok) => { if (!ok) toast('ক্লাউড থেকে এখনো মোছা যায়নি। ইন্টারনেট এলে নিজে থেকেই মুছবে।', 'Not deleted from the cloud yet. It will be, by itself, when you are online.'); });
    if (pending.current?.home === id) pending.current = null;
    if (id === threadIdRef.current) { setThreadId(newThreadId()); setMessages([]); }
  }, [persist, cloud.forget, toast]);
  const renameThread = useCallback((id, title) => setThreads((st) => { const next = nameThread(st, id, title); persist(next); return next; }), [persist]);
  const importHistory = useCallback((text) => {
    const r = importThreads(threadsRef.current, text);
    if (r.store) { setThreads(r.store); persist(r.store); }
    return r;
  }, [persist]);
  const clearHistory = useCallback(async () => {
    if (!(await cloud.forget())) { toast('ক্লাউডে পৌঁছানো গেল না, তাই কিছু মোছা হয়নি। আবার চেষ্টা করুন।', 'The cloud could not be reached, so nothing was deleted. Try again.'); return false; }
    try { localStorage.removeItem(thKey); localStorage.removeItem(histKey); } catch { /* blocked */ }
    pending.current = null;
    setThreads(emptyThreads()); setThreadId(newThreadId()); setMessages([]);
    return true;
  }, [thKey, histKey, cloud.forget, toast]);
  const history = useMemo(() => allMessages(threads), [threads]);
  const historyRef = useRef(history);
  historyRef.current = history;
  const [phase, setPhase] = useState('idle'); // idle | listening | thinking | speaking
  const [thinkingDeep, setThinkingDeep] = useState(false); // the current question went to the largest model
  const [interim, setInterim] = useState('');
  const [voiceOn, setVoiceOn] = useState(true); // speak answers aloud and listen again: the hands-free mode
  const [deepOn, setDeepOn] = useState(false); // the farmer's own "গভীর ভাবনা": every AI question to the largest model
  // "Better search": the person's choice to download the meaning-based search model (about 118 MB), remembered here
  const smartKey = `${STORAGE_PREFIX}.chakra-smart-search`;
  const [smart, setSmartState] = useState(() => { try { return localStorage.getItem(smartKey) === '1' ? 'loading' : 'off'; } catch { return 'off'; } });
  const [smartPct, setSmartPct] = useState(0);
  useEffect(() => {
    if (smart !== 'loading') return;
    let live = true;
    loadEncoder((p) => { if (live && p?.status === 'progress' && p.file?.endsWith('.onnx')) setSmartPct(Math.round(p.progress ?? 0)); })
      .then(() => { if (live) setSmartState('on'); })
      .catch(() => { if (live) setSmartState('failed'); });
    return () => { live = false; };
  }, [smart]);
  const setSmart = (on) => {
    try { on ? localStorage.setItem(smartKey, '1') : localStorage.removeItem(smartKey); } catch { /* private mode */ }
    setSmartState(on ? 'loading' : 'off');
  };
  // "On-device AI": the person's choice to load an open-weight model into this browser (WebGPU, about 1.5 GB the first
  // time, cached after). When it is on and the cloud agent is not, plain questions are answered by it through
  // engine/chakraNeural.js: the same app data, the same checks, the rule engine when it cannot pass. Not remembered,
  // so a visit never starts a large download on its own.
  const [onDevice, setOnDeviceState] = useState('off'); // off | loading | on | failed | nogpu
  const [onDevicePct, setOnDevicePct] = useState(0);
  const setOnDevice = useCallback(async (on) => {
    if (!on) { setOnDeviceState('off'); return; }
    const m = await import('../../ai/localLLM');
    if (!m.hasWebGPU()) { setOnDeviceState('nogpu'); return; }
    setOnDeviceState('loading'); setOnDevicePct(0);
    try {
      await m.loadLocalModel(m.LOCAL_MODELS[0].id, { onProgress: (p) => setOnDevicePct(Math.round((p.progress ?? 0) * 100)) });
      setOnDeviceState('on');
    } catch { setOnDeviceState('failed'); }
  }, []);
  const [voiceNote, setVoiceNote] = useState(null); // why the natural voice is off this visit ('quota' | 'no-key'), shown under the orb
  const [ai, setAi] = useState('unknown'); // unknown | on | off (api/agent.js not switched on)
  const [geminiMic, setGeminiMic] = useState(false); // force Gemini audio transcription (/api/transcribe) for regional Bangla dialects
  const reqAbortRef = useRef(null);
  const userAbortedRef = useRef(false);
  const pending = useRef(null); // { task, home }: a problem report waiting for the farmer's yes, in the chat that asked
  const rec = useRef(null);
  const audioRecRef = useRef(null);
  const flags = useRef({});
  flags.current = { voiceOn, mode, deepOn, smart, onDevice, memoryOn, geminiMic };

  const snap = useCallback(() => {
    const c = ref.current;
    return role === 'farmer'
      ? farmerSnapshot(c, { clim: c.clim, soilData, unions: demo.unions })
      : officerSnapshot(c, 'uao', { clim: c.officerClim, soilData, templateFn: replyTemplate, advisoryFn: advisoryText, radar: null });
  }, [role]);

  const listen = useCallback(() => {
    const useGeminiRec = flags.current.geminiMic || !sttSupported();
    if (useGeminiRec) {
      if (!recorderSupported()) {
        setMessages((m) => [...m, mk('bot', T('এই ব্রাউজারে কথা শোনা যায় না, লিখে বলুন।', 'This browser cannot listen; please type.'))]);
        return;
      }
      stopSpeaking();
      const lang = ref.current.s.lang;
      const ar = createAudioRecorder({
        onStart: () => {
          setPhase('listening');
          setInterim(T('শুনছি… বলা শেষ হলে আবার ছুঁয়ে দিন', 'Listening… tap orb when done'));
        },
        onData: async ({ base64, mime }) => {
          audioRecRef.current = null;
          setPhase('thinking');
          setInterim(T('কথা বুঝছি…', 'Transcribing…'));
          const tr = await transcribeVoiceTurn({ base64, mime, lang });
          setInterim('');
          if (tr.ok && tr.text) sendRef.current(tr.text, true);
          else {
            setPhase('idle');
            toast('কথা বোঝা যায়নি; আবার বলুন বা লিখে দিন', 'Could not transcribe voice; please try again or type');
          }
        },
        onError: (err) => {
          audioRecRef.current = null;
          setInterim('');
          setPhase('idle');
          if (err === 'not-allowed') toast('মাইক্রোফোনের অনুমতি নেই; লিখে প্রশ্ন করুন', 'Microphone permission blocked; please type instead');
          else if (err === 'no-mic') toast('মাইক্রোফোন পাওয়া যায়নি; লিখে প্রশ্ন করুন', 'No microphone found; please type instead');
        },
        onEnd: (got) => { if (!got) { audioRecRef.current = null; setInterim(''); setPhase('idle'); } },
      });
      audioRecRef.current = ar;
      ar?.start();
      return;
    }
    stopSpeaking();
    const r = createRecognizer({
      lang: ref.current.s.lang,
      onStart: () => setPhase('listening'),
      onInterim: setInterim,
      onFinal: (t) => { setInterim(''); sendRef.current(t, true); },
      onEnd: (got) => { setInterim(''); if (!got) setPhase((p) => (p === 'listening' ? 'idle' : p)); },
      onError: (err) => {
        setPhase((p) => (p === 'listening' ? 'idle' : p));
        if (err === 'not-allowed' || err === 'service-not-allowed') toast('মাইক্রোফোনের অনুমতি নেই; লিখে প্রশ্ন করুন', 'Microphone permission blocked; please type instead');
        else if (err === 'network') toast('কথা শুনতে ইন্টারনেট দরকার; লিখে প্রশ্ন করুন', 'Voice recognition needs internet; please type instead');
      },
    });
    rec.current = r;
    try { r.start(); } catch { setPhase('idle'); }
  }, [T, toast]);
  const stopListening = useCallback(() => {
    if (audioRecRef.current) { audioRecRef.current.stop(); return; }
    try { rec.current?.stop(); } catch { setPhase('idle'); }
  }, []);
  // Every question and every spoken line takes the next number; only the newest may change the phase. (The greeting's end
  // used to set "idle" while an answer was still on its way, so the question looked forgotten.)
  const turn = useRef(0);
  const hushed = useRef(false); // the panel is closed or minimised: answers are written, not spoken
  const say = useCallback(async (text) => {
    const me = ++turn.current;
    const done = () => { if (me === turn.current) setPhase('idle'); };
    if (!flags.current.voiceOn || hushed.current || !text) { done(); return; }
    setPhase('speaking');
    const r = await speakNatural(text, ref.current.s.lang, { fast: true, onEnd: () => { if (me !== turn.current) return; setPhase('idle'); if (flags.current.voiceOn && !hushed.current) listen(); } });
    if (r.natural) setVoiceNote(null);
    else if (r.fallback && r.fallback !== 'stopped') setVoiceNote({ why: r.fallback, silent: !!r.silent });
    if (!r.ok) done();
  }, [listen]);
  const speakMessage = useCallback(async (text) => {
    if (!text) return;
    const me = ++turn.current;
    const done = () => { if (me === turn.current) setPhase('idle'); };
    setPhase('speaking');
    const r = await speakNatural(text, ref.current.s.lang, { fast: true, onEnd: done });
    if (r.natural) setVoiceNote(null);
    else if (r.fallback && r.fallback !== 'stopped') setVoiceNote({ why: r.fallback, silent: !!r.silent });
    if (!r.ok) done();
  }, []);
  const reply = useCallback((text, { home, ...extra } = {}) => {
    if (home && home !== threadIdRef.current) { // the person has opened another chat meanwhile
      setThreads((st) => {
        const t = st.threads.find((x) => x.id === home);
        if (!t) return st; // that chat was deleted
        const next = upsertThread(st, home, [...t.messages, mk('bot', text, extra)], { lang: ref.current?.s?.lang });
        persist(next);
        return next;
      });
      return;
    }
    setMessages((m) => [...m, mk('bot', text, extra)]); say(text);
  }, [persist, say]);

  // A proposal from Claude becomes a task, and goes through the same gates and checks as the agent's own.
  const fromProposal = useCallback((p) => {
    const c = ref.current;
    if (p.action === 'navigate') return /^\/(farmer|officer)\//.test(p.target) ? { nav: p.target } : null;
    if (role === 'farmer' && p.action === 'report_problem') {
      const x = { farmer: c.farmer, cropNow: c.daysAfter >= 0 ? c.chosen.crop.id : 'aman', today: c.today, now: Date.now(), weather: c.weather, lang: c.s.lang, adviceFn };
      return problemTask(p.text, x) ?? messageTask(p.text, x);
    }
    if (role === 'farmer' && p.action === 'follow_up') return all.find((t) => t.id === `follow-${p.target}`) ?? null;
    if (role === 'officer' && p.action === 'reply_farmer') {
      const t = all.find((x) => x.id === `reply-${p.target}`);
      return t && { ...t, id: `${t.id}-ai`, tags: [...t.tags, 'AI'], body: { bn: p.text, en: p.text }, effects: t.effects.map((e) => (e.type === 'addAdvisory' ? { ...e, adv: { ...e.adv, text: p.text } } : e)) };
    }
    if (role === 'officer' && p.action === 'area_advice') {
      const t = all.find((x) => x.id === `area-${p.target}`);
      return t && { ...t, id: `${t.id}-ai`, body: { bn: p.text, en: p.text }, effects: t.effects.map((e) => (e.type === 'addAdvisory' ? { ...e, adv: { ...e.adv, text: p.text } } : e)) };
    }
    return null;
  }, [all, role]);

  // A task in the chat: done at once when the gate allows, else it waits for the yes (farmer) or the verdict (officer).
  const offer = useCallback((task) => {
    const gate = gateFor(role, flags.current.mode, task);
    if (gate === 'auto') { run(task, 'auto'); return T('পাঠিয়ে দিয়েছি।', 'Done, it has been sent.'); }
    if (gate === 'verdict') { setMessages((m) => [...m, mk('task', '', { task: { ...task, gate } })]); return T('খসড়া তৈরি, আপনার অনুমোদনের অপেক্ষায়।', 'Draft ready; it waits for your approval.'); }
    pending.current = { task, home: threadIdRef.current };
    return T('পাঠাব? "হ্যাঁ" বা "না" বলুন।', 'Shall I send it? Say yes or no.');
  }, [T, role, run]);

  const lastDoctorRef = useRef(null);
  const lastFieldRef = useRef(null); // the field being spoken of, so "and that one?" is understood
  const lastPhotoTask = useRef(null); // the last photo's report, until it is sent
  // The farmer's fields with their readings (fieldBook.js); null when they cannot be read on this device.
  const readFields = useCallback(async () => {
    try { return role === 'farmer' ? (await import('./fieldBook')).fieldBook(ref.current) : []; } catch (e) { console.warn('Chakra fields', e); return []; }
  }, [role]);
  const answer = useCallback(async (raw, spoken = false, opts = {}) => {
    const text = sanitize(raw);
    if (!text) return;
    // whatever was being said or heard gives way to this question, and an old "stop" no longer counts
    turn.current++;
    stopSpeaking();
    try { rec.current?.abort(); } catch { /* idle */ }
    userAbortedRef.current = false;
    hushed.current = false;
    const home = threadIdRef.current;
    if (opts?.doctorContext) lastDoctorRef.current = opts.doctorContext;
    const c = ref.current;
    // a question in Bangla script is answered (and spoken) in Bangla, whatever language the screen is in
    const lang = /[\u0980-\u09FF]{2,}/.test(text) ? 'bn' : c.s.lang;
    session.current.lang = lang;
    setMessages((m) => [...m, mk('user', text, { spoken })]);
    // A yes or no to a report the agent prepared.
    // It counts only in the chat where the question was put: a "yes" in another chat must never send it.
    if (session.current.home !== home) { session.current.state = null; session.current.home = home; }
    if (pending.current?.home === home) {
      const p = pending.current.task;
      if (YES.test(text) && p.kind === 'goal') { pending.current = null; run(p, 'confirm'); return reply(T('পরিকল্পনাটা এই লক্ষ্যের দিকে ঝুঁকিয়ে দিয়েছি। পরিকল্পনা পাতায় নতুন সুপারিশ দেখুন।', 'I have weighted the plan towards this goal. See the new recommendation on the plan page.'), { nav: '/farmer/plan' }); }
      if (p.kind === 'ask-message') { // "what shall I tell them?": these are the words
        pending.current = null;
        if (NO.test(text)) return reply(T('ঠিক আছে, কিছু পাঠাইনি।', 'Okay, nothing was sent.'));
        const m = p.make(text);
        if (m) { setMessages((x) => [...x, mk('task', '', { task: { ...m, gate: gateFor(role, flags.current.mode, m) } })]); return reply(offer(m)); }
      }
      if (YES.test(text)) { pending.current = null; if (p === lastPhotoTask.current) lastPhotoTask.current = null; run(p, 'confirm'); return reply(T(`পাঠিয়ে দিয়েছি। উপজেলা কৃষি অফিসার ${c.upazila.officer.bn} দেখে উত্তর দেবেন।`, `Sent. The upazila agriculture officer, ${c.upazila.officer.en}, will reply.`)); }
      if (NO.test(text)) { pending.current = null; log(p.id, 'decline', 'confirm', 'not sent'); return reply(p.kind === 'goal' ? T('ঠিক আছে, পরিকল্পনা যেমন ছিল তেমনই থাকল।', 'Okay, the plan stays as it was.') : T('ঠিক আছে, পাঠাইনি।', 'Okay, I did not send it.')); }
    }
    // Ordinary talk between people is answered at once, in a voice that ships with the app.
    if (!session.current.state) {
      const talk = smallTalk(text);
      if (talk) return reply(talk[lang], { home, tags: ['RULE'] });
    }
    // Which of the farmer's fields is meant, and what is known of every one of them.
    const talkedOf = lastFieldRef.current?.home === home ? lastFieldRef.current.id : null;
    const fields = role === 'farmer' ? await readFields() : [];
    const found = fields.length ? findField(text, fields, { lastId: talkedOf }) : null;
    if (found?.ask === 'one') lastFieldRef.current = { id: found.field.id, home };
    const said = found?.ask === 'one' && found.how !== 'only' ? found.field : null;
    // "Tell the officer that ...": Chakra carries the farmer's own words. A known crop problem in them goes as a full report below.
    const order = role === 'farmer' && !session.current.state ? officerMessage(text) : null;
    if (order) {
      const make = (body) => {
        const x = { farmer: c.farmer, cropNow: c.daysAfter >= 0 ? c.chosen.crop.id : 'aman', today: c.today, now: Date.now(), weather: c.weather, lang, adviceFn, field: said?.name ?? null, parcel: said?.id ?? null };
        return messageTask(body, x);
      };
      if (!order.body && lastPhotoTask.current?.home === home) { pending.current = null; const t = lastPhotoTask.current; lastPhotoTask.current = null; run(t, 'confirm'); return reply(T('ছবি আর ফলাফল কর্মকর্তার তালিকায় পাঠিয়ে দিয়েছি।', 'I have put the photo and the result on your officer’s list.')); }
      if (!order.body) { pending.current = { task: { id: 'ask-message', kind: 'ask-message', effects: [], make }, home }; return reply(T('কর্মকর্তাকে কী জানাব, বলুন। আমি আপনার কথাই লিখে পাঠাব।', 'What shall I tell the officer? I will send your own words.')); }
      const known = problemTask(order.body, { farmer: c.farmer, cropNow: 'aman', today: c.today, now: Date.now(), weather: c.weather, lang, adviceFn });
      if (!known || ['water', 'waste', 'cold'].includes(known.effects[0].req.symptom)) { // a broken pump is a message, not a crop disease
        const m = make(order.body);
        if (m) { setMessages((x) => [...x, mk('task', '', { task: { ...m, gate: gateFor(role, flags.current.mode, m) } })]); return reply(`${T(`কর্মকর্তাকে লিখছি: "${m.body.bn}"`, `To the officer: “${m.body.en}”`)} ${offer(m)}`); }
      }
    }
    // The farmer describes a field problem: the agent looks first and reports it (on its own in agent mode).
    const isWaterQuestion = /(\?|lagbe|লাগবে|উচিত|should\s+i|when\s|কবে|কী\s+করব|দরকার)/i.test(text) && /(water|irrigat|সেচ|পানি|rain|বৃষ্টি)/i.test(text);
    // "how is that field?" asks for its state; it is not a report, even when an insect is mentioned in the field's name
    const askState = Boolean(!order && found?.ask && found.state);
    if (role === 'farmer' && !session.current.state && !isWaterQuestion && !askState) {
      const t = problemTask(text, { farmer: c.farmer, cropNow: c.daysAfter >= 0 ? c.chosen.crop.id : 'aman', today: c.today, now: Date.now(), weather: c.weather, lang, adviceFn });
      if (t) {
        if (said) { // the officer is told which field
          const req = t.effects[0].req;
          Object.assign(req, { parcel: said.id, text: both(sanitize(`জমি: ${said.name.bn}। ${req.text.bn}`, 400), sanitize(`Field: ${said.name.en}. ${req.text.en}`, 400)) });
        }
        // a symptom that matches nothing on the crop's problem list is reported without naming a problem
        const top = t.look?.findings?.[0];
        const head = top ? T(`মনে হচ্ছে ${top.name_bn}। এখনই করুন: ${t.advice.bn}`, `It looks like ${top.name_en}. Do this now: ${t.advice.en}`)
          : T(`ফসলের জানা সমস্যার তালিকার কোনোটির সঙ্গে এটি নিশ্চিত মেলেনি, তাই নাম বলছি না।${t.advice.bn ? ` এখনই করুন: ${t.advice.bn}` : ''}`, `This does not clearly match a known problem of this crop, so I am not naming one.${t.advice.en ? ` Do this now: ${t.advice.en}` : ''}`);
        setMessages((m) => [...m, mk('task', '', { task: { ...t, gate: gateFor(role, flags.current.mode, t) } })]);
        return reply(`${head} ${offer(t)}`);
      }
    }
    // A briefing question, or one about weather, water, prices, planting or the office, goes to the crew members it is
    // about; an answer with nothing to say falls through to the AI or the brain.
    // A goal for the season ("বেশি লাভ চাই"): the goal loop plans and runs its checks, then asks before changing the plan.
    if (role === 'farmer' && understand(text) && GOAL_Q.test(text)) {
      const g = runGoal(text, { options: c.decision.options, chosen: c.chosen, priorities: c.s.priorities });
      if (g) {
        setMessages((m) => [...m, mk('goal', '', { goal: g })]);
        if (g.proposal) {
          const task = { id: `goal-${g.goal.id}-${Date.now().toString(36)}`, kind: 'goal', risk: 'low', tags: ['MODEL', 'RULE'], title: both(`পরিকল্পনায় ${g.goal.name.bn} আগে`, `Weight the plan to ${g.goal.name.en}`), body: g.say, why: both('আপনার বলা লক্ষ্য থেকে', 'From the goal you gave'), nav: '/farmer/plan', effects: [g.proposal] };
          offer(task); // always a "yes" from the farmer (POLICY.confirm); g.say already asks for it
        }
        return reply(lang === 'bn' ? g.say.bn : g.say.en, { tags: ['MODEL', 'RULE'], nav: g.proposal ? undefined : '/farmer/plan' });
      }
    }
    if (!askState && BRIEF_Q.test(text)) {
      const q = runCrew(role, role === 'farmer' ? fctx : { today: c.today }, { question: text, tasks });
      if (q.top.length) {
        const nav = q.top.find((n) => n.nav)?.nav;
        setMessages((m) => [...m, mk('crew', '', { crew: q })]);
        return reply(lang === 'bn' ? q.say.bn : q.say.en, { nav, tags: [...new Set(q.top.flatMap((n) => n.tags))] });
      }
    }
    let office = null; // the officer's data, kept for the answer without AI
    // Gemini (or Claude) when api/agent.js is on; the app's own brain otherwise (and whenever the network, failover, or key fails).
    if (ai !== 'off' && navigator.onLine !== false && !c.s.offlineFailover) {
      setPhase('thinking');
      if (flags.current.voiceOn && !hushed.current) playKept(LOOKING[lang], lang); // a word at once; the answer's voice takes over
      try {
        const sn = snap();
        const data = role === 'farmer'
          ? { farmer: sn.farmer, plan: sn.plan, today: sn.today, soil: sn.soil, rotation: sn.rotation, requests: sn.requests, advisories: sn.advisories, compare: sn.compare, crew_findings: crew.top.map((n) => ({ by: n.member, text: n.text })), agent_tasks: tasks.map((t) => ({ id: t.id, kind: t.kind, title: t.title, body: t.body })) }
          : { area: sn.area, upazila: sn.upazila, crew_findings: crew.top.map((n) => ({ by: n.member, text: n.text })), agent_tasks: tasks.map((t) => ({ id: t.id, kind: t.kind, request: t.request, title: t.title, body: t.body })) };
        Object.assign(data, fieldsForChat(found, fields, lang));
        if (fields.length) { const past = await import('./fieldBook').then((m) => m.memoryOf(text, found, fields, c, lang)).catch((e) => { console.warn('Chakra history', e); return null; }); if (past) data.field_history = past; }
        // the officer's own pages: the farmer named, farms at risk, the forecast, the district's prices and the markets
        if (role === 'officer') { office = await import('./officeSource').then((m) => m.officeData(text, c, lang)).catch((e) => { console.warn('Chakra office', e); return null; }); Object.assign(data, office ?? {}); }
        if (lastDoctorRef.current) data.crop_doctor_last = lastDoctorRef.current;
        const cure = solutionForChat(text, sn.farmer?.last_crop ?? null); // a problem named in the question: its checked steps
        if (cure) data.crop_solution = cure;
        const memory = flags.current.memoryOn ? chatMemory(historyRef.current, { recent: 20 }) ?? (threadsRef.current.threads.length ? {} : null) : null; // the words of an old chat may be gone and its summary kept
        if (memory) {
          const past = relatedPast(historyRef.current, text, { skip: new Set(messages.map((m) => m.id)) });
          if (past.length) memory.related = { note: 'What this person asked before about the same thing, and what was answered then. Numbers in an old answer may be out of date: use the app data for today.', turns: past };
          const chats = memoryOfChats(threadsRef.current, threadIdRef.current, { lang });
          if (chats) memory.earlier_chats = chats;
          data.chat_memory = memory;
        }
        // Gemini can be slow to start; after 20 s (14 s for the state of a field, which the app can tell by itself) the app's own engine answers instead of keeping the farmer waiting.
        // More to think with: every season option, soil, price seasons, the crop's problems, programmes, cases.
        const pack = knowledgePack({ options: c.decision?.options, chosen: c.chosen, soil: c.soil, cropNow: c.daysAfter >= 0 ? c.chosen.crop.id : 'aman', cases: caseList, farmer: role === 'farmer' ? c.farmer : null, upazila: role === 'farmer' ? c.upazila : c.officerUpazila });
        Object.assign(data, pack.sections);
        // The three best passages, plus up to two cited ones (a published source's own words) the model may quote with
        // [cite:<id>]; api/agent.js checks every citation against this list (replyCheck C1).
        // With "Better search" on, the passages are BM25 and the e5 meaning search fused (src/engine/semanticSearch.js);
        // otherwise, or if the model is not ready, BM25 alone.
        const allow = mayRead(role === 'farmer' ? { farmerId: c.farmer.id } : { upazilaId: c.officerUpazila.id });
        const enc = flags.current.smart === 'on' ? await within(encodeQuery(text), 4000, null) : null;
        // corrective retrieval: the grade goes with the passages (data.rag_grade); nothing is dropped on it
        const crag = correctiveSearch(text, { topK: 3, allow });
        if (crag.grade !== 'confident') data.rag_grade = crag.grade;
        const ragHits = enc ? hybridHits(searchRAG(text, { topK: 20, threshold: 0, allow }), enc.qVec, enc.emb, knowledgeBase.rag.chunks.filter(allow)) : crag.results;
        const citedHits = searchRAG(text, { topK: 8, threshold: 2 }).filter((h) => h.type === 'cited' && !ragHits.some((x) => x.id === h.id)).slice(0, 2);
        const hits = [...ragHits, ...citedHits];
        if (hits.length) {
          data.rag_context = hits.map((h) => ({ id: h.id, type: h.type, title: h.title, bn: h.bn, en: h.en, score: h.score, ...(h.found ? { found: h.found } : {}), ...(h.metadata?.cite ? { cite: h.metadata.cite } : {}) }));
        }
        // the KrishiGyan reference library (AI-drafted, human-checked sample 96.5%): background only, never citable
        const lib = await within(libraryHits(text, enc?.qVec ?? null), 3000, []);
        if (lib.length) data.rag_context = [...(data.rag_context ?? []), ...lib];
        // only when the person turned it on: a question was once sent there for the "plan" in "What to plant?" and took 41 s
        const deep = flags.current.deepOn;
        setThinkingDeep(deep);
        const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
        reqAbortRef.current?.abort();
        const ctl = new AbortController();
        reqAbortRef.current = ctl;
        const past = trimHistory(messages.filter((m) => (m.who === 'user' || m.who === 'bot') && !m.greeting && m.text));
        const long = past.length > 60 && estTokens(past.map((m) => m.text).join('')) > 60000; // a very long chat takes the model longer to read
        const timer = setTimeout(() => ctl.abort(), deep ? 60000 : long ? 45000 : askState ? 14000 : 20000);
        let r;
        try {
          r = await fetch('/api/agent', { signal: ctl.signal, method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ role, lang, deep, message: text, history: past, data }) });
        } finally {
          clearTimeout(timer);
          if (reqAbortRef.current === ctl) reqAbortRef.current = null;
        }
        if (r.status === 503 || r.status === 404) setAi('off');
        const j = r.ok ? await r.json() : null;
        if (j?.reply?.trim() || j?.proposals?.length) {
          const latencyMs = Math.max(1, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0));
          setAi('on');
          const made = (j.proposals ?? []).map(fromProposal).filter(Boolean);
          const nav = made.find((x) => x.nav)?.nav;
          // The person has moved to another chat (or another farmer was chosen): nothing is sent or put up for a yes there.
          if (home !== threadIdRef.current) {
            const held = made.some((x) => !x.nav);
            return reply([j.reply, held ? T('এর সঙ্গে একটি কাজও ছিল, সেটি পাঠাইনি। চাইলে নিচে চেপে আবার বলুন।', 'There was also something to send; I did not send it. Tap below to ask again.') : ''].filter(Boolean).join(' '), { home, nav, chips: held ? [text] : j.followUps ?? [], sources: j.sources, cites: j.cites, tags: ['AI'], model: j.model, deep: !!j.deep, checkOk: j.check?.ok, redLineBlocked: j.redLine?.blocked, latencyMs });
          }
          const extra = made.filter((x) => !x.nav).map(offer);
          for (const t of made.filter((x) => x.effects && gateFor(role, flags.current.mode, x) !== 'verdict')) setMessages((m) => [...m, mk('task', '', { task: { ...t, gate: gateFor(role, flags.current.mode, t) } })]);
          return reply([j.reply, ...extra].filter(Boolean).join(' '), { home, nav, chips: j.followUps ?? [], sources: j.sources, cites: j.cites, tags: ['AI'], model: j.model, deep: !!j.deep, checkOk: j.check?.ok, redLineBlocked: j.redLine?.blocked, latencyMs });
        }
      } catch {
        if (userAbortedRef.current) { // the person pressed stop: say so, and keep the question one tap away
          userAbortedRef.current = false;
          if (home === threadIdRef.current) setMessages((m) => [...m, mk('bot', T('থামিয়ে দিয়েছি। আবার জানতে চাইলে নিচে চাপুন।', 'Stopped. Tap below to ask it again.'), { chips: [text] })]);
          setPhase('idle');
          return;
        }
        /* offline or unreachable: the local brain answers below */
      }
    }
    // no AI could answer: the field's past or its own story, from the same readings
    if (fields.length) { const h = await import('./fieldBook').then((m) => m.pastSay(text, found, fields, c)).catch(() => null); if (h) return reply(h[lang], { home, nav: '/farmer/farm', tags: ['SAT', 'MODEL', 'RECORD'] }); }
    if (fields.length) { const h = await import('./fieldBook').then((m) => m.fertSay(text, found, fields, c, lang)).catch(() => null); if (h) return reply(h, { home, nav: '/farmer/shop?cat=fertiliser', tags: ['RULE', 'MODEL'] }); }
    if (askState) { const f = fieldSay(found); if (f) return reply(f[lang], { home, nav: '/farmer/farm', tags: ['SAT', 'RULE'] }); }
    // answered for a chat that is no longer open: a session of its own, so it cannot take or leave a yes/no in the open one
    const away = home !== threadIdRef.current;
    const waiting = !away && session.current.state;
    const res = respond(text, snap(), away ? createSession({ role: brainRole, lang }) : session.current);
    // an officer's question about a farmer, the counts or the years: from the upazila's own data, never the nearest passage. An order stays the brain's
    if (role === 'officer' && !waiting && !res.effects.length && (away || !session.current.state)) {
      const h = await import('./officeSource').then((m) => m.officeAnswer(text, c, lang, office)).catch((e) => { console.warn('Chakra office', e); return null; });
      if (h) return reply(h.text, { home, tags: h.tags });
    }
    // On-device AI (farmer, a plain question): the brain keeps any turn with an action or a yes/no it is waiting on; the
    // model may only answer. It answers from the same app data and passages, every answer is checked, and when it cannot
    // pass the brain's own answer stands.
    if (role === 'farmer' && flags.current.onDevice === 'on' && !res.effects.length && !res.chips?.length) {
      try {
        const sn = snap();
        const data = { farmer: sn.farmer, plan: sn.plan, today: sn.today, soil: sn.soil, rotation: sn.rotation, advisories: sn.advisories, compare: sn.compare };
        const hits = [...searchRAG(text, { topK: 3, allow: mayRead({ farmerId: c.farmer.id }) }), ...searchRAG(text, { topK: 8, threshold: 2 }).filter((h) => h.type === 'cited').slice(0, 2)];
        const seen = new Set();
        data.rag_context = hits.filter((h) => !seen.has(h.id) && seen.add(h.id)).map((h) => ({ id: h.id, type: h.type, title: h.title, bn: h.bn, en: h.en, ...(h.metadata?.cite ? { cite: h.metadata.cite } : {}) }));
        setPhase('thinking');
        const { localLLM, localModelLoaded } = await import('../../ai/localLLM');
        const n = await answerNeural({ question: text, data, lang, role, llm: localLLM({ temperature: 0, maxTokens: 300 }), rules: () => res.say });
        if (n.source !== 'rules' && n.reply) {
          return reply(stripCitations(n.reply), { home, cites: citationsOf(n.reply, data), tags: ['AI'], model: `${localModelLoaded()} · ${T('এই যন্ত্রে', 'on this device')}` });
        }
      } catch { /* the model failed to run: the brain's answer below */ }
    }
    for (const e of home === threadIdRef.current ? res.effects : []) {
      if (e.type === 'setLang') dispatch({ type: 'set', patch: { lang: e.lang } });
      // the brain only returns these after the person said yes, so they count as confirmed
      else if (e.type !== 'stop' && authorize(role, e, scope()).ok) {
        if (e.type === 'addRequest') dispatch({ type: 'addRequest', req: e.req });
        else if (e.type === 'addAdvisory') dispatch({ type: 'addAdvisory', adv: e.adv });
        else if (e.type === 'updateRequest') dispatch({ type: 'updateRequest', ids: e.ids, patch: e.patch });
        else if (e.type === 'escalate') dispatch({ type: 'escalate', esc: e.esc });
        log(null, e.type, 'confirm', 'done');
      }
    }
    return reply(res.say || T('এই প্রশ্নের উত্তর আমার কাছে নেই। একটু অন্যভাবে জিজ্ঞেস করুন, বা অফিসারকে জানান।', 'I do not have an answer to this. Try asking it another way, or tell your officer.'), { home, chips: res.chips, nav: res.nav, tags: res.tags ?? ['MODEL', 'RULE'] });
  }, [T, ai, caseList, crew, dispatch, brainRole, fctx, fromProposal, log, messages, offer, readFields, reply, role, run, scope, snap, tasks]);
  // A question always gets an answer: if anything in the turn breaks, the app's own brain answers, and if that breaks too
  // the person is told and can ask again with one tap.
  const send = useCallback(async (raw, spoken = false, opts = {}) => {
    const home = threadIdRef.current;
    try { return await answer(raw, spoken, opts); } catch (e) {
      console.error('Chakra turn failed', e);
      const text = sanitize(raw);
      let res = null;
      try { res = respond(text, snap(), createSession({ role: brainRole, lang: ref.current.s.lang })); } catch { /* told below */ }
      return res?.say && !res.effects?.length ? reply(res.say, { home, chips: res.chips, nav: res.nav, tags: res.tags ?? ['MODEL', 'RULE'] })
        : reply(T('দুঃখিত, এবার উত্তর দিতে পারলাম না। নিচে চেপে আবার জিজ্ঞেস করুন।', 'Sorry, I could not answer this time. Tap below to ask again.'), { home, chips: [text] });
    }
  }, [T, answer, brainRole, reply, snap]);
  const sendRef = useRef(send);
  sendRef.current = send;

  // A crop photo in the chat: Agros's own phone model and the online second look read it together (ai/askDoctor.js, the Crop
  // Doctor's own two), and Chakra says which crop, which problem, how sure and what to do (engine/photoReply.js). The photo
  // stays in the chat for this visit only. `crop` null: the farmer left it to Agros to see which crop it is.
  const sendPhoto = useCallback(async ({ dataUrl, crop, note = '' }) => {
    note = sanitize(note);
    const c = ref.current, home = threadIdRef.current, riceNow = new Date(c.today).getUTCMonth() >= 6 && new Date(c.today).getUTCMonth() <= 10 ? 'aman' : 'boro';
    const last = c.activeParcel?.last_crop, first = crop ?? (c.daysAfter >= 0 ? c.chosen.crop.id : last ?? riceNow);
    turn.current++;
    stopSpeaking();
    setMessages((m) => [...m, mk('user', note || T('ফসলের ছবি পাঠালাম', 'I sent a photo of my crop'), { photo: { crop: first, dataUrl } })]);
    setPhase('thinking');
    if (flags.current.voiceOn && !hushed.current) playKept(LOOKING[c.s.lang], c.s.lang);
    const online = navigator.onLine !== false && !c.s.doctorPhoneOnly; // "phone only" on the Crop Doctor page holds here too
    const r = await import('../../ai/askDoctor').then((m) => m.askDoctor(dataUrl, first, { online, mayMove: !crop, riceNow })).catch((e) => { console.warn('photo', e); return null; });
    if (!r) {
      reply(T('ছবিটি এখন দেখা গেল না। ইন্টারনেট দেখে আবার দিন, বা ফসলের ডাক্তার পাতায় লক্ষণ বেছে দেখুন।', 'I could not look at the photo just now. Check the internet and send it again, or pick the symptoms on the Crop Doctor page.'), { home, nav: '/farmer/doctor', tags: ['RULE'] });
      if (note) sendRef.current(note, false);
      return;
    }
    const read = (r) => {
      const { a, visual, out } = r, { card, say: words } = photoReply(a, { quality: out?.quality ?? null, guessed: r.guessed });
      const found = {
        crop: baseCrop(r.crop), photoInChat: true, unreadable: visual.level === 'unreadable', visual, notSure: !visual.mayName,
        guesses: visual.candidates.map((x) => ({ key: x.key, en: x.en, likelihood: x.prob, source: x.source })),
        ...photoSolution(r.crop, visual, out?.phone ?? null),
      };
      const sureCard = out?.phone?.sure && !out.phone.healthy && out.phone.top ? diseaseCard(r.crop, out.phone.top.id) : null;
      const route = officerRoute(visual, sureCard, { autoConsent: Boolean(c.s.doctorAutoOfficer) });
      if (role !== 'farmer' || !route.send || !(a.state === 'named' || a.state === 'unsure')) return { card, words, found, route, task: null };
      const req = officerRequest({ farmer: c.farmer, crop: r.crop, visual, card: sureCard, route, image: dataUrl, phone: out?.phone ?? null, second: a.second, today: c.today, id: reqId });
      if (note) req.text = { bn: `${req.text.bn} কৃষক লিখেছেন: ${note}`, en: `${req.text.en} The farmer wrote: ${note}` };
      const text = { bn: sanitize(req.text.bn, 400), en: sanitize(req.text.en, 400) };
      return { card, words, found, route, task: { id: req.id, kind: 'photo', risk: 'medium', tags: ['AI'], home, title: both('ফসলের ছবি কর্মকর্তাকে', 'The crop photo to the officer'), body: text, why: route.why, effects: [{ type: 'addRequest', req: { ...req, text, crop: baseCrop(r.crop) } }] } };
    };
    const reqId = `CD-${c.farmer?.id}-${Date.now().toString(36)}`, { card, words, found, route, task } = read(r);
    lastDoctorRef.current = found;
    // an answer below the measured bar goes to the officer: by itself only for a farmer who turned that on, else after a yes
    let more = '';
    if (task) {
      if (route.auto) { if (run(task, 'auto')) more = T('ছবি আর ফলাফল কর্মকর্তার তালিকায় পাঠিয়ে দিয়েছি।', 'I have put the photo and the result on your officer’s list.'); }
      else {
        lastPhotoTask.current = task;
        if (!note && home === threadIdRef.current) { pending.current = { task, home }; more = T('ছবিটা কি কৃষি কর্মকর্তাকে পাঠাব? "হ্যাঁ" বা "না" বলুন।', 'Shall I send the photo to the agriculture officer? Say yes or no.'); }
      }
    }
    const lang = c.s.lang === 'en' ? 'en' : 'bn', id = `photo-${reqId}`;
    const by = (x) => (x.vote && x.out ? T('ফোনের মডেল + অনলাইন এআই', 'Phone model + online AI') : x.vote ? T('অনলাইন এআই', 'Online AI') : T('ফোনের মডেল', 'Phone model'));
    reply([words[lang], more].filter(Boolean).join(' '), { id, home, doctor: { ...card, ask: more || null }, waiting: r.late ? (r.out ? 'online' : 'phone') : null, tags: ['AI', 'RULE'], model: by(r) });
    // the other opinion came later: the same card is put right in place, and a report not sent yet carries the fuller finding
    r.late?.then((full) => {
      const next = full && read(full);
      if (next) {
        if (lastDoctorRef.current === found) lastDoctorRef.current = next.found;
        if (task && lastPhotoTask.current === task) {
          if (next.task) Object.assign(task, next.task);
          else { lastPhotoTask.current = null; if (pending.current?.task === task) { pending.current = null; more = ''; } } // nothing left to send
        }
      }
      const changed = next && (next.card.heading.en !== card.heading.en || next.card.crop.en !== card.crop.en);
      setMessages((m) => m.map((x) => (x.id !== id ? x : !next ? { ...x, waiting: null }
        : { ...x, waiting: null, text: [next.words[lang], more].filter(Boolean).join(' '), doctor: { ...next.card, ask: more || null, updated: changed ? 'changed' : 'same' }, model: by(full) })));
    }).catch((e) => console.warn('photo late', e));
    if (note) sendRef.current(note, false, { doctorContext: lastDoctorRef.current });
  }, [T, reply, role, run]);

  // The crew's three most important points, with a word on the agent when it is on.
  const briefing = useCallback(() => (crew.top.length ? T(`${crew.say.bn}${flags.current.mode === 'agent' && role === 'farmer' ? ' এজেন্ট চালু আছে, জরুরি কিছু হলে আমি নিজেই অফিসে জানাব।' : ''}`,
    `${crew.say.en}${flags.current.mode === 'agent' && role === 'farmer' ? ' The agent is on: I will tell the office myself if something is urgent.' : ''}`) : null), [T, crew, role]);
  // The opening words' voice (the briefing, or the greeting when nothing is waiting) is made while the page sits idle, so Chakra speaks as soon as it is opened. The clip is kept
  // on the device, so each new briefing costs one request, not one per visit.
  const brief = briefing();
  const snapRef = useRef(snap);
  snapRef.current = snap;
  useEffect(() => {
    if (!voiceOn) return undefined;
    warmAudio();
    // a throwaway session: the real greeting, when the panel opens, starts the conversation
    const timer = setTimeout(() => prefetchNatural(brief ?? greeting(snapRef.current(), createSession({ role: brainRole, lang: s.lang })).say, s.lang, 'agent', { fast: true, wholeVoice: true })
      .then((ok) => ok && prefetchNatural(LOOKING[s.lang] ?? LOOKING.bn, s.lang, 'agent', { fast: true, wholeVoice: true })), 2500);
    return () => clearTimeout(timer);
  }, [brief, voiceOn, brainRole, s.lang]);

  // Opening the panel: the greeting, then a short spoken briefing of what is waiting (the tap that opened it lets the
  // browser play sound).
  const start = useCallback(() => {
    hushed.current = false;
    if (role === 'officer') import('./officeSource').then((m) => m.warmOffice(ref.current)).catch(() => {});
    if (messages.length) return;
    if (session.current) session.current.lang = ref.current.s.lang;
    const g = greeting(snap(), session.current);
    const brief = briefing();
    // the last part of the saved conversation first (marked past, so it is not saved twice), then today's greeting
    setMessages([mk('bot', g.say, { chips: g.chips, greeting: true }), ...(brief ? [mk('bot', brief, { greeting: true })] : [])]);
    say(brief ?? g.say);
  }, [briefing, messages.length, say, snap]);
  // Quiet, not cancelled: the voice and the microphone stop, an answer on its way still arrives in the chat.
  const quiet = useCallback(({ leaving = false } = {}) => {
    if (leaving) hushed.current = true;
    stopSpeaking();
    try { audioRecRef.current?.cancel(); } catch { /* idle */ }
    audioRecRef.current = null;
    try { rec.current?.abort(); } catch { /* idle */ }
    setInterim('');
    setPhase((p) => (p === 'thinking' ? p : 'idle'));
  }, []);
  const stopAll = useCallback(() => {
    turn.current++;
    userAbortedRef.current = !!reqAbortRef.current; // only when an answer was on its way
    reqAbortRef.current?.abort();
    reqAbortRef.current = null;
    stopSpeaking();
    try { audioRecRef.current?.cancel(); } catch { /* idle */ }
    audioRecRef.current = null;
    try { rec.current?.abort(); } catch { /* idle */ }
    setInterim('');
    setPhase('idle');
  }, []);
  useEffect(() => () => stopAll(), [stopAll]);

  return {
    role, mode, setMode, tasks, verdicts, crew, caseList, deepOn, setDeepOn, smart, smartPct, setSmart, onDevice, onDevicePct, setOnDevice, geminiMic, setGeminiMic, thinkingDeep, approve, act, reject, dismiss, audit, auditOk: verifyAudit(audit),
    cloud, guestChats, bringGuestChats, messages, phase, interim, voiceOn, setVoiceOn, voiceNote, ai, send, listen, stopListening, speakMessage, stopAll, quiet, start, history, clearHistory,
    threads: threads.threads, threadId, openThread, newChat, deleteThread, renameThread, importHistory, exportFiles, memoryOn, setMemoryOn, sendPhoto,
  };
}
