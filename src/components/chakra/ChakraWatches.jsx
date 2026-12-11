// Chakra's standing tasks (চক্র নজর), shown above the chat box: what the agent is watching for, the alerts it has raised,
// and buttons to start a watch. A person can also ask in their own words ("স্প্রে করার সময় হলে জানাবেন"); the last
// message they sent is read by engine/chakraWatch.js parseWatch and, if it asks to keep watch, a watch starts.
// Rules (alerts only tell; a request chase is sent as a message so the agent proposes it through the policy; stale
// forecasts never fire) live in engine/chakraWatch.js. Watches are kept on this phone per person.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Eye, X, BellRing } from 'lucide-react';
import { useStore } from '../../store';
import { Tags } from '../ui';
import { fetchForecast } from '../../engine/forecast';
import { STORAGE_PREFIX } from '../../config/brand';
import { WATCH_KINDS, parseWatch, makeWatch, addWatch, runWatches, pruneWatches } from '../../engine/chakraWatch';

const load = (k) => { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch { return []; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full or blocked */ } };

export default function ChakraWatches({ c }) {
  const store = useStore();
  const { T, s, farmer } = store;
  const lang = s?.lang === 'en' ? 'en' : 'bn';
  const who = c.role === 'officer' ? (s?.officerUpazila ?? 'office') : (farmer?.id ?? 'guest');
  const key = `${STORAGE_PREFIX}.chakra-watches.${c.role}.${who}`;
  const [watches, setWatches] = useState(() => pruneWatches(load(key)));
  const [fc, setFc] = useState(null);
  const [note, setNote] = useState(null);
  const seen = useRef(new Set());
  useEffect(() => { setWatches(pruneWatches(load(key))); }, [key]);
  useEffect(() => { save(key, watches); }, [key, watches]);

  const active = watches.filter((w) => w.status === 'active');
  const needsWeather = active.some((w) => w.kind !== 'reply');
  const myRequests = useMemo(() => (s?.requests ?? []).filter((r) => c.role !== 'farmer' || r.farmerId === farmer?.id), [s?.requests, c.role, farmer?.id]);

  // Live forecast only while a weather watch is waiting; refreshed every 3 hours while the panel is open.
  useEffect(() => {
    if (!needsWeather || farmer?.lat == null) return undefined;
    let alive = true;
    const get = () => fetchForecast(farmer.lat, farmer.lon).then((f) => {
      if (alive) setFc({ ...f, fetchedAt: Date.now(), now: f.current?.time });   // the forecast's own clock (Dhaka), not UTC
    }, () => { /* offline: watches wait; a missing forecast never fires one */ });
    get();
    const t = setInterval(get, 3 * 3_600_000);
    return () => { alive = false; clearInterval(t); };
  }, [needsWeather, farmer?.lat, farmer?.lon]);

  useEffect(() => {
    if (!active.length) return;
    const r = runWatches(watches, { forecast: fc, requests: myRequests });
    if (r.alerts.length) setWatches(r.watches);
    else if (r.watches.some((w, i) => w.status !== watches[i].status)) setWatches(r.watches);
  }, [fc, myRequests, watches]); // eslint-disable-line react-hooks/exhaustive-deps -- safe: it only sets state when a status changes

  // The person's own words: the newest message they sent, read once.
  const lastUser = [...(c.messages ?? [])].reverse().find((m) => m.who === 'user');
  useEffect(() => {
    if (!lastUser?.id || seen.current.has(lastUser.id) || lastUser.past) return;
    seen.current.add(lastUser.id);
    const p = parseWatch(lastUser.text);
    if (!p) return;
    const pending = p.kind === 'reply' ? myRequests.filter((r) => !r.reply && r.status !== 'answered' && r.status !== 'closed').at(-1) : null;
    if (p.kind === 'reply' && !pending) { setNote({ bn: 'উত্তরের অপেক্ষায় কোনো অনুরোধ নেই।', en: 'No request is waiting for an answer.' }); return; }
    start(p.kind, p.params, pending?.id ?? null);
  }, [lastUser?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  function start(kind, params = {}, target = null) {
    const r = addWatch(watches, makeWatch({ kind, params, target }));
    if (r.refused === 'duplicate') setNote({ bn: 'এটির উপর নজর আগেই রাখা হচ্ছে।', en: 'Already watching for this.' });
    else if (r.refused === 'full') setNote({ bn: 'একসাথে ৮টির বেশি নজর রাখা যায় না।', en: 'At most 8 watches at a time.' });
    else { setWatches(r.watches); setNote({ bn: `নজর রাখছি: ${WATCH_KINDS[kind].bn}। হলে এখানে জানাব।`, en: `Watching: ${WATCH_KINDS[kind].en}. I will tell you here.` }); }
  }
  const cancel = (id) => setWatches((ws) => ws.map((w) => (w.id === id ? { ...w, status: 'expired' } : w)));
  const dismiss = (id) => setWatches((ws) => ws.map((w) => (w.id === id ? { ...w, alert: { ...w.alert, seen: true } } : w)));
  const fresh = watches.filter((w) => w.status === 'fired' && w.alert && !w.alert.seen);
  const L = (o) => (lang === 'en' ? o.en : o.bn);

  return (
    <div className="mx-auto mb-1.5 w-[calc(100%-2rem)] max-w-3xl space-y-1.5 text-[12px] text-white/75">
      {fresh.map((w) => (
        <div key={w.id} className="rounded-xl bg-amber-300/15 p-2.5 ring-1 ring-amber-200/30" role="status">
          <div className="flex items-start gap-2">
            <BellRing size={14} className="mt-0.5 shrink-0 text-amber-200" aria-hidden />
            <p className="flex-1 leading-5 text-white">{L(w.alert.say)}{w.alert.saved && T(' (সংরক্ষিত পূর্বাভাস)', ' (saved forecast)')}</p>
            <button type="button" onClick={() => dismiss(w.id)} aria-label={T('ঠিক আছে', 'Dismiss')}><X size={14} /></button>
          </div>
          <div className="mt-1.5 flex items-center gap-2">
            <Tags list={[w.alert.tag]} />
            {w.alert.proposal && (
              <button type="button" onClick={() => { dismiss(w.id); c.send(T('অফিসে আমার অনুরোধের কথা আবার মনে করিয়ে দিন', 'Remind the office about my request'), false); }} className="rounded-full bg-white px-2.5 py-1 text-[12px] font-semibold text-primary-950">
                {T('মনে করিয়ে দেওয়ার প্রস্তাব', 'Prepare a reminder')}
              </button>
            )}
          </div>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1 text-white/55"><Eye size={13} aria-hidden />{T('নজর রাখুন:', 'Watch for:')}</span>
        {['spray', 'rain', 'heat', 'cold'].map((k) => (
          <button key={k} type="button" onClick={() => start(k)} className="rounded-full bg-white/10 px-2 py-0.5 hover:bg-white/20">{L(WATCH_KINDS[k])}</button>
        ))}
      </div>
      {active.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label={T('চলমান নজর', 'Active watches')}>
          {active.map((w) => (
            <li key={w.id} className="inline-flex items-center gap-1 rounded-full bg-primary-500/25 px-2 py-0.5">
              {L(WATCH_KINDS[w.kind])}{w.params.mm ? ` ≥${w.params.mm} mm` : ''}{w.params.c != null ? ` ${w.kind === 'cold' ? '≤' : '≥'}${w.params.c}°` : ''}
              <button type="button" onClick={() => cancel(w.id)} aria-label={T('নজর বন্ধ করুন', 'Stop watching')}><X size={11} /></button>
            </li>
          ))}
        </ul>
      )}
      {note && <p className="text-white/60">{L(note)}</p>}
    </div>
  );
}
