import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { PageOutlet, ScrollProgress, useScrollOnNavigate } from '../components/Motion';
import { BackToTop } from '../components/SectionNav';
import OfficerTour, { startOfficerTour } from '../components/tour/OfficerTour';
import { Bell, Compass, Menu, Search, X, LayoutDashboard, LifeBuoy, UsersRound, Map as MapIcon, BellRing, CalendarRange, Building2, Truck, UserRound, Mic, PhoneCall, FileText, FileSignature, Radar as RadarIcon, ListOrdered, Landmark, BarChart3, UserCheck, ShieldCheck, Snowflake, Banknote, Cpu } from 'lucide-react';
import BrandMark from '../components/brand/BrandMark';
import OfficerAtmosphere from '../components/brand/OfficerAtmosphere';
import { LangToggle, PlaceholderBanner, DataStatusChips, ResetDemo, BackButton, SkipToMain } from '../components/chrome';
import { useStore } from '../store';
import { num } from '../engine/dates';
import { unionsOf } from '../data/demo';
import ChakraAgent from '../components/chakra/ChakraAgent';
import { openCommandPalette } from '../components/CommandPalette';
import { MacNavPills, MacPortalToggle, MacPortalDock } from '../components/MacOSPortalChrome';
import { CongressDemoTrigger } from '../components/demo/CongressDemoRunner';
import { useAuth } from '../auth/AuthProvider';
import { useAccounts } from '../accounts/AccountsProvider';
import { InboxBell, useInbox } from '../accounts/InboxProvider';
import { UPAZILAS } from '../data/upazilas';
import { canonicalUpazila, upazilaName } from '../engine/upazilaIds';

// Who the menu names: the signed-in officer, or the sample officer of the upazila being looked at.
function useOfficer() {
  const { me } = useAccounts(), { T, L, s, officerUpazila: upz } = useStore();
  const mine = me?.role === 'officer' && me.status === 'active' ? me : null, here = canonicalUpazila(upz.id);
  return { mine, own: !mine || mine.upazila === here, name: mine?.name ?? L(upz.officer), place: mine ? upazilaName(mine.upazila, s.lang) : L(upz.name), viewing: T(`${upz.name.bn} উপজেলা, ${upz.district.bn} জেলা, ${upz.division.bn} বিভাগ`, `${upz.name.en} upazila, ${upz.district.en} district, ${upz.division.en} division`) };
}

