// Accounts and land applications on this device (the demo), or on the server when it is live (api/land.js).
// Kept apart from src/store.jsx on purpose: this is the only place the land feature keeps state.
//
// Two modes, chosen when the page opens:
// - 'demo': everything lives in this browser's storage. Nothing reaches an office. Sample applications are marked.
// - 'live': the server answers { mode: 'live' } and a farmer or officer is signed in (an Agros account, or Auth0). Then
//   every read and write goes to the server as that person, and the server repeats every check in
//   engine/landApplication.js (the browser's answer is never trusted). Nobody signed in: the samples, on this device.
import { useSyncExternalStore } from 'react';
import { STORAGE_PREFIX } from '../config/brand.js';
import registry from '../data/fields/parcels.json';
import shapes from '../data/fields/sample_shapes.json';
import { measure, UNIT_M2 } from '../engine/landgeom.js';
import { withAgentCheck } from '../engine/landCase.js';
import { landCtx } from './landCtx.js';
import { applicationId, buildApplication, applyAction, validateApplication, addWitness, fieldSides } from '../engine/landApplication.js';

const KEY = `${STORAGE_PREFIX}.land.v1`;
const storage = () => { try { return window.localStorage; } catch { return null; } };

// Sample applications: real field edges from the photo (sample_shapes.json, labelled sample outlines) with SAMPLE people
// and claims (invented names, never real records). Each upazila's queue gets different applicants and the situations an
// office really meets: a clean claim with neighbours who agreed, a declared size that does not match the drawing, a
// neighbour who disputes a bund, a finished one, and a second person claiming the same dag. All outlines stay "drawn on
// the photo": none is called walked or measured.
const SAMPLE_VER = 4;
const P = (en, bn) => ({ en, bn });
const PEOPLE = {
  dhamrai: [P('Abdul Mannan', 'আব্দুল মান্নান'), P('Shefali Akter', 'শেফালী আক্তার'), P('Nurul Islam', 'নুরুল ইসলাম'), P('Jahanara Begum', 'জাহানারা বেগম'), P('Abul Kashem', 'আবুল কাশেম')],
  godagari: [P('Mozammel Haque', 'মোজাম্মেল হক'), P('Rokeya Khatun', 'রোকেয়া খাতুন'), P('Tofazzal Hossain', 'তোফাজ্জল হোসেন'), P('Anwara Bibi', 'আনোয়ারা বিবি'), P('Golam Mostafa', 'গোলাম মোস্তফা')],
  sitakunda: [P('Nurul Alam', 'নুরুল আলম'), P('Hasina Akter', 'হাসিনা আক্তার'), P('Jamal Uddin', 'জামাল উদ্দিন')],
  dacope: [P('Haridas Mondal', 'হরিদাস মণ্ডল'), P('Shibani Sarkar', 'শিবানী সরকার'), P('Gopal Roy', 'গোপাল রায়')],
  bakerganj: [P('Abdul Khaleque', 'আব্দুল খালেক'), P('Fatema Begum', 'ফাতেমা বেগম'), P('Shahjahan Hawlader', 'শাহজাহান হাওলাদার'), P('Monir Hossain', 'মনির হোসেন')],
  gangachara: [P('Azizar Rahman', 'আজিজার রহমান'), P('Moriom Begum', 'মরিয়ম বেগম'), P('Lutfar Rahman', 'লুৎফর রহমান')],
  gowainghat: [P('Abdul Hannan', 'আব্দুল হান্নান'), P('Rina Begum', 'রিনা বেগম'), P('Kamal Ahmed', 'কামাল আহমেদ')],
};
const NEIGHBOURS = ['Karim Sheikh', 'Selina Begum', 'Motaleb Mia', 'Rashida Khatun', 'Habib Ullah', 'Parvin Akter', 'Sukumar Das', 'Delwar Hossain'];
// situation per position in an upazila's queue: declared-size factor, statuses, days since filing, neighbour answers
const CASES = [
  { f: 1.0, flow: ['start_review'], days: 4, sides: [['north', 'neighbour', 'agree'], ['east', 'road'], ['south', 'neighbour', 'agree'], ['west', 'canal']] },
  { f: 1.38, flow: ['start_review', 'request_info'], days: 11, sides: [['north', 'neighbour'], ['south', 'neighbour', 'agree'], ['west', 'road']] },
  { f: 1.2, flow: [], days: 2, sides: [['north', 'neighbour', 'agree'], ['east', 'neighbour', 'disagree'], ['south', 'canal']] },
  { f: 1.04, flow: ['start_review', 'confirm'], days: 23, sides: [['east', 'neighbour', 'agree'], ['west', 'neighbour', 'agree'], ['north', 'homestead']] },
];
const reason = { request_info: 'খতিয়ানের ছবি দিন; লেখা জমি আঁকার চেয়ে অনেক বেশি / Please add the khatian photo; the declared size is much larger than the drawing' };
function samples() {
  const NOW = Date.now(), out = []; // filed a few days before this device first opened them
  const byUpazila = {};
  for (const p of registry.parcels) if (shapes.fields[p.id]?.ok) (byUpazila[p.upazila] ??= []).push(p);
  let n = 0;
  for (const [upz, parcels] of Object.entries(byUpazila)) {
    const people = PEOPLE[upz] ?? [];
    const officer = { id: `UAO-${upz}`, role: 'officer', upazila: upz };
    const make = (p, i, person, c, extra = {}) => {
      const at = new Date(NOW - c.days * 864e5 - (i * 37 % 300) * 6e4).toISOString();
      const v = validateApplication({
        upazila: p.upazila, union: p.union, mouza: p.village, jl: String(40 + i * 3), dag: String(1000 + n * 37), khatian: String(200 + n * 11),
        survey: ['RS', 'BRS', 'SA'][n % 3], declaredDec: String(Math.max(1, Math.round((measure(shapes.fields[p.id].geometry).areaM2 / UNIT_M2.decimal) * c.f))), crop: p.last_crop, boundary: shapes.fields[p.id].geometry, boundarySource: 'drawn', consent: true,
        chauhaddi: fieldSides(shapes.fields[p.id].geometry).length ? c.sides.map(([side, kind], k) => ({ side, kind, name: kind === 'neighbour' ? NEIGHBOURS[(n + k * 3) % NEIGHBOURS.length] : '' })) : [],
        ...extra.form,
      }).value;
      let app = buildApplication({ id: `sample-${upz}-${i}`, name: person.en, role: 'farmer' }, v, { id: applicationId(2026, 900 + n), at });
      app.applicantNameBn = person.bn;
      app.chauhaddi = app.chauhaddi.map((s) => ({ ...s, lengthM: fieldSides(app.boundary).find((x) => x.side === s.side)?.lengthM ?? null }));
      c.sides.forEach(([side, kind, says], k) => {
        if (kind !== 'neighbour' || !says) return;
        const name = NEIGHBOURS[(n + k * 3) % NEIGHBOURS.length];
        const r = addWitness(app, says === 'agree'
          ? { side, says, via: k % 2 ? 'officer_call' : 'account', name, actor: k % 2 ? officer : { id: `sample-nb-${n}-${k}`, role: 'farmer' }, at }
          : { side, says, via: 'officer_call', name, note: 'আইল গত বোরোতে আমার জমির দিকে ২ হাত সরানো হয়েছে / The bund was moved about 1 m into my field last Boro', actor: officer, at });
        if (r.ok) app = r.app;
      });
      for (const action of extra.flow ?? c.flow) {
        const r = applyAction(app, { action, actor: officer, reason: reason[action] ?? (action === 'refer' ? 'একই দাগে আরেকজনের দাবি; মালিকানার প্রশ্ন, এসি ল্যান্ড অফিসে / Another claim on the same dag; ownership question for AC Land' : ''), at });
        if (r.ok) app = r.app;
      }
      n += 1;
      return { ...app, sample: true };
    };
    const made = parcels.map((p, i) => make(p, i, people[i % people.length] ?? P('Sample farmer', 'নমুনা কৃষক'), CASES[i % CASES.length]));
    out.push(...made);
    // a second person claims the first field and its dag (a family share or a sale on paper): the office should refer it
    if (parcels.length >= 3 && people[parcels.length]) {
      const first = made[0];
      const dup = make(parcels[0], parcels.length, people[parcels.length], { f: 0.5, flow: [], days: 1, sides: [] },
        { form: { mouza: first.claim.mouza, jl: first.claim.jl, dag: first.claim.dag, khatian: String(Number(first.claim.khatian) + 7) } });
      out.push(dup);
    }
  }
  return out.map((a) => withAgentCheck(a, landCtx(a, out), a.updatedAt));
}

