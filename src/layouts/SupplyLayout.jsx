// The app shell of each account that moves a harvest after the field, kept apart like the farmer and officer portals:
// cold storage (/coldstore), truck driver (/driver) and bank (/bank) each have their own header and their own feature
// pages (FEATURES), and no link between the three. A page shows the signed-in account's own store / truck / branch,
// or the sample the person opened (kept for this tab in sessionStorage, marked DEMO, with a way out).
import { useEffect, useRef, useState } from 'react';
import { NavLink, Link, Outlet, useLocation } from 'react-router-dom';
import { LayoutDashboard, FileCheck2, Eye, LogOut, Globe, X } from 'lucide-react';
import { SUPPLY_ROLES, FEATURES, HAS_PAPERS } from '../supply/features';
import { useStore } from '../store';
import { useAccounts } from '../accounts/AccountsProvider';
import { InboxBell } from '../accounts/InboxProvider';
import { useSupply } from '../supply/SupplyProvider';
import BrandMark from '../components/brand/BrandMark';
import FarmerAtmosphere from '../components/brand/FarmerAtmosphere';
import { ScrollProgress } from '../components/Motion';
import { useLiquidNav } from '../components/useLiquidNav';
import { LangToggle, SkipToMain } from '../components/chrome';
import { SupplyCraftVignette } from '../components/art/AgrosArt';

export { SUPPLY_ROLES, FEATURES, HAS_PAPERS };

const viewKey = (role) => `agros:supply:view:${role}`;

