// One inbox for every portal: how much news a signed-in person has (requests, prices, answers, messages, bazar offers),
// and the drawer that opens the requests over whatever page they are on. The bell in each layout is <InboxBell>.
// It asks the server every 20 seconds while the page is in front, only for an active account on a live server.
import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Bell, Store, X } from 'lucide-react';
import { useStore } from '../store';
import { num } from '../engine/dates';
import { useAccounts } from './AccountsProvider';
import { bazarSeenKey } from './useBazar';

const ConnectPanel = lazy(() => import('../components/accounts/ConnectPanel'));
const NONE = { requests: 0, offers: 0, answers: 0 };
const Ctx = createContext({ on: false, count: 0, news: NONE, open() {}, reload() {} });
export const useInbox = () => useContext(Ctx);

export function InboxProvider({ children }) {
  const { me, mode } = useAccounts();
  const on = mode === 'live' && me?.status === 'active' && me.role !== 'admin';
  const [news, setNews] = useState(NONE);
  const [start, setStart] = useState(null); // null: closed; {}: the list; { kind, details }: a new request, filled in
  const { pathname } = useLocation();
  const load = useCallback(async () => {
    if (!on) return;
    try {
      const since = localStorage.getItem(bazarSeenKey(me.id)) ?? '';
      const r = await fetch(`/api/connect?op=count&since=${encodeURIComponent(since)}`, { credentials: 'same-origin', cache: 'no-store' });
      if (r.ok) setNews({ ...NONE, ...await r.json() });
    } catch { /* offline: keep the last count */ }
  }, [on, me?.id]);
  useEffect(() => {
    setNews(NONE);
    if (!on) { setStart(null); return undefined; }
    load();
    const tick = () => { if (document.visibilityState === 'visible') load(); };
    const t = setInterval(tick, 20000);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', tick); };
  }, [on, load]);
  useEffect(() => { setStart(null); load(); }, [pathname, load]);
  const open = useCallback((s) => setStart(s?.kind ? s : {}), []);
  const value = useMemo(() => ({ on, news, count: news.requests + news.offers + news.answers, open, reload: load }), [on, news, open, load]);
  return <Ctx.Provider value={value}>{children}{on && start && <Drawer me={me} start={start} news={news} onClose={() => { setStart(null); load(); }} />}</Ctx.Provider>;
}

function Drawer({ me, start, news, onClose }) {
  const { T, s } = useStore();
  const ref = useRef(null);
  useEffect(() => { const d = ref.current; if (!d.open) d.showModal(); return () => d.close(); }, []);
  const board = news.offers + news.answers;
  return (
    <dialog ref={ref} aria-label={T('অনুরোধ ও বার্তা', 'Requests and messages')} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className="m-0 ml-auto h-dvh max-h-none w-full max-w-[560px] overflow-y-auto overscroll-contain bg-canvas p-3 text-ink shadow-2xl backdrop:bg-primary-950/50 sm:p-4">
      <div className="mb-2 flex justify-end"><button type="button" onClick={onClose} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-[15px] font-semibold hover:bg-primary-50"><X size={18} />{T('বন্ধ করুন', 'Close')}</button></div>
      {board > 0 && <Link to={news.offers ? '/bazar?tab=sell' : '/bazar?tab=offers'} onClick={onClose} className="mb-3 flex min-h-12 items-center gap-2.5 rounded-xl bg-paddy-300 px-4 text-[15.5px] font-bold text-primary-950"><Store size={19} />{news.offers ? T(`বাজারে ${num(news.offers, 'bn')}টি দর আপনার উত্তরের অপেক্ষায়`, `${news.offers} bazar ${news.offers === 1 ? 'offer waits' : 'offers wait'} for your answer`) : T(`বাজারে আপনার ${num(news.answers, 'bn')}টি দরের উত্তর এসেছে`, `${news.answers} of your bazar offers ${news.answers === 1 ? 'was' : 'were'} answered`)}</Link>}
      <Suspense fallback={<p className="p-5 text-muted" role="status">{T('দেখা হচ্ছে…', 'Loading…')}</p>}><ConnectPanel key={start.kind ?? 'list'} me={me} start={start} /></Suspense>
      <Link to="/me" onClick={onClose} className="mt-3 inline-flex min-h-11 items-center px-2 text-[14.5px] font-semibold text-primary-800 underline">{T('আমার অ্যাকাউন্ট', 'My account')}</Link>
      <span className="sr-only" role="status">{news.requests > 0 ? T(`${num(news.requests, s.lang)}টি নতুন`, `${news.requests} new`) : ''}</span>
    </dialog>
  );
}

/** The bell in a portal's header; nothing at all when nobody is signed in to a live account. */
export function InboxBell({ className = '' }) {
  const { T, s } = useStore();
  const { on, count, open } = useInbox();
  if (!on) return null;
  return (
    <button type="button" data-inbox="" onClick={() => open()} aria-haspopup="dialog" aria-label={count ? T(`অনুরোধ ও বার্তা, ${num(count, 'bn')}টি নতুন`, `Requests and messages, ${count} new`) : T('অনুরোধ ও বার্তা', 'Requests and messages')}
      className={`relative grid h-9 w-9 shrink-0 place-items-center rounded-xl border bg-white shadow-2xs hover:bg-primary-50 active:scale-95 sm:h-10 sm:w-10 ${count ? 'border-red-200 text-red-600' : 'border-border text-ink/75'} ${className}`}>
      <Bell size={18} />
      {count > 0 && <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1 text-[11px] font-bold text-white">{num(Math.min(count, 99), s.lang)}</span>}
    </button>
  );
}
