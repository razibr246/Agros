// Accounts in the browser. Two modes, decided once on load:
// - live: the server says /api/accounts is live (a database and a session secret are set). Sign-up, sign-in and the
//   office's queue all go to the server; the session is an HttpOnly cookie this code never sees.
// - demo: anywhere else (a static host, or a dev server without a database). The same rules (engine/accounts.js) run
//   here and the accounts stay in this browser's storage. Passwords are still never kept: only a PBKDF2-SHA-256 hash
//   (310,000 rounds, a random salt per account). Every screen in demo mode says so.
// No invented people: an office's queue holds only the accounts real people made.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { tellOffice } from '../engine/n8nBridge';
import { accountsReduce, validateSignup, reviewAccount, emptyAccounts, reviewQueue, accountsIntact, publicAccount, accountId, ROLES, otpCheck, OTP_TTL_MS } from '../engine/accounts';
import { canonicalUpazila, knownUpazila } from '../engine/upazilaIds';
import { STORAGE_PREFIX } from '../config/brand';

const KEY = `${STORAGE_PREFIX}:accounts:v1`;
const ME_KEY = `${STORAGE_PREFIX}:accounts:me`;
export const deskKey = (id) => `${STORAGE_PREFIX}:desk:${id}`;
const ROUNDS = 310000;
const opts = { knownUpazila, canonical: canonicalUpazila };