const empty = () => ({ accounts: [], currentId: null, apps: samples(), seq: 1, sampleVer: SAMPLE_VER });
function load() {
  try {
    const j = JSON.parse(storage()?.getItem(KEY) ?? 'null');
    // newer samples replace older ones; the person's own accounts and applications are kept
    if (j?.apps) return j.sampleVer === SAMPLE_VER ? j : { ...j, apps: [...j.apps.filter((a) => !a.sample), ...samples()], sampleVer: SAMPLE_VER };
  } catch { /* fall through */ }
  return empty();
}

const checked = (app, apps) => withAgentCheck(app, landCtx(app, apps), app.updatedAt);

let state = typeof window === 'undefined' ? empty() : load();
let mode = 'demo', serverLive = false, who = null; // who: the signed-in person's id, or null
const subs = new Set();
const emit = () => { storage()?.setItem(KEY, JSON.stringify(state)); subs.forEach((f) => f()); };
const set = (patch) => { state = { ...state, ...patch }; emit(); };
const subscribe = (f) => { subs.add(f); return () => subs.delete(f); };

// Ask the server once whether the live service is on. Any failure keeps the demo.
let probed = false;
function probe() {
  if (probed || typeof fetch === 'undefined') return;
  probed = true;
  fetch('/api/land?health=1').then((r) => (r.ok ? r.json() : null)).then((j) => { if (j?.mode === 'live') { serverLive = true; choose(); } }).catch(() => {});
}

