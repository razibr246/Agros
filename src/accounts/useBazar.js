// The signed-in person's side of the Bazar (api/_bazar.js): their posts with the offers on them, their offers with the
// answers, and how many are new since they last looked. It asks the server again every 20 seconds while the page is
// open and visible, so a farmer sees a new offer and a buyer sees the answer without reloading.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAccounts } from './AccountsProvider';
import { STORAGE_PREFIX } from '../config/brand';

const POLL_MS = 20000;
export const bazarSeenKey = (id) => `${STORAGE_PREFIX}:bazar:seen:${id}`;
export const bazarPost = async (body) => {
  const r = await fetch('/api/bazar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  return r.ok ? { ok: true, ...j } : { ok: false, status: r.status, message: j.error ?? { en: `HTTP ${r.status}`, bn: `HTTP ${r.status}` }, fields: j.fields };
};

export function useBazar() {
  const { me, mode } = useAccounts();
  const [mine, setMine] = useState({ myPosts: [], offersOnMine: [], myOffers: [], unseen: { newOffers: 0, answers: 0, sold: 0 } });
  const [error, setError] = useState(null);
  // the board is shared, so it needs the server (a static host has none); a sample account never reaches it
  const live = mode === 'live' && !me?.sample;
  const timer = useRef(null);

  const load = useCallback(async () => {
    if (!me || me.sample) return;
    try {
      const since = localStorage.getItem(bazarSeenKey(me.id)) ?? '';
      const r = await fetch(`/api/bazar?op=mine${since ? `&since=${encodeURIComponent(since)}` : ''}`, { credentials: 'same-origin', cache: 'no-store' });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j?.error?.en ?? `HTTP ${r.status}`);
      setMine(j); setError(null);
    } catch (e) { setError(e.message); }
  }, [me]);

  useEffect(() => {
    if (!me || !live) return undefined;
    load();
    const tick = () => { if (document.visibilityState === 'visible') load(); };
    timer.current = setInterval(tick, POLL_MS);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(timer.current); document.removeEventListener('visibilitychange', tick); };
  }, [me, live, load]);

  const markSeen = useCallback(() => { if (me) { localStorage.setItem(bazarSeenKey(me.id), new Date().toISOString()); setMine((m) => ({ ...m, unseen: { newOffers: 0, answers: 0, sold: 0 } })); } }, [me]);
  const unseenTotal = mine.unseen.newOffers + mine.unseen.answers + mine.unseen.sold;
  return { ...mine, error, reload: load, markSeen, unseenTotal, me };
}
