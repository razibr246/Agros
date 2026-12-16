import { Fragment, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { SAMPLE_SELLERS } from '../../data/support/sample_shops';
import { dokan } from '../../shop/dokanStore';
import { ChevronRight, Building2, ShieldCheck, UserRound, Info, MapPinned, UserPlus, ShoppingBag, Landmark, Snowflake, Truck, Store } from 'lucide-react';
import BrandMark from '../../components/brand/BrandMark';
import Photo from '../../components/Photo';
import { LangToggle, BackButton } from '../../components/chrome';
import { useStore, demo } from '../../store';
import { UPAZILAS, placeLine } from '../../data/upazilas';
import { cropName, IRRIGATION } from '../../engine/crops';
import { num } from '../../engine/dates';
import { PROJECT_NAME } from '../../config/brand';
import registry from '../../data/fields/parcels.json';
import { LEVELS } from '../../data/stories';
import { bnDigits } from '../../engine/dates';
import FarmerAvatar from '../../components/brand/FarmerAvatar';
import Auth0LoginCard from '../../components/auth/Auth0LoginCard';
import CreateAccount from '../../components/land/CreateAccount';
import PasswordSignIn from '../../components/accounts/PasswordSignIn';
import SupplySamples from '../../components/supply/SupplySamples';
import { usePostHarvest } from '../../context/PostHarvestContext';
import { useAuth } from '../../auth/AuthProvider';

export default function Login() {
  const { s, dispatch, T, L, farmers } = useStore();
  const { buyers, selectBuyer, createBuyerAccount } = usePostHarvest();
  const auth0On = useAuth().isConfigured;
  const [role, setRole] = useState('farmer');
  const [signup, setSignup] = useState(false);
  const [buyerForm, setBuyerForm] = useState({ name: '', city: 'Dhaka', phone: '' });
  const navigate = useNavigate();
  // One sample farmer per upazila, each where that upazila's area alert is: Rahim in Purbapara, Deopara (tomato leaf
  // spot, Godagari) and Razib Miah in Chauhat village, Chauhat union (mustard aphids and a cold-hit seedbed, Dhamrai).
  // and, for the other five divisions, the story farmers (data/stories.js), each in a real village of their upazila.
  // Both lists run in the story level order: Dhaka, Rajshahi, Barishal, then the rest.
  const heroes = LEVELS.map((l) => farmers.find((f) => f.id === l.live)).filter(Boolean);
  const enterFarmer = (id) => { dispatch({ type: 'chooseFarmer', id }); navigate('/farmer'); };
  const where = (h) => {
    const u = demo.unions.find((x) => x.id === h.union);
    return T(`গ্রাম ${h.villageBn}, ${u.full.bn}, ${placeLine(UPAZILAS[u.upazila], 'bn')}`, `${h.village} village, ${u.full.en}, ${placeLine(UPAZILAS[u.upazila], 'en')}`);
  };
  // What the upazila office already has on record for this farmer: every field, before they ever open the app.
  const landLine = (h) => {
    const mine = registry.parcels.filter((p) => p.owner === h.id);
    const dec = mine.reduce((a, p) => a + p.area_dec, 0);
    return mine.length > 1
      ? T(`উপজেলা অফিসে ${num(mine.length, 'bn')}টি জমি নিবন্ধিত, মোট ${num(dec / 33, 'bn', { dp: 1 })} বিঘা; প্রতিটি উপগ্রহে দেখা যায়`, `${mine.length} fields registered with the upazila office, ${num(dec / 33, 'en', { dp: 1 })} bigha; each watched by satellite`)
      : T(`${num(h.area_dec / 33, 'bn', { dp: 1 })} বিঘা জমি, গতবার ${cropName(h.last_crop, 'bn')}, সেচ ${IRRIGATION[h.irrigation].bn}`, `${num(h.area_dec / 33, 'en', { dp: 1 })} bigha, last grew ${cropName(h.last_crop, 'en').toLowerCase()}, ${IRRIGATION[h.irrigation].en.toLowerCase()}`);
  };
  const enterOfficer = (u) => { dispatch({ type: 'set', patch: { officerUpazila: u.id, officerUnion: u.defaultUnion } }); navigate('/officer/upazila'); };
  const row = 'group flex w-full items-center gap-3 rounded-2xl border p-3.5 text-left transition hover:border-primary-400 hover:bg-primary-50';
  return (
    <main className="grid min-h-screen lg:grid-cols-[1fr_1.05fr]">
      {/* The photo stays put (sticky, one screen tall) while the list of farmers and officers scrolls beside it. */}
      <div className="relative hidden h-screen overflow-hidden lg:sticky lg:top-0 lg:block lg:self-start">
        <Photo name="farmer" fill sizes="50vw" priority />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(13,38,20,.0)_45%,rgba(13,38,20,.8)_100%)]" />
        <Poem />
        <div className="absolute inset-x-0 bottom-0 p-10 text-white">
          <p className="font-display max-w-md text-[30px] font-bold leading-tight">{T('যিনি মাঠে আছেন, সিদ্ধান্ত তাঁর। আমরা শুধু হিসাবটা হাতের কাছে আনি।', 'The farmer in the field makes the call. We just put the working in their hands.')}</p>
        </div>
      </div>
      <div className="flex flex-col px-4 py-6 sm:px-10">
        <div className="flex items-center justify-between gap-3"><div className="flex min-w-0 items-center gap-2.5"><BackButton /><Link to="/" aria-label={T('প্রথম পাতা', 'Home')}><BrandMark /></Link></div><LangToggle /></div>
        <div className="mx-auto my-auto w-full max-w-[520px] py-10">
          <h1 className="text-[32px] font-bold">{T(`${PROJECT_NAME} খুলুন`, `Open ${PROJECT_NAME}`)}</h1>
          <p className="mt-2 text-[16px] leading-7 text-muted">{T('আপনার মোবাইল নম্বর ও পাসওয়ার্ড দিয়ে সাইন ইন করুন। অ্যাকাউন্ট না থাকলে এক মিনিটে খুলুন।', 'Sign in with your mobile number and password. No account yet? Making one takes a minute.')}</p>
          <div className="mt-5"><PasswordSignIn /></div>
          {auth0On && <div className="mt-4"><Auth0LoginCard role="farmer" /></div>}
          <details open className="group mt-8 rounded-2xl border border-border bg-white p-4 open:pb-5">
            <summary className="flex cursor-pointer list-none items-center gap-2 text-[15px] font-bold text-ink"><MapPinned size={18} className="text-primary-700" />{T('অ্যাকাউন্ট ছাড়া ঘুরে দেখুন', 'Look around without an account')}<span className="ml-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">{T('নমুনা মানুষ', 'Sample people')}</span><ChevronRight size={18} className="ml-auto transition group-open:rotate-90" /></summary>
            <p className="mt-2 text-[13.5px] leading-6 text-muted">{T('এখানকার কৃষক, ক্রেতা ও তাদের জমি বানানো নমুনা; আবহাওয়া, মাটি, দাম ও ফলনের তথ্য আসল। নিজের কাজ নিজের অ্যাকাউন্টে করুন।', 'The farmers, buyers and their fields here are invented samples; the weather, soil, price and yield data are real. Do your own work on your own account.')}</p>
          {/* Six roles in a 3 × 2 grid (2 columns on a narrow phone). Cold storage, truck driver and bank each have their
              own page (/coldstore, /driver, /bank); the other three sign in here. */}
          <div role="tablist" aria-label={T('আপনি কে', 'Who are you')} className="mt-4 grid w-full grid-cols-2 gap-1.5 rounded-2xl bg-black/[.05] p-1.5 shadow-inner sm:grid-cols-4">
            {[
              { value: 'farmer', icon: UserRound, label: T('আমি কৃষক', 'I am a farmer') },
              { value: 'officer', icon: ShieldCheck, label: T('কৃষি কর্মকর্তা', 'Officer') },
              { value: 'buyer', icon: ShoppingBag, label: T('আমি ক্রেতা', 'Customer / Buyer') },
              { value: 'seller', icon: Store, label: T('বিক্রেতা', 'Seller'), page: '/seller' },
              { value: 'coldstore', icon: Snowflake, label: T('হিমাগার', 'Cold storage'), page: '/coldstore' },
              { value: 'driver', icon: Truck, label: T('ট্রাক চালক', 'Truck driver'), page: '/driver' },
              { value: 'bank', icon: Landmark, label: T('ব্যাংক', 'Bank'), page: '/bank' },
            ].map((o) => (
              <button key={o.value} type="button" role="tab" aria-selected={role === o.value}
                onClick={() => setRole(o.value)}
                className={`flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-center text-[14px] font-semibold leading-tight transition-all duration-200 active:scale-[0.97] motion-reduce:transition-none ${role === o.value ? 'bg-white text-primary-800 shadow-sm ring-1 ring-black/5' : 'text-muted hover:bg-white/60 hover:text-ink'}`}>
                <o.icon size={16} className="shrink-0" />{o.label}
              </button>
            ))}
          </div>
          {role === 'farmer' && (
            <div className="mt-4 rounded-2xl border border-primary-200 bg-white p-4">
              <button type="button" onClick={() => setSignup(!signup)} aria-expanded={signup} className="flex w-full items-center gap-2 text-left text-[16px] font-bold text-primary-900"><UserPlus size={19} />{T('নতুন? নিজের অ্যাকাউন্ট খুলুন', 'New here? Create your own account')}<ChevronRight size={18} className={`ml-auto transition ${signup ? 'rotate-90' : ''}`} /></button>
              {signup && <div className="mt-3"><CreateAccount onDone={(acc) => { /* the app's farm pages need a sample farmer; take the one from the new account's upazila */ const lv = LEVELS.find((l) => l.upz === acc?.upazila); if (lv) dispatch({ type: 'chooseFarmer', id: lv.live }); navigate('/farmer/land'); }} /></div>}
            </div>
          )}
          {role === 'farmer' ? (
            <div className="mt-5 space-y-2.5">
              {heroes.map((h) => (
                <button key={h.id} type="button" onClick={() => enterFarmer(h.id)} className={`cv-auto ${row} ${h.id === s.farmerId ? 'border-primary-300 bg-white' : 'border-border bg-white'}`}>
                  <FarmerAvatar id={h.id} size={48} className="transition-transform duration-300 group-hover:scale-[1.06]" fallback={<span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-primary-100 text-[18px] font-bold text-primary-800">{L(h.name).slice(0, 1)}</span>} />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2 text-[16px] font-bold">{L(h.name)}{(() => { const lv = LEVELS.find((x) => x.live === h.id); return lv && <span className="rounded-full px-2.5 py-0.5 text-[11.5px] font-bold text-white shadow-2xs" style={{ background: `color-mix(in srgb, ${lv.tone} 78%, #0d2614)` }}>{T(`স্তর ${bnDigits(lv.n)} · ${lv.division.bn}`, `Level ${lv.n} · ${lv.division.en}`)}</span>; })()}</span>
                    <span className="block text-[13.5px] font-semibold leading-5 text-primary-800">{where(h)}</span>
                    <span className="block text-[13.5px] leading-5 text-muted">{landLine(h)}</span>
                  </span>
                  <ChevronRight size={20} className="text-primary-600 transition group-hover:translate-x-0.5" />
                </button>
              ))}
            </div>
          ) : role === 'officer' ? (
            <div className="mt-5 space-y-2.5">
              <button type="button" onClick={() => { const u = LEVELS.map((l) => UPAZILAS[l.upz]).find(Boolean); if (u) dispatch({ type: 'set', patch: { officerUpazila: u.id, officerUnion: u.defaultUnion } }); navigate('/officer/ministry'); }}
                className="group flex w-full items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-left transition hover:border-amber-400 hover:bg-amber-100">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-amber-200/70 text-amber-900"><Landmark size={21} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[16px] font-bold text-ink">{T('কৃষি মন্ত্রণালয় / DAE প্রধান কার্যালয় (নমুনা প্রশাসক)', 'Ministry of Agriculture / DAE head office (sample admin)')}</span>
                  <span className="block text-[13.5px] leading-5 text-muted">{T('৪৯৫ উপজেলায় কর্মকর্তা নিয়োগ, যাচাই ও বদলি', 'Appoint, verify and transfer officers in all 495 upazilas')}</span>
                </span>
                <ChevronRight size={20} className="text-amber-700" />
              </button>
              {LEVELS.map((l) => UPAZILAS[l.upz]).filter(Boolean).map((u) => (
                <button key={u.id} type="button" onClick={() => enterOfficer(u)} className="cv-auto group flex w-full items-center gap-3 rounded-2xl bg-primary-950 p-3.5 text-left text-white transition hover:bg-primary-900">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-white/10"><Building2 size={21} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[16px] font-bold">{L(u.officer)}</span>
                    <span className="block text-[13.5px] font-semibold leading-5 text-primary-100">{placeLine(u, s.lang)}</span>
                    <span className="block text-[13.5px] leading-5 text-primary-200">{T('উপজেলা কৃষি অফিসার — উপজেলার সব ইউনিয়ন ও গ্রাম', 'Upazila agriculture officer — every union and village')}</span>
                  </span>
                  <ChevronRight size={20} />
                </button>
              ))}
            </div>
          ) : role === 'buyer' ? (
            <div className="mt-5 space-y-3">
              <div className="rounded-2xl border border-primary-200 bg-white p-4">
                <button type="button" onClick={() => setSignup(!signup)} aria-expanded={signup} className="flex w-full items-center gap-2 text-left text-[16px] font-bold text-primary-900">
                  <UserPlus size={19} />{T('নতুন ক্রেতা অ্যাকাউন্ট খুলুন', 'New buyer? Create buyer account')}<ChevronRight size={18} className={`ml-auto transition ${signup ? 'rotate-90' : ''}`} />
                </button>
                {signup && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!buyerForm.name.trim()) return;
                      createBuyerAccount(buyerForm.name.trim(), buyerForm.city.trim(), buyerForm.phone.trim());
                      navigate('/buyer');
                    }}
                    className="mt-3 space-y-2.5"
                  >
                    <input value={buyerForm.name} onChange={(e) => setBuyerForm((p) => ({ ...p, name: e.target.value }))} placeholder={T('আপনার নাম / প্রতিষ্ঠানের নাম', 'Your name or business')} className="h-10 w-full rounded-xl border border-border px-3 text-[13.5px]" required />
                    <div className="grid grid-cols-2 gap-2">
                      <input value={buyerForm.city} onChange={(e) => setBuyerForm((p) => ({ ...p, city: e.target.value }))} placeholder={T('শহর / জেলা', 'City / District')} className="h-10 rounded-xl border border-border px-3 text-[13.5px]" />
                      <input value={buyerForm.phone} onChange={(e) => setBuyerForm((p) => ({ ...p, phone: e.target.value }))} placeholder="+88017..." className="h-10 rounded-xl border border-border px-3 text-[13.5px]" />
                    </div>
                    <button type="submit" className="w-full rounded-xl bg-primary-700 py-2.5 text-[14px] font-bold text-white hover:bg-primary-800 cursor-pointer">
                      {T('ক্রেতা হিসেবে প্রবেশ করুন', 'Create & Open Buyer Market')}
                    </button>
                  </form>
                )}
              </div>
              {buyers.map((b) => (
                <button key={b.id} type="button" onClick={() => { selectBuyer(b.id); navigate('/buyer'); }} className={`cv-auto ${row} border-border bg-white`}>
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-800"><ShoppingBag size={21} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[16px] font-bold text-ink">{L(b.name)}</span>
                    <span className="block text-[13.5px] font-semibold leading-5 text-primary-800">{L(b.type)}</span>
                    <span className="block text-[13px] text-muted">{L(b.city)} · {b.phone}</span>
                  </span>
                  <ChevronRight size={20} className="text-primary-600" />
                </button>
              ))}
            </div>
          ) : role === 'seller' ? (
            <div className="mt-4 space-y-3">
              <Link to="/seller" className="group flex items-center gap-3 rounded-2xl border border-primary-200 bg-white p-4 transition hover:border-primary-400 hover:shadow-md">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary-700 text-white"><Store size={20} /></span>
                <span className="min-w-0 flex-1"><span className="block text-[16px] font-bold text-primary-900">{T('বিক্রেতার ডেস্কে যান: দোকান খুলুন বা নমুনা দোকান দেখুন', 'Go to the seller desk: open a shop or look at a sample shop')}</span><span className="block text-[13px] text-muted">{T('বীজ, সার, বালাইনাশক, যন্ত্র, যন্ত্র ভাড়া আর নিত্যপণ্য — কৃষকের কাছে সরাসরি', 'Seed, fertiliser, crop protection, tools, machine hire and groceries — straight to farmers')}</span></span>
                <ChevronRight size={20} className="text-primary-700 transition group-hover:translate-x-0.5" />
              </Link>
              <p className="text-[13px] font-bold text-muted">{T('নমুনা দোকান — প্রতি উপজেলায় একটি', 'Sample shops — one in each upazila')}</p>
              {SAMPLE_SELLERS.map((x) => (
                <button key={x.id} type="button" onClick={() => { dokan.openSeller(x.id); navigate('/seller'); }} className={`cv-auto ${row} border-border bg-white`}>
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-800"><Store size={21} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[16px] font-bold text-ink">{L(x.name)}</span>
                    <span className="block text-[13.5px] font-semibold leading-5 text-primary-800">{L(UPAZILAS[x.upazila]?.name ?? { bn: x.upazila, en: x.upazila })}</span>
                    <span className="block text-[13px] text-muted">{T('বীজ, সার, বালাইনাশক, যন্ত্র, পশুখাদ্য ও নিত্যপণ্য', 'Seed, fertiliser, crop protection, tools, feed and groceries')}</span>
                  </span>
                  <ChevronRight size={20} className="text-primary-600" />
                </button>
              ))}
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              <Link to={`/${role}`} className="group flex items-center gap-3 rounded-2xl border border-primary-200 bg-white p-4 transition hover:border-primary-400 hover:shadow-md">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary-700 text-white">{role === 'coldstore' ? <Snowflake size={20} /> : role === 'driver' ? <Truck size={20} /> : <Landmark size={20} />}</span>
                <span className="min-w-0 flex-1"><span className="block text-[16px] font-bold text-primary-900">{role === 'coldstore' ? T('হিমাগারের পাতায় যান: সাইন ইন বা অ্যাকাউন্ট খুলুন', 'Go to the cold storage page: sign in or open an account') : role === 'driver' ? T('ট্রাক চালকের পাতায় যান: সাইন ইন বা অ্যাকাউন্ট খুলুন', 'Go to the truck driver page: sign in or open an account') : T('ব্যাংকের পাতায় যান: সাইন ইন বা অ্যাকাউন্ট খুলুন', 'Go to the bank page: sign in or open an account')}</span><span className="block text-[13px] text-muted">{T('নিজের অ্যাপ: ডেস্ক, কাগজপত্র ও যাচাই, নমুনা', 'Its own app: desk, papers and checks, samples')}</span></span>
                <ChevronRight size={20} className="text-primary-700 transition group-hover:translate-x-0.5" />
              </Link>
              <SupplySamples role={role} per={6} />
            </div>
          )}
          </details>
          <div className="mt-6 flex gap-2 rounded-xl bg-white p-3.5 text-[13.5px] leading-6 text-muted ring-1 ring-border"><Info size={17} className="mt-0.5 shrink-0" />{T('উপজেলা কৃষি অফিসারদের নাম আসল, কিন্তু কৃষকের জমি, অনুরোধ আর সব সংখ্যা নমুনা তথ্য — কোনো অফিসের আসল কাজের হিসাব নয়। নিজে খোলা অ্যাকাউন্ট লেনদেনের আগে আপনার উপজেলা অফিস যাচাই করে।', 'The upazila agriculture officers’ names are real, but the farmers’ fields, the requests and every number are sample data, not any office’s real work. Accounts you create yourself are checked by your upazila office before they can trade.')}</div>
        </div>
      </div>
    </main>
  );
}

