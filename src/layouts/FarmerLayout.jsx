import { Fragment, useEffect, useLayoutEffect, useRef, useState, useCallback } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { PageOutlet, ScrollProgress, useScrollOnNavigate } from '../components/Motion';
import { ScrollNavigator } from '../components/SectionNav';
import { Bell, Compass, ChevronDown, ChevronLeft, ChevronRight, Home, ScanLine, Sprout, Droplets, LifeBuoy, HandCoins, Wheat, Telescope, MapPinned, Ellipsis, X, Mic, UserRound, LogOut, MessageSquareText, Satellite, Search, TrendingUp } from 'lucide-react';
import { Store, Truck, Tractor, Landmark, ShoppingBasket } from 'lucide-react';
import { Leaf, ClipboardCheck, Box, FileSignature, ShieldCheck, Bot, Users } from 'lucide-react';
import BrandMark from '../components/brand/BrandMark';
import SavedCopyBadge from '../components/farmer/SavedCopyBadge';
import { LangToggle, PlaceholderBanner, ResetDemo, BackButton, SkipToMain } from '../components/chrome';
import MessagePopup from '../components/MessagePopup';
import { useStore, demo, loadClimate } from '../store';
import { useAccounts } from '../accounts/AccountsProvider';
import { useSignedInFarmer } from '../accounts/useSignedInFarmer';
import { OwnFieldPrompt } from '../components/farmer/OwnField';
import { InboxBell, useInbox } from '../accounts/InboxProvider';
import { UPAZILAS } from '../data/upazilas';
import { upazilaOfUnion } from '../data/demo';
import { canonicalUpazila, upazilaName } from '../engine/upazilaIds';
import { IRRIGATION, cropName } from '../engine/crops';
import { num, bnDigits } from '../engine/dates';
import FarmerAvatar from '../components/brand/FarmerAvatar';
import FarmerTour, { startFarmerTour } from '../components/tour/FarmerTour';
import ChakraAgent from '../components/chakra/ChakraAgent';
import FarmerModeSwitch from '../components/farmer/FarmerModeSwitch';
import { openCommandPalette } from '../components/CommandPalette';
import FarmerAtmosphere from '../components/brand/FarmerAtmosphere';
import { MacNavPills, MacPortalToggle, MacPortalDock } from '../components/MacOSPortalChrome';
import { useLiquidNav } from '../components/useLiquidNav';
import FarmerFeatureArt from '../components/art/FarmerFeatureArt';

// The season stages the full menu is grouped by (see useFarmerNav).
export const NAV_STAGES = {
  daily: { bn: 'প্রতিদিন', en: 'Every day' },
  pre: { bn: 'চাষের আগে', en: 'Before sowing' },
  grow: { bn: 'ফসল বাড়ার সময়', en: 'While it grows' },
  sell: { bn: 'ফসল তোলা ও বিক্রি', en: 'Harvest and sell' },
  more: { bn: 'সাহায্য ও আরও', en: 'Help and more' },
};

