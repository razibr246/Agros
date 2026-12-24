// The live map of an agreed trip between two phones: asks the server (api/_track.js) for what is new every few seconds and
// sends this phone's positions while its owner has sharing on. Nothing is sent before that tap; turning it off deletes
// what was sent. A phone with no signal keeps its positions (30 at most) and sends them when the network is back.
import { useCallback, useEffect, useRef, useState } from 'react';
import { LIVE } from '../engine/liveTrip';

const DOWN = { bn: 'নেটওয়ার্ক নেই। আবার চেষ্টা হচ্ছে।', en: 'No network. Trying again.' };
async function call(path, body) {
  try {
    const r = await fetch(`/api/track${path}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(body) } : { credentials: 'same-origin', cache: 'no-store' });
    const j = await r.json().catch(() => ({})); return { ...j, ok: r.ok, status: r.status, error: r.ok ? null : j.error ?? DOWN };
  } catch { return { ok: false, status: 0, error: DOWN }; }
}

export function useLiveTrip(id) {
  const [d, setD] = useState(null), [err, setErr] = useState(null), [share, setShare] = useState(false), [mine, setMine] = useState(null), [gpsErr, setGpsErr] = useState(null);
  const since = useRef(null), fixes = useRef([]), skew = useRef(0);
  const load = useCallback(async () => {
    const r = await call(`?id=${encodeURIComponent(id)}${since.current ? `&since=${encodeURIComponent(since.current)}` : ''}`);
    if (!r.ok) { setErr(r.error); return r; }
    skew.current = Date.parse(r.now) - Date.now();
    if (r.truck.length) { fixes.current = [...fixes.current, ...r.truck].slice(-LIVE.TRAIL); since.current = r.truck.at(-1).at; }
    setErr(null); setD({ side: r.side, phase: r.phase, pins: r.pins, customer: r.customer, truck: fixes.current, now: r.now }); return r;
  }, [id]);
  useEffect(() => {
    let off = false, t = 0; since.current = null; fixes.current = [];
    const go = async () => { const r = document.visibilityState === 'visible' ? await load() : null; if (off || (r && [401, 403, 404, 409].includes(r.status))) return; t = setTimeout(go, r && !r.ok ? 10000 : LIVE.POLL_MS); };
    go(); return () => { off = true; clearTimeout(t); };
  }, [load]);

  useEffect(() => {
    if (!share) return undefined;
    if (!navigator.geolocation) { setGpsErr('no-gps'); setShare(false); return undefined; }
    let wait = [], busy = false, wake = null; setGpsErr(null); navigator.wakeLock?.request?.('screen').then((w) => { wake = w; }, () => {});
    const watch = navigator.geolocation.watchPosition((p) => {
      const f = { at: new Date(Math.min(p.timestamp || Date.now(), Date.now())).toISOString(), lat: p.coords.latitude, lon: p.coords.longitude, accuracyM: Math.round(p.coords.accuracy) };
      setMine(f); setGpsErr(null); wait = [...wait, f].slice(-LIVE.BATCH);
    }, (e) => { setGpsErr(e.code === 1 ? 'denied' : e.code === 3 ? 'timeout' : 'unavailable'); if (e.code === 1) setShare(false); }, { enableHighAccuracy: true, maximumAge: 3000, timeout: 30000 });
    const send = async () => { if (busy || !wait.length) return; busy = true; const now = wait; wait = []; const r = await call('', { op: 'fix', id, fixes: now }); busy = false; if (r.status === 0 || r.status === 429 || r.status >= 500) wait = [...now, ...wait].slice(-LIVE.BATCH); else if (!r.ok) { setErr(r.error); setShare(false); } };
    const t = setInterval(send, LIVE.SEND_MS);
    return () => { navigator.geolocation.clearWatch(watch); clearInterval(t); wake?.release?.().catch(() => {}); setMine(null); call('', { op: 'stop', id }); };
  }, [share, id]);

  const act = useCallback(async (body) => { const r = await call('', { id, ...body }); if (!r.ok) setErr(r.error); await load(); return r; }, [id, load]);
  return { d, err, share, setShare, mine, gpsErr, pin: (which, lat, lon) => act({ op: 'pin', which, lat, lon }), next: (phase) => act({ op: 'phase', phase }) };
}