// Jibanananda Das, "Abar asibo phire" (Ruposhi Bangla): the poet's Kartik and its new rice, the season this app plans
// for. It sits on a small frosted card in the sky at the top right, clear of the farmer whatever the window's shape,
// and follows the app's language (the Bangla original, or an English translation). The words rise in one by one each
// time it appears; with reduced motion they are simply there.
const POEM = {
  bn: { lines: ['আবার আসিব ফিরে ধানসিড়িটির তীরে — এই বাংলায়', 'হয়তো মানুষ নয় — হয়তো বা শঙ্খচিল শালিখের বেশে;', 'হয়তো ভোরের কাক হয়ে এই কার্তিকের নবান্নের দেশে', 'কুয়াশার বুকে ভেসে একদিন আসিব এ কাঁঠাল-ছায়ায়;'],
    by: '— জীবনানন্দ দাশ, “আবার আসিব ফিরে”, রূপসী বাংলা' },
  en: { lines: ['I will come back to the Dhansiri’s banks — to this Bengal,', 'perhaps not as a man — perhaps as a kite or a myna;', 'perhaps as a crow at dawn, to this land of Kartik’s new rice,', 'drifting on the mist one day into this jackfruit shade;'],
    by: '— Jibanananda Das, “Abar Ashibo Phire”, Ruposhi Bangla (translation: Agros)' },
};
function Poem() {
  const { s } = useStore();
  const p = POEM[s.lang] ?? POEM.en;
  let k = 0;
  return (
    // The wrapper does the placing: .glass sets position: relative, which would cancel absolute on the card itself.
    <div className="absolute right-5 top-5 w-[min(22rem,45%)] xl:right-8 xl:top-8">
    <figure key={s.lang} lang={s.lang} className="glass lite rounded-[22px] px-5 py-4">
      <blockquote className={`font-display text-[#3b2a1c] ${s.lang === 'bn' ? 'text-[14.5px] leading-[1.7] xl:text-[16px]' : 'text-[13.5px] italic leading-[1.55] xl:text-[15px]'} font-semibold`}>
        {p.lines.map((line) => (
          <span key={line} className="block [text-wrap:balance]">
            {/* Real spaces between the word spans, so the poem copies and reads aloud as words. */}
            {line.split(' ').map((w, i) => <Fragment key={`${k}`}>{i > 0 && ' '}<span className="word" style={{ '--wd': `${250 + 55 * k++}ms` }}>{w}</span></Fragment>)}
          </span>
        ))}
      </blockquote>
      <figcaption className="word mt-2.5 text-[12px] font-semibold leading-4 text-[#5b4632]" style={{ '--wd': `${350 + 55 * k}ms` }}>{p.by}</figcaption>
    </figure>
    </div>
  );
}