export function useFarmerNav() {
  const { T, s } = useStore();
  if (s.farmerMode === 'simple') {
    return [
      { to: '/farmer', end: true, icon: Home, label: T('সহজ সারসংক্ষেপ', 'Summary'), mid: T('সহজ সারসংক্ষেপ', 'Summary'), short: T('সারসংক্ষেপ', 'Summary') },
      { to: '/farmer/today', icon: Droplets, label: T('আজ সেচ লাগবে?', 'Water today?'), mid: T('সেচ ও আবহাওয়া', 'Water & Weather'), short: T('সেচ', 'Water') },
      { to: '/farmer/plan', icon: Sprout, label: T('কী ফসল লাগাব?', 'What to plant?'), mid: T('ফসল বাছাই', 'Planting'), short: T('ফসল', 'Crop') },
      { to: '/farmer/doctor', icon: ScanLine, label: T('ফসলের ডাক্তার', 'Crop doctor'), mid: T('ডাক্তার', 'Doctor'), short: T('ডাক্তার', 'Doctor') },
      { to: '/farmer/sell', icon: Store, label: T('ফসল বিক্রি করুন', 'Sell my crop'), mid: T('বিক্রি', 'Sell'), short: T('বিক্রি', 'Sell') },
      { to: '/farmer/truck', icon: Truck, label: T('ট্রাক ডাকুন', 'Book a truck'), mid: T('ট্রাক', 'Truck'), short: T('ট্রাক', 'Truck') },
      { to: '/farmer/machines', icon: Tractor, label: T('যন্ত্র ভাড়া', 'Hire a machine'), mid: T('যন্ত্র', 'Machines'), short: T('যন্ত্র', 'Machine') },
      { to: '/farmer/voice', icon: Mic, label: T('কথা বলে জানুন', 'Ask by voice'), mid: T('ভয়েস সহকারী', 'Voice Agent'), short: T('ভয়েস', 'Voice') },
      { to: '/farmer/help', icon: LifeBuoy, label: T('সাহায্য ও বার্তা', 'Help & Messages'), mid: T('সাহায্য', 'Help'), short: T('সাহায্য', 'Help') },
      { to: '/farmer/community', icon: Users, label: T('কৃষি চাতাল', 'Community'), mid: T('কৃষি চাতাল', 'Community'), short: T('চাতাল', 'Chatal') },
    ];
  }
  // In the order a season runs: the daily pages, then before sowing, while the crop grows, harvest and selling, and
  // the help and extra tools last. `stage` draws the small divider label in the menu row and groups the More sheet.
  return [
    { to: '/farmer', end: true, icon: Home, label: T('হোম', 'Home'), stage: 'daily' },
    { to: '/farmer/today', icon: Droplets, label: T('আজকের কাজ', 'Today'), short: T('আজ', 'Today'), stage: 'daily' },
    { to: '/farmer/farm', icon: MapPinned, label: T('আমার জমি', 'My field'), stage: 'daily' },
    { to: '/farmer/shop', icon: ShoppingBasket, label: T('কৃষি দোকান', 'Krishi Dokan'), short: T('দোকান', 'Shop'), stage: 'daily' },
    { to: '/farmer/plan', icon: Sprout, label: T('মৌসুমের পরিকল্পনা', 'Season plan'), mid: T('পরিকল্পনা', 'Season plan'), short: T('পরিকল্পনা', 'Plan'), stage: 'pre' },
    { to: '/farmer/yieldmax', icon: TrendingUp, label: T('সঠিক বপন ও ফলন', 'Sowing & Yield'), short: T('বপন ও ফলন', 'Sowing'), stage: 'pre' },
    { to: '/farmer/future', icon: Telescope, label: T('জমির ভবিষ্যৎ', 'Field future'), short: T('ভবিষ্যৎ', 'Future'), stage: 'pre' },
    { to: '/farmer/support', icon: HandCoins, label: T('সরকারি সহায়তা', 'Govt support'), short: T('সহায়তা', 'Support'), stage: 'pre' },
    { to: '/farmer/land', icon: FileSignature, label: T('জমির আবেদন', 'Land application'), short: T('আবেদন', 'Apply'), stage: 'pre' },
    { to: '/farmer/doctor', icon: ScanLine, label: T('ফসলের ডাক্তার', 'Crop doctor'), short: T('ডাক্তার', 'Doctor'), stage: 'grow' },
    { to: '/farmer/guardian', icon: ShieldCheck, label: T('ফসল প্রহরী', 'Crop Guardian'), short: T('প্রহরী', 'Guardian'), stage: 'grow' },
    { to: '/farmer/signals', icon: Satellite, label: T('মাঠের সংকেত', 'Field signals'), short: T('সংকেত', 'Signals'), stage: 'grow' },
    { to: '/farmer/update', icon: ClipboardCheck, label: T('খামারির হালনাগাদ', 'Farmer’s update'), short: T('হালনাগাদ', 'Update'), stage: 'grow' },
    { to: '/farmer/field3d', icon: Box, label: T('মাঠ ত্রিমাত্রিক', 'Field in 3D'), short: T('৩ডি মাঠ', '3D field'), stage: 'grow' },
    { to: '/farmer/harvest', icon: Wheat, label: T('ফসল তোলা', 'Harvest'), short: T('ফসল তোলা', 'Harvest'), stage: 'sell' },
    { to: '/farmer/machines', icon: Tractor, label: T('যন্ত্র ভাড়া', 'Hire a machine'), short: T('যন্ত্র', 'Machine'), stage: 'sell' },
    { to: '/farmer/sell', icon: Store, label: T('ফসল বিক্রি', 'Sell my crop'), short: T('বিক্রি', 'Sell'), stage: 'sell' },
    { to: '/farmer/hatbazar', icon: Landmark, label: T('হাট-বাজার ও দর', 'Hat-Bazar'), short: T('হাট-বাজার', 'Hat-Bazar'), stage: 'sell' },
    { to: '/farmer/truck', icon: Truck, label: T('ট্রাক ডাকুন', 'Book a truck'), short: T('ট্রাক', 'Truck'), stage: 'sell' },
    { to: '/farmer/help', icon: LifeBuoy, label: T('সাহায্য ও বার্তা', 'Help & messages'), short: T('সাহায্য', 'Help'), stage: 'more' },
    { to: '/farmer/voice', icon: Mic, label: T('কথা বলে জানুন', 'Ask by voice'), short: T('ভয়েস', 'Voice'), stage: 'more' },
    { to: '/farmer/sms', icon: MessageSquareText, label: T('এসএমএসে', 'By SMS'), short: T('এসএমএস', 'SMS'), stage: 'more' },
    { to: '/farmer/community', icon: Users, label: T('কৃষি চাতাল (কমিউনিটি)', 'Community (Krishi Chatal)'), short: T('চাতাল', 'Community'), stage: 'more' },
    { to: '/farmer/agents', icon: Bot, label: T('চক্র দল (নিজস্ব এআই)', 'Chakra team (own AI)'), short: T('দল', 'Team'), stage: 'more' },
    { to: '/farmer/impact', icon: Leaf, label: T('আপনার প্রভাব', 'Your impact'), short: T('প্রভাব', 'Impact'), stage: 'more' },
  ];
}

