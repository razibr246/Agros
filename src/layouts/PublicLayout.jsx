import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X, Swords, Search, ArrowRight } from 'lucide-react';
import BrandMark from '../components/brand/BrandMark';
import { PUBLIC_SHOW_DATA } from '../config/brand';
import PublicAtmosphere from '../components/brand/PublicAtmosphere';
import { InboxBell } from '../accounts/InboxProvider';
import { LangToggle, PlaceholderBanner, SkipToMain } from '../components/chrome';
import { useStore } from '../store';
import { PageOutlet, ScrollProgress, scrollToEl, scrollToTop, useScrollOnNavigate } from '../components/Motion';
import { ScrollNavigator } from '../components/SectionNav';
import { openCommandPalette } from '../components/CommandPalette';
import { useLiquidNav } from '../components/useLiquidNav';
import { CongressDemoTrigger } from '../components/demo/CongressDemoRunner';
import LookToggle from '../components/nakshi/LookToggle';
import { num } from '../engine/dates';

export const scrollToId = (id) => {
  const el = document.getElementById(id);
  if (!el) return;
  scrollToEl(el);
  // Pulse destination eyebrow on arrival (razib-miah moving-navigation feel)
  const eyebrow = el.querySelector('[data-eyebrow], .eyebrow, .page-header-eyebrow');
  if (eyebrow) {
    eyebrow.classList.remove('section-arrive-flash');
    void eyebrow.offsetWidth;
    eyebrow.classList.add('section-arrive-flash');
  }
};

const SECTIONS = ['how', 'land', 'try', 'data', 'officer', 'voice-radar', 'faq'].filter((id) => PUBLIC_SHOW_DATA || id !== 'data');
const GAME_PATHS = ['/games', '/play', '/farm', '/kids'];
const SPY_LINE = 150;