export const landMode = () => mode;
function choose() {
  const next = serverLive && who ? 'live' : 'demo';
  if (next === mode && next === 'demo') return;
  mode = next; remote = { me: null, apps: [], loaded: false }; subs.forEach((f) => f());
  if (next === 'live') refreshLive();
}
/** The page says who is signed in (accounts or Auth0); a change of person drops what the last one saw. */
export function setLandPerson(id) { if (id !== who) { who = id; choose(); } }

// Live mode: the account's cookie goes with every call, and an Auth0 access token when there is one.
let tokenGetter = async () => null;
export const setLandToken = (fn) => { tokenGetter = fn ?? (async () => null); };
async function api(body) {
  const token = await Promise.resolve(tokenGetter()).catch(() => null);
  const r = await fetch('/api/land', { method: body ? 'POST' : 'GET', credentials: 'same-origin', cache: 'no-store', headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined }).catch(() => null);
  if (!r) return { ok: false, error: { bn: 'সার্ভার সাড়া দেয়নি। আবার চেষ্টা করুন।', en: 'The server did not answer. Try again.' } };
  const j = await r.json().catch(() => ({}));
  return r.ok ? { ok: true, ...j } : { ok: false, error: j.error ?? { bn: 'সার্ভারে সমস্যা।', en: 'Server problem.' } };
}
let remote = { me: null, apps: [], loaded: false };
export async function refreshLive() {
  if (mode !== 'live') return;
  const asked = who, r = await api();
  if (asked !== who) return;
  remote = r.ok ? { me: r.me ?? null, apps: r.apps ?? [], loaded: true } : { ...remote, loaded: true, error: r.error };
  subs.forEach((f) => f());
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
  /**
   * The farmer already signed in to the app (store.jsx `farmer`) gets a land account of their own on this device, once,
   * so the land page never asks them to create one. Found again by `farmerId` on later visits; name and place follow the
   * farmer's profile. Consent to share field details is still asked on every application (its own checkbox).
   */
  linkFarmer({ farmerId, name, nameBn = null, phone = null, upazila, union }) {
    if (!farmerId) return null;
    const found = state.accounts.find((a) => a.farmerId === farmerId);
    if (found) {
      const acc = { ...found, name: name || found.name, nameBn: nameBn ?? found.nameBn ?? null, phone: phone ?? found.phone, upazila: upazila || found.upazila, union: union || found.union };
      set({ accounts: state.accounts.map((a) => (a.id === found.id ? acc : a)), currentId: acc.id });
      return acc;
    }
    const acc = { id: `acc-f-${farmerId}`, farmerId, name, nameBn, email: null, phone, role: 'farmer', upazila, union, createdAt: new Date().toISOString(), demo: true, linked: true };
    set({ accounts: [...state.accounts, acc], currentId: acc.id });
    return acc;
  },
  signOut() { set({ currentId: null }); },
  /** Submits a checked application; returns the new application. */
  submit(account, value) {
    const id = applicationId(new Date().getFullYear(), state.seq);
    const app = checked(buildApplication(account, value, { id, at: new Date().toISOString() }), state.apps);
    if (account.nameBn) app.applicantNameBn = account.nameBn;
    set({ apps: [app, ...state.apps], seq: state.seq + 1 });
    return app;
  },
  /** Applies an officer's or farmer's action; returns { ok, app | error }. */
  act(id, action, actor, reason) {
    const app = state.apps.find((a) => a.id === id);
    if (!app) return { ok: false, error: { bn: 'আবেদন পাওয়া যায়নি।', en: 'Application not found.' } };
    const r = applyAction(app, { action, actor, reason, at: new Date().toISOString() });
    if (r.ok && action === 'reply') r.app = checked(r.app, state.apps);
    if (r.ok) set({ apps: state.apps.map((a) => (a.id === id ? { ...r.app, sample: a.sample } : a)) });
    return r;
  },
  /** Records a neighbour's answer on one side of the four boundaries; returns { ok, app | error }. */
  witness(id, w, actor) {
    const app = state.apps.find((a) => a.id === id);
    if (!app) return { ok: false, error: { bn: 'আবেদন পাওয়া যায়নি।', en: 'Application not found.' } };
    const r = addWitness(app, { ...w, actor, at: new Date().toISOString() });
    if (r.ok) r.app = checked(r.app, state.apps);
    if (r.ok) set({ apps: state.apps.map((a) => (a.id === id ? { ...r.app, sample: a.sample } : a)) });
    return r;
  },
  resetDemo() { state = empty(); emit(); },
};

