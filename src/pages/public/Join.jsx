// Sign up: pick one of five kinds of account (farmer, cold storage owner, buyer, truck driver, bank), then fill the
// form a government service asks for: identity as on the NID, contact (mobile checked by a one-time code, email or
// Gmail optional), address down to the union and post code, the role's own papers, how to be paid, a password.
// Every field is checked as it is typed (engine/accounts.js). A farmer's account opens at once; the others wait for
// that upazila's agriculture office. Each account gets a member code and QR (engine/memberCode.js). Bangla first.
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import QRCode from 'qrcode';
import { UserRound, ShoppingBag, Users, Snowflake, Truck, Landmark, ChevronRight, ChevronLeft, Eye, EyeOff, ShieldCheck, Clock3, CheckCircle2, Info, IdCard, Phone, MapPin, FileCheck2, Wallet, KeyRound, Send, Download, QrCode } from 'lucide-react';
import BrandMark from '../../components/brand/BrandMark';
import Photo from '../../components/Photo';
import { LangToggle, BackButton } from '../../components/chrome';
import { Input, Select, Note, Button } from '../../components/ui';
import { useStore } from '../../store';
import { useAccounts } from '../../accounts/AccountsProvider';
import { ROLES, SIGNUP_ROLES, FIELD_RULES, ID_FIELDS, GENDERS, validateSignup, otpCheck, OTP_TTL_MS, passwordCheck, PASSWORD_PROBLEM, PASSWORD_MIN, PAYOUT_KINDS } from '../../engine/accounts';
import { memberQrText, readMemberCode } from '../../engine/memberCode';
import { getDivisions, getDistricts, getUpazilas } from '../../engine/bdGeo';
import { upazilaName } from '../../engine/upazilaIds';
import { PROJECT_NAME } from '../../config/brand';

export const ROLE_ICON = { farmer: UserRound, buyer: ShoppingBag, coop: Users, coldstore: Snowflake, driver: Truck, bank: Landmark };
const ERR = {
  name: { bn: 'নাম দিন (কমপক্ষে ২ অক্ষর)', en: 'Give a name (2 characters or more)' },
  nameEn: { bn: 'ইংরেজি অক্ষরে নাম দিন, এনআইডির মতো', en: 'Give the name in English letters, as on the NID' },
  guardian: { bn: 'পিতা বা স্বামীর নাম দিন', en: 'Give the father’s or husband’s name' },
  dob: { bn: 'সঠিক জন্মতারিখ দিন', en: 'Give a real date of birth' },
  age: { bn: 'অ্যাকাউন্ট খুলতে বয়স ১৮ বছর বা বেশি হতে হবে', en: 'You must be 18 or older to open an account' },
  gender: { bn: 'একটি বেছে নিন', en: 'Choose one' },
  phone: { bn: '০১৩–০১৯ দিয়ে শুরু ১১ অঙ্কের মোবাইল নম্বর দিন', en: 'Give an 11-digit mobile number starting 013–019' },
  exists: { bn: 'এই নম্বরে এই ধরনের অ্যাকাউন্ট আগেই আছে; সাইন ইন করুন', en: 'This number already has this kind of account; sign in instead' },
  email: { bn: 'ইমেইল ঠিক নেই (যেমন name@gmail.com)', en: 'This email is not right (e.g. name@gmail.com)' },
  gmail: { bn: 'জিমেইলের নাম ৬–৩০ অক্ষর: ইংরেজি অক্ষর, সংখ্যা বা ডট; শুরু বা শেষে ডট নয়', en: 'A Gmail name is 6–30 letters, digits or dots, not starting or ending with a dot' },
  upazila: { bn: 'বিভাগ, জেলা ও উপজেলা বেছে নিন', en: 'Choose division, district and upazila' },
  union: { bn: 'ইউনিয়ন, পৌরসভা বা ওয়ার্ডের নাম দিন', en: 'Give the union, pourashava or ward' },
  address: { bn: 'গ্রাম/মহল্লা ও বাড়ির ঠিকানা দিন', en: 'Give the village/area and house' },
  postCode: { bn: 'পোস্ট কোড ৪ অঙ্কের', en: 'A post code has 4 digits' },
  nid: { bn: 'এনআইডি ১০, ১৩ বা ১৭ অঙ্কের', en: 'An NID has 10, 13 or 17 digits' },
  nidYear: { bn: '১৭ অঙ্কের এনআইডির প্রথম ৪ অঙ্ক জন্মসাল; জন্মতারিখের সঙ্গে মিলছে না', en: 'A 17-digit NID starts with the birth year; it does not match the date of birth' },
  licenceExpiry: { bn: 'মেয়াদ আজকের পরের তারিখ হতে হবে; মেয়াদোত্তীর্ণ লাইসেন্সে অ্যাকাউন্ট খোলে না', en: 'Must be a date after today; an expired licence cannot open an account' },
  consent: { bn: 'শর্তে সম্মতি দিন', en: 'Agree to the terms' },
  payout: { bn: 'ওয়ালেটে ০১ দিয়ে শুরু ১১ অঙ্কের নম্বর; ব্যাংকে ৯–২০ অঙ্কের হিসাব নম্বর', en: 'A wallet needs an 11-digit number starting 01; a bank, a 9–20 digit account number' },
  otp: { bn: 'মোবাইল নম্বরটি কোড দিয়ে যাচাই করুন', en: 'Confirm the mobile number with the code' },
};
// What each role must have ready, shown on its card before the form.
const NEEDS = {
  farmer: { bn: 'এনআইডি, মোবাইল', en: 'NID, mobile' },
  coldstore: { bn: 'এনআইডি, ডিএএম লাইসেন্স, ধারণক্ষমতা', en: 'NID, DAM licence, capacity' },
  buyer: { bn: 'এনআইডি, ট্রেড লাইসেন্স', en: 'NID, trade licence' },
  driver: { bn: 'এনআইডি, ড্রাইভিং লাইসেন্স, গাড়ির নিবন্ধন', en: 'NID, driving licence, vehicle registration' },
  bank: { bn: 'এনআইডি, শাখার রাউটিং নম্বর', en: 'NID, branch routing number' },
};
const EMPTY = { name: '', nameEn: '', guardian: '', dob: '', gender: '', nid: '', phone: '', email: '', union: '', address: '', postCode: '', password: '', consent: false, payoutKind: '', payoutAccount: '' };
const sixDigits = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return String(a[0] % 1e6).padStart(6, '0'); };

