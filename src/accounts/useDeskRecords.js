// The signed-in person's own FosolSetu desk records. Where they are kept follows the accounts mode:
// - live: on the server (/api/trade), owned by the account in the session cookie.
// - browser: no server database here, so the records stay in this browser, under this account only.
// The same engine check (engine/deskRecords.js) runs before any save, here and on the server.
import { useCallback, useEffect, useState } from 'react';
import { useAccounts } from './AccountsProvider';
import { validateRecord, newRecordId, canKeep } from '../engine/deskRecords';
import { STORAGE_PREFIX } from '../config/brand';

const keyFor = (id) => `${STORAGE_PREFIX}:desk:${id}`;
const readLocal = (id) => { try { const j = JSON.parse(localStorage.getItem(keyFor(id)) ?? '[]'); return Array.isArray(j) ? j : []; } catch { return []; } };
const writeLocal = (id, rows) => { try { localStorage.setItem(keyFor(id), JSON.stringify(rows)); return true; } catch { return false; } };
const post = (body) => fetch('/api/trade', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(body) });

export function useDeskRecords(kind) {
  const { mode, me } = useAccounts();
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const where = mode === 'live' ? 'server' : 'browser';
  const canWrite = !!me && me.status === 'active' && (!kind || canKeep(me.role, kind));

  const reload = useCallback(async () => {
    if (!me || mode === 'checking') { setRecords([]); setLoading(mode === 'checking'); return; }
    setLoading(true);
    try {
      if (mode === 'live') {
        const r = await fetch(`/api/trade${kind ? `?kind=${kind}` : ''}`, { credentials: 'same-origin', cache: 'no-store' });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j?.error?.en ?? `HTTP ${r.status}`);
        setRecords(j.records ?? []);
      } else {
        setRecords(readLocal(me.id).filter((x) => !kind || x.kind === kind));
      }
      setError(null);
    } catch (e) { setError(e.message); } finally { setLoading(false); }
  }, [mode, me, kind]);

  useEffect(() => { reload(); }, [reload]);

  // Returns { ok, record } or { ok: false, message, fields }.
  const save = useCallback(async (k, data, id) => {
    const v = validateRecord(k, data);
    if (!v.ok) return { ok: false, fields: v.errors, message: { en: `Check: ${v.errors.join(', ')}`, bn: `যাচাই করুন: ${v.errors.join(', ')}` } };
    if (!me || me.status !== 'active') return { ok: false, message: { en: 'Saving opens once the upazila office has checked your account.', bn: 'উপজেলা অফিস অ্যাকাউন্ট যাচাই করলে সংরক্ষণ চালু হবে।' } };
    if (mode === 'live') {
      const r = await post({ op: 'save', kind: k, id, data });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return { ok: false, fields: j.fields, message: j.error ?? { en: `HTTP ${r.status}`, bn: `HTTP ${r.status}` } };
      setRecords((cur) => [j.record, ...cur.filter((x) => x.id !== j.record.id)]);
      return { ok: true, record: j.record };
    }
    const at = new Date().toISOString();
    const all = readLocal(me.id);
    const prev = id ? all.find((x) => x.id === id) : null;
    const rec = { id: prev?.id ?? newRecordId(k), kind: k, data, createdAt: prev?.createdAt ?? at, updatedAt: at };
    if (!writeLocal(me.id, [rec, ...all.filter((x) => x.id !== rec.id)])) return { ok: false, message: { en: 'This browser’s storage is full.', bn: 'এই ব্রাউজারের জায়গা ভরে গেছে।' } };
    setRecords((cur) => [rec, ...cur.filter((x) => x.id !== rec.id)]);
    return { ok: true, record: rec };
  }, [mode, me]);

  const remove = useCallback(async (id) => {
    if (!me) return { ok: false };
    if (mode === 'live') {
      const r = await post({ op: 'delete', id });
      if (!r.ok) return { ok: false };
    } else {
      writeLocal(me.id, readLocal(me.id).filter((x) => x.id !== id));
    }
    setRecords((cur) => cur.filter((x) => x.id !== id));
    return { ok: true };
  }, [mode, me]);

  return { records, loading, error, save, remove, reload, where, canWrite, me, mode };
}