export default function PublicLayout() {
  const { s, T } = useStore();
  const loc = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [solid, setSolid] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ctaActive, setCtaActive] = useState(false);
  const [spy, setSpy] = useState(null);
  const [annOpen, setAnnOpen] = useState(() => {
    try { return sessionStorage.getItem('agros_ann_dismissed') !== '1'; } catch { return true; }
  });
  const lockUntil = useRef(0);
  const annRef = useRef(null);

  // Publish --ag-bar-h so the floating capsule and section scroll-margin adjust smoothly
  useEffect(() => {
    const syncBarH = () => {
      const h = annOpen && annRef.current ? Math.round(annRef.current.getBoundingClientRect().height) : 0;
      document.documentElement.style.setProperty('--ag-bar-h', `${h}px`);
    };
    syncBarH();
    const ro = typeof ResizeObserver !== 'undefined' && annRef.current ? new ResizeObserver(syncBarH) : null;
    if (ro && annRef.current) ro.observe(annRef.current);
    window.addEventListener('resize', syncBarH, { passive: true });
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', syncBarH);
      document.documentElement.style.setProperty('--ag-bar-h', '0px');
    };
  }, [annOpen]);

  const dismissAnnouncement = () => {
    setAnnOpen(false);
    try { sessionStorage.setItem('agros_ann_dismissed', '1'); } catch { /* ignore */ }
  };

  // Header tightening, dynamic .is-busy frosting over dark/photo bands, scroll-spy & CTA handoff
  useEffect(() => {
    let sectionEls = null;
    const cacheSections = () => {
      sectionEls = SECTIONS.map((id) => document.getElementById(id)).filter(Boolean);
    };
    const f = () => {
      const y = window.scrollY;
      const isSolid = y > 40;
      setSolid((prev) => (prev === isSolid ? prev : isSolid));

      // Check whether the floating bar sits over a dark band (#data, #why-agros, #cta-band, footer)
      const headerBottom = 86 + (annRef.current?.offsetHeight || 0);
      const darkBands = document.querySelectorAll('[data-dark-band="true"]');
      let overDark = false;
      for (const band of darkBands) {
        const r = band.getBoundingClientRect();
        if (r.top < headerBottom && r.bottom > 10) {
          overDark = true;
          break;
        }
      }
      setBusy((prev) => (prev === overDark ? prev : overDark));

      if (loc.pathname !== '/') {
        setCtaActive(false);
        return;
      }

      const ctaBand = document.getElementById('cta-band');
      const nearFooter = ctaBand ? ctaBand.getBoundingClientRect().top <= SPY_LINE + 40 : false;
      setCtaActive((prev) => (prev === nearFooter ? prev : nearFooter));

      if (Date.now() < lockUntil.current) return;
      if (!sectionEls || !sectionEls.length) cacheSections();
      let cur = null;
      for (let i = 0; i < sectionEls.length; i++) {
        const el = sectionEls[i];
        if (el && el.getBoundingClientRect().top <= SPY_LINE) cur = el.id;
      }
      setSpy((prev) => (prev === cur ? prev : cur));
    };
    let raf = 0;
    const onScrollEvt = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; f(); }); };
    f();
    window.addEventListener('scroll', onScrollEvt, { passive: true });
    window.addEventListener('resize', cacheSections, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScrollEvt);
      window.removeEventListener('resize', cacheSections);
      cancelAnimationFrame(raf);
    };
  }, [loc.pathname]);

  const nav = [
    ['how', T('কীভাবে কাজ করে', 'How it works')],
    ['land', T('জমি বাছাই', 'Your field')],
    ['try', T('লাইভ হিসাব', 'Live tools')],
    ...(PUBLIC_SHOW_DATA ? [['data', T('তথ্যের উৎস', 'Data')]] : []),
    ['officer', T('কর্মকর্তা', 'Officers')],
    ['market', T('বাজার', 'Market')],
    ['faq', T('জিজ্ঞাসা', 'FAQ')],
    ['whitepaper', T('হোয়াইটপেপার', 'Whitepaper')],
    ['docs', T('ডকস', 'Docs')],
    ['team', T('দল', 'Team')],
  ];
  const onGames = GAME_PATHS.some((p) => loc.pathname === p || loc.pathname.startsWith(`${p}/`));
  const onScience = loc.pathname === '/science' || loc.pathname.startsWith('/science/');
  const onWhitepaper = loc.pathname === '/whitepaper';
  const onDocs = loc.pathname === '/docs';
  const onTeam = loc.pathname === '/team';
  const onBuyer = loc.pathname === '/market' || loc.pathname.startsWith('/buyer') || loc.pathname.startsWith('/seller');
  const onDesk = loc.pathname.startsWith('/desk') || loc.pathname === '/me';
  const active = onGames ? 'games' : onDesk ? 'desk' : onBuyer ? 'market' : onWhitepaper ? 'whitepaper' : onDocs ? 'docs' : onTeam ? 'team' : onScience ? 'science' : loc.pathname === '/' && !ctaActive ? spy : null;

  const go = (id) => {
    setOpen(false);
    if (id === 'whitepaper' || id === 'desk' || id === 'team' || id === 'docs' || id === 'market') {
      navigate(id === 'desk' ? '/desk/coop' : id === 'team' ? '/team' : id === 'docs' ? '/docs' : id === 'market' ? '/market' : '/whitepaper');
      return;
    }
    setSpy(id);
    lockUntil.current = Date.now() + 1200;
    if (loc.pathname === '/') scrollToId(id);
    else navigate('/', { state: { section: id } });
  };
  useScrollOnNavigate({ skip: !!loc.state?.section });
  useEffect(() => {
    setOpen(false);
    const id = loc.state?.section;
    if (!id) return undefined;
    lockUntil.current = Date.now() + 1400;
    const t = setTimeout(() => scrollToId(id), 40);
    return () => clearTimeout(t);
  }, [loc.pathname, loc.key, loc.state]);

  // Pointer highlight on glass bar
  const barRef = useRef(null);
  const barRect = useRef(null);
  const glideRaf = useRef(0);
  const glide = (e) => {
    if (e.pointerType === 'touch') return;
    const el = barRef.current;
    if (!el) return;
    if (!barRect.current) barRect.current = el.getBoundingClientRect();
    const { clientX, clientY } = e;
    if (glideRaf.current) return;
    glideRaf.current = requestAnimationFrame(() => {
      glideRaf.current = 0;
      if (!barRect.current) return;
      el.style.setProperty('--mx', `${clientX - barRect.current.left}px`);
      el.style.setProperty('--my', `${clientY - barRect.current.top}px`);
      el.style.setProperty('--glow', '1');
    });
  };
  const unglide = () => {
    barRef.current?.style.setProperty('--glow', '0');
    barRect.current = null;
  };

  // Liquid spring moving navigation (symplectic droplet solver + ghost hover capsule + zero-fringe clip-path)
  const navRef = useRef(null);
  const pillRef = useRef(null);
  const hoverRef = useRef(null);
  const baseLayerRef = useRef(null);
  const litLayerRef = useRef(null);

  useLiquidNav({
    containerRef: navRef,
    pillRef,
    hoverRef,
    baseLayerRef,
    litLayerRef,
    activeSelector: active ? `[data-nav="${active}"]` : null,
    itemSelector: '[data-nav]',
    deps: [active, s.lang],
  });

  const toTop = (e) => {
    setOpen(false);
    if (loc.pathname !== '/') return;
    e.preventDefault();
    lockUntil.current = Date.now() + 1200;
    setSpy(null);
    if (window.location.hash !== '#/') window.history.replaceState(null, '', '#/');
    scrollToTop(true);
  };

  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (!barRef.current?.parentElement?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [open]);

  const playLink = (cls, slide = false, lit = false) => (
    <NavLink
      to="/games"
      data-nav={slide && !lit ? 'games' : undefined}
      onClick={() => setOpen(false)}
      className={`${cls} ${lit ? '!text-white !bg-transparent !ring-transparent' : onGames ? (slide ? '!bg-transparent !ring-transparent' : 'bg-primary-700 !text-white shadow-[inset_0_1px_0_rgba(255,255,255,.3)]') : ''}`}
    >
      <Swords size={14} />
      <span>{T('গেমস', 'Games')}</span>
    </NavLink>
  );

  return (
    <div data-portal={onGames ? 'games' : onScience ? 'science' : 'public'} className="public-shell relative isolate min-h-screen">
      <PublicAtmosphere portal={onGames ? 'games' : onScience ? 'science' : 'public'} route={loc.pathname} />
      <SkipToMain />

      {/* Sticky Live Telemetry Announcement Strip (Kaizenext style) */}
      {annOpen && (
        <div
          ref={annRef}
          role="region"
          aria-label={T('লাইভ তথ্য', 'Live telemetry notice')}
          className="sticky top-0 z-[60] border-b border-coral-400/25 bg-[linear-gradient(90deg,rgba(242,105,74,.20),rgba(14,26,22,.96)_28%,rgba(14,26,22,.96)_72%,rgba(77,219,153,.16))] text-white backdrop-blur-xl"
        >
          <div className="page-shell flex min-h-[40px] items-center justify-between gap-3 py-1.5 text-[12.5px]">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-coral-400 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-void-950 shadow-[0_0_16px_rgba(242,105,74,.55)]">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="ag-ping absolute inline-flex h-full w-full rounded-full bg-void-950" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-void-950" />
                </span>
                {T('লাইভ', 'Live')}
              </span>
              <p className="truncate text-white/85 font-medium">
                {T(
                  `রবি ২০২৬–২৭ · ${num(25, 'bn')} মৌসুমের নাসার আবহাওয়া, আজকের পূর্বাভাস ও নদীর প্রবাহ`,
                  'Rabi 2026–27 · 25 seasons of NASA weather, today’s forecast and river flow'
                )}
              </p>
              {PUBLIC_SHOW_DATA ? (
      <button
                type="button"
                onClick={() => go('data')}
                className="group hidden shrink-0 items-center gap-1 font-mono text-[11px] font-semibold text-mint-400 transition hover:text-white sm:inline-flex cursor-pointer"
              >
                {T('তথ্য দেখুন', 'Explore data')}
                <ArrowRight size={12} className="-rotate-45 transition-transform duration-300 group-hover:rotate-0" />
              </button>
              ) : (
      <button
                type="button"
                onClick={() => go('try')}
                className="group hidden shrink-0 items-center gap-1 font-mono text-[11px] font-semibold text-mint-400 transition hover:text-white sm:inline-flex cursor-pointer"
              >
                {T('লাইভ হিসাব দেখুন', 'Try live tools')}
                <ArrowRight size={12} className="-rotate-45 transition-transform duration-300 group-hover:rotate-0" />
              </button>
              )}
            </div>
            <button
              type="button"
              onClick={dismissAnnouncement}
              aria-label={T('বার্তা বন্ধ করুন', 'Dismiss announcement')}
              className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-white/65 transition hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Floating Liquid Glass capsule with coupled symplectic spring pill + horizon line */}
      <header className="fixed inset-x-0 top-[var(--ag-bar-h,0px)] z-50 pt-3 transition-[top] duration-300 sm:pt-4">
        <div className="mx-auto w-[min(1440px,calc(100%-24px))] sm:w-[min(1440px,calc(100%-32px))]">
          <div
            ref={barRef}
            onPointerMove={glide}
            onPointerLeave={unglide}
            className={`lg-bar flex h-[64px] w-full max-w-full items-center justify-between gap-2 rounded-[26px] pl-2.5 pr-2 sm:pl-3.5 sm:pr-2.5 ${solid || open ? 'is-solid' : ''} ${busy ? 'is-busy' : ''}`}
          >
            <Link to="/" aria-label={T('প্রথম পাতা', 'Home')} onClick={toTop} className="flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-2xl">
              <BrandMark size={38} />
            </Link>

            <nav ref={navRef} className="relative hidden shrink-0 items-center whitespace-nowrap xl:flex" aria-label={T('প্রধান', 'Main')}>
              {/* Ghost hover pill */}
              <span ref={hoverRef} aria-hidden="true" className="nav-hover-ind opacity-0" />
              {/* Liquid droplet active pill */}
              <span ref={pillRef} aria-hidden="true" className="nav-pill-liquid opacity-0" />

              {/* Base ink layer */}
              <div ref={baseLayerRef} className="nav-links-base flex items-center gap-0.5">
                {nav.map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    data-nav={id}
                    onClick={() => go(id)}
                    aria-current={active === id ? 'true' : undefined}
                    className="relative rounded-full px-1.5 py-1.5 text-[12px] font-semibold text-ink/85 transition-colors duration-200 hover:text-primary-900 cursor-pointer min-[1400px]:px-2.5 min-[1400px]:py-2 min-[1400px]:text-[13.5px]"
                  >
                    {label}
                  </button>
                ))}
                {playLink('relative ml-0.5 inline-flex min-h-9 items-center gap-1 rounded-full bg-primary-600/10 px-2 py-1.5 text-[12px] font-semibold text-primary-800 ring-1 ring-primary-600/20 transition-colors duration-200 hover:bg-primary-600/15 min-[1400px]:ml-1 min-[1400px]:min-h-10 min-[1400px]:gap-1.5 min-[1400px]:px-3 min-[1400px]:py-2 min-[1400px]:text-[13.5px]', true, false)}
              </div>

              {/* Zero-fringe inverted white text layer clipped to exact pill bounds */}
              <div ref={litLayerRef} aria-hidden="true" className="nav-links-lit" style={{ clipPath: 'inset(0 100% 0 0)' }}>
                {nav.map(([id, label]) => (
                  <span key={id} className="rounded-full px-1.5 py-1.5 text-[12px] font-semibold text-white min-[1400px]:px-2.5 min-[1400px]:py-2 min-[1400px]:text-[13.5px]">
                    {label}
                  </span>
                ))}
                {playLink('relative ml-0.5 inline-flex min-h-9 items-center gap-1 rounded-full px-2 py-1.5 text-[12px] font-semibold text-white min-[1400px]:ml-1 min-[1400px]:min-h-10 min-[1400px]:gap-1.5 min-[1400px]:px-3 min-[1400px]:py-2 min-[1400px]:text-[13.5px]', true, true)}
              </div>
            </nav>

            <div className="ml-auto hidden shrink-0 items-center gap-1.5 whitespace-nowrap sm:flex xl:ml-0">
              <span className="hidden lg:inline xl:hidden">{playLink('inline-flex min-h-10 items-center gap-1.5 rounded-full bg-primary-600/10 px-3 py-1.5 text-[13.5px] font-semibold text-primary-800 ring-1 ring-primary-600/20 transition hover:bg-primary-600/20')}</span>
              <button
                type="button"
                onClick={openCommandPalette}
                className="glass-pill inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[12.5px] font-semibold text-ink/90 transition-all hover:bg-white/90 hover:text-ink hover:scale-105 active:scale-95 shadow-2xs cursor-pointer 2xl:h-10 2xl:gap-2 2xl:px-3.5 2xl:text-[13.5px]"
                aria-label={T('খুঁজুন (Cmd+K)', 'Search (Cmd+K)')}
              >
                <Search size={14} className="text-primary-700" />
                <span className="hidden 2xl:inline">{T('খুঁজুন', 'Search')}</span>
                <kbd className="hidden 2xl:inline-flex items-center rounded border border-border/70 bg-black/[0.04] px-1.5 py-0.5 font-mono text-[10px] font-bold text-muted">
                  ⌘K
                </kbd>
              </button>
              <CongressDemoTrigger />
              <LookToggle />
              <InboxBell />
              <LangToggle glass />
              <Link
                to="/login"
                className={`btn-gloss kx-shine btn-rim-spin group inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-[13.5px] font-semibold text-white transition-all hover:scale-[1.03] active:scale-[0.97] shadow-sm whitespace-nowrap min-[1400px]:h-11 min-[1400px]:px-5 min-[1400px]:text-[15px] ${ctaActive ? 'ring-2 ring-coral-400/70 shadow-[0_0_24px_rgba(242,105,74,.45)]' : ''}`}
              >
                <span>{T('শুরু করুন', 'Get started')}</span>
                <ArrowRight size={15} className="-rotate-45 transition-transform duration-300 ease-[var(--ag-ease)] group-hover:rotate-0" />
              </Link>
            </div>

            <div className="ml-auto flex items-center gap-1.5 sm:ml-0 xl:hidden">
              <InboxBell className="!h-11 !w-11 !rounded-full" />
              <span className="sm:hidden"><LangToggle glass /></span>
              <button
                type="button"
                onClick={() => setOpen(!open)}
                className="glass-pill grid h-11 w-11 shrink-0 place-items-center rounded-full transition-transform hover:scale-105 active:scale-95"
                aria-label={T('মেনু', 'Menu')}
                aria-expanded={open}
              >
                {open ? <X size={20} /> : <Menu size={20} />}
              </button>
            </div>

            {/* Multi-color horizon line illuminating on scroll */}
            <span className="nav-horizon" aria-hidden="true" />
          </div>

          <div className={`grid transition-[grid-template-rows,opacity] duration-[320ms] ease-[cubic-bezier(.22,1,.36,1)] xl:hidden ${open ? 'mt-2 grid-rows-[1fr] opacity-100' : 'pointer-events-none grid-rows-[0fr] opacity-0'}`}>
            <div className="-mx-3 overflow-hidden px-3 pb-4">
              <div className="glass flat ml-auto flex max-h-[calc(100svh-var(--ag-bar-h,0px)-132px)] max-w-md flex-col overflow-hidden rounded-[24px] border border-white/80 !bg-white/97 shadow-2xl">
                <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto overscroll-contain touch-pan-y p-2.5">
                  {playLink('flex shrink-0 items-center gap-2 rounded-2xl bg-primary-600/10 px-3.5 py-2.5 text-[15px] font-semibold text-primary-800 transition-colors active:scale-[0.98]')}
                  <Link to="/design" onClick={() => setOpen(false)} className="shrink-0 rounded-2xl px-3.5 py-2.5 text-[15px] font-semibold hover:bg-primary-50/70">{T('নকশি মাঠ নকশা', 'Nakshi Field design')}</Link>
                  {nav.map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => go(id)}
                      aria-current={active === id ? 'true' : undefined}
                      className={`shrink-0 rounded-2xl px-3.5 py-2.5 text-left text-[15px] font-semibold transition-colors active:scale-[0.98] ${active === id ? 'bg-primary-700 text-white shadow-sm' : 'hover:bg-primary-50/70'}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="flex shrink-0 gap-2 border-t border-border/70 bg-white/95 p-2.5 sm:hidden">
                  <CongressDemoTrigger />
                  <LookToggle />
                  <LangToggle glass />
                  <Link to="/login" onClick={() => setOpen(false)} className="btn-gloss kx-shine inline-flex h-11 flex-1 items-center justify-center rounded-full text-[15px] font-semibold text-white active:scale-95">
                    {T('শুরু করুন', 'Get started')}
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </header>

      <ScrollProgress />
      <main id="main" tabIndex={-1} className="scroll-mt-20 outline-none"><PageOutlet /></main>
      <ScrollNavigator />
      <div className="fixed inset-x-0 bottom-0 z-40"><PlaceholderBanner /></div>
    </div>
  );
}
