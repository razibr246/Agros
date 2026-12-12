// Sign up: pick what you do, give the details that role needs, choose your upazila, set a password. Every account but
// a farmer's waits for that upazila's agriculture office to check it (engine/accounts.js). Bangla first.
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { UserRound, ShoppingBag, Users, Snowflake, Truck, Landmark, ChevronRight, ChevronLeft, Eye, EyeOff, ShieldCheck, Clock3, CheckCircle2, Info, Building2 } from 'lucide-react';
import BrandMark from '../../components/brand/BrandMark';
import Photo from '../../components/Photo';
import { LangToggle, BackButton } from '../../components/chrome';
import { Input, Select, Note, Button, Tags } from '../../components/ui';
import { useStore } from '../../store';
import { useAccounts } from '../../accounts/AccountsProvider';
import { ROLES, FIELD_RULES, passwordCheck, PASSWORD_PROBLEM, PASSWORD_MIN, PAYOUT_KINDS } from '../../engine/accounts';
import { getDivisions, getDistricts, getUpazilas } from '../../engine/bdGeo';
import { upazilaName } from '../../engine/upazilaIds';
import { PROJECT_NAME } from '../../config/brand';

export const ROLE_ICON = { farmer: UserRound, buyer: ShoppingBag, coop: Users, coldstore: Snowflake, driver: Truck, bank: Landmark };
const ERR = {
  name: { bn: 'নাম দিন (কমপক্ষে ২ অক্ষর)', en: 'Give a name (2 characters or more)' },
  phone: { bn: '০১ দিয়ে শুরু ১১ অঙ্কের মোবাইল নম্বর দিন', en: 'Give an 11-digit mobile number starting 01' },
  exists: { bn: 'এই নম্বরে এই ধরনের অ্যাকাউন্ট আগেই আছে; সাইন ইন করুন', en: 'This number already has this kind of account; sign in instead' },
  upazila: { bn: 'আপনার উপজেলা বেছে নিন', en: 'Choose your upazila' },
  nid: { bn: 'এনআইডি ১০, ১৩ বা ১৭ অঙ্কের', en: 'An NID has 10, 13 or 17 digits' },
  consent: { bn: 'শর্তে সম্মতি দিন', en: 'Agree to the terms' },
  payout: { bn: 'ওয়ালেটে ০১ দিয়ে শুরু ১১ অঙ্কের নম্বর; ব্যাংকে ৯–২০ অঙ্কের হিসাব নম্বর', en: 'A wallet needs an 11-digit number starting 01; a bank, a 9–20 digit account number' },
};