export default function Join() {
  const { T, L, s } = useStore();
  const { signup, mode } = useAccounts();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [role, setRole] = useState(() => (SIGNUP_ROLES.includes(params.get('role')) ? params.get('role') : null));
  const [f, setF] = useState(EMPTY);
  const [geo, setGeo] = useState({ division: '', district: '', upazila: '' });
  const [touched, setTouched] = useState({});
  const [tried, setTried] = useState(false);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [serverErr, setServerErr] = useState({});
  const [done, setDone] = useState(null);
  // One-time codes. otp.phone / otp.email: { code, at, tries, for: the value it was sent to, ok }.
  const [otp, setOtp] = useState({ phone: null, email: null });
  const [typed, setTyped] = useState({ phone: '', email: '' });
  const [otpMsg, setOtpMsg] = useState({});
  const demo = mode !== 'live';

  const set = (k) => (e) => { const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value; setF((p) => ({ ...p, [k]: v })); setServerErr((x) => ({ ...x, [k]: undefined })); };
  const touch = (k) => () => setTouched((t) => ({ ...t, [k]: true }));

  const divisions = useMemo(() => getDivisions(), []);
  const districts = useMemo(() => (geo.division ? getDistricts(geo.division) : []), [geo.division]);
  const upazilas = useMemo(() => (geo.district ? getUpazilas(geo.district, geo.division) : []), [geo.district, geo.division]);
  const pw = passwordCheck(f.password, { phone: f.phone, name: f.name });

  const verified = { phone: !!(otp.phone?.ok && otp.phone.for === f.phone), email: !!(otp.email?.ok && otp.email.for === f.email.trim().toLowerCase()) };
  const input = { ...f, role, upazila: geo.upazila, payoutKind: f.payoutKind || undefined, payoutAccount: f.payoutKind ? f.payoutAccount : undefined, verified };
  const live = role ? validateSignup(input) : { errors: {} };
  const errs = { ...live.errors, ...Object.fromEntries(Object.entries(serverErr).filter(([, v]) => v)) };
  if (demo && !errs.phone && !verified.phone) errs.otp = 'otp';
  const shown = (k) => (tried || touched[k] ? errs[k] : null);
  const good = (k, v) => !errs[k] && String(v ?? '').trim() !== '';

  const sendCode = (k) => {
    const to = k === 'phone' ? f.phone : f.email.trim().toLowerCase();
    if (errs[k] || !to) { setTouched((t) => ({ ...t, [k]: true })); return; }
    setOtp((o) => ({ ...o, [k]: { code: sixDigits(), at: Date.now(), tries: 0, for: to, ok: false } }));
    setTyped((t) => ({ ...t, [k]: '' }));
    setOtpMsg((m) => ({ ...m, [k]: null }));
  };
  const checkCode = (k) => {
    const r = otpCheck(otp[k], typed[k]);
    setOtp((o) => ({ ...o, [k]: { ...r.sent, ok: r.ok } }));
    setOtpMsg((m) => ({ ...m, [k]: r.ok ? null : r.reason }));
  };

  const submit = async (e) => {
    e.preventDefault();
    setTried(true);
    if (Object.keys(errs).length) {
      const first = document.querySelector('[data-err="1"]');
      first?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    setBusy(true);
    const r = await signup(input);
    setBusy(false);
    if (r.ok) setDone(r); else setServerErr(r.errors && Object.keys(r.errors).length ? r.errors : { form: r.message ?? 'form' });
  };
  const errText = (k) => {
    const code = shown(k);
    if (!code) return null;
    if (k === 'password') return L(PASSWORD_PROBLEM[code] ?? PASSWORD_PROBLEM.short);
    if (ERR[code]) return L(ERR[code]);
    if (FIELD_RULES[k]) return T(`${FIELD_RULES[k].bn} ঠিক নেই`, `Check the ${FIELD_RULES[k].en.toLowerCase()}`);
    return L(ERR[k] ?? { bn: 'ঠিক নেই', en: 'Not right' });
  };
  const pickRole = (k) => { setRole(k); setTried(false); setTouched({}); setServerErr({}); };
  const idDone = ['name', 'nameEn', 'guardian', 'dob', 'gender', 'nid'].every((k) => !errs[k]);
  const contactDone = !errs.phone && !errs.otp && !errs.email;
  const placeDone = ['upazila', 'union', 'address', 'postCode'].every((k) => !errs[k]);
  const roleDone = role ? ROLES[role].fields.every((k) => !errs[k]) : false;

  return (
    <main className="grid min-h-screen lg:grid-cols-[1fr_1.05fr]">
      <div className="relative hidden h-screen overflow-hidden lg:sticky lg:top-0 lg:block lg:self-start">
        <Photo name="goldenPaddy" fill sizes="50vw" priority />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(13,38,20,0)_40%,rgba(13,38,20,.82)_100%)]" />
        <div className="absolute inset-x-0 bottom-0 p-10 text-white">
          <p className="font-display max-w-md text-[28px] font-bold leading-tight">{T('ফসল মাঠ থেকে বাজারে যায় অনেক হাত ঘুরে। প্রতিটি হাত চেনে উপজেলা কৃষি অফিস।', 'A harvest passes through many hands on its way to market. The upazila agriculture office knows each one.')}</p>
        </div>
      </div>
      <div className="flex flex-col px-4 py-6 sm:px-10">
        <div className="flex items-center justify-between gap-3"><div className="flex min-w-0 items-center gap-2.5"><BackButton /><Link to="/" aria-label={T('প্রথম পাতা', 'Home')}><BrandMark /></Link></div><LangToggle /></div>
        <div className="mx-auto my-auto w-full max-w-[600px] py-10">
          {done ? <Done done={done} role={role} T={T} L={L} onSignIn={() => navigate(['coldstore', 'driver', 'bank'].includes(role) ? `/${role}` : '/login')} /> : !role ? (
            <>
              <h1 className="text-[32px] font-bold">{T(`${PROJECT_NAME}-এ যোগ দিন`, `Join ${PROJECT_NAME}`)}</h1>
              <p className="mt-2 text-[16px] leading-7 text-muted">{T('আপনি কী করেন বেছে নিন। কৃষকের অ্যাকাউন্ট সঙ্গে সঙ্গে চালু হয়; বাকিগুলো আপনার উপজেলা কৃষি অফিস যাচাই করে চালু করে। সবাই একটি সদস্য কোড ও কিউআর পান।', 'Choose what you do. A farmer’s account opens at once; the others open once your upazila agriculture office has checked them. Everyone gets a member code and QR.')}</p>
              <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
                {SIGNUP_ROLES.map((k, i) => {
                  const r = ROLES[k];
                  const Icon = ROLE_ICON[k];
                  return (
                    <button key={k} type="button" onClick={() => pickRole(k)} style={{ animationDelay: `${i * 60}ms` }}
                      className={`group flex items-start gap-3 rounded-2xl border border-border bg-white p-3.5 text-left transition duration-200 hover:-translate-y-0.5 hover:border-primary-400 hover:bg-primary-50 hover:shadow-md motion-safe:animate-[joinIn_.45s_var(--ease-spring)_both] ${i === 0 ? 'sm:col-span-2' : ''}`}>
                      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary-100 text-primary-800 transition group-hover:scale-105"><Icon size={20} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[16px] font-bold">{L(r)}</span>
                        <span className="block text-[13px] leading-5 text-muted">{L(r.does)}</span>
                        <span className="mt-1 block text-[12px] leading-5 text-ink/60"><FileCheck2 size={12} className="mr-1 inline" />{L(NEEDS[k])}</span>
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
              <p className="text-[14px] leading-6 text-muted">{T('এনআইডিতে যেমন লেখা, তেমন দিন। প্রতিটি ঘর লেখার সঙ্গে সঙ্গে যাচাই হয়; সবুজ টিক মানে ঠিক আছে।', 'Write it as it is on your NID. Each box is checked as you type; a green tick means it is right.')}</p>

              <Section n={1} icon={IdCard} title={T('পরিচয়', 'Identity')} done={idDone}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field err={errText('name')} ok={good('name', f.name)} label={T('পুরো নাম (বাংলায়)', 'Full name (Bangla)')}><Input value={f.name} onChange={set('name')} onBlur={touch('name')} autoComplete="name" placeholder="মোঃ করিম মিয়া" /></Field>
                  <Field err={errText('nameEn')} ok={good('nameEn', f.nameEn)} label={L(ID_FIELDS.nameEn)}><Input value={f.nameEn} onChange={set('nameEn')} onBlur={touch('nameEn')} placeholder="Md. Karim Mia" /></Field>
                  <Field err={errText('guardian')} ok={good('guardian', f.guardian)} label={L(ID_FIELDS.guardian)}><Input value={f.guardian} onChange={set('guardian')} onBlur={touch('guardian')} /></Field>
                  <Field err={errText('dob')} ok={good('dob', f.dob)} label={L(ID_FIELDS.dob)}><Input type="date" value={f.dob} onChange={set('dob')} onBlur={touch('dob')} max={new Date().toISOString().slice(0, 10)} /></Field>
                </div>
                <div data-err={shown('gender') ? '1' : undefined}>
                  <span className="mb-1 block text-[13.5px] font-semibold text-ink">{L(ID_FIELDS.gender)}</span>
                  <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={L(ID_FIELDS.gender)}>
                    {Object.entries(GENDERS).map(([k, g]) => (
                      <button key={k} type="button" role="radio" aria-checked={f.gender === k} onClick={() => { setF((p) => ({ ...p, gender: k })); setTouched((t) => ({ ...t, gender: true })); }}
                        className={`rounded-xl border px-2 py-2 text-[14px] font-semibold transition ${f.gender === k ? 'border-primary-600 bg-primary-700 text-white shadow-sm' : 'border-border bg-white text-ink/75 hover:bg-primary-50'}`}>{L(g)}</button>
                    ))}
                  </div>
                  {errText('gender') && <Err>{errText('gender')}</Err>}
                </div>
                <Field err={errText('nid')} ok={good('nid', f.nid)} label={T('জাতীয় পরিচয়পত্র (এনআইডি) নম্বর', 'National ID (NID) number')} hint={T('১০, ১৩ বা ১৭ অঙ্ক। ১৭ অঙ্কের এনআইডি জন্মসাল দিয়ে শুরু হয়, তাই মিলিয়ে দেখা হয়। এটি গঠনের যাচাই; আসল কি না দেখবে উপজেলা অফিস।', '10, 13 or 17 digits. A 17-digit NID starts with the birth year, so the two are matched. This checks the form only; the upazila office checks that it is real.')}>
                  <Input value={f.nid} onChange={set('nid')} onBlur={touch('nid')} inputMode="numeric" autoComplete="off" />
                </Field>
              </Section>

              <Section n={2} icon={Phone} title={T('যোগাযোগ', 'Contact')} done={contactDone}>
                <OtpField k="phone" label={T('মোবাইল নম্বর', 'Mobile number')} value={f.phone} onChange={set('phone')} onBlur={touch('phone')} inputMode="tel" autoComplete="tel" placeholder="01XXXXXXXXX"
                  err={errText('phone') ?? (shown('otp') && !errs.phone ? errText('otp') : null)} ok={!errs.phone && !!f.phone} demo={demo} sent={otp.phone} isVerified={verified.phone}
                  typed={typed.phone} setTyped={(v) => setTyped((t) => ({ ...t, phone: v }))} onSend={() => sendCode('phone')} onCheck={() => checkCode('phone')} msg={otpMsg.phone} T={T} />
                <OtpField k="email" label={L(ID_FIELDS.email)} value={f.email} onChange={set('email')} onBlur={touch('email')} type="email" autoComplete="email" placeholder="name@gmail.com"
                  err={errText('email')} ok={!errs.email && !!f.email.trim()} demo={demo} sent={otp.email} isVerified={verified.email} optional
                  typed={typed.email} setTyped={(v) => setTyped((t) => ({ ...t, email: v }))} onSend={() => sendCode('email')} onCheck={() => checkCode('email')} msg={otpMsg.email} T={T} />
              </Section>

              <Section n={3} icon={MapPin} title={T('ঠিকানা (এই উপজেলার অফিস অ্যাকাউন্ট যাচাই করবে)', 'Address (this upazila’s office checks the account)')} done={placeDone}>
                <div data-err={shown('upazila') ? '1' : undefined}>
                  <div className="grid gap-2 sm:grid-cols-3">
                    <Select aria-label={T('বিভাগ', 'Division')} value={geo.division} onChange={(e) => setGeo({ division: e.target.value, district: '', upazila: '' })}><option value="">{T('বিভাগ', 'Division')}</option>{divisions.map((d) => <option key={d.en} value={d.en}>{L(d)}</option>)}</Select>
                    <Select aria-label={T('জেলা', 'District')} value={geo.district} disabled={!geo.division} onChange={(e) => setGeo((g) => ({ ...g, district: e.target.value, upazila: '' }))}><option value="">{T('জেলা', 'District')}</option>{districts.map((d) => <option key={d.en} value={d.en}>{L(d)}</option>)}</Select>
                    <Select aria-label={T('উপজেলা', 'Upazila')} value={geo.upazila} disabled={!geo.district} onChange={(e) => { setGeo((g) => ({ ...g, upazila: e.target.value })); setTouched((t) => ({ ...t, upazila: true })); }}><option value="">{T('উপজেলা', 'Upazila')}</option>{upazilas.map((u) => <option key={u.id} value={u.id}>{L(u)}</option>)}</Select>
                  </div>
                  {errText('upazila') && <Err>{errText('upazila')}</Err>}
                </div>
                <div className="grid gap-3 sm:grid-cols-[1.3fr_0.7fr]">
                  <Field err={errText('union')} ok={good('union', f.union)} label={L(ID_FIELDS.union)}><Input value={f.union} onChange={set('union')} onBlur={touch('union')} /></Field>
                  <Field err={errText('postCode')} ok={good('postCode', f.postCode)} label={L(ID_FIELDS.postCode)}><Input value={f.postCode} onChange={set('postCode')} onBlur={touch('postCode')} inputMode="numeric" maxLength={4} placeholder="1350" /></Field>
                </div>
                <Field err={errText('address')} ok={good('address', f.address)} label={L(ID_FIELDS.address)}><Input value={f.address} onChange={set('address')} onBlur={touch('address')} autoComplete="street-address" /></Field>
              </Section>

              {ROLES[role].fields.length > 0 && (
                <Section n={4} icon={FileCheck2} title={T('কাজের কাগজপত্র', 'Work papers')} done={roleDone}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {ROLES[role].fields.map((k) => (
                      <Field key={k} err={errText(k)} ok={good(k, f[k])} label={L(FIELD_RULES[k])}>
                        <Input value={f[k] ?? ''} onChange={set(k)} onBlur={touch(k)} type={k === 'licenceExpiry' ? 'date' : 'text'} inputMode={k === 'capacityT' || k === 'routingNo' ? 'numeric' : undefined} />
                      </Field>
                    ))}
                  </div>
                  <p className="text-[12.5px] leading-5 text-muted">{T('অফিস কাগজের মূল কপি দেখে যাচাই করবে। "যাচাই" মানে অফিস কাগজ দেখেছে; ডিএএম বা বিআরটিএ নিশ্চিত করেছে তা নয়।', 'The office checks the original papers. "Verified" means the office saw them, not that DAM or BRTA confirmed them.')}</p>
                </Section>
              )}

              <Section n={ROLES[role].fields.length ? 5 : 4} icon={Wallet} title={T('টাকা কোথায় পাবেন (ঐচ্ছিক)', 'Where you get paid (optional)')} done={!errs.payout && !!f.payoutKind}>
                <div className="grid gap-2 sm:grid-cols-[0.8fr_1.2fr]">
                  <Select aria-label={T('পেমেন্টের ধরন', 'Payout method')} value={f.payoutKind} onChange={set('payoutKind')}><option value="">{T('পরে দেব', 'Later')}</option>{Object.entries(PAYOUT_KINDS).map(([k, p]) => <option key={k} value={k}>{L(p)}</option>)}</Select>
                  <Input aria-label={T('ওয়ালেট বা হিসাব নম্বর', 'Wallet or account number')} value={f.payoutAccount} onChange={set('payoutAccount')} onBlur={touch('payout')} disabled={!f.payoutKind} inputMode="numeric" placeholder={f.payoutKind === 'bank' ? T('ব্যাংক হিসাব নম্বর', 'Bank account number') : '01XXXXXXXXX'} />
                </div>
                {errText('payout') && <Err>{errText('payout')}</Err>}
              </Section>

              <Section n={ROLES[role].fields.length ? 6 : 5} icon={KeyRound} title={T('পাসওয়ার্ড ও সম্মতি', 'Password and consent')} done={!errs.password && !errs.consent}>
                <Field err={errText('password')} label={T(`পাসওয়ার্ড (কমপক্ষে ${PASSWORD_MIN} অক্ষর; বাংলা বা ইংরেজি বাক্যও চলবে)`, `Password (${PASSWORD_MIN}+ characters; a Bangla or English phrase is fine)`)}>
                  <div className="relative">
                    <Input type={show ? 'text' : 'password'} value={f.password} onChange={set('password')} onBlur={touch('password')} autoComplete="new-password" className="pr-11" />
                    <button type="button" onClick={() => setShow(!show)} aria-label={show ? T('পাসওয়ার্ড লুকান', 'Hide password') : T('পাসওয়ার্ড দেখান', 'Show password')} className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted">{show ? <EyeOff size={18} /> : <Eye size={18} />}</button>
                  </div>
                  {f.password && (
                    <div className="mt-1.5" aria-live="polite">
                      <div className="flex gap-1">{[0, 1, 2, 3].map((i) => <span key={i} className={`h-1.5 flex-1 rounded-full transition-colors ${!pw.ok ? 'bg-red-200' : i < Math.max(1, pw.score) ? ['bg-amber-400', 'bg-lime-500', 'bg-emerald-500', 'bg-emerald-700'][Math.max(0, pw.score - 1)] : 'bg-border'}`} />)}</div>
                      <span className={`mt-1 block text-[12.5px] font-semibold ${pw.ok ? 'text-emerald-800' : 'text-red-700'}`}>{pw.ok ? T('চলবে', 'Good') : L(PASSWORD_PROBLEM[pw.problems[0]])}</span>
                    </div>
                  )}
                </Field>
                <label className="flex items-start gap-2.5 text-[13.5px] leading-6" data-err={shown('consent') ? '1' : undefined}>
                  <input type="checkbox" checked={f.consent} onChange={set('consent')} className="mt-1 h-4 w-4 accent-primary-700" />
                  <span>{T('আমি নিশ্চিত করছি এখানের তথ্য সত্য। উপজেলা কৃষি অফিস তা যাচাই করবে; ভুল তথ্যে অ্যাকাউন্ট বন্ধ হতে পারে। আমার মোবাইল, ইমেইল, জন্মতারিখ ও এনআইডি অন্য কাউকে দেখানো হবে না।', 'I confirm these details are true. The upazila agriculture office will check them, and false details can close the account. My mobile, email, date of birth and NID are not shown to anyone else.')}</span>
                </label>
                {errText('consent') && <Err>{errText('consent')}</Err>}
              </Section>

              {serverErr.form && <Note tone="warn">{typeof serverErr.form === 'object' ? L(serverErr.form) : T('অ্যাকাউন্ট খোলা যায়নি; আবার চেষ্টা করুন।', 'The account could not be opened; try again.')}</Note>}
              {tried && Object.keys(errs).length > 0 && <Note tone="warn">{T(`${Object.keys(errs).length}টি ঘর ঠিক করতে হবে (লাল লেখা দেখুন)।`, `${Object.keys(errs).length} box(es) need fixing (see the red text).`)}</Note>}
              <Button type="submit" loading={busy} className="w-full">{T('অ্যাকাউন্ট খুলুন', 'Create account')}</Button>
              <ModeNote mode={mode} T={T} />
            </form>
          )}
        </div>
      </div>
      <style>{'@keyframes joinIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}@keyframes tickIn{from{opacity:0;transform:scale(.4)}to{opacity:1;transform:none}}'}</style>
    </main>
  );
}

function Section({ n, icon: Icon, title, done, children }) {
  return (
    <section className="rounded-2xl border border-border bg-white/85 p-4 shadow-2xs motion-safe:animate-[joinIn_.4s_var(--ease-spring)_both] sm:p-5">
      <h2 className="mb-3 flex items-center gap-2.5 text-[16px] font-bold">
        <span className={`grid h-7 w-7 place-items-center rounded-full text-[13px] font-bold transition-colors duration-300 ${done ? 'bg-emerald-600 text-white' : 'bg-primary-100 text-primary-800'}`}>{done ? <CheckCircle2 size={16} /> : n}</span>
        <Icon size={17} className="text-primary-700" />{title}
      </h2>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function OtpField({ k: _k, label, value, onChange, onBlur, err, ok, demo, sent, isVerified, typed, setTyped, onSend, onCheck, msg, optional, T, ...rest }) {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (!sent?.at || sent.ok) return undefined;
    const tick = () => setLeft(Math.max(0, Math.ceil((sent.at + OTP_TTL_MS - Date.now()) / 1000)));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [sent?.at, sent?.ok]);
  const pending = sent && !isVerified && sent.for === (rest.type === 'email' ? String(value).trim().toLowerCase() : value);
  const MSG = { wrong: T('কোড মেলেনি', 'The code does not match'), expired: T('কোডের মেয়াদ শেষ; আবার পাঠান', 'The code has expired; send again'), locked: T('৫ বার ভুল; নতুন কোড পাঠান', '5 wrong tries; send a new code') };
  return (
    <div data-err={err ? '1' : undefined}>
      <span className="mb-1 block text-[13.5px] font-semibold text-ink">{label}</span>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Input value={value} onChange={onChange} onBlur={onBlur} className="pr-9" {...rest} />
          {isVerified ? <CheckCircle2 size={18} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-emerald-600 motion-safe:animate-[tickIn_.3s_ease-out]" /> : ok ? <CheckCircle2 size={18} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-emerald-400" /> : null}
        </div>
        {demo && ok && !isVerified && (
          <button type="button" onClick={onSend} className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-primary-300 bg-primary-50 px-3 text-[13px] font-semibold text-primary-900 transition hover:bg-primary-100 active:scale-95">
            <Send size={14} />{pending ? T('আবার পাঠান', 'Resend') : T('কোড পাঠান', 'Send code')}
          </button>
        )}
      </div>
      {isVerified && <span className="mt-1 block text-[12.5px] font-semibold text-emerald-700">{T('যাচাই হয়েছে', 'Verified')}</span>}
      {demo && pending && (
        <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50 p-2.5 motion-safe:animate-[joinIn_.3s_ease-out_both]">
          <p className="text-[12.5px] leading-5 text-amber-950"><span className="mr-1 rounded bg-amber-300 px-1 text-[10.5px] font-bold">DEMO</span>{T('এসএমএস/ইমেইল এখনো যুক্ত নয়, তাই কোডটি এখানে দেখানো হলো:', 'SMS/email is not connected yet, so the code is shown here:')} <b className="font-mono tracking-widest">{sent.code}</b> · {T(`${left} সেকেন্ড বাকি`, `${left}s left`)}</p>
          <div className="mt-2 flex gap-2">
            <Input value={typed} onChange={(e) => setTyped(e.target.value)} inputMode="numeric" maxLength={7} placeholder="000000" aria-label={T('৬ অঙ্কের কোড', '6-digit code')} className="font-mono tracking-widest" />
            <button type="button" onClick={onCheck} className="shrink-0 rounded-xl bg-primary-700 px-4 text-[13.5px] font-semibold text-white transition hover:bg-primary-800 active:scale-95">{T('যাচাই', 'Verify')}</button>
          </div>
          {msg && <Err>{MSG[msg]}</Err>}
        </div>
      )}
      {!demo && !optional && ok && <span className="mt-1 block text-[12.5px] text-muted">{T('এসএমএস এখনো যুক্ত নয়: উপজেলা অফিস ফোন করে নম্বরটি নিশ্চিত করবে।', 'SMS is not connected yet: the upazila office will call to confirm the number.')}</span>}
      {err && <Err>{err}</Err>}
    </div>
  );
}

function Done({ done, role, T, L, onSignIn }) {
  const pending = done.next === 'wait_for_office';
  const acc = done.account;
  const code = acc.memberCode;
  const [qr, setQr] = useState(null);
  useEffect(() => { if (code) QRCode.toDataURL(memberQrText(code, acc.id), { margin: 1, width: 220, color: { dark: '#0d2614', light: '#ffffff' } }).then(setQr).catch(() => setQr(null)); }, [code, acc.id]);
  const parts = code ? readMemberCode(code) : null;
  const Icon = ROLE_ICON[role] ?? UserRound;
  return (
    <div className="space-y-4 motion-safe:animate-[joinIn_.45s_var(--ease-spring)_both]">
      <div className="rounded-3xl border border-border bg-white p-6">
        <span className={`grid h-14 w-14 place-items-center rounded-2xl ${pending ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-800'}`}>{pending ? <Clock3 size={28} /> : <CheckCircle2 size={28} />}</span>
        <h1 className="mt-4 text-[26px] font-bold">{pending ? T('আবেদন জমা হয়েছে', 'Application sent') : T('অ্যাকাউন্ট চালু', 'Account open')}</h1>
        {pending ? (
          <>
            <p className="mt-2 text-[15.5px] leading-7 text-muted">{T(`${upazilaName(acc.upazila, 'bn')} উপজেলা কৃষি অফিস আপনার তথ্য যাচাই করবে। যাচাইয়ের আগে আপনি সাইন ইন করে দেখতে পারবেন, কিন্তু লেনদেন করতে পারবেন না।`, `The ${upazilaName(acc.upazila, 'en')} upazila agriculture office will check your details. Until then you can sign in and look around, but not trade.`)}</p>
            <ol className="mt-4 space-y-2 text-[14px] leading-6">
              {[[T('আবেদন', 'Applied'), true], [T('অফিসের যাচাই', 'Office checks'), false], [T('চালু, লেনদেন শুরু', 'Open, start trading'), false]].map(([t, on], i) => (
                <li key={i} className="flex items-center gap-2.5"><span className={`grid h-6 w-6 place-items-center rounded-full text-[12px] font-bold ${on ? 'bg-primary-700 text-white' : 'bg-border text-muted'}`}>{i + 1}</span>{t}</li>
              ))}
            </ol>
          </>
        ) : <p className="mt-2 text-[15.5px] leading-7 text-muted">{T('এখন মোবাইল নম্বর আর পাসওয়ার্ড দিয়ে সাইন ইন করুন।', 'Sign in now with your mobile number and password.')}</p>}
      </div>
      {code && (
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary-950 via-primary-800 to-primary-700 p-5 text-white shadow-lg">
          <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-paddy-300/25 blur-2xl" />
          <div className="relative flex flex-wrap items-center gap-5">
            {qr ? <img src={qr} alt={T('সদস্য কিউআর', 'Member QR')} className="h-36 w-36 rounded-2xl bg-white p-1.5 shadow-md" /> : <span className="grid h-36 w-36 place-items-center rounded-2xl bg-white/10"><QrCode size={40} /></span>}
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-[0.16em] text-white/70"><Icon size={14} />{T('অ্যাগ্রোস সদস্য কার্ড', 'Agros member card')}</p>
              <p className="mt-1 text-[18px] font-bold">{acc.name}</p>
              <p className="mt-2 break-all font-mono text-[19px] font-bold tracking-wider text-paddy-200">{code}</p>
              {parts?.ok && (
                <p className="mt-1.5 text-[12.5px] leading-5 text-white/75">{T(`${L(ROLES[role] ?? { bn: '', en: '' })} · ${upazilaName(acc.upazila, 'bn')} (বিবিএস ${parts.districtCode}-${parts.upazilaCode}) · ক্রমিক ${parts.serial}`, `${L(ROLES[role] ?? { bn: '', en: '' })} · ${upazilaName(acc.upazila, 'en')} (BBS ${parts.districtCode}-${parts.upazilaCode}) · no. ${parts.serial}`)}{acc.profile?.union ? ` · ${acc.profile.union}` : ''}</p>
              )}
              <span className={`mt-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-bold ${pending ? 'bg-amber-300 text-amber-950' : 'bg-emerald-300 text-emerald-950'}`}>{pending ? T('অফিসের যাচাইয়ের অপেক্ষায়', 'Waiting for the office') : T('চালু', 'Active')}</span>
            </div>
          </div>
          <div className="relative mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-3 text-[12px] text-white/70">
            <span>{T('কোডটি পরিচয়ের জন্য, প্রমাণ নয়: কিউআরে শুধু কোড ও অ্যাকাউন্ট নম্বর, কোনো ব্যক্তিগত তথ্য নেই।', 'The code identifies, it does not prove: the QR holds only the code and account no., nothing personal.')}</span>
            {qr && <a href={qr} download={`${code}.png`} className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1 font-semibold text-white transition hover:bg-white/25"><Download size={13} />{T('কিউআর নামান', 'Download QR')}</a>}
          </div>
        </div>
      )}
      <Button className="w-full" onClick={onSignIn}>{T('সাইন ইন', 'Sign in')}</Button>
    </div>
  );
}

function Err({ children }) { return <span className="mt-1 block text-[12.5px] font-semibold text-red-700" role="alert">{children}</span>; }

function Field({ err, ok, label, hint, children }) {
  return (
    <label className="block" data-err={err ? '1' : undefined}>
      <span className="mb-1 block text-[13.5px] font-semibold text-ink">{label}</span>
      <span className="relative block">
        {children}
        {ok && !err && <CheckCircle2 size={17} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-emerald-600 motion-safe:animate-[tickIn_.3s_ease-out]" />}
      </span>
      {hint && <span className="mt-1 block text-[12px] leading-5 text-muted">{hint}</span>}
      {err && <Err>{err}</Err>}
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