// The signed-in farmer's own account: who they are, where, their land and officer, and links to their pages.
function AccountMenu() {
  const { s, L, T, farmer, profile, upazila } = useStore();
  const { mine, name } = useSignedInFarmer(), { logout } = useAccounts();
  const [open, setOpen] = useState(false);
  const ref = useRef();
  const loc = useLocation();
  const u = demo.unions.find((x) => x.id === farmer.union);
  useEffect(() => { setOpen(false); }, [loc.pathname]);
  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const k = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', h); document.addEventListener('keydown', k);
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k); };
  }, []);
  const facts = mine ? [[T('সদস্য কোড', 'Member code'), mine.memberCode ?? T('অফিস খুললে পাবেন', 'After the office check')], [T('উপজেলা', 'Upazila'), upazilaName(mine.upazila, s.lang)]] : [
    [T('জমি', 'Field'), T(`${num(farmer.area_dec / 33, 'bn', { dp: 1 })} বিঘা`, `${num(farmer.area_dec / 33, 'en', { dp: 1 })} bigha`)],
    [T('গতবার', 'Last Rabi'), cropName(farmer.last_crop, s.lang)],
    [T('সেচ', 'Water'), L(IRRIGATION[farmer.irrigation])],
    [T('কর্মকর্তা', 'Officer'), L(upazila.officer)],
  ];
  const links = [
    ...(mine ? [{ to: '/me', icon: ShieldCheck, label: T('আমার অ্যাকাউন্ট', 'My account') }] : []),
    { to: '/farmer/profile', icon: UserRound, label: T('আমার প্রোফাইল', 'My profile') },
    { to: '/farmer/farm', icon: MapPinned, label: T('আমার জমি', 'My field') },
    { to: '/farmer/help', icon: LifeBuoy, label: T('আমার অনুরোধ', 'My requests') },
  ];
  return (
    <div className="relative" ref={ref} data-tour="account">
      <button type="button" onClick={() => setOpen(!open)} className="flex h-10 items-center gap-2 rounded-xl border border-border bg-white px-2 text-left hover:bg-primary-50" aria-haspopup="menu" aria-expanded={open} aria-label={T('আমার অ্যাকাউন্ট', 'My account')}>
        <FarmerAvatar id={mine ? null : farmer.id} size={28} rounded="rounded-lg" fallback={<span className="grid h-7 w-7 place-items-center rounded-lg bg-primary-100 text-[14px] font-bold text-primary-800">{name.slice(0, 1)}</span>} />
        <span className="hidden leading-tight md:block">
          <span className="block max-w-[130px] truncate text-[14px] font-bold">{name}</span>
          <span className="block text-[11.5px] text-muted">{mine ? upazilaName(mine.upazila, s.lang) : `${L(u)}, ${L(upazila.name)}`}</span>
        </span>
        <ChevronDown size={15} className="text-muted" />
      </button>
      {open && (
        <div className="menu-pop keep-solid absolute right-0 top-12 z-50 w-[320px] max-w-[calc(100vw-24px)] rounded-2xl border border-border bg-white p-2 shadow-2xl ring-1 ring-black/8" role="menu">
          <div className="flex items-start gap-3 rounded-xl bg-primary-50 p-3">
            <FarmerAvatar id={mine ? null : farmer.id} size={44} fallback={<span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary-100 text-[18px] font-bold text-primary-800">{name.slice(0, 1)}</span>} />
            <span className="min-w-0 flex-1">
              <span className="block text-[16px] font-bold leading-tight">{name}</span>
              <span className="mt-0.5 block text-[12.5px] text-muted">{mine ? T('নিজের অ্যাকাউন্টে আছেন', 'Signed in to your own account') : profile.mobile ? (s.lang === 'bn' ? bnDigits(profile.mobile) : profile.mobile) : T('মোবাইল নম্বর দেওয়া হয়নি', 'No mobile number yet')}</span>
              <span className="mt-1 block text-[12.5px] leading-5 text-primary-800">{mine ? (farmer.own ? T(`মাঠের পাতাগুলোয় আপনার নিজের জমি: ${farmer.villageBn}, ${u.full.bn}।`, `The field pages show your own field: ${farmer.village}, ${u.full.en}.`) : T(`মাঠের পাতাগুলোয় এখন ${upazila.name.bn} উপজেলার একটি নমুনা জমি দেখানো হচ্ছে।`, `The field pages show a sample field in ${upazila.name.en} upazila.`)) : T(`গ্রাম ${farmer.villageBn}, ${u.full.bn}, ${upazila.name.bn} উপজেলা, ${upazila.district.bn} জেলা, ${upazila.division.bn} বিভাগ`, `${farmer.village} village, ${u.full.en}, ${upazila.name.en} upazila, ${upazila.district.en} district, ${upazila.division.en} division`)}</span>
            </span>
          </div>
          <dl className="grid grid-cols-2 gap-x-3 gap-y-2 px-3 py-3 text-[13px]">
            {facts.map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-muted">{k}</dt><dd className="truncate font-semibold text-ink">{v}</dd></div>)}
          </dl>
          <div className="border-t border-border pt-1.5">
            {links.map((n) => (
              <Link key={n.to} to={n.to} role="menuitem" className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[14.5px] font-semibold text-ink hover:bg-primary-50"><n.icon size={17} className="text-primary-600" />{n.label}</Link>
            ))}
          </div>
          <div className="mt-1 border-t border-border pt-1.5">
            {mine ? <button type="button" role="menuitem" onClick={() => { setOpen(false); logout(); }} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-[14px] font-semibold text-muted hover:bg-primary-50 hover:text-ink"><LogOut size={17} />{T('সাইন আউট', 'Sign out')}</button> : <Link to="/login" role="menuitem" className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[14px] font-semibold text-muted hover:bg-primary-50 hover:text-ink"><LogOut size={17} />{T('অন্য অ্যাকাউন্টে ঢুকুন', 'Switch account')}</Link>}
          </div>
        </div>
      )}
    </div>
  );
}

function MoreSheet({ items, onClose }) {
  const { T, L } = useStore();
  const panel = useRef(null);
  const closeButton = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const previousFocus = document.activeElement;
    const focusable = () => [...(panel.current?.querySelectorAll('a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])') ?? [])]
      .filter((el) => el.getClientRects().length > 0);
    closeButton.current?.focus();
    const key = (e) => {
      if (e.key === 'Escape') { onCloseRef.current(); return; }
      if (e.key !== 'Tab') return;
      const items = focusable();
      if (!items.length) { e.preventDefault(); return; }
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || !panel.current?.contains(document.activeElement))) {
        e.preventDefault(); last.focus();
      } else if (!e.shiftKey && (document.activeElement === last || !panel.current?.contains(document.activeElement))) {
        e.preventDefault(); first.focus();
      }
    };
    const resize = () => { if (window.matchMedia('(min-width: 1024px)').matches) onCloseRef.current(); };
    document.addEventListener('keydown', key);
    window.addEventListener('resize', resize);
    return () => {
      document.removeEventListener('keydown', key);
      window.removeEventListener('resize', resize);
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, []);
  return (
    <div id="farmer-more-dialog" className="fixed inset-0 z-[1500] lg:hidden overscroll-contain" role="dialog" aria-modal="true" aria-labelledby="farmer-more-title">
      <div className="sheet-fade absolute inset-0 bg-primary-950/35 backdrop-blur-[2px]" onClick={onClose} />
      <div ref={panel} className="sheet-up glass absolute inset-x-2 bottom-2 rounded-[28px] !bg-white/80 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="mb-2 flex items-center justify-between"><span id="farmer-more-title" className="font-display text-[18px] font-bold">{T('আরও', 'More')}</span><button ref={closeButton} type="button" onClick={onClose} className="grid h-10 w-10 place-items-center rounded-full bg-black/5" aria-label={T('বন্ধ করুন', 'Close')}><X size={18} /></button></div>
        <div className="grid grid-cols-2 gap-2">
          <div className="col-span-2 mb-1 flex items-center justify-between rounded-xl border border-border bg-canvas p-2.5">
            <span className="text-[13px] font-bold text-ink">{T('মোড বাছাই (সহজ বনাম উন্নত):', 'Select Mode (Simple vs Advanced):')}</span>
            <FarmerModeSwitch />
          </div>
          {items.map((n, i) => (
            <Fragment key={n.to}>
              {n.stage && n.stage !== items[i - 1]?.stage && <p className="col-span-2 mt-1.5 text-[12.5px] font-bold text-primary-800/70">{L(NAV_STAGES[n.stage])}</p>}
              <NavLink to={n.to} end={n.end} onClick={onClose} className={({ isActive }) => `flex items-center gap-2.5 rounded-xl border px-3 py-3 text-[15px] font-semibold ${isActive ? 'border-primary-300 bg-primary-50 text-primary-800' : 'border-border'}`}><n.icon size={19} />{n.label}</NavLink>
            </Fragment>
          ))}
          <button type="button" onClick={() => { onClose(); startFarmerTour(); }} className="col-span-2 flex items-center gap-2.5 rounded-xl border border-primary-200 bg-primary-50 px-3 py-3 text-[15px] font-semibold text-primary-900"><Compass size={19} />{T('অ্যাপের পুরো সফর', 'Tour of the whole app')}</button>
          <Link to="/farmer/profile" onClick={onClose} className="col-span-2 flex items-center gap-2.5 rounded-xl bg-primary-950 px-3 py-3 text-[15px] font-semibold text-white"><UserRound size={19} />{T('আমার প্রোফাইল', 'My profile')}</Link>
        </div>
        <div className="mt-3 flex justify-center"><ResetDemo /></div>
      </div>
    </div>
  );
}