// Every action is async, so pages work the same in both modes.
const liveActions = {
  async createAccount(value) { const r = await api({ op: 'account', account: value }); if (r.ok) await refreshLive(); return r.ok ? r.me : null; },
  async submit(_account, value) { const r = await api({ op: 'submit', form: value }); if (r.ok) await refreshLive(); return r.ok ? r.app : { error: r.error }; },
  async act(id, action, _actor, reason) { const r = await api({ op: 'act', id, action, reason }); if (r.ok) await refreshLive(); return r; },
  async witness(id, w) { const r = await api({ op: 'witness', id, witness: w }); if (r.ok) await refreshLive(); return r; },
};
export const landActions = {
  createAccount: async (v) => (mode === 'live' ? liveActions.createAccount(v) : demoActions.createAccount(v)),
  submit: async (a, v) => (mode === 'live' ? liveActions.submit(a, v) : demoActions.submit(a, v)),
  act: async (id, action, actor, reason) => (mode === 'live' ? liveActions.act(id, action, actor, reason) : demoActions.act(id, action, actor, reason)),
  witness: async (id, w, actor) => (mode === 'live' ? liveActions.witness(id, w) : demoActions.witness(id, w, actor)),
  signIn: demoActions.signIn, signOut: demoActions.signOut, resetDemo: demoActions.resetDemo, linkFarmer: demoActions.linkFarmer,
};

export function useLand() {
  probe();
  const snap = useSyncExternalStore(subscribe, () => (mode === 'live' ? remote : state), () => state);
  if (mode === 'live') return { accounts: [], apps: snap.apps, current: snap.me, loaded: snap.loaded, error: snap.error ?? null, mode, live: true, ...landActions };
  const current = snap.accounts.find((a) => a.id === snap.currentId) ?? null;
  return { ...snap, current, mode, live: false, ...landActions };
}
