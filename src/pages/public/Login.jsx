import { Fragment, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronRight, Building2, ShieldCheck, UserRound, Info, MapPinned, UserPlus, ShoppingBag, Landmark, KeyRound, CheckCircle2, Clock } from 'lucide-react';
import BrandMark from '../../components/brand/BrandMark';
import Photo from '../../components/Photo';
import { Segmented } from '../../components/ui';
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
import { usePostHarvest } from '../../context/PostHarvestContext';
import { getDivisions, getDistricts, getUpazilas } from '../../engine/bdGeo';

export default function Login() {
  const { s, dispatch, T, L, farmers } = useStore();
  const { buyers, selectBuyer, createBuyerAccount } = usePostHarvest();
  const [role, setRole] = useState('farmer');
  const [signup, setSignup] = useState(false);
  const [buyerForm, setBuyerForm] = useState({ name: '', city: 'Dhaka', phone: '' });
  const [authMode, setAuthMode] = useState('register');
  const [authRole, setAuthRole] = useState('buyer');
  const [authForm, setAuthForm] = useState({ name: '', org: '', phone: '', nid: '', password: '', division: 'Dhaka', district: 'Dhaka', upazila: 'Dhamrai', payoutProvider: 'bkash', payoutAccount: '', consent: true });
  const [authIdentifier, setAuthIdentifier] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authMsg, setAuthMsg] = useState('');
  const [pendingQueue, setPendingQueue] = useState(() => {
    try { return JSON.parse(localStorage.getItem('agros_pending_accounts') || '[]'); } catch { return []; }
  });
  const divisions = getDivisions();
  const districts = getDistricts(authForm.division);
  const upazilas = getUpazilas(authForm.district, authForm.division);
  const submitAuth = async (e) => {
    e.preventDefault();
    setAuthMsg('');
    const needsApproval = ['coop', 'storage', 'bank', 'officer'].includes(authRole);
    try {
      const r = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(
          authMode === 'register'
            ? { action: 'register', role: authRole, name: authForm.name, organization: authForm.org, phone: authForm.phone, nid: authForm.nid, password: authForm.password, division: authForm.division, district: authForm.district, upazila: authForm.upazila, payoutProvider: authForm.payoutProvider, payoutAccount: authForm.payoutAccount || authForm.phone, consent: authForm.consent }
            : { action: 'login', identifier: authIdentifier, password: authPassword },
        ),
      });
      const js = await r.json().catch(() => ({}));
      if (r.ok && js.ok) {
        if (js.needsAdminApproval) {
          const next = [js.user, ...pendingQueue.filter((x) => x.id !== js.user.id)];
          setPendingQueue(next);
          try { localStorage.setItem('agros_pending_accounts', JSON.stringify(next)); } catch { /* noop */ }
          setAuthMsg(T(`অ্যাকাউন্ট (${js.user.id}) অ্যাডমিন অনুমোদনের অপেক্ষায় (PENDING_REVIEW)।`, `Account ${js.user.id} created — PENDING_REVIEW until admin approves.`));
        } else {
          setAuthMsg(T(`স্বাগতম ${js.user.name} (${js.user.id})! সেশন সক্রিয় হয়েছে।`, `Welcome ${js.user.name} (${js.user.id}) — session active!`));
        }
        return;
      }
      if (js.error) { setAuthMsg(js.error); return; }
    } catch { /* offline fallback below */ }
    if (authMode === 'register') {
      const id = `${authRole.slice(0, 4).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;
      const rec = { id, name: authForm.name, role: authRole, status: needsApproval ? 'PENDING_REVIEW' : 'ACTIVE', division: authForm.division, district: authForm.district, upazila: authForm.upazila, payoutProvider: authForm.payoutProvider };
      if (needsApproval) {
        const next = [rec, ...pendingQueue];
        setPendingQueue(next);
        try { localStorage.setItem('agros_pending_accounts', JSON.stringify(next)); } catch { /* noop */ }
        setAuthMsg(T(`অফলাইন মোড: ${id} অ্যাডমিন অ্যাপ্রুভালের জন্য জমা হয়েছে।`, `Offline mode: ${id} queued for Admin Approval (PENDING_REVIEW).`));
      } else {
        setAuthMsg(T(`অ্যাকাউন্ট ${id} সক্রিয় হয়েছে!`, `Account ${id} activated!`));
      }
    }
  };
  const approvePending = async (userId, action = 'approve') => {
    try {
      await fetch('/api/auth', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, userId }) });
    } catch { /* offline */ }
    const next = pendingQueue.map((u) => (u.id === userId ? { ...u, status: action === 'approve' ? 'ACTIVE' : 'REJECTED' } : u));
    setPendingQueue(next);
    try { localStorage.setItem('agros_pending_accounts', JSON.stringify(next)); } catch { /* noop */ }
  };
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
          <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-bold uppercase tracking-wide text-emerald-900">
                {T('১-ক্লিক জাজ ডেমো (JUDGE-01)', '1-Click Judge Quick-Launch (JUDGE-01)')}
              </span>
              <span className="rounded-full bg-emerald-700 px-2 py-0.5 text-[10px] font-bold text-white">
                {T('তাৎক্ষণিক প্রবেশ', 'Instant Access')}
              </span>
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <button type="button" onClick={() => { if (heroes[0]) enterFarmer(heroes[0].id); else navigate('/farmer'); }} className="rounded-xl border border-emerald-300 bg-white px-2.5 py-2 text-left text-[12px] font-bold text-emerald-950 transition hover:bg-emerald-100 cursor-pointer">
                {T('কৃষক ডেস্ক', 'Farmer Suite')}
              </button>
              <button type="button" onClick={() => navigate('/officer/exchange')} className="rounded-xl border border-emerald-300 bg-white px-2.5 py-2 text-left text-[12px] font-bold text-emerald-950 transition hover:bg-emerald-100 cursor-pointer">
                {T('অফিসার এক্সচেঞ্জ', 'Officer Exchange')}
              </button>
              <button type="button" onClick={() => navigate('/buyer')} className="rounded-xl border border-emerald-300 bg-white px-2.5 py-2 text-left text-[12px] font-bold text-emerald-950 transition hover:bg-emerald-100 cursor-pointer">
                {T('ক্রেতা ও ক্রেডিট', 'Buyer & Credit')}
              </button>
              <button type="button" onClick={() => navigate('/officer/ministry')} className="rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-2 text-left text-[12px] font-bold text-amber-950 transition hover:bg-amber-100 cursor-pointer">
                {T('মন্ত্রণালয় ও রোল', 'Ministry Admin')}
              </button>
            </div>
          </div>
          <p className="mt-2 text-[16px] leading-7 text-muted">{T('মোবাইল নম্বর ও পাসওয়ার্ড দিয়ে সাইন ইন করুন, অথবা নিচের নমুনা অ্যাকাউন্টগুলোর একটি খুলুন।', 'Sign in with your mobile number and password, or open one of the sample accounts below.')}</p>
          <div className="mt-5"><PasswordSignIn /></div>
          <div className="mt-5">
            <Auth0LoginCard role={role} />
          </div>
          <Segmented className="mt-2 grid w-full grid-cols-3" value={role} onChange={setRole}
            options={[
              { value: 'farmer', icon: UserRound, label: T('আমি কৃষক', 'I am a farmer') },
              { value: 'officer', icon: ShieldCheck, label: T('কৃষি কর্মকর্তা', 'Officer') },
              { value: 'buyer', icon: ShoppingBag, label: T('আমি ক্রেতা', 'Customer / Buyer') },
            ]} />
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
          ) : (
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
          )}
          <div className="mt-6 rounded-2xl border border-primary-200 bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[15px] font-bold text-primary-950">
                <KeyRound size={17} className="text-primary-700" />
                {T('নিরাপদ অ্যাকাউন্ট, ব্যাংক/ওয়ালেট ও অ্যাডমিন অ্যাপ্রুভাল', 'Secure Account (Phone, NID, Bank/Wallet) & Admin Approval')}
              </div>
              <div className="flex gap-1.5 text-[12px]">
                <button type="button" onClick={() => setAuthMode('register')} className={`rounded-lg px-2.5 py-1 font-bold cursor-pointer ${authMode === 'register' ? 'bg-primary-700 text-white' : 'bg-canvas text-muted'}`}>{T('নিবন্ধন', 'Register')}</button>
                <button type="button" onClick={() => setAuthMode('login')} className={`rounded-lg px-2.5 py-1 font-bold cursor-pointer ${authMode === 'login' ? 'bg-primary-700 text-white' : 'bg-canvas text-muted'}`}>{T('পাসওয়ার্ড লগইন', 'Password Login')}</button>
              </div>
            </div>
            <form onSubmit={submitAuth} className="space-y-2.5 text-[13px]">
              {authMode === 'register' ? (
                <>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    <select value={authRole} onChange={(e) => setAuthRole(e.target.value)} className="h-9 rounded-xl border border-border bg-canvas px-2 font-semibold">
                      <option value="farmer">{T('কৃষক (তাৎক্ষণিক)', 'Farmer (Instant)')}</option>
                      <option value="buyer">{T('ক্রেতা (তাৎক্ষণিক)', 'Buyer (Instant)')}</option>
                      <option value="driver">{T('ড্রাইভার (তাৎক্ষণিক)', 'Driver (Instant)')}</option>
                      <option value="coop">{T('কো-অপ (অ্যাপ্রুভাল লাগবে)', 'Co-op (Admin Approval)')}</option>
                      <option value="storage">{T('হিমাগার (অ্যাপ্রুভাল লাগবে)', 'Cold Storage (Admin Approval)')}</option>
                      <option value="bank">{T('ব্যাংক ডেস্ক (অ্যাপ্রুভাল লাগবে)', 'Bank Desk (Admin Approval)')}</option>
                    </select>
                    <input value={authForm.name} onChange={(e) => setAuthForm((f) => ({ ...f, name: e.target.value }))} placeholder={T('পূর্ণ নাম', 'Full Name')} className="h-9 rounded-xl border border-border px-2.5" required />
                    <input value={authForm.phone} onChange={(e) => setAuthForm((f) => ({ ...f, phone: e.target.value }))} placeholder={T('মোবাইল (01XXXXXXXXX)', 'Mobile (01XXXXXXXXX)')} className="h-9 rounded-xl border border-border px-2.5" required />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <select value={authForm.division} onChange={(e) => setAuthForm((f) => ({ ...f, division: e.target.value, district: '', upazila: '' }))} className="h-9 rounded-xl border border-border bg-canvas px-2">
                      {divisions.map((d) => <option key={d.en} value={d.en}>{s.lang === 'bn' ? d.bn : d.en}</option>)}
                    </select>
                    <select value={authForm.district} onChange={(e) => setAuthForm((f) => ({ ...f, district: e.target.value, upazila: '' }))} className="h-9 rounded-xl border border-border bg-canvas px-2">
                      <option value="">{T('জেলা', 'District')}</option>
                      {districts.map((d) => <option key={d.en} value={d.en}>{s.lang === 'bn' ? d.bn : d.en}</option>)}
                    </select>
                    <select value={authForm.upazila} onChange={(e) => setAuthForm((f) => ({ ...f, upazila: e.target.value }))} className="h-9 rounded-xl border border-border bg-canvas px-2">
                      <option value="">{T('উপজেলা', 'Upazila')}</option>
                      {upazilas.map((u) => <option key={u.id} value={u.en}>{s.lang === 'bn' ? u.bn : u.en}</option>)}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    <input value={authForm.nid} onChange={(e) => setAuthForm((f) => ({ ...f, nid: e.target.value }))} placeholder={T('NID (১০/১৩/১৭ ডিজিট)', 'NID (10/13/17 digits)')} className="h-9 rounded-xl border border-border px-2.5" required />
                    <select value={authForm.payoutProvider} onChange={(e) => setAuthForm((f) => ({ ...f, payoutProvider: e.target.value }))} className="h-9 rounded-xl border border-border bg-canvas px-2">
                      <option value="bkash">bKash Wallet</option>
                      <option value="nagad">Nagad Wallet</option>
                      <option value="rocket">Rocket Wallet</option>
                      <option value="upay">Upay Wallet</option>
                      <option value="krishi_bank">Bangladesh Krishi Bank</option>
                      <option value="sonali_bank">Sonali Bank Agri</option>
                      <option value="ucb_agri">UCB Agri Desk</option>
                      <option value="brac_bank">BRAC Bank</option>
                      <option value="dbbl">Dutch-Bangla Bank</option>
                    </select>
                    <input type="password" minLength={8} value={authForm.password} onChange={(e) => setAuthForm((f) => ({ ...f, password: e.target.value }))} placeholder={T('পাসওয়ার্ড (৮+ অক্ষর)', 'Password (8+ chars)')} className="h-9 rounded-xl border border-border px-2.5" required />
                  </div>
                  <button type="submit" className="w-full rounded-xl bg-primary-700 py-2 text-[13.5px] font-bold text-white hover:bg-primary-800 cursor-pointer">
                    {['coop', 'storage', 'bank', 'officer'].includes(authRole)
                      ? T('নিবন্ধন ও অ্যাডমিন অ্যাপ্রুভালে পাঠান', 'Register & Submit for Admin Approval')
                      : T('নিরাপদ অ্যাকাউন্ট তৈরি করুন', 'Create Secure Account')}
                  </button>
                </>
              ) : (
                <div className="grid gap-2 sm:grid-cols-3">
                  <input value={authIdentifier} onChange={(e) => setAuthIdentifier(e.target.value)} placeholder={T('অ্যাকাউন্ট আইডি / মোবাইল', 'Account ID or Phone')} className="h-9 rounded-xl border border-border px-2.5" required />
                  <input type="password" value={authPassword} onChange={(e) => setAuthPassword(e.target.value)} placeholder={T('পাসওয়ার্ড', 'Password')} className="h-9 rounded-xl border border-border px-2.5" required />
                  <button type="submit" className="rounded-xl bg-primary-700 px-3 text-[13px] font-bold text-white cursor-pointer">{T('লগইন করুন', 'Sign In')}</button>
                </div>
              )}
              {authMsg && <p className="rounded-lg bg-primary-50 px-3 py-1.5 font-semibold text-primary-900">{authMsg}</p>}
            </form>
            {pendingQueue.length > 0 && (
              <div className="pt-2 border-t border-border space-y-1.5">
                <div className="flex items-center gap-1.5 text-[12px] font-bold text-amber-900">
                  <Clock size={13} />{T('অ্যাডমিন অ্যাপ্রুভাল কিউ (Co-op / Storage / Bank)', 'Admin Approval Queue (Co-op / Storage / Bank)')}
                </div>
                {pendingQueue.slice(0, 4).map((u) => (
                  <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-canvas px-3 py-1.5 text-[12px]">
                    <span className="font-semibold text-ink">{u.name} · <span className="font-mono">{u.id}</span> ({u.role}) · <b>{u.status}</b></span>
                    {u.status === 'PENDING_REVIEW' && (
                      <div className="flex gap-1.5">
                        <button type="button" onClick={() => approvePending(u.id, 'approve')} className="rounded-lg bg-emerald-700 px-2 py-0.5 font-bold text-white cursor-pointer">{T('অনুমোদন', 'Approve')}</button>
                        <button type="button" onClick={() => approvePending(u.id, 'reject')} className="rounded-lg border border-red-300 bg-white px-2 py-0.5 font-bold text-red-700 cursor-pointer">{T('বাতিল', 'Reject')}</button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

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