export default function SupplyLayout({ role }) {
  const { T, L } = useStore();
  const { me, logout } = useAccounts();
  const sup = useSupply();
  const { pathname } = useLocation();
  const r = SUPPLY_ROLES[role];
  const Icon = r.icon;
  const [sampleId, setSampleId] = useState(() => { try { return sessionStorage.getItem(viewKey(role)); } catch { return null; } });
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); }, [pathname]);
  const view = (id) => { try { if (id) sessionStorage.setItem(viewKey(role), id); else sessionStorage.removeItem(viewKey(role)); } catch { /* private mode */ } setSampleId(id); };
  const mine = me && me.role === role ? me : null;
  const sample = !mine && sampleId ? (role === 'coldstore' ? sup.st.stores[sampleId] : role === 'driver' ? sup.st.drivers[sampleId] : sup.st.branches[sampleId]) : null;
  const ctx = { role, me: mine, sampleId: sample ? sampleId : null, view };
  const tabs = [
    { to: `/${role}`, end: true, icon: LayoutDashboard, label: T('সারসংক্ষেপ', 'Overview') },
    ...FEATURES[role].map((x) => ({ to: `/${role}/${x.path}`, icon: x.icon, label: L(x) })),
    ...(HAS_PAPERS[role] ? [{ to: `/${role}/papers`, icon: FileCheck2, label: T('কাগজপত্র', 'Papers') }] : []),
    { to: `/${role}/samples`, icon: Eye, label: T('নমুনা', 'Samples') },
  ];
  const navRef = useRef(null);
  const pillRef = useRef(null);
  const hoverRef = useRef(null);
  useLiquidNav({ containerRef: navRef, pillRef, hoverRef, activeSelector: 'a[aria-current="page"]', itemSelector: 'a', deps: [pathname, T('bn', 'en'), tabs.length] });
  // Same look as the farmer and officer portals: glass header, green liquid pill, the field backdrop.
  return (
    <div className="farmer-experience relative min-h-screen">
      <FarmerAtmosphere />
      <SkipToMain />
      <header className="farmer-header glass-bar sticky top-0 z-[1000]">
        <div className="page-shell flex h-[64px] items-center justify-between gap-2.5 sm:gap-4">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <Link
              to={`/${role}`}
              aria-label={`${L(r)} · Agros`}
              title={T('এই অংশের সারসংক্ষেপে ফিরুন', 'Back to this section’s overview')}
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="shrink-0 rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary-700"
            >
              <span className="hidden sm:block"><BrandMark /></span>
              <span className="sm:hidden"><BrandMark compact size={38} /></span>
            </Link>
            <span className="hidden h-7 w-px bg-border sm:block" aria-hidden="true" />
            <div className="flex min-w-0 items-center gap-2 rounded-full border border-primary-200/70 bg-primary-50/80 py-1 pl-1 pr-3 shadow-2xs backdrop-blur-xs motion-safe:animate-[supplyIn_.45s_var(--ease-spring)_both]">
              <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full bg-gradient-to-br ${r.bar} text-white shadow-sm`}><Icon size={15} /></span>
              <span className="truncate text-[14px] font-bold text-primary-950">{L(r)}</span>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <SupplyCraftVignette role={role} className="hidden h-9 w-24 md:block" />
            <InboxBell />
            <LangToggle />
            {mine && (
              <button type="button" onClick={logout} title={T('সাইন আউট', 'Sign out')}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-white px-2.5 text-[13px] font-semibold text-ink/80 shadow-2xs transition-all duration-200 hover:scale-105 hover:bg-primary-50 hover:text-primary-800 active:scale-95 sm:h-10">
                <LogOut size={16} className="text-primary-700" /><span className="hidden sm:inline">{mine.name.split(' ')[0]}</span>
              </button>
            )}
          </div>
        </div>
        <nav className="farmer-desktop-nav border-t border-border" aria-label={T('পাতা', 'Pages')}>
          <div className="page-shell">
            <div ref={navRef} className="hide-scrollbar relative flex gap-1 overflow-x-auto py-1.5 scroll-smooth">
              <span ref={hoverRef} aria-hidden="true" className="nav-hover-ind !rounded-xl opacity-0" />
              <span ref={pillRef} aria-hidden="true" className="nav-pill-liquid !rounded-xl opacity-0" />
              {tabs.map((t) => (
                <NavLink key={t.to} to={t.to} end={t.end}
                  className={({ isActive }) => `group relative z-[2] isolate flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-[14px] font-semibold transition-[color,transform] duration-200 active:scale-[.98] ${isActive ? 'text-white' : 'text-ink/70 hover:text-primary-800'}`}>
                  {({ isActive }) => (<><t.icon size={16} className={`transition-transform duration-300 ease-[var(--ease-spring)] ${isActive ? 'text-paddy-300' : 'group-hover:scale-110'}`} />{t.label}</>)}
                </NavLink>
              ))}
            </div>
          </div>
        </nav>
        {sample && (
          <div className="border-t border-amber-200 bg-amber-50/90 backdrop-blur-sm motion-safe:animate-[supplyIn_.35s_ease-out_both]">
            <div className="page-shell flex items-center gap-2 py-1.5 text-[13px] text-amber-950">
              <span className="rounded bg-amber-300 px-1.5 py-0.5 text-[11px] font-bold">DEMO</span>
              <span className="min-w-0 flex-1 truncate">{T('নমুনা দেখছেন', 'Viewing sample')}: <b>{L(sample.name)}</b></span>
              <button type="button" onClick={() => view(null)} className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 font-semibold transition hover:bg-amber-100"><X size={14} />{T('নমুনা বন্ধ', 'Close sample')}</button>
            </div>
          </div>
        )}
      </header>
      <ScrollProgress />
      <main id="main" tabIndex={-1} className="page-shell relative py-6 pb-24 outline-none lg:py-8">
        <div key={pathname} className="motion-safe:animate-[fadeUp_.2s_var(--ease-spring)_both]"><Outlet context={ctx} /></div>
      </main>
      <footer className="border-t border-border">
        <div className="page-shell flex flex-wrap items-center justify-between gap-2 py-4 pb-16 text-[13px] text-muted lg:pb-6 lg:pl-16">
          <span>{T('নমুনা রেকর্ড DEMO চিহ্নিত; কোনো আসল টাকা নড়ে না।', 'Sample records are marked DEMO; no real money moves.')}</span>
          <Link to="/" className="inline-flex items-center gap-1 font-semibold hover:text-primary-800"><Globe size={14} />{T('অ্যাগ্রোসের মূল সাইট', 'Agros main site')}</Link>
        </div>
      </footer>
      <style>{'@keyframes fadeUp{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}@keyframes supplyIn{from{opacity:0;transform:translateY(-4px) scale(.97)}to{opacity:1;transform:none}}'}</style>
    </div>
  );
}