// The white highlight behind the current page's link glides from item to item instead of jumping.
function useNavThumb(navRef, deps) {
  const [thumb, setThumb] = useState(null);
  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return undefined;
    const measure = () => {
      const a = nav.querySelector('a[aria-current="page"]');
      if (!a) { setThumb(null); return; }
      const top = a.getBoundingClientRect().top - nav.getBoundingClientRect().top;
      setThumb((p) => ({ top, h: a.offsetHeight, glide: !!p }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(nav);
    return () => ro.disconnect();
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  return thumb;
}

function Sidebar({ onNavigate }) {
  const { s, dispatch, T, L, hotspots, officerUpazila: upz, macosPortal } = useStore();
  const { isAuthenticated, user } = useAuth();
  const { mine, own, name, place, viewing } = useOfficer(), { logout } = useAccounts();
  const navRef = useRef(null);
  const { pathname } = useLocation();
  const thumb = useNavThumb(navRef, [pathname, s.lang]);
  const areas = unionsOf(upz.id);
  const open = s.requests.filter((r) => r.status === 'open' && r.union === s.officerUnion).length;
  const alerts = hotspots.filter((h) => h.members.some((m) => m.union === s.officerUnion)).length;
  // Ordered by the officer's day: today's tasks, the selected union, then the season's planning in crop-cycle order
  // (Ropon Radar: rain and Aman planting, then Rabi planting and prices, then harvest), and the whole-upazila overview last.
  const groups = [
    { title: T('আজকের কাজ', 'Today’s work'), items: [
      { to: '/officer', end: true, icon: LayoutDashboard, label: T('আজকের চিত্র', 'Overview') },
      { to: '/officer/analytics', icon: BarChart3, label: T('লাইভ অ্যানালিটিক্স ও অ্যাক্টিভিটি', 'Live Analytics & Activity') },
      { to: '/officer/alerts', icon: BellRing, label: T('এলাকার সতর্কতা', 'Area alerts'), badge: alerts, hot: true },
      { to: '/officer/triage', icon: ListOrdered, label: T('কোন জমি আগে', 'Which farms first') },
      { to: '/officer/requests', icon: LifeBuoy, label: T('কৃষকের অনুরোধ', 'Farmer requests'), badge: open },
      { to: '/officer/calls', icon: PhoneCall, label: T('কথার নোট', 'Call notes') },
      { to: '/officer/brief', icon: FileText, label: T('সাপ্তাহিক সারসংক্ষেপ', 'Weekly brief') },
      { to: '/officer/land', icon: FileSignature, label: T('জমির আবেদন', 'Land applications') },
      { to: '/officer/accounts', icon: UserCheck, label: T('নতুন অ্যাকাউন্ট যাচাই', 'Account checks') },
      { to: '/officer/bazar', icon: UsersRound, label: T('বাজারের লেনদেন', 'Bazar trade') },
      { to: '/officer/receipts', icon: ShieldCheck, label: T('বার্তার রসিদ', 'Message receipts') },
    ] },
    { title: T('আমার এলাকা', 'My area'), items: [
      { to: '/officer/farmers', icon: UsersRound, label: T('কৃষক ও জমি', 'Farmers and fields') },
      { to: '/officer/iot', icon: Cpu, label: T('মাঠের IoT সেন্সর', 'Field IoT sensors') },
      { to: '/officer/map', icon: MapIcon, label: T('এলাকার মানচিত্র', 'Area map') },
      { to: '/officer/himagar', icon: Snowflake, label: T('হিমাগার', 'Cold stores') },
      { to: '/officer/finance', icon: Banknote, label: T('লেনদেন ও ব্যাংক', 'Money and banks') },
    ] },
    { title: T('মৌসুমের পরিকল্পনা', 'Season planning'), items: [
      { to: '/officer/radar', icon: RadarIcon, label: T('রোপণ রাডার', 'Ropon Radar') },
      { to: '/officer/planting', icon: CalendarRange, label: T('লাগানোর সময় ও দাম', 'Planting and prices') },
      { to: '/officer/supply', icon: Truck, label: T('কবে কত ফসল উঠবে', 'Harvest timing') },
    ] },
    { title: T('পুরো উপজেলা', 'Whole upazila'), items: [
      { to: '/officer/upazila', icon: Building2, label: T('উপজেলার সার্বিক চিত্র', 'Upazila overview') },
      { to: '/officer/exchange', icon: Truck, label: T('জাতীয় বিনিময় (Exchange)', 'National Exchange') },
      { to: '/officer/institutional', icon: Landmark, label: T('প্রাতিষ্ঠানিক ও dMRV', 'Institutional & dMRV') },
    ] },
    { title: T('সহায়তা', 'Help'), items: [
      { to: '/officer/voice', icon: Mic, label: T('ভয়েস সহকারী', 'Voice assistant') },
      { to: '/farmer/community', icon: UsersRound, label: T('কৃষি চাতাল (কমিউনিটি)', 'Krishi Chatal') },
    ] },
  ];
  return (
    <div className="officer-sidebar flex h-full flex-col overflow-y-auto overscroll-contain bg-[#163020] text-white shadow-[inset_-1px_0_0_rgba(255,255,255,.08)]">
      <div className="officer-sidebar-brand border-b border-white/10 p-5">
        <Link to="/" onClick={onNavigate}><BrandMark inverse /></Link>
        {macosPortal && (
          <button
            type="button"
            onClick={openCommandPalette}
            className="mt-3.5 flex h-9 w-full items-center gap-2 rounded-full border border-white/18 bg-white/[.10] px-3 text-[13px] text-white/75 shadow-[inset_0_1px_0_rgba(255,255,255,.16)] transition hover:bg-white/[.16] hover:text-white cursor-pointer"
          >
            <Search size={14} className="shrink-0 opacity-75" />
            <span className="flex-1 text-left">{T('দ্রুত খুঁজুন…', 'Search…')}</span>
            <kbd className="rounded border border-white/20 bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-white/75">⌘K</kbd>
          </button>
        )}
      </div>
      <div className="p-4">
        <div className="officer-context rounded-2xl bg-white/[.07] p-4">
          <div className="text-[12.5px] text-primary-200">{T('উপজেলা কৃষি অফিসার', 'Upazila agriculture officer')}</div>
          <div className="mt-0.5 text-[16px] font-bold">{name}</div>
          <div className="mt-0.5 text-[13px] text-primary-200">{own ? viewing : place}</div>
          {!own && <div className="mt-2 rounded-lg bg-white/10 px-2.5 py-1.5 text-[12.5px] leading-5 text-white">{T(`মাঠের পাতাগুলোয় এখন নমুনা উপজেলা: ${upz.name.bn}`, `The field pages show a sample upazila: ${upz.name.en}`)}</div>}
          <label className="mt-3 block">
            <span className="mb-1 block text-[12px] text-primary-300">{T('কোন ইউনিয়ন বা পৌরসভা দেখবেন', 'Union or municipality to look at')}</span>
            <select value={s.officerUnion} onChange={(e) => dispatch({ type: 'set', patch: { officerUnion: e.target.value } })}
              className="w-full rounded-xl border border-white/15 bg-primary-950 px-2.5 py-2 text-[14px] font-semibold text-white">
              <optgroup label={T(`ইউনিয়ন (${num(areas.filter((u) => u.kind === 'union').length, 'bn')})`, `Unions (${areas.filter((u) => u.kind === 'union').length})`)}>
                {areas.filter((u) => u.kind === 'union').map((u) => <option key={u.id} value={u.id}>{T(u.full.bn, u.full.en)}</option>)}
              </optgroup>
              <optgroup label={T('পৌরসভা (ওয়ার্ডে ভাগ)', 'Municipalities (in wards)')}>
                {areas.filter((u) => u.kind === 'pourashava').map((u) => <option key={u.id} value={u.id}>{T(u.full.bn, u.full.en)}</option>)}
              </optgroup>
            </select>
          </label>
          <div className="mt-2.5 flex items-center justify-between text-[12px] text-primary-300">
            <span>
              {mine ? (
                <span className="flex items-center gap-1.5 font-bold text-emerald-300"><span className="inline-block h-2 w-2 rounded-full bg-emerald-400"></span>{mine.details?.sample ? T('নমুনা অ্যাকাউন্ট', 'Sample account') : T('সাইন ইন করা', 'Signed in')}</span>
              ) : isAuthenticated ? (
                <span className="flex items-center gap-1.5 font-bold text-emerald-300">
                  <span className="inline-block h-2 w-2 rounded-full bg-emerald-400"></span>
                  Auth0: {user?.name || user?.email}
                </span>
              ) : (
                T('নমুনা অ্যাকাউন্ট', 'Sample account')
              )}
            </span>
            {mine ? <button type="button" onClick={logout} className="min-h-8 font-semibold text-emerald-100 underline hover:text-white">{T('সাইন আউট', 'Sign out')}</button> :             <Link to="/login" onClick={onNavigate} className="text-emerald-100 font-semibold underline hover:text-white">
              {isAuthenticated ? T('হিসাব', 'Account') : T('সাইন ইন', 'Sign in')}
            </Link>}
          </div>
        </div>
      </div>
      <nav ref={navRef} className="officer-sidebar-nav relative space-y-4 px-3 pb-4" aria-label={T('কর্মকর্তার পাতা', 'Officer pages')}>
        {thumb && <span aria-hidden="true" className="nav-thumb pointer-events-none absolute inset-x-3 top-0 rounded-xl bg-white shadow-[inset_0_1px_0_#fff,0_6px_18px_-8px_rgba(0,0,0,.5)]" style={{ transform: `translate3d(0, ${thumb.top}px, 0)`, height: thumb.h, transitionDuration: thumb.glide ? undefined : '0s' }} />}
        {groups.map((g) => (
          <div key={g.title} className="space-y-0.5">
            <div className="px-3 pb-1 text-[11.5px] font-semibold uppercase tracking-wide text-primary-300">{g.title}</div>
            {g.items.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end} onClick={onNavigate}
                className={({ isActive }) => `group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[14.5px] font-semibold transition-all duration-200 active:scale-[0.98] ${isActive ? `text-primary-950 font-bold ${thumb ? '' : 'bg-white shadow-sm'}` : 'text-primary-100 hover:bg-white/[.08] hover:text-white'}`}>
                <n.icon size={18} className="transition-transform duration-200 group-hover:scale-110" /><span className="flex-1">{n.label}</span>
                {n.badge > 0 && <span className={`rounded-full px-2 py-0.5 text-[11.5px] font-bold ${n.hot ? 'pulse-ring bg-red-600 text-white shadow-sm' : 'bg-paddy-700 text-white'}`}>{num(n.badge, s.lang)}</span>}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
      <div className="mt-auto space-y-1 border-t border-white/10 p-3">
        <Link to="/farmer" onClick={onNavigate} className="flex items-center gap-3 rounded-xl px-3 py-2 text-[13.5px] font-semibold text-primary-100 hover:bg-white/[.07]"><UserRound size={16} />{T('কৃষকের পাতায় যান', 'Go to the farmer view')}</Link>
        <ResetDemo dark className="w-full" />
        <div className="px-1 pt-1"><DataStatusChips dark /></div>
      </div>
    </div>
  );
}

export default function OfficerLayout() {
  const { s, dispatch, T, L, hotspots, officerUpazila: upz, macosPortal } = useStore();
  const [drawer, setDrawer] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [q, setQ] = useState('');
  const loc = useLocation();
  const navigate = useNavigate();
  const searchRef = useRef(null);
  const mobileSearchRef = useRef(null);
  const drawerRef = useRef(null);
  useScrollOnNavigate();
  useEffect(() => { setDrawer(false); setShowSearch(false); }, [loc.pathname]);
  // "/" jumps to the farmer search from anywhere (unless you are already typing).
  useEffect(() => {
    const k = (e) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      if (!searchRef.current?.offsetParent) {
        setShowSearch(true);
        setTimeout(() => mobileSearchRef.current?.focus(), 50);
        return;
      }
      e.preventDefault(); searchRef.current.focus();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  useEffect(() => {
    if (!drawer) return undefined;
    const previousFocus = document.activeElement;
    const panel = drawerRef.current;
    const focusable = () => [...(panel?.querySelectorAll('a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])') ?? [])]
      .filter((el) => el.getClientRects().length > 0);
    focusable()[0]?.focus();
    const k = (e) => {
      if (e.key === 'Escape') { setDrawer(false); return; }
      if (e.key !== 'Tab') return;
      const items = focusable();
      if (!items.length) { e.preventDefault(); return; }
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || !panel?.contains(document.activeElement))) {
        e.preventDefault(); last.focus();
      } else if (!e.shiftKey && (document.activeElement === last || !panel?.contains(document.activeElement))) {
        e.preventDefault(); first.focus();
      }
    };
    const onResize = () => {
      if (window.matchMedia('(min-width: 1024px)').matches) setDrawer(false);
    };
    window.addEventListener('keydown', k);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('keydown', k);
      window.removeEventListener('resize', onResize);
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, [drawer]);
  const open = s.requests.filter((r) => r.status === 'open' && r.union === s.officerUnion).length;
  const alertsCount = hotspots.filter((h) => h.members.some((m) => m.union === s.officerUnion)).length;
  const dockItems = [
    { to: '/officer', end: true, icon: LayoutDashboard, label: T('আজকের চিত্র', 'Overview') },
    { to: '/officer/requests', icon: LifeBuoy, label: T('কৃষকের অনুরোধ', 'Farmer requests'), badge: open },
    { to: '/officer/alerts', icon: BellRing, label: T('এলাকার সতর্কতা', 'Area alerts'), badge: alertsCount, hot: true },
    { to: '/officer/map', icon: MapIcon, label: T('এলাকার মানচিত্র', 'Area map') },
    { to: '/officer/radar', icon: RadarIcon, label: T('রোপণ রাডার', 'Ropon Radar') },
  ];
  const { mine, name, place } = useOfficer(), inbox = useInbox();
  // A signed-in officer of one of the seven field upazilas starts on their own, not on the sample one.
  useEffect(() => {
    const u = mine && Object.values(UPAZILAS).find((x) => canonicalUpazila(x.id) === mine.upazila);
    if (u && u.id !== upz.id) dispatch({ type: 'set', patch: { officerUpazila: u.id, officerUnion: u.defaultUnion } });
  }, [mine?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const search = (e) => { e.preventDefault(); navigate(`/officer/farmers?q=${encodeURIComponent(q.trim())}`); setShowSearch(false); };
  return (
    <div data-macos-portal={macosPortal ? 'true' : 'false'} className="officer-experience relative isolate min-h-screen overflow-x-clip lg:flex">
      <OfficerAtmosphere alertsCount={alertsCount} />
      <SkipToMain />
      <aside className="officer-sidebar-rail sticky top-0 hidden h-screen w-[268px] shrink-0 lg:block"><Sidebar /></aside>
      {drawer && (
        <div className="fixed inset-0 z-[1500] lg:hidden overscroll-contain" role="dialog" aria-modal="true" aria-label={T('মেনু', 'Menu')}>
          <div className="sheet-fade absolute inset-0 bg-primary-950/50 backdrop-blur-[2px]" onClick={() => setDrawer(false)} />
          <div ref={drawerRef} className="officer-drawer drawer-in absolute inset-y-0 left-0 w-[290px] max-w-[86vw] shadow-2xl">
            <button type="button" onClick={() => setDrawer(false)} className="absolute right-3 top-5 z-10 grid h-9 w-9 place-items-center rounded-full bg-white/10 text-white" aria-label={T('বন্ধ করুন', 'Close')}><X size={18} /></button>
            <Sidebar onNavigate={() => setDrawer(false)} />
          </div>
        </div>
      )}
      <div className="officer-workspace min-w-0 flex-1 overflow-x-clip">
        <header className="officer-header glass-bar sticky top-0 z-30">
          <div className="flex h-[64px] items-center gap-1 px-2 sm:gap-2.5 sm:px-6">
            <button type="button" onClick={() => setDrawer(true)} className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-border bg-white text-ink shadow-2xs hover:bg-primary-50 active:scale-95 sm:h-10 sm:w-10 lg:hidden" aria-label={T('মেনু খুলুন', 'Open menu')} aria-expanded={drawer} aria-haspopup="dialog"><Menu size={18} /></button>
            <BackButton />
            {macosPortal && <MacNavPills />}
            <form onSubmit={search} className="hidden min-w-[140px] max-w-[220px] 2xl:max-w-[280px] flex-1 items-center gap-2 rounded-xl bg-black/[.05] px-2.5 transition-all duration-200 focus-within:bg-white focus-within:ring-2 focus-within:ring-primary-500/25 focus-within:shadow-sm md:flex" role="search">
              <Search size={17} className="shrink-0 text-muted transition-colors duration-200 group-focus-within:text-primary-600" />
              <input ref={searchRef} type="search" aria-label={T('কৃষক বা গ্রামের নাম খুঁজুন', 'Search a farmer or village')} value={q} onChange={(e) => setQ(e.target.value)} className="h-10 min-w-0 w-full bg-transparent text-[14.5px] outline-none" placeholder={T('খুঁজুন…', 'Search…')} aria-keyshortcuts="/" />
              <button type="button" onClick={openCommandPalette} className="hidden shrink-0 items-center gap-1 rounded-md border border-border bg-white/80 px-1.5 py-0.5 text-[11px] font-semibold text-muted shadow-2xs hover:text-ink hover:bg-white xl:inline-flex cursor-pointer" title={T('কমান্ড প্যালেট খুলুন (Cmd+K)', 'Open Command Palette (Cmd+K)')}>
                <span>⌘K</span>
              </button>
            </form>
            <div className="hidden 2xl:flex items-center gap-2 rounded-full border border-primary-200/60 bg-primary-50/70 px-3 py-1 text-[12px] font-semibold text-primary-900 shadow-2xs backdrop-blur-xs">
              <span className="telemetry-pulse shrink-0" />
              <span>{T('সেন্টিনেল ও নাসা রাডার সরাসরি সংযুক্ত', 'Sentinel & NASA Radar Connected')}</span>
            </div>
            <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
              {alertsCount > 0 && (
                <button
                  type="button"
                  onClick={() => navigate('/officer/alerts')}
                  className="hidden shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-2 py-1.5 text-[12px] font-bold text-red-700 shadow-2xs transition-all duration-200 hover:scale-105 hover:bg-red-100 active:scale-95 xl:inline-flex"
                  title={T('এলাকার সতর্কতা দেখুন', 'View area alerts')}
                >
                  <span className="h-2 w-2 shrink-0 rounded-full bg-red-600 animate-pulse" />
                  <span>{T(`${num(alertsCount, s.lang)}টি সতর্কতা`, `${alertsCount} ${alertsCount === 1 ? 'alert' : 'alerts'}`)}</span>
                </button>
              )}
              <button type="button" onClick={() => setShowSearch(!showSearch)} className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-border bg-white text-ink/75 hover:bg-primary-50 active:scale-95 sm:h-10 sm:w-10 md:hidden" aria-label={T('খুঁজুন', 'Search')} aria-expanded={showSearch}>
                <Search size={17} />
              </button>
              <CongressDemoTrigger />
              <ChakraAgent role="officer" />
              <MacPortalToggle className="hidden 2xl:inline-flex" />
              {/* The complete guide to the officer pages (components/tour/OfficerTour.jsx). */}
              <button type="button" onClick={() => startOfficerTour(0)} aria-label={T('পুরো অফিসার অংশের গাইড', 'Guide to the officer pages')}
                className="officer-guide-trigger inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-primary-200 bg-primary-50 px-2 text-[14px] font-semibold text-primary-800 transition-all duration-200 hover:scale-105 hover:bg-primary-100 active:scale-95 sm:h-10 sm:px-2.5">
                <Compass size={16} /><span className="hidden 2xl:inline">{T('গাইড', 'Guide')}</span>
              </button>
              {inbox.on ? <InboxBell /> : <button type="button" onClick={() => navigate('/officer/requests')}
                className={`relative grid h-9 w-9 shrink-0 place-items-center rounded-xl border bg-white transition-all duration-200 hover:scale-105 active:scale-95 shadow-2xs sm:h-10 sm:w-10 ${open > 0 ? 'border-amber-200 text-amber-700 shadow-[0_0_12px_rgba(208,143,38,0.25)] hover:bg-amber-50/50' : 'border-border text-ink hover:bg-primary-50'}`}
                aria-label={T(`খোলা অনুরোধ ${num(open, s.lang)}টি`, `${open} open requests`)}>
                <Bell size={17} />
                {open > 0 && <span className="pulse-ring absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-amber-600 px-1 text-[11px] font-bold text-white shadow-sm">{num(open, s.lang)}</span>}
              </button>}
              <div className="shrink-0"><LangToggle /></div>
              <div className="hidden text-right 2xl:block">
                <div className="max-w-[140px] truncate text-[14px] font-bold text-ink">{name}</div>
                <div className="max-w-[160px] truncate text-[12px] text-muted">{T(`উপজেলা কৃষি অফিসার, ${place}`, `Upazila agriculture officer, ${place}`)}</div>
              </div>
              <div className="hidden h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-100 font-bold text-primary-800 shadow-2xs sm:grid" title={`${name} · ${T(`উপজেলা কৃষি অফিসার, ${place}`, `Upazila agriculture officer, ${place}`)}`}>{name.slice(0, 1)}</div>
            </div>
          </div>
          {showSearch && (
            <div className="border-t border-border/80 bg-white/95 p-2.5 backdrop-blur-md md:hidden">
              <form onSubmit={search} className="flex items-center gap-2 rounded-xl border border-primary-300 bg-primary-50/50 px-3 focus-within:border-primary-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-primary-500/20" role="search">
                <Search size={17} className="text-primary-600" />
                <input ref={mobileSearchRef} autoFocus type="search" aria-label={T('কৃষক বা গ্রামের নাম খুঁজুন', 'Search a farmer or village')} value={q} onChange={(e) => setQ(e.target.value)} className="h-10 w-full bg-transparent text-[14.5px] outline-none" placeholder={T('কৃষক বা গ্রামের নাম খুঁজুন…', 'Search farmer or village…')} />
                <button type="submit" className="rounded-lg bg-primary-600 px-2.5 py-1 text-[12px] font-bold text-white">{T('যান', 'Go')}</button>
              </form>
            </div>
          )}
        </header>
        <PlaceholderBanner />
        {s.offlineFailover && (
          <div className="mx-auto max-w-[1280px] px-4 pt-3 sm:px-6 lg:px-8">
            <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-[13px] font-semibold text-amber-950" role="status">
              {T('অফলাইন ফেইলওভার সিমুলেশন চালু (SIMULATED) — সংরক্ষিত পূর্বাভাস ও লোকাল ইঞ্জিন সক্রিয়', 'Offline Failover Simulation ON (SIMULATED) — running on saved copies & local engines')}
            </div>
          </div>
        )}
        {/* Switching union re-plays a soft fade, so the change of data reads as a change, not a flicker. */}
        <main id="main" tabIndex={-1} className={`officer-main mx-auto max-w-[1280px] scroll-mt-20 p-4 pb-32 outline-none sm:p-6 sm:pb-32 lg:p-8 ${macosPortal ? 'md:pb-32' : 'lg:pb-20'}`}><div key={s.officerUnion} className="union-fade"><PageOutlet /></div></main>
        <ScrollProgress />
        <OfficerTour />
        <MacPortalDock portal="officer" items={dockItems} />
      <BackToTop />
      </div>
    </div>
  );
}
