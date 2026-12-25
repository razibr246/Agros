import { useEffect, useRef, useState } from 'react';
import { NavLink, Link, Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, ClipboardList, FlaskConical, Package, Store, BarChart3, Eye, LogOut, Globe, X,
} from 'lucide-react';
import { useStore } from '../store';
import { useAccounts } from '../accounts/AccountsProvider';
import { dokan, useDokan } from '../shop/dokanStore';
import { InboxBell } from '../accounts/InboxProvider';
import BrandMark from '../components/brand/BrandMark';
import FarmerAtmosphere from '../components/brand/FarmerAtmosphere';
import { ScrollProgress } from '../components/Motion';
import { useLiquidNav } from '../components/useLiquidNav';
import { LangToggle, SkipToMain, BackButton } from '../components/chrome';

const VIEW_KEY = 'agros:seller:sample';

export default function SellerLayout() {
  const { T, L } = useStore();
  const { me: acct, logout } = useAccounts();
  const db = useDokan();
  const { pathname } = useLocation();

  const [sampleId, setSampleId] = useState(() => {
    try { return sessionStorage.getItem(VIEW_KEY); } catch { return null; }
  });

  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); }, [pathname]);

  const own = acct?.role === 'seller' && acct.status === 'active' ? acct : null;
  useEffect(() => { if (own) dokan.openAccountShop(own); }, [own?.id]);

  const view = (id) => {
    try {
      if (id) sessionStorage.setItem(VIEW_KEY, id);
      else sessionStorage.removeItem(VIEW_KEY);
    } catch { /* private mode */ }
    setSampleId(id);
    if (id) dokan.openSeller(id);
    else if (!own) dokan.signOutSeller();
  };

  const sample = !own && sampleId ? db.sellers.find((x) => x.id === sampleId) ?? null : null;
  useEffect(() => {
    if (sample && db.me !== sample.id) dokan.openSeller(sample.id);
  }, [sample, db.me]);

  const ctx = { me: own, sampleId: sample ? sample.id : null, sample, view };

  const tabs = [
    { to: '/seller', end: true, icon: LayoutDashboard, label: T('সারসংক্ষেপ', 'Overview') },
    { to: '/seller/orders', icon: ClipboardList, label: T('অর্ডার', 'Orders') },
    { to: '/seller/products', icon: Package, label: T('পণ্য', 'Products') },
    { to: '/seller/fertiliser', icon: FlaskConical, label: T('সার', 'Fertiliser') },
    { to: '/seller/shop', icon: Store, label: T('দোকান ও লাইসেন্স', 'Shop & licences') },
    { to: '/seller/sales', icon: BarChart3, label: T('বিক্রি', 'Sales') },
    { to: '/seller/samples', icon: Eye, label: T('নমুনা', 'Samples') },
  ];

  const navRef = useRef(null);
  const pillRef = useRef(null);
  const hoverRef = useRef(null);
  useLiquidNav({
    containerRef: navRef,
    pillRef,
    hoverRef,
    activeSelector: 'a[aria-current="page"]',
    itemSelector: 'a',
    deps: [pathname, T('bn', 'en'), tabs.length],
  });

  return (
    <div className="farmer-experience relative min-h-screen">
      <FarmerAtmosphere />
      <SkipToMain />
      <header className="farmer-header glass-bar sticky top-0 z-[1000]">
        <div className="page-shell flex h-[64px] items-center justify-between gap-2.5 sm:gap-4">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <BackButton />
            <Link
              to="/"
              aria-label={T('অ্যাগ্রোসের মূল সাইটে ফিরুন', 'Back to Agros main site')}
              title={T('অ্যাগ্রোসের মূল সাইটে ফিরুন', 'Back to Agros main site')}
              className="shrink-0 rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary-700"
            >
              <span className="hidden sm:block"><BrandMark /></span>
              <span className="sm:hidden"><BrandMark compact size={38} /></span>
            </Link>
            <span className="hidden h-7 w-px bg-border sm:block" aria-hidden="true" />
            <div className="flex min-w-0 items-center gap-2 rounded-full border border-teal-200/70 bg-teal-50/80 py-1 pl-1 pr-3 shadow-2xs backdrop-blur-xs">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-gradient-to-br from-teal-900 via-emerald-800 to-cyan-700 text-white shadow-sm">
                <Store size={15} />
              </span>
              <span className="truncate text-[14px] font-bold text-primary-950">
                {own ? own.name : sample ? L(sample.name) : T('বিক্রেতা পোর্টাল', 'Seller portal')}
              </span>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <InboxBell />
            <LangToggle />
            {own && (
              <button
                type="button"
                onClick={() => { dokan.signOutSeller(); logout(); }}
                title={T('সাইন আউট', 'Sign out')}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-white px-2.5 text-[13px] font-semibold text-ink/80 shadow-2xs transition hover:bg-primary-50 hover:text-primary-800 sm:h-10 cursor-pointer"
              >
                <LogOut size={16} className="text-primary-700" />
                <span className="hidden sm:inline">{own.name.split(' ')[0]}</span>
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
                <NavLink
                  key={t.to}
                  to={t.to}
                  end={t.end}
                  className={({ isActive }) =>
                    `group relative z-[2] isolate flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-[14px] font-semibold transition-[color,transform] duration-200 active:scale-[.98] ${
                      isActive ? 'text-white' : 'text-ink/70 hover:text-primary-800'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <t.icon size={16} className={`transition-transform duration-300 ${isActive ? 'text-paddy-300' : 'group-hover:scale-110'}`} />
                      {t.label}
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        </nav>
        {sample && (
          <div className="border-t border-amber-200 bg-amber-50/90 backdrop-blur-sm">
            <div className="page-shell flex items-center gap-2 py-1.5 text-[13px] text-amber-950">
              <span className="rounded bg-amber-300 px-1.5 py-0.5 text-[11px] font-bold">DEMO</span>
              <span className="min-w-0 flex-1 truncate">
                {T('নমুনা দোকান দেখছেন', 'Viewing sample shop')}: <b>{L(sample.name)}</b>
              </span>
              <button
                type="button"
                onClick={() => view(null)}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 font-semibold transition hover:bg-amber-100 cursor-pointer"
              >
                <X size={14} />
                {T('নমুনা বন্ধ', 'Close sample')}
              </button>
            </div>
          </div>
        )}
      </header>
      <ScrollProgress />
      <main id="main" tabIndex={-1} className="page-shell relative py-6 pb-24 outline-none lg:py-8">
        <div key={pathname} className="motion-safe:animate-[fadeUp_.2s_var(--ease-spring)_both]">
          <Outlet context={ctx} />
        </div>
      </main>
      <footer className="border-t border-border">
        <div className="page-shell flex flex-wrap items-center justify-between gap-2 py-4 pb-16 text-[13px] text-muted lg:pb-6">
          <span>{T('নমুনা রেকর্ড DEMO চিহ্নিত; কোনো আসল টাকা নড়ে না।', 'Sample records are marked DEMO; no real money moves.')}</span>
          <div className="flex items-center gap-4">
            <Link to="/market" className="font-semibold hover:text-primary-800">{T('পাবলিক মার্কেটপ্লেস', 'Public marketplace')}</Link>
            <Link to="/" className="inline-flex items-center gap-1 font-semibold hover:text-primary-800"><Globe size={14} />{T('অ্যাগ্রোসের মূল সাইট', 'Agros main site')}</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
