// Accounts and land applications on this device (the demo), or on the server when it is live (api/land.js).
// Kept apart from src/store.jsx on purpose: this is the only place the land feature keeps state.
//
// Two modes, chosen when the page opens:
// - 'demo': everything lives in this browser's storage. Nothing reaches an office. Sample applications are marked.
// - 'live': GET /api/land?health answers { mode: 'live' } only when the server has a database and verified sign-in
//   (Auth0) configured. Then every read and write goes to the server with the signed-in person's token, and the
//   server repeats every check in engine/landApplication.js (the browser's answer is never trusted).
import { useSyncExternalStore } from 'react';
import { STORAGE_PREFIX } from '../config/brand.js';
import registry from '../data/fields/parcels.json';
import shapes from '../data/fields/sample_shapes.json';
import { applicationId, buildApplication, applyAction, validateApplication } from '../engine/landApplication.js';

const KEY = `${STORAGE_PREFIX}.land.v1`;
const storage = () => { try { return window.localStorage; } catch { return null; } };

// Sample applications: real field edges from the photo (sample_shapes.json, labelled sample outlines), sample people
// and claims. Statuses are spread so the office queue shows every state.
const SAMPLE_FLOW = [[], ['start_review'], ['start_review', 'request_info'], ['schedule_inspection'], ['start_review', 'confirm'], ['refer']];
function samples() {
  const out = [];
  registry.parcels.forEach((p, i) => {
    const sh = shapes.fields[p.id];
    if (!sh?.ok) return;
    const at = new Date(Date.UTC(2026, 10, 3 + (i % 25), 9 + (i % 7))).toISOString();
    const v = validateApplication({
      upazila: p.upazila, union: p.union, mouza: p.village, jl: String(40 + i), dag: String(1000 + i * 37), khatian: String(200 + i * 11),
      survey: ['RS', 'BRS', 'SA'][i % 3], declaredDec: p.area_dec, crop: p.last_crop, boundary: sh.geometry, boundarySource: 'drawn', consent: true,
    }).value;
    let app = buildApplication({ id: p.owner, name: null, role: 'farmer' }, v, { id: applicationId(2026, 900 + i), at });
    const officer = { id: `UAO-${p.upazila}`, role: 'officer', upazila: p.upazila };
    for (const action of SAMPLE_FLOW[i % SAMPLE_FLOW.length]) {
      const r = applyAction(app, { action, actor: officer, reason: action === 'request_info' ? 'খতিয়ানের ছবি দিন / Please add a photo of the khatian' : action === 'schedule_inspection' ? 'মাঠে গিয়ে সীমানা দেখা হবে / Will check the boundary on site' : action === 'refer' ? 'মালিকানার প্রশ্ন, এসি ল্যান্ড অফিসে পাঠানো হলো / Ownership question, sent to AC Land' : '', at });
      if (r.ok) app = r.app;
    }
    out.push({ ...app, sample: true });
  });
  return out;
}

const empty = () => ({ accounts: [], currentId: null, apps: samples(), seq: 1 });
function load() {
  try { const j = JSON.parse(storage()?.getItem(KEY) ?? 'null'); if (j?.apps) return j; } catch { /* fall through */ }
  return empty();
}

let state = typeof window === 'undefined' ? empty() : load();
let mode = 'demo';
const subs = new Set();
const emit = () => { storage()?.setItem(KEY, JSON.stringify(state)); subs.forEach((f) => f()); };
const set = (patch) => { state = { ...state, ...patch }; emit(); };
const subscribe = (f) => { subs.add(f); return () => subs.delete(f); };

// Ask the server once whether the live service is on. Any failure keeps the demo.
let probed = false;
function probe() {
  if (probed || typeof fetch === 'undefined') return;
  probed = true;
  fetch('/api/land?health=1').then((r) => (r.ok ? r.json() : null)).then((j) => { if (j?.mode === 'live') { mode = 'live'; subs.forEach((f) => f()); } }).catch(() => {});
}