export default function Join() {
  const { T, L, s } = useStore();
  const { signup, mode } = useAccounts();
  const navigate = useNavigate();
  const [role, setRole] = useState(null);
  const [f, setF] = useState({ name: '', phone: '', nid: '', password: '', consent: false, payoutKind: '', payoutAccount: '' });
  const [geo, setGeo] = useState({ division: '', district: '', upazila: '' });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const [done, setDone] = useState(null);
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  const divisions = useMemo(() => getDivisions(), []);
  const districts = useMemo(() => (geo.division ? getDistricts(geo.division) : []), [geo.division]);
  const upazilas = useMemo(() => (geo.district ? getUpazilas(geo.district, geo.division) : []), [geo.district, geo.division]);
  const pw = passwordCheck(f.password, { phone: f.phone, name: f.name });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    const r = await signup({ ...f, role, upazila: geo.upazila, nid: f.nid || undefined, payoutKind: f.payoutKind || undefined, payoutAccount: f.payoutKind ? f.payoutAccount : undefined });
    setBusy(false);
    if (r.ok) setDone(r); else setErrors(r.errors ?? { form: r.message });
  };
  const errText = (k) => {
    const code = errors[k];
    if (!code) return null;
    if (k === 'password') return L(PASSWORD_PROBLEM[code] ?? PASSWORD_PROBLEM.short);
    if (FIELD_RULES[k]) return T(`${FIELD_RULES[k].bn} ঠিক নেই`, `Check the ${FIELD_RULES[k].en.toLowerCase()}`);
    return L(ERR[code] ?? ERR[k] ?? { bn: 'ঠিক নেই', en: 'Not right' });
  };
  return (
    <main className="grid min-h-screen lg:grid-cols-[1fr_1.05fr]">
      <div className="relative hidden h-screen overflow-hidden lg:sticky lg:top-0 lg:block lg:self-start">
        <Photo name="riceHarvest" fill sizes="50vw" priority />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(13,38,20,0)_40%,rgba(13,38,20,.82)_100%)]" />
        <div className="absolute inset-x-0 bottom-0 p-10 text-white">
          <p className="font-display max-w-md text-[28px] font-bold leading-tight">{T('ফসল মাঠ থেকে বাজারে যায় অনেক হাত ঘুরে। প্রতিটি হাত চেনে উপজেলা কৃষি অফিস।', 'A harvest passes through many hands on its way to market. The upazila agriculture office knows each one.')}</p>
        </div>
      </div>
      <div className="flex flex-col px-4 py-6 sm:px-10">
        <div className="flex items-center justify-between gap-3"><div className="flex min-w-0 items-center gap-2.5"><BackButton /><Link to="/" aria-label={T('প্রথম পাতা', 'Home')}><BrandMark /></Link></div><LangToggle /></div>
        <div className="mx-auto my-auto w-full max-w-[560px] py-10">
          {done ? <Done done={done} T={T} L={L} lang={s.lang} onSignIn={() => navigate('/login')} /> : !role ? (
            <>
              <h1 className="text-[32px] font-bold">{T(`${PROJECT_NAME}-এ যোগ দিন`, `Join ${PROJECT_NAME}`)}</h1>
              <p className="mt-2 text-[16px] leading-7 text-muted">{T('আপনি কী করেন বেছে নিন। কৃষকের অ্যাকাউন্ট সঙ্গে সঙ্গে চালু হয়; বাকিগুলো আপনার উপজেলা কৃষি অফিস যাচাই করে চালু করে।', 'Choose what you do. A farmer’s account opens at once; the others open once your upazila agriculture office has checked them.')}</p>
              <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
                {Object.entries(ROLES).map(([k, r]) => {
                  const Icon = ROLE_ICON[k];
                  return (
                    <button key={k} type="button" onClick={() => { setRole(k); setErrors({}); }} className="group flex items-start gap-3 rounded-2xl border border-border bg-white p-3.5 text-left transition hover:border-primary-400 hover:bg-primary-50">
                      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary-100 text-primary-800"><Icon size={20} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[16px] font-bold">{L(r)}</span>
                        <span className="block text-[13px] leading-5 text-muted">{L(r.does)}</span>
                        <span className={`mt-1.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-bold ${r.approval === 'none' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}`}>
                          {r.approval === 'none' ? <CheckCircle2 size={12} /> : <ShieldCheck size={12} />}
                          {r.approval === 'none' ? T('সঙ্গে সঙ্গে চালু', 'Opens at once') : T('অফিস যাচাই করবে', 'Office checks it')}
                        </span>
                      </span>
                      <ChevronRight size={18} className="mt-3 text-primary-600 transition group-hover:translate-x-0.5" />
                    </button>
                  );
                })}
              </div>
              <p className="mt-5 text-[14px] text-muted">{T('আগেই অ্যাকাউন্ট আছে?', 'Already have an account?')} <Link to="/login" className="font-bold text-primary-800 underline">{T('সাইন ইন', 'Sign in')}</Link></p>
            </>
          ) : (
            <form onSubmit={submit} noValidate className="space-y-4">
              <button type="button" onClick={() => setRole(null)} className="inline-flex items-center gap-1 text-[14px] font-semibold text-primary-800"><ChevronLeft size={16} />{T('অন্য ধরন', 'Another role')}</button>
              <h1 className="flex items-center gap-2.5 text-[28px] font-bold">{(() => { const I = ROLE_ICON[role]; return <I size={26} className="text-primary-700" />; })()}{T(`${ROLES[role].bn} হিসেবে যোগ দিন`, `Join as ${ROLES[role].en.toLowerCase()}`)}</h1>
              <Field err={errText('name')} label={T('পুরো নাম', 'Full name')}><Input value={f.name} onChange={set('name')} autoComplete="name" required /></Field>
              <Field err={errText('phone')} label={T('মোবাইল নম্বর', 'Mobile number')}><Input value={f.phone} onChange={set('phone')} inputMode="tel" autoComplete="tel" placeholder="01XXXXXXXXX" required /></Field>
              <div>
                <span className="mb-1 block text-[13.5px] font-semibold text-ink">{T('আপনার উপজেলা (এই অফিস অ্যাকাউন্ট যাচাই করবে)', 'Your upazila (its office checks the account)')}</span>
                <div className="grid gap-2 sm:grid-cols-3">
                  <Select aria-label={T('বিভাগ', 'Division')} value={geo.division} onChange={(e) => setGeo({ division: e.target.value, district: '', upazila: '' })}><option value="">{T('বিভাগ', 'Division')}</option>{divisions.map((d) => <option key={d.en} value={d.en}>{L(d)}</option>)}</Select>
                  <Select aria-label={T('জেলা', 'District')} value={geo.district} disabled={!geo.division} onChange={(e) => setGeo((g) => ({ ...g, district: e.target.value, upazila: '' }))}><option value="">{T('জেলা', 'District')}</option>{districts.map((d) => <option key={d.en} value={d.en}>{L(d)}</option>)}</Select>
                  <Select aria-label={T('উপজেলা', 'Upazila')} value={geo.upazila} disabled={!geo.district} onChange={(e) => setGeo((g) => ({ ...g, upazila: e.target.value }))}><option value="">{T('উপজেলা', 'Upazila')}</option>{upazilas.map((u) => <option key={u.id} value={u.id}>{L(u)}</option>)}</Select>
                </div>
                {errText('upazila') && <span className="mt-1 block text-[12.5px] font-semibold text-red-700" role="alert">{errText('upazila')}</span>}
              </div>
              {ROLES[role].fields.map((k) => (
                <Field key={k} err={errText(k)} label={L(FIELD_RULES[k])}>
                  <Input value={f[k] ?? ''} onChange={set(k)} inputMode={k === 'capacityT' || k === 'routingNo' ? 'numeric' : undefined} />
                </Field>
              ))}
              <div>
                <span className="mb-1 block text-[13.5px] font-semibold text-ink">{T('টাকা কোথায় পাবেন (ঐচ্ছিক; পরে বদলানো যায়)', 'Where you get paid (optional; can change later)')}</span>
                <div className="grid gap-2 sm:grid-cols-[0.8fr_1.2fr]">
                  <Select aria-label={T('পেমেন্টের ধরন', 'Payout method')} value={f.payoutKind} onChange={set('payoutKind')}><option value="">{T('পরে দেব', 'Later')}</option>{Object.entries(PAYOUT_KINDS).map(([k, p]) => <option key={k} value={k}>{L(p)}</option>)}</Select>
                  <Input aria-label={T('ওয়ালেট বা হিসাব নম্বর', 'Wallet or account number')} value={f.payoutAccount} onChange={set('payoutAccount')} disabled={!f.payoutKind} inputMode="numeric" placeholder={f.payoutKind === 'bank' ? T('ব্যাংক হিসাব নম্বর', 'Bank account number') : '01XXXXXXXXX'} />
                </div>
                {errText('payout') && <span className="mt-1 block text-[12.5px] font-semibold text-red-700" role="alert">{errText('payout')}</span>}
              </div>
              <Field err={errText('nid')} label={T('জাতীয় পরিচয়পত্র নম্বর (ঐচ্ছিক; অফিস যাচাইয়ে কাজে লাগে)', 'National ID number (optional; helps the office check)')}><Input value={f.nid} onChange={set('nid')} inputMode="numeric" /></Field>
              <Field err={errText('password')} label={T(`পাসওয়ার্ড (কমপক্ষে ${PASSWORD_MIN} অক্ষর; বাংলা বা ইংরেজি বাক্যও চলবে)`, `Password (${PASSWORD_MIN}+ characters; a Bangla or English phrase is fine)`)}>
                <div className="relative">
                  <Input type={show ? 'text' : 'password'} value={f.password} onChange={set('password')} autoComplete="new-password" className="pr-11" />
                  <button type="button" onClick={() => setShow(!show)} aria-label={show ? T('পাসওয়ার্ড লুকান', 'Hide password') : T('পাসওয়ার্ড দেখান', 'Show password')} className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted">{show ? <EyeOff size={18} /> : <Eye size={18} />}</button>
                </div>
                {f.password && (
                  <div className="mt-1.5" aria-live="polite">
                    <div className="flex gap-1">{[0, 1, 2, 3].map((i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${!pw.ok ? 'bg-red-200' : i < Math.max(1, pw.score) ? ['bg-amber-400', 'bg-lime-500', 'bg-emerald-500', 'bg-emerald-700'][Math.max(0, pw.score - 1)] : 'bg-border'}`} />)}</div>
                    <span className={`mt-1 block text-[12.5px] font-semibold ${pw.ok ? 'text-emerald-800' : 'text-red-700'}`}>{pw.ok ? T('চলবে', 'Good') : L(PASSWORD_PROBLEM[pw.problems[0]])}</span>
                  </div>
                )}
              </Field>
              <label className="flex items-start gap-2.5 text-[13.5px] leading-6">
                <input type="checkbox" checked={f.consent} onChange={set('consent')} className="mt-1 h-4 w-4 accent-primary-700" />
                <span>{T('আমি সম্মতি দিচ্ছি: উপজেলা কৃষি অফিস আমার দেওয়া তথ্য যাচাই করবে; ভুল তথ্যে অ্যাকাউন্ট বন্ধ হতে পারে। আমার মোবাইল ও এনআইডি অন্য কাউকে দেখানো হবে না।', 'I agree: the upazila agriculture office will check what I give here, and false details can close the account. My mobile number and NID are not shown to anyone else.')}</span>
              </label>
              {errText('consent') && <span className="block text-[12.5px] font-semibold text-red-700" role="alert">{errText('consent')}</span>}
              {errors.form && <Note tone="warn">{L(errors.form)}</Note>}
              <Button type="submit" loading={busy} className="w-full">{T('অ্যাকাউন্ট খুলুন', 'Create account')}</Button>
              <ModeNote mode={mode} T={T} />
            </form>
          )}
        </div>
      </div>
    </main>
  );
}

function Done({ done, T, L, lang, onSignIn }) {
  const pending = done.next === 'wait_for_office';
  return (
    <div className="rounded-3xl border border-border bg-white p-6">
      <span className={`grid h-14 w-14 place-items-center rounded-2xl ${pending ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-800'}`}>{pending ? <Clock3 size={28} /> : <CheckCircle2 size={28} />}</span>
      <h1 className="mt-4 text-[26px] font-bold">{pending ? T('আবেদন জমা হয়েছে', 'Application sent') : T('অ্যাকাউন্ট চালু', 'Account open')}</h1>
      {pending ? (
        <>
          <p className="mt-2 text-[15.5px] leading-7 text-muted">{T(`${upazilaName(done.account.upazila, 'bn')} উপজেলা কৃষি অফিস আপনার তথ্য যাচাই করবে। যাচাইয়ের আগে আপনি সাইন ইন করে দেখতে পারবেন, কিন্তু লেনদেন করতে পারবেন না।`, `The ${upazilaName(done.account.upazila, 'en')} upazila agriculture office will check your details. Until then you can sign in and look around, but not trade.`)}</p>
          <ol className="mt-4 space-y-2 text-[14px] leading-6">
            {[[T('আবেদন', 'Applied'), true], [T('অফিসের যাচাই', 'Office checks'), false], [T('চালু, লেনদেন শুরু', 'Open, start trading'), false]].map(([t, on], i) => (
              <li key={i} className="flex items-center gap-2.5"><span className={`grid h-6 w-6 place-items-center rounded-full text-[12px] font-bold ${on ? 'bg-primary-700 text-white' : 'bg-border text-muted'}`}>{i + 1}</span>{t}</li>
            ))}
          </ol>
        </>
      ) : <p className="mt-2 text-[15.5px] leading-7 text-muted">{T('এখন মোবাইল নম্বর আর পাসওয়ার্ড দিয়ে সাইন ইন করুন।', 'Sign in now with your mobile number and password.')}</p>}
      <div className="mt-4 flex items-center gap-2 rounded-xl bg-paper p-3 text-[13px] text-muted ring-1 ring-border"><Building2 size={16} />{T('অ্যাকাউন্ট নম্বর', 'Account no.')} <span className="font-mono font-bold text-ink">{done.account.id}</span></div>
      <Button className="mt-5 w-full" onClick={onSignIn}>{T('সাইন ইন', 'Sign in')}</Button>
    </div>
  );
}

function Field({ err, label, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[13.5px] font-semibold text-ink">{label}</span>
      {children}
      {err && <span className="mt-1 block text-[12.5px] font-semibold text-red-700" role="alert">{err}</span>}
    </label>
  );
}

export function ModeNote({ mode, T }) {
  if (mode === 'live') return <p className="flex items-center gap-1.5 text-[12.5px] text-muted"><ShieldCheck size={14} />{T('সুরক্ষিত সার্ভারে সংরক্ষিত; পাসওয়ার্ড শুধু scrypt হ্যাশ হিসেবে।', 'Kept on the secure server; the password only as a scrypt hash.')}</p>;
  return (
    <div className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-[12.5px] leading-5 text-amber-950 ring-1 ring-amber-200">
      <Info size={15} className="mt-0.5 shrink-0" />
      <span>{T('এই সার্ভারে এখনো ডেটাবেস নেই: অ্যাকাউন্ট শুধু এই ব্রাউজারে থাকে (পাসওয়ার্ড নয়, শুধু PBKDF2 হ্যাশ)। ডেটাবেস যুক্ত হলে একই নিয়মে সার্ভারে থাকবে।', 'This server has no database yet: the account stays in this browser only (never the password, only a PBKDF2 hash). With a database connected, the same rules keep it on the server.')}</span>
    </div>
  );
}
