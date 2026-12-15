// Accounts in the browser. Two modes, decided once on load:
// - live: the server says /api/accounts is live (a database and a session secret are set). Sign-up, sign-in and the
//   office's queue all go to the server; the session is an HttpOnly cookie this code never sees.
// - demo: anywhere else (a static host, or a dev server without a database). The same rules (engine/accounts.js) run
//   here and the accounts stay in this browser's storage. Passwords are still never kept: only a PBKDF2-SHA-256 hash
//   (310,000 rounds, a random salt per account). Every screen in demo mode says so.
// No invented people: an office's queue holds only the accounts real people made.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { accountsReduce, validateSignup, reviewAccount, emptyAccounts, reviewQueue, accountsIntact, publicAccount, accountId, ROLES } from '../engine/accounts';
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

const Ctx = createContext(null);

export function AccountsProvider({ children }) {
  const [mode, setMode] = useState('checking');
  const [state, setState] = useState(load);
  const [me, setMe] = useState(null);

  useEffect(() => {
    let off = false;
    (async () => {
      try {
        const r = await fetch('/api/accounts?health=1', { cache: 'no-store' });
        const j = r.ok ? await r.json() : null;
        if (off) return;
        if (j?.mode === 'live' || j?.mode === 'dev-memory') { // dev-memory: the dev server's own store, for local testing
          setMode('live');
          const m = await fetch('/api/accounts', { credentials: 'same-origin', cache: 'no-store' });
          const real = !off && m.ok ? (await m.json()).account : null;
          if (!off) setMe(real);
          return;
        }
      } catch { /* no server: demo */ }
      if (off) return;
      setMode('demo');
      const id = localStorage.getItem(ME_KEY);
      setMe((cur) => cur ?? (id ? publicAccount(load().accounts[id]) : null));
    })();
    return () => { off = true; };
  }, []);

  const save = (next) => { setState(next); try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage full: keep in memory */ } };

  const signup = useCallback(async (input) => {
    if (mode === 'live') {
      const r = await fetch('/api/accounts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ op: 'signup', ...input }) });
      const j = await r.json().catch(() => ({}));
      return r.ok ? { ok: true, account: j.account, next: j.next } : { ok: false, errors: j.fields ?? {}, message: j.error };
    }
    const at = new Date().toISOString();
    // In this browser the sign-up page ran the one-time codes itself, so its phone/email "verified" flags are kept.
    const o = { ...opts, trustVerified: true };
    const v = validateSignup(input, o);
    if (!v.ok) return { ok: false, errors: v.errors };
    const next = accountsReduce(state, { type: 'signup', input, at, passwordHash: await hashPw(input.password) }, o);
    if (next.error) {
      if (next.error.code === 'E_EXISTS') return { ok: false, errors: { phone: 'exists' } };
      return { ok: false, errors: Object.fromEntries(next.error.en.split(',').map((k) => [k, k])) };
    }
    save({ accounts: next.accounts, log: next.log });
    const acc = Object.values(next.accounts).find((a) => a.createdAt === at && a.phone);
    return { ok: true, account: publicAccount(acc), next: acc.status === 'active' ? 'signin' : 'wait_for_office' };
  }, [mode, state]);

  const login = useCallback(async ({ phone, role, password }) => {
    if (mode === 'live') {
      const r = await fetch('/api/accounts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ op: 'login', phone, role, password }) });
      const j = await r.json().catch(() => ({}));
      if (r.ok) setMe(j.account);
      return r.ok ? { ok: true, account: j.account } : { ok: false, status: r.status, message: j.error, note: j.note };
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
    if (mode === 'live') await fetch('/api/accounts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ op: 'logout' }) }).catch(() => {});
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

  const review = useCallback(async (id, decision, note, reviewer) => {
    if (mode === 'live') {
      const r = await fetch('/api/accounts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ op: 'review', id, decision, note }) });
      const j = await r.json().catch(() => ({}));
      return r.ok ? { ok: true } : { ok: false, message: j.error };
    }
    const next = accountsReduce(state, { type: 'review', id, decision, note, by: reviewer, at: new Date().toISOString() }, opts);
    if (next.error) return { ok: false, message: { en: next.error.en, bn: next.error.en } };
    save({ accounts: next.accounts, log: next.log });
    if (me?.id === id) setMe(publicAccount(next.accounts[id]));
    return { ok: true };
  }, [mode, state, me]);

  const clearThisBrowser = useCallback(() => { save(emptyAccounts()); localStorage.removeItem(ME_KEY); setMe(null); }, []);

  const value = useMemo(() => ({
    mode, me, signup, login, logout, queueFor, review, clearThisBrowser,
    all: mode === 'demo' ? Object.values(state.accounts).map(publicAccount) : [],
    log: mode === 'demo' ? state.log : [],
    intact: mode === 'demo' ? accountsIntact(state.log) : null,
  }), [mode, me, signup, login, logout, queueFor, review, clearThisBrowser, state]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAccounts() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAccounts needs <AccountsProvider>');
  return v;
}