export const landMode = () => mode;

// Live mode: the signed-in person's Auth0 access token goes with every call (set by the page from useAuth()).
let tokenGetter = async () => null;
export const setLandToken = (fn) => { tokenGetter = fn ?? (async () => null); };
async function api(body) {
  const token = await tokenGetter();
  if (!token) return { ok: false, error: { bn: 'আগে সাইন ইন করুন।', en: 'Sign in first.' } };
  const r = await fetch('/api/land', { method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  return r.ok ? { ok: true, ...j } : { ok: false, error: j.error ?? { bn: 'সার্ভারে সমস্যা।', en: 'Server problem.' } };
}
let remote = { me: null, apps: [] };
export async function refreshLive() {
  if (mode !== 'live') return;
  const r = await api();
  if (r.ok) { remote = { me: r.me ?? null, apps: r.apps ?? [] }; subs.forEach((f) => f()); }
}

const demoActions = {
  /** Creates a demo account on this device and signs it in. `value` comes from validateAccount. */
  createAccount(value) {
    const existing = state.accounts.find((a) => a.email === value.email);
    if (existing) { set({ currentId: existing.id }); return existing; }
    const acc = { ...value, id: `acc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, createdAt: new Date().toISOString(), demo: true };
    set({ accounts: [...state.accounts, acc], currentId: acc.id });
    return acc;
  },
  signIn(id) { set({ currentId: id }); },
  signOut() { set({ currentId: null }); },
  /** Submits a checked application; returns the new application. */
  submit(account, value) {
    const id = applicationId(new Date().getFullYear(), state.seq);
    const app = buildApplication(account, value, { id, at: new Date().toISOString() });
    set({ apps: [app, ...state.apps], seq: state.seq + 1 });
    return app;
  },
  /** Applies an officer's or farmer's action; returns { ok, app | error }. */
  act(id, action, actor, reason) {
    const app = state.apps.find((a) => a.id === id);
    if (!app) return { ok: false, error: { bn: 'আবেদন পাওয়া যায়নি।', en: 'Application not found.' } };
    const r = applyAction(app, { action, actor, reason, at: new Date().toISOString() });
    if (r.ok) set({ apps: state.apps.map((a) => (a.id === id ? { ...r.app, sample: a.sample } : a)) });
    return r;
  },
  resetDemo() { state = empty(); emit(); },
};

// Every action is async, so pages work the same in both modes.
const liveActions = {
  async createAccount(value) { const r = await api({ op: 'account', account: value }); if (r.ok) await refreshLive(); return r.ok ? r.me : null; },
  async submit(_account, value) { const r = await api({ op: 'submit', form: value }); if (r.ok) await refreshLive(); return r.ok ? r.app : null; },
  async act(id, action, _actor, reason) { const r = await api({ op: 'act', id, action, reason }); if (r.ok) await refreshLive(); return r; },
};
export const landActions = {
  createAccount: async (v) => (mode === 'live' ? liveActions.createAccount(v) : demoActions.createAccount(v)),
  submit: async (a, v) => (mode === 'live' ? liveActions.submit(a, v) : demoActions.submit(a, v)),
  act: async (id, action, actor, reason) => (mode === 'live' ? liveActions.act(id, action, actor, reason) : demoActions.act(id, action, actor, reason)),
  signIn: demoActions.signIn, signOut: demoActions.signOut, resetDemo: demoActions.resetDemo,
};

export function useLand() {
  probe();
  const snap = useSyncExternalStore(subscribe, () => (mode === 'live' ? remote : state), () => state);
  if (mode === 'live') return { accounts: [], apps: snap.apps, current: snap.me, mode, live: true, ...landActions };
  const current = snap.accounts.find((a) => a.id === snap.currentId) ?? null;
  return { ...snap, current, mode, live: false, ...landActions };
}