const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function pbkdf2(pw, salt, rounds = ROUNDS) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(String(pw).normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, key, 256);
}
async function hashPw(pw) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${ROUNDS}$${b64(salt)}$${b64(await pbkdf2(pw, salt))}`;
}
async function checkPw(pw, stored) {
  const [kind, rounds, salt, want] = String(stored ?? '').split('$');
  if (kind !== 'pbkdf2') return false;
  const got = new Uint8Array(await pbkdf2(pw, unb64(salt), Number(rounds)));
  const w = unb64(want);
  let diff = got.length ^ w.length;
  for (let i = 0; i < Math.min(got.length, w.length); i++) diff |= got[i] ^ w[i];
  return diff === 0;
}

function load() {
  try {
    const j = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    // Earlier builds put invented applicants (sample: true) in this browser; they are dropped, never shown.
    if (j?.accounts && Array.isArray(j.log)) return { ...j, accounts: Object.fromEntries(Object.entries(j.accounts).filter(([, a]) => !a.sample)) };
  } catch { /* fresh */ }
  return emptyAccounts();
}

const NO_SERVER = { en: 'The server did not answer. Check your connection and try again.', bn: 'সার্ভার সাড়া দেয়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।' };
// Every call to the server: { ok, status, ...answer }, and a plain message instead of an exception when it is out of reach.
async function call(body) {
  try {
    const r = await fetch('/api/accounts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    return { ...j, ok: r.ok, status: r.status, message: r.ok ? undefined : j.error ?? NO_SERVER, errors: j.fields ?? {} };
  } catch { return { ok: false, status: 0, message: NO_SERVER, errors: {} }; }
}
const DEMO_CHANNELS = { sms: false, telegram: false, email: false, screen: true, required: false };

const Ctx = createContext(null);

export function AccountsProvider({ children }) {
  const [mode, setMode] = useState('checking');
  const [ready, setReady] = useState(false); // whether we know who is signed in (false when the server could not say)
  const [state, setState] = useState(load);
  const [me, setMe] = useState(null);
  const [channels, setChannels] = useState(DEMO_CHANNELS);
  const [localServer, setLocalServer] = useState(false);
  const demoCodes = useRef({});

  useEffect(() => {
    let off = false;
    (async () => {
      try {
        const r = await fetch('/api/accounts?health=1', { cache: 'no-store' });
        const j = r.ok ? await r.json() : null;
        if (off) return;
        if (j?.mode === 'live' || j?.mode === 'dev-memory') { // dev-memory: the dev server's own store, for local testing
          setMode('live');
          setLocalServer(Boolean(j.local));
          fetch('/api/accounts?channels=1', { cache: 'no-store' }).then((c) => (c.ok ? c.json() : null)).then((c) => { if (c && !off) setChannels(c); }).catch(() => {});
          const m = await fetch('/api/accounts?session=1', { credentials: 'same-origin', cache: 'no-store' });
          const real = !off && m.ok ? (await m.json()).account : null;
          if (!off) { setMe((cur) => cur ?? real); setReady(m.ok); }
          return;
        }
      } catch { /* no server: demo */ }
      if (off) return;
      setMode('demo');
      const id = localStorage.getItem(ME_KEY);
      setMe((cur) => cur ?? (id ? publicAccount(load().accounts[id]) : null));
      setReady(true);
    })();
    return () => { off = true; };
  }, []);

  const save = (next) => { setState(next); try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage full: keep in memory */ } };

  const signup = useCallback(async (input) => {
    if (mode === 'live') {
      const r = await call({ op: 'signup', ...input });
      if (!r.ok) return r;
      if (r.next !== 'signin') tellOffice('account', { role: input.role, upazila: input.upazila });
      setMe(r.account);
      return r;
    }
    const at = new Date().toISOString();
    // In this browser the sign-up page ran the one-time codes itself, so its phone/email "verified" flags are kept.
    const o = { ...opts, trustVerified: true };
    const v = validateSignup(input, o);
    if (!v.ok) return { ok: false, errors: v.errors };
    const old = state.accounts[accountId(v.value.phone, v.value.role)];
    const again = Boolean(input.resubmit && old?.status === 'rejected');
    if (again && !(await checkPw(input.password, old.passwordHash))) return { ok: false, errors: { password: 'same' } };
    const next = accountsReduce(state, { type: 'signup', input, at, resubmit: again, passwordHash: again ? old.passwordHash : await hashPw(input.password) }, o);
    if (next.error) {
      if (next.error.code === 'E_EXISTS') return { ok: false, errors: { phone: 'exists' } };
      return { ok: false, errors: Object.fromEntries(next.error.en.split(',').map((k) => [k, k])) };
    }
    save({ accounts: next.accounts, log: next.log });
    const acc = next.accounts[accountId(v.value.phone, v.value.role)];
    if (acc.status !== 'active') tellOffice('account', acc);
    localStorage.setItem(ME_KEY, acc.id);
    setMe(publicAccount(acc));
    return { ok: true, account: publicAccount(acc), next: acc.status === 'active' ? 'signin' : 'wait_for_office' };
  }, [mode, state]);

  const login = useCallback(async ({ phone, role, password }) => {
    if (mode === 'live') {
      const r = await call({ op: 'login', phone, role, password });
      if (r.ok) setMe(r.account);
      return r;
    }
    const { normalisePhone } = await import('../engine/officerRegistry');
    const p = normalisePhone(phone);
    const acc = p && ROLES[role] ? state.accounts[accountId(p, role)] : null;
    const good = acc ? await checkPw(password, acc.passwordHash) : (await checkPw(password, `pbkdf2$${ROUNDS}$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=`), false);
    if (!good) return { ok: false, status: 401, message: { en: 'The mobile number, role or password is not right.', bn: 'মোবাইল নম্বর, ধরন বা পাসওয়ার্ড ঠিক নয়।' } };
    if (acc.status === 'rejected' || acc.status === 'suspended') return { ok: false, status: 403, message: { en: 'This account is not active. The upazila office’s note says why.', bn: 'অ্যাকাউন্টটি চালু নেই। কারণ উপজেলা অফিসের নোটে আছে।' }, note: acc.reviewNote };
    localStorage.setItem(ME_KEY, acc.id);
    const pub = publicAccount(acc);
    setMe(pub);
    return { ok: true, account: pub };
  }, [mode, state]);

  const logout = useCallback(async () => {
    if (mode === 'live') { await call({ op: 'logout' }); setReady(true); }
    localStorage.removeItem(ME_KEY);
    setMe(null);
  }, [mode, me]);

  // The office's side. In demo the reviewer is the sample officer the app is signed in as (store officerUpazila).
  const queueFor = useCallback(async (reviewer) => {
    if (mode === 'live') {
      const r = await fetch('/api/accounts?op=queue', { credentials: 'same-origin', cache: 'no-store' });
      return r.ok ? (await r.json()).queue : [];
    }
    return reviewQueue(state, reviewer).map((a) => reviewAccount(a));
  }, [mode, state]);

  const review = useCallback(async (id, decision, note, reviewer, landAt) => {
    if (mode === 'live') {
      const r = await call({ op: 'review', id, decision, note, landAt });
      if (r.ok) tellOffice('account', { decision });
      return r;
    }
    const next = accountsReduce(state, { type: 'review', id, decision, note, landAt, by: reviewer, at: new Date().toISOString() }, opts);
    if (next.error) return { ok: false, message: { en: next.error.en, bn: next.error.en } };
    save({ accounts: next.accounts, log: next.log });
    if (me?.id === id) setMe(publicAccount(next.accounts[id]));
    tellOffice('account', { decision, upazila: next.accounts[id].upazila });
    return { ok: true };
  }, [mode, state, me]);

  // A farmer's land details, sent after sign-up or corrected after the office sent them back.
  const sendLand = useCallback(async (land) => {
    if (mode === 'live') {
      const r = await call({ op: 'land', land });
      if (r.ok) setMe(r.account);
      return r;
    }
    const next = accountsReduce(state, { type: 'land', id: me?.id, land, at: new Date().toISOString() }, opts);
    if (next.error) return { ok: false, errors: Object.fromEntries(next.error.code === 'E_INVALID' ? next.error.en.split(',').map((k) => [k.replace('land_', ''), k]) : []) };
    save({ accounts: next.accounts, log: next.log });
    setMe(publicAccount(next.accounts[me.id]));
    return { ok: true };
  }, [mode, state, me]);

  // One change to the farmer's own fields (engine/ownField.js changeOwnField says what a change looks like).
  const sendField = useCallback(async (change) => {
    if (mode === 'live') {
      const r = await call({ ...change, op: 'field' });
      if (r.ok) setMe(r.account);
      return r;
    }
    const { changeOwnField } = await import('../engine/ownField');
    const at = new Date().toISOString();
    const f = changeOwnField(me?.field ?? null, change, me?.upazila, { newId: `OWN-${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`, at });
    if (!f.ok) return { ok: false, errors: f.errors };
    const next = accountsReduce(state, { type: 'field', id: me?.id, field: f.field, at }, opts);
    if (next.error) return { ok: false, errors: {} };
    save({ accounts: next.accounts, log: next.log });
    setMe(publicAccount(next.accounts[me.id]));
    return { ok: true };
  }, [mode, state, me]);

  // One-time codes. On a server the code goes by SMS, Telegram or email (api/_otp.js); in this browser alone there is
  // nothing to send with, so the code is shown on the page and proves nothing.
  const otpStart = useCallback(async ({ kind = 'phone', value, channel, purpose = 'signup' }) => {
    if (mode === 'live') return call({ op: 'otp_start', kind, value, channel, purpose });
    if (purpose === 'reset') return { ok: false, message: { en: 'No code can be sent from here, so a password cannot be changed. Ask the upazila office.', bn: 'এখান থেকে কোড পাঠানো যায় না, তাই পাসওয়ার্ড বদলানো যাবে না। উপজেলা অফিসে বলুন।' } };
    const id = crypto.randomUUID(), code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1e6).padStart(6, '0');
    demoCodes.current[id] = { code, at: Date.now(), tries: 0, for: value, ok: false };
    return { ok: true, id, channel: 'screen', demoCode: code, expiresIn: OTP_TTL_MS / 1000 };
  }, [mode]);
  const otpVerify = useCallback(async ({ id, code, kind = 'phone', value }) => {
    if (mode === 'live') return call({ op: 'otp_check', id, code, kind, value });
    const r = otpCheck(demoCodes.current[id], code);
    demoCodes.current[id] = r.sent;
    return r.ok ? { ok: true, proof: id, confirmed: false } : { ok: false, message: { en: 'That code is not right, or its time is over.', bn: 'কোড মেলেনি, বা সময় শেষ।' } };
  }, [mode]);
  const verifyPhone = useCallback(async (phoneProof) => { const r = await call({ op: 'verify_phone', phoneProof }); if (r.ok) setMe(r.account); return r; }, []);
  const resetPassword = useCallback((input) => call({ op: 'reset', ...input }), []);
  // The person's own row read again: the office may have decided since.
  const refresh = useCallback(async () => {
    if (mode !== 'live') return;
    try { const r = await fetch('/api/accounts?session=1', { credentials: 'same-origin', cache: 'no-store' }); if (r.ok) setMe((await r.json()).account); } catch { /* offline: keep what we have */ }
  }, [mode]);
  // Only on a developer's own computer: opens a sample officer so the office's side can be tried.
  const national = useCallback(async () => { const r = await fetch('/api/accounts?op=national', { credentials: 'same-origin', cache: 'no-store' }).then((x) => (x.ok ? x.json() : null)).catch(() => null); return r?.upazilas ?? null; }, []);
  const appoint = useCallback((v) => call({ ...v, op: 'appoint' }), []);
  const openSampleOfficer = useCallback(async (upazila, role) => { const r = await call({ op: 'dev_officer', upazila, role }); if (r.ok) setMe(r.account); return r; }, []);

  const clearThisBrowser = useCallback(() => { save(emptyAccounts()); localStorage.removeItem(ME_KEY); setMe(null); }, []);

  const value = useMemo(() => ({
    mode, ready, me, channels, localServer, signup, login, logout, queueFor, review, sendLand, sendField, otpStart, otpVerify, verifyPhone, resetPassword, refresh, openSampleOfficer, national, appoint, clearThisBrowser,
    all: mode === 'demo' ? Object.values(state.accounts).map(publicAccount) : [],
    log: mode === 'demo' ? state.log : [],
    intact: mode === 'demo' ? accountsIntact(state.log) : null,
  }), [mode, ready, me, channels, localServer, signup, login, logout, queueFor, review, sendLand, sendField, otpStart, otpVerify, verifyPhone, resetPassword, refresh, openSampleOfficer, national, appoint, clearThisBrowser, state]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAccounts() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAccounts needs <AccountsProvider>');
  return v;
}