export default function FarmerLayout() {
  const { s, dispatch, T, L, unreadAdvisories, upazila, weather, macosPortal } = useStore();
  const nav = useFarmerNav();
  const loc = useLocation();
  const navigate = useNavigate();
  const inbox = useInbox();
  const { mine } = useSignedInFarmer(), { ready, mode } = useAccounts();
  // A signed-in farmer of one of the seven field upazilas gets that upazila's weather and sample field, not another's.
  useEffect(() => {
    // Their own field, once they have marked one. Only a server that answered can say nobody is signed in: with no
    // connection the field saved on this phone stays open.
    if (mine?.field) { const field = { ...mine.field, live: mode === 'live' }; loadClimate(field.upazila).then(() => dispatch({ type: 'ownField', field }), () => {}); return; }
    if (s.own) {
      if (ready && !(mode === 'demo' && s.own.live)) dispatch({ type: 'ownFieldOut', sampleId: demo.farmers.find((x) => upazilaOfUnion(x.union).id === s.own.upazila)?.id ?? demo.farmers[0].id });
      return;
    }
    const here = mine && Object.keys(UPAZILAS).find((id) => canonicalUpazila(id) === mine.upazila);
    const f = here && here !== upazila.id && demo.farmers.find((x) => upazilaOfUnion(x.union).id === here);
    // The weather first, so the page is not taken away and drawn again under the reader.
    if (f) loadClimate(here).then(() => dispatch({ type: 'chooseFarmer', id: f.id }), () => {});
  }, [mine?.id, mine?.field?.at, ready, !!s.own]); // eslint-disable-line react-hooks/exhaustive-deps
  const [more, setMore] = useState(false);
  useScrollOnNavigate();
  // The current page's tab sits on a glossy liquid-spring pill that stretches and glides to the next tab.
  const tabs = useRef(null);
  const pillRef = useRef(null);
  const hoverRef = useRef(null);
  const [navCanScrollLeft, setNavCanScrollLeft] = useState(false);
  const [navCanScrollRight, setNavCanScrollRight] = useState(false);

  const checkNavScroll = useCallback(() => {
    const el = tabs.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setNavCanScrollLeft(scrollLeft > 6);
    setNavCanScrollRight(scrollLeft < scrollWidth - clientWidth - 6);
  }, []);

  const scrollNav = (direction) => {
    const el = tabs.current;
    if (!el) return;
    const shift = Math.max(200, el.clientWidth * 0.45);
    el.scrollBy({ left: direction === 'left' ? -shift : shift, behavior: 'smooth' });
  };

  useLiquidNav({
    containerRef: tabs,
    pillRef,
    hoverRef,
    activeSelector: 'a[aria-current="page"]',
    itemSelector: 'a',
    deps: [loc.pathname, s.lang, s.farmerMode],
  });

  useLayoutEffect(() => {
    checkNavScroll();
    const ro = typeof ResizeObserver !== 'undefined' && tabs.current ? new ResizeObserver(checkNavScroll) : null;
    if (ro && tabs.current) ro.observe(tabs.current);
    window.addEventListener('resize', checkNavScroll);
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener('resize', checkNavScroll);
    };
  }, [loc.pathname, s.lang, s.farmerMode, checkNavScroll]);

  // Center active tab smoothly on page change
  useEffect(() => {
    const a = tabs.current?.querySelector('a[aria-current="page"]');
    if (a && tabs.current) {
      const targetLeft = Math.max(0, a.offsetLeft - (tabs.current.clientWidth - a.offsetWidth) / 2);
      tabs.current.scrollTo({ left: targetLeft, behavior: 'smooth' });
    }
    checkNavScroll();
  }, [loc.pathname, checkNavScroll]);

  useEffect(() => {
    const el = tabs.current;
    if (!el) return undefined;
    el.addEventListener('scroll', checkNavScroll, { passive: true });
    return () => el.removeEventListener('scroll', checkNavScroll);
  }, [checkNavScroll]);

  useEffect(() => { setMore(false); }, [loc.pathname]);
  // Picked by page, not by position, so reordering the menu never moves the bottom bar or the dock.
  const pick = (...paths) => paths.map((p) => nav.find((n) => n.to === p)).filter(Boolean);
  const bottom = s.farmerMode === 'simple'
    ? pick('/farmer', '/farmer/today', '/farmer/plan', '/farmer/doctor')
    : pick('/farmer', '/farmer/today', '/farmer/doctor', '/farmer/sell');
  const rest = nav.filter((n) => !bottom.some((b) => b.to === n.to));
  const restActive = rest.some((n) => loc.pathname.startsWith(n.to));
  const help = pick('/farmer/help').map((n) => ({ ...n, badge: unreadAdvisories }));
  const dockItems = s.farmerMode === 'simple'
    ? [...pick('/farmer', '/farmer/today', '/farmer/plan', '/farmer/doctor'), ...help]
    : [...pick('/farmer', '/farmer/plan', '/farmer/doctor', '/farmer/sell'), ...help];
  return (
    <div data-macos-portal={macosPortal ? 'true' : 'false'} className="farmer-experience relative min-h-screen">
      <FarmerAtmosphere />
      <SkipToMain />
      <MessagePopup />
      <FarmerTour />
      <header className="farmer-header glass-bar sticky top-0 z-40">
        <div className="page-shell flex h-[64px] items-center justify-between gap-2.5 sm:gap-4">
          <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
            <BackButton />
            {macosPortal && <MacNavPills />}
            <Link to="/" aria-label={T('প্রথম পাতা', 'Home page')} className="shrink-0"><span className="hidden sm:block"><BrandMark /></span><span className="sm:hidden"><BrandMark compact size={38} /></span></Link>
            {upazila && (
              <div className="hidden 2xl:flex shrink-0 items-center gap-1.5 rounded-full border border-primary-200/70 bg-primary-50/80 px-2.5 py-1 text-[11.5px] font-semibold text-primary-900 shadow-2xs backdrop-blur-xs">
                <span className="telemetry-pulse shrink-0" />
                <span className="truncate max-w-[125px]">{L(upazila.name)}, {L(upazila.district)}</span>
                <span className="text-primary-300">·</span>
                <span className="tabular font-bold">{num(weather?.tmax ? Math.round(weather.tmax) : 23, s.lang)}°C</span>
              </div>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2 xl:gap-2.5">
            <ChakraAgent role="farmer" />
            <MacPortalToggle className="hidden min-[1800px]:inline-flex" />
            <button
              type="button"
              onClick={openCommandPalette}
              className="hidden h-9 w-9 sm:h-10 sm:w-auto items-center justify-center gap-1.5 rounded-xl border border-border bg-white px-2.5 text-[13px] font-medium text-ink/80 shadow-2xs transition-all duration-200 hover:scale-105 hover:bg-primary-50 hover:text-primary-800 active:scale-95 md:inline-flex cursor-pointer shrink-0"
              aria-label={T('খুঁজুন (Cmd+K)', 'Search (Cmd+K)')}
              title={T('খুঁজুন (Cmd+K)', 'Search (Cmd+K)')}
            >
              <Search size={16} className="text-primary-700 shrink-0" />
              <span className="hidden text-muted font-normal text-[12.5px]">{T('খুঁজুন', 'Search')}</span>
              <kbd className="hidden items-center rounded border border-border/80 bg-black/[0.04] px-1.5 py-0.5 text-[10px] font-bold text-muted">
                ⌘K
              </kbd>
            </button>
            <button type="button" onClick={() => startFarmerTour()} data-tour="tour-btn"
              className="grid h-9 w-9 sm:h-10 sm:w-10 place-items-center rounded-xl border border-border bg-white text-ink/75 shadow-2xs transition-all duration-200 hover:scale-105 hover:bg-primary-50 hover:text-primary-800 active:scale-95 shrink-0"
              aria-label={T('গাইড মোড · অ্যাপের পুরো সফর', 'Guide Mode · Full App Tour')}
              title={T('গাইড মোড: অ্যাপের পুরো সফর', 'Guide Mode: Tour of the whole app')}>
              <Compass size={18} className="text-primary-700" />
            </button>
            {/* Signed in: the real inbox. Otherwise the sample officer's messages. */}
            {inbox.on ? <span data-tour="bell"><InboxBell /></span> : <button type="button" onClick={() => navigate('/farmer/help')} data-tour="bell"
              className={`relative grid h-9 w-9 sm:h-10 sm:w-10 place-items-center rounded-xl border bg-white transition-all duration-200 hover:scale-105 active:scale-95 shadow-2xs shrink-0 ${unreadAdvisories > 0 ? 'border-red-200 text-red-600 shadow-[0_0_14px_rgba(220,38,38,0.25)] hover:bg-red-50/50' : 'border-border text-ink/75 hover:bg-primary-50'}`}
              aria-label={unreadAdvisories ? T(`কর্মকর্তার ${num(unreadAdvisories, 'bn')}টি নতুন বার্তা`, `${unreadAdvisories} new messages from your officer`) : T('কর্মকর্তার বার্তা', 'Messages from your officer')}>
              <Bell size={18} className={unreadAdvisories > 0 ? 'animate-[drift_3s_ease-in-out_infinite]' : ''} />
              {unreadAdvisories > 0 && (
                <span className="pulse-ring absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1 text-[11px] font-bold text-white shadow-sm">
                  {T(num(unreadAdvisories, 'bn'), String(unreadAdvisories))}
                </span>
              )}
            </button>}
            <div className="hidden lg:block shrink-0"><AccountMenu /></div>
            <div data-tour="lang" className="shrink-0"><LangToggle /></div>
            <NavLink to="/farmer/profile" className={({ isActive }) => `hidden h-10 items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 text-[14px] font-semibold text-white transition-all duration-200 hover:scale-[1.02] active:scale-[0.98] min-[1800px]:inline-flex shrink-0 ${isActive ? 'bg-primary-700 shadow-sm' : 'bg-primary-950 hover:bg-primary-900 shadow-2xs'}`}><UserRound size={16} />{T('আমার প্রোফাইল', 'My profile')}</NavLink>
          </div>
        </div>
        <nav data-tour="nav" className="farmer-desktop-nav hidden border-t border-border lg:block" aria-label={T('কৃষকের পাতা', 'Farmer pages')}>
          <div className="relative page-shell">
            {navCanScrollLeft && (
              <>
                <button
                  type="button"
                  onClick={() => scrollNav('left')}
                  aria-label={T('বামে স্ক্রোল করুন', 'Scroll left')}
                  className="absolute left-1 top-1/2 -translate-y-1/2 z-20 grid h-7 w-7 place-items-center rounded-full bg-white/95 text-primary-900 shadow-sm ring-1 ring-black/10 hover:bg-primary-50 active:scale-95 transition-all cursor-pointer"
                >
                  <ChevronLeft size={15} />
                </button>
                <div className="pointer-events-none absolute left-0 top-0 bottom-0 w-8 bg-gradient-to-r from-canvas via-canvas/80 to-transparent z-10" />
              </>
            )}
            <div ref={tabs} className="hide-scrollbar relative flex gap-1 overflow-x-auto py-1.5 scroll-smooth">
              <span ref={hoverRef} aria-hidden="true" className="nav-hover-ind !rounded-xl opacity-0" />
              <span ref={pillRef} aria-hidden="true" className="nav-pill-liquid !rounded-xl opacity-0" />
              {nav.map((n, i) => (
                <Fragment key={n.to}>
                {n.stage && n.stage !== nav[i - 1]?.stage && i > 0 && (
                  <span aria-hidden="true" className="flex shrink-0 select-none items-center gap-1.5 self-center pl-2 pr-1 text-[11.5px] font-semibold text-primary-800/75">
                    <span className="h-4 w-px bg-primary-800/15" />{L(NAV_STAGES[n.stage])}
                  </span>
                )}
                <NavLink to={n.to} end={n.end}
                  className={({ isActive }) => `group relative z-[2] isolate flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-[14px] font-semibold transition-[color,transform] duration-200 active:scale-[.98] ${isActive ? 'text-white' : 'text-ink/70 hover:text-primary-800'}`}>
                  {({ isActive }) => (
                    <>
                      <n.icon size={16} className={`transition-transform duration-300 ease-[var(--ease-spring)] ${isActive ? 'text-paddy-300' : 'group-hover:scale-110'}`} />
                      {/* ten pages in a 1200 px row: the short names on smaller laptops, the two longest shortened above */}
                      <span className="xl:hidden">{n.short ?? n.label}</span>
                      <span className="hidden xl:inline">{n.mid ?? n.label}</span>
                    </>
                  )}
                </NavLink>
                </Fragment>
              ))}
            </div>
            {navCanScrollRight && (
              <>
                <div className="pointer-events-none absolute right-0 top-0 bottom-0 w-10 bg-gradient-to-l from-canvas via-canvas/80 to-transparent z-10" />
                <button
                  type="button"
                  onClick={() => scrollNav('right')}
                  aria-label={T('ডানে স্ক্রোল করুন', 'Scroll right')}
                  className="absolute right-1 top-1/2 -translate-y-1/2 z-20 grid h-7 w-7 place-items-center rounded-full bg-white/95 text-primary-900 shadow-sm ring-1 ring-black/10 hover:bg-primary-50 active:scale-95 transition-all cursor-pointer"
                >
                  <ChevronRight size={15} />
                </button>
              </>
            )}
          </div>
        </nav>
      </header>
      <ScrollProgress />
      <PlaceholderBanner />
      <main id="main" tabIndex={-1} className={`page-shell relative scroll-mt-20 py-6 pb-36 outline-none lg:py-8 ${macosPortal ? 'lg:pb-28' : 'lg:pb-16'}`}>
        {s.offlineFailover && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-[13px] font-semibold text-amber-950" role="status">
            <span>{T('অফলাইন ফেইলওভার সিমুলেশন চালু (SIMULATED) — সংরক্ষিত আবহাওয়া ও লোকাল ইঞ্জিন চলছে', 'Offline Failover Simulation ON (SIMULATED) — running on saved copies & local engines')}</span>
          </div>
        )}
        <SavedCopyBadge className="mb-3" />
        {mine && !mine.field && <OwnFieldPrompt />}
        <FarmerFeatureArt />
        <PageOutlet />
      </main>
      <footer className="hidden border-t border-border lg:block">
        <div className={`page-shell flex items-center justify-between py-4 text-[13px] text-muted ${macosPortal ? 'pb-28' : ''}`}>
          <span>{T('সব সুপারিশ সিদ্ধান্ত নিতে সাহায্যের জন্য। চূড়ান্ত সিদ্ধান্তের আগে কৃষি কর্মকর্তার সঙ্গে কথা বলুন।', 'Recommendations help you decide. Talk to your agriculture officer before you commit.')}</span>
          <div className="pr-20">
            <ResetDemo />
          </div>
        </div>
      </footer>
      <nav data-tour="nav" className="farmer-mobile-nav fixed inset-x-3 bottom-0 z-50 lg:hidden" style={{ paddingBottom: 'max(.75rem, env(safe-area-inset-bottom))' }} aria-label={T('কৃষকের পাতা', 'Farmer pages')}>
        <div className="glass mx-auto grid max-w-lg grid-cols-5 rounded-[28px] border border-white/80 !bg-white/95 px-1.5 py-1.5 shadow-[0_16px_40px_-10px_rgba(13,38,20,0.38)] backdrop-blur-xl">
          {bottom.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `flex flex-col items-center gap-0.5 rounded-[22px] py-1 text-[11.5px] font-semibold transition-all duration-200 active:scale-95 ${isActive ? 'text-primary-950 font-bold' : 'text-ink/70 hover:text-ink'}`}>
              {({ isActive }) => (<><span className={`grid h-7 w-12 place-items-center rounded-full transition-all duration-350 ease-[cubic-bezier(.34,1.4,.64,1)] ${isActive ? 'scale-110 bg-primary-600/20 text-primary-800 shadow-[inset_0_1px_0_rgba(255,255,255,.9),0_2px_8px_-2px_rgba(67,134,58,0.35)]' : 'scale-100'}`}><n.icon size={19} /></span><span>{n.short ?? n.label}</span></>)}
            </NavLink>
          ))}
          <button type="button" onClick={() => setMore(true)} className={`relative flex flex-col items-center gap-0.5 rounded-[22px] py-1 text-[11.5px] font-semibold transition-all duration-200 active:scale-95 ${restActive ? 'text-primary-950 font-bold' : 'text-ink/70 hover:text-ink'}`} aria-haspopup="dialog" aria-expanded={more} aria-controls="farmer-more-dialog">
            <span className={`grid h-7 w-12 place-items-center rounded-full transition-all duration-350 ease-[cubic-bezier(.34,1.4,.64,1)] ${restActive ? 'scale-110 bg-primary-600/20 text-primary-800 shadow-[inset_0_1px_0_rgba(255,255,255,.9),0_2px_8px_-2px_rgba(67,134,58,0.35)]' : 'scale-100'}`}><Ellipsis size={19} /></span>
            <span>{T('আরও', 'More')}</span>
            {unreadAdvisories > 0 && <span className="absolute top-1 right-3 h-2 w-2 rounded-full bg-red-600 ring-2 ring-white" />}
          </button>
        </div>
      </nav>
      {more && <MoreSheet items={rest} onClose={() => setMore(false)} />}
      <MacPortalDock portal="farmer" items={dockItems} />
      <ScrollNavigator />
    </div>
  );
}
