// Sign up, one question at a time: who you are, what to have in hand, mobile (proved by a code), identity as on the
// NID, place, the role's own papers or a farmer's land, password, then everything read back with the agent's check
// before it is sent. The rules are engine/accounts.js; each step shows only its own mistakes. A farmer's account opens
// at once, the others wait for that upazila's office. A half-filled form survives a reload in this tab, but the
// password, NID and payout number are never kept. ?role= opens a role; ?again=1 sends a returned application again.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronRight, ChevronLeft, CheckCircle2, Volume2, Square } from 'lucide-react';
import BrandMark from '../../components/brand/BrandMark';
import WindPaddy from '../../components/art/WindPaddy';
import { LangToggle, BackButton } from '../../components/chrome';
import { Input, Select, Note, Button } from '../../components/ui';
import { ROLE_ICON, NEEDS, ModeNote, FieldErr, landingFor } from '../../components/accounts/roleUi';
import { PasswordInput } from '../../components/accounts/PasswordSignIn';
import OtpBox from '../../components/accounts/OtpBox';
import LandFields, { EMPTY_LAND } from '../../components/accounts/LandFields';
import AgentReply from '../../components/accounts/AgentReply';
import MemberCard from '../../components/accounts/MemberCard';
import { useStore } from '../../store';
import { useAccounts } from '../../accounts/AccountsProvider';
import { ROLES, SIGNUP_ROLES, SELL_KINDS, FIELD_RULES, ID_FIELDS, GENDERS, fieldsFor, validateSignup, normalisePhone, normaliseEmail, passwordCheck, PASSWORD_PROBLEM, PASSWORD_MIN, PAYOUT_KINDS, HOLDINGS } from '../../engine/accounts';
import { agentCheck } from '../../engine/signupAgent';
import { getDivisions, getDistricts, getUpazilas } from '../../engine/bdGeo';
import { upazilaName } from '../../engine/upazilaIds';
import { normDigits } from '../../engine/landIds';
import { num } from '../../engine/dates';
import { PROJECT_NAME, STORAGE_PREFIX } from '../../config/brand';

const DRAFT = `${STORAGE_PREFIX}:join:draft`;
const SECRET = ['password', 'nid', 'payoutKind', 'payoutAccount'];
const EMPTY = { name: '', nameEn: '', guardian: '', dob: '', gender: '', nid: '', phone: '', email: '', division: '', district: '', upazila: '', union: '', address: '', postCode: '', password: '', payoutKind: '', payoutAccount: '', consent: false, sells: [] };
const readDraft = (role) => { try { const d = JSON.parse(sessionStorage.getItem(DRAFT) ?? 'null'); return d && d.role === role ? d : null; } catch { return null; } };
const MONTHS = { bn: ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'], en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] };
const ERR = {
  name: { bn: 'আপনার নাম লিখুন', en: 'Give your name' }, nameEn: { bn: 'ইংরেজি অক্ষরে, এনআইডির মতো', en: 'In English letters, as on the NID' }, guardian: { bn: 'পিতা বা স্বামীর নাম লিখুন', en: 'Give the father’s or husband’s name' },
  dob: { bn: 'দিন, মাস ও বছর তিনটিই দিন', en: 'Give the day, month and year' }, age: { bn: 'বয়স ১৮ বা তার বেশি হতে হবে', en: 'You must be 18 or older' }, gender: { bn: 'একটি বেছে নিন', en: 'Choose one' },
  phone: { bn: '১১ অঙ্কের নম্বর দিন, শুরু ০১৩ থেকে ০১৯ দিয়ে', en: 'Give 11 digits, starting 013 to 019' }, exists: { bn: 'এই নম্বরে এই ধরনের অ্যাকাউন্ট আছে। সাইন ইন করুন।', en: 'This number already has this kind of account. Sign in instead.' }, otp: { bn: 'আগে কোড দিয়ে নম্বরটি নিশ্চিত করুন', en: 'Confirm the number with a code first' },
  email: { bn: 'ইমেইল ঠিক নেই, যেমন name@gmail.com', en: 'Check the email, e.g. name@gmail.com' }, gmail: { bn: 'জিমেইলের নামে ৬ থেকে ৩০টি ইংরেজি অক্ষর, সংখ্যা বা ডট থাকে', en: 'A Gmail name has 6 to 30 letters, digits or dots' },
  upazila: { bn: 'বিভাগ, জেলা ও উপজেলা বেছে নিন', en: 'Choose division, district and upazila' }, union: { bn: 'ইউনিয়ন, পৌরসভা বা ওয়ার্ড লিখুন', en: 'Give the union, pourashava or ward' }, address: { bn: 'গ্রাম বা মহল্লার নাম লিখুন', en: 'Give the village or area' }, postCode: { bn: 'পোস্ট কোড ৪ অঙ্কের', en: 'A post code has 4 digits' },
  nid: { bn: 'এনআইডি ১০, ১৩ বা ১৭ অঙ্কের', en: 'An NID has 10, 13 or 17 digits' }, nidYear: { bn: '১৭ অঙ্কের এনআইডির প্রথম ৪ অঙ্ক জন্মসাল। জন্মতারিখের সঙ্গে মিলছে না।', en: 'A 17-digit NID starts with the birth year. It does not match the date of birth.' },
  licenceExpiry: { bn: 'আজকের পরের তারিখ দিন। মেয়াদ শেষ হলে আগে নবায়ন করুন।', en: 'Give a date after today. If it has expired, renew it first.' }, pestExpiry: { bn: 'আজকের পরের তারিখ দিন', en: 'Give a date after today' }, sells: { bn: 'অন্তত একটি বেছে নিন', en: 'Choose at least one' },
  consent: { bn: 'পাঠানোর আগে টিক দিন', en: 'Tick this before sending' }, payout: { bn: 'ওয়ালেটে ১১ অঙ্ক, ব্যাংকে ৯ থেকে ২০ অঙ্ক', en: 'A wallet has 11 digits, a bank account 9 to 20' }, same: { bn: 'এই অ্যাকাউন্টের আগের পাসওয়ার্ডটিই দিন', en: 'Use the password this account already has' },
};

export default function Join() {
  const { T, L, s } = useStore();
  const { signup, mode, channels } = useAccounts();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const role = SIGNUP_ROLES.includes(params.get('role')) ? params.get('role') : null;
  const again = params.get('again') === '1';
  const [f, setF] = useState(EMPTY);
  const [land, setLand] = useState(EMPTY_LAND);
  const [landNow, setLandNow] = useState(null); // farmer: true = give it now, false = later
  const [at, setAt] = useState(0);
  const [tried, setTried] = useState(false);
  const [proofs, setProofs] = useState({ phone: null, email: null });
  const [server, setServer] = useState({});
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState(null);
  const [done, setDone] = useState(null);
  const [later, setLater] = useState(false);
  const top = useRef(null);

  // Open a role: pick up this tab's half-filled form if there is one.
  useEffect(() => {
    if (!role) return;
    const d = readDraft(role);
    setF({ ...EMPTY, ...(d?.f ?? {}) }); setLand({ ...EMPTY_LAND, ...(d?.land ?? {}) }); setLandNow(d?.landNow ?? null);
    setAt(0); setTried(false); setServer({}); setFail(null);
  }, [role]);
  useEffect(() => {
    if (!role || done) return;
    const keep = Object.fromEntries(Object.entries(f).filter(([k]) => !SECRET.includes(k) && k !== 'consent'));
    try { sessionStorage.setItem(DRAFT, JSON.stringify({ role, f: keep, land, landNow })); } catch { /* private window */ }
  }, [role, f, land, landNow, done]);

  const patch = (p) => { setF((x) => ({ ...x, ...p })); setServer((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !(k in p)))); };
  const set = (k) => (e) => patch({ [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const phone = normalisePhone(f.phone), email = normaliseEmail(f.email);
  const proven = proofs.phone && proofs.phone.for === phone;
  const input = {
    ...f, role, payoutKind: f.payoutKind || undefined, payoutAccount: f.payoutKind ? f.payoutAccount : undefined,
    ...(role === 'farmer' && landNow ? { land } : {}), ...(again ? { resubmit: true } : {}),
    ...(proven ? { phoneProof: proofs.phone.proof } : {}), ...(proofs.email?.for === email.value && email.value ? { emailProof: proofs.email.proof } : {}),
  };
  const checked = useMemo(() => (role ? validateSignup(input) : { errors: {} }), [role, JSON.stringify(input)]); // eslint-disable-line react-hooks/exhaustive-deps
  const errs = { ...checked.errors, ...server };
  const mayWait = !channels.required && channels.telegram && !channels.screen; // the code is not the only way in: the office calls, or it is done later
  if (role && !errs.phone && !proven && !(mayWait && later) && (channels.required || channels.screen || channels.telegram || channels.sms)) errs.otp = 'otp';

  const papers = role && role !== 'farmer' ? fieldsFor(role, f) : [];
  const steps = !role ? [] : [
    { id: 'ready', title: T('যা যা হাতে রাখবেন', 'Have these in hand'), keys: [] },
    { id: 'phone', title: T('আপনার মোবাইল নম্বর', 'Your mobile number'), keys: ['phone', 'otp'] },
    { id: 'who', title: T('আপনার পরিচয়', 'Who you are'), keys: ['name', 'nameEn', 'guardian', 'dob', 'gender', 'nid'] },
    { id: 'place', title: role === 'farmer' ? T('আপনার বাড়ি কোথায়', 'Where you live') : T('কোথায় কাজ করেন', 'Where you work'), keys: ['upazila', 'union', 'address', 'postCode'] },
    role === 'farmer'
      ? { id: 'land', title: T('আপনার জমি', 'Your land'), keys: Object.keys(errs).filter((k) => k.startsWith('land_')), block: landNow === null }
      : { id: 'papers', title: role === 'seller' ? T('দোকান ও লাইসেন্স', 'Shop and licences') : T('কাজের কাগজ', 'Work papers'), keys: papers },
    { id: 'pass', title: again ? T('আপনার আগের পাসওয়ার্ড', 'Your existing password') : T('পাসওয়ার্ড দিন', 'Set a password'), keys: ['password', 'email', 'payout'] },
    { id: 'send', title: T('দেখে নিন, তারপর পাঠান', 'Read it, then send'), keys: ['consent'] },
  ];
  const step = steps[at];
  const wrong = (st) => st.block || st.keys.some((k) => errs[k]);
  const go = (i) => { setAt(i); setTried(false); setFail(null); requestAnimationFrame(() => { top.current?.focus({ preventScroll: true }); top.current?.scrollIntoView({ block: 'start' }); }); };
  const next = () => {
    if (wrong(step)) { setTried(true); requestAnimationFrame(() => { const el = document.querySelector('[data-err="1"]'); el?.scrollIntoView({ block: 'center' }); el?.querySelector('input,select,button')?.focus({ preventScroll: true }); }); return; }
    go(at + 1);
  };
  const say = (k) => {
    const c = tried ? errs[k] : server[k];
    if (!c) return null;
    if (c === 'same') return L(ERR.same);
    if (k === 'password') return L(PASSWORD_PROBLEM[c] ?? PASSWORD_PROBLEM.short);
    if (ERR[c]) return L(ERR[c]);
    return FIELD_RULES[k] ? T(`${FIELD_RULES[k].bn} দেখে আবার লিখুন`, `Check the ${FIELD_RULES[k].en.toLowerCase()}`) : L({ bn: 'ঠিক নেই', en: 'Not right' });
  };
  const submit = async () => {
    const bad = steps.findIndex(wrong);
    if (bad >= 0) { if (bad !== at) go(bad); setTried(true); return; }
    setBusy(true); setFail(null);
    const r = await signup(input);
    setBusy(false);
    if (r.ok) { sessionStorage.removeItem(DRAFT); setDone(r); window.scrollTo(0, 0); return; }
    const e = r.errors ?? {};
    setServer(e);
    if (e.phone === 'otp') setProofs((p) => ({ ...p, phone: null }));
    const i = steps.findIndex((st) => st.keys.some((k) => e[k]) || Object.keys(e).some((k) => k.startsWith('land_') && st.id === 'land'));
    if (i >= 0 && i !== at) go(i);
    setFail(L(r.message ?? (Object.keys(e).length ? { bn: 'কিছু তথ্য ঠিক করতে হবে।', en: 'Some details need fixing.' } : { bn: 'পাঠানো যায়নি। আবার চেষ্টা করুন।', en: 'It could not be sent. Try again.' })));
  };

  const Icon = role ? ROLE_ICON[role] : null;
  const field = (k, label, props = {}, hint) => (
    <label className="block" data-err={say(k) ? '1' : undefined}>
      <span className="mb-1 block text-[15px] font-semibold">{label}</span>
      <Input value={f[k] ?? ''} onChange={set(k)} aria-invalid={say(k) ? true : undefined} className="!h-12 text-[16px]" {...props} />
      {hint && <span className="mt-1 block text-[13px] leading-5 text-muted">{hint}</span>}
      <FieldErr>{say(k)}</FieldErr>
    </label>
  );

  return (
    <main className="grid min-h-screen lg:grid-cols-[1fr_1.05fr]">
      <div className="relative hidden h-screen overflow-hidden lg:sticky lg:top-0 lg:block lg:self-start">
        <WindPaddy />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(13,38,20,0)_40%,rgba(13,38,20,.82)_100%)]" />
        <div className="absolute inset-x-0 bottom-0 p-10 text-white">
          <p className="font-display max-w-md text-[28px] font-bold leading-tight">{T('ফসল মাঠ থেকে বাজারে যায় অনেক হাত ঘুরে। প্রতিটি হাত চেনে উপজেলা কৃষি অফিস।', 'A harvest passes through many hands on its way to market. The upazila agriculture office knows each one.')}</p>
        </div>
      </div>
      <div className="flex flex-col px-4 py-6 sm:px-10">
        <div className="flex items-center justify-between gap-3"><div className="flex min-w-0 items-center gap-2.5"><BackButton /><Link to="/" aria-label={T('প্রথম পাতা', 'Home')}><BrandMark /></Link></div><LangToggle /></div>
        <div className="mx-auto w-full max-w-[560px] py-8 sm:py-12">
          {done ? <Done done={done} T={T} L={L} onGo={() => navigate(landingFor(done.account))} /> : !role ? (
            <Pick T={T} L={L} onPick={(k) => setParams({ role: k })} />
          ) : (
            <form noValidate onSubmit={(e) => { e.preventDefault(); if (busy) return; if (step.id === 'send') submit(); else next(); }}>
              <div className="flex items-center justify-between gap-3">
                <button type="button" onClick={() => (at ? go(at - 1) : setParams({}))} className="inline-flex min-h-11 items-center gap-1 pr-3 text-[15px] font-semibold text-primary-800"><ChevronLeft size={18} />{at ? T('আগের ধাপ', 'Back') : T('অন্য ধরন', 'Another kind')}</button>
                <span className="flex items-center gap-1.5 text-[14px] font-semibold text-muted"><Icon size={16} className="text-primary-700" />{L(ROLES[role])}</span>
              </div>
              <div className="mt-2 flex gap-1.5" role="progressbar" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={at + 1} aria-label={T('কত ধাপ হলো', 'Progress')}>
                {steps.map((st, i) => <span key={st.id} className={`h-2 flex-1 rounded-full ${i < at ? 'bg-primary-700' : i === at ? 'bg-paddy-500' : 'bg-border'}`} />)}
              </div>
              <p className="mt-3 text-[14px] text-muted">{T(`${num(steps.length, 'bn')} ধাপের ${num(at + 1, 'bn')} নম্বর`, `Step ${at + 1} of ${steps.length}`)}</p>
              <div className="flex items-start justify-between gap-3">
                <h1 ref={top} tabIndex={-1} className="scroll-mt-6 text-[28px] font-bold leading-tight outline-none">{step.title}</h1>
                <Listen text={SPOKEN(step.id, role, again, NEEDS[role].map(L), s.lang)} />
              </div>
              {again && at === 0 && <Note tone="gold" className="mt-3">{T('অফিস আপনার আবেদন ফেরত দিয়েছিল। যা ঠিক করতে বলেছে তা ঠিক করে একই মোবাইল নম্বর ও পাসওয়ার্ডে আবার পাঠান।', 'The office sent your application back. Fix what it asked for and send it again with the same mobile number and password.')}</Note>}

              <div className="mt-5 space-y-5">
                {step.id === 'ready' && (
                  <>
                    <ul className="space-y-3">{NEEDS[role].map((x) => <li key={x.en} className="flex items-start gap-3 text-[17px] leading-7"><CheckCircle2 size={22} className="mt-0.5 shrink-0 text-primary-700" />{L(x)}</li>)}</ul>
                    <p className="border-t border-border pt-4 text-[15px] leading-7 text-ink/80">{ROLES[role].approval === 'none' ? T('শেষ ধাপে চাপলেই অ্যাকাউন্ট চালু হবে। জমির তথ্য অফিস পরে মিলিয়ে দেখবে।', 'Your account opens the moment you send it. The office looks at the land details afterwards.') : T('পাঠানোর সঙ্গে সঙ্গে যাচাই এজেন্ট উত্তর দেবে। তারপর উপজেলা কৃষি অফিস আসল কাগজ দেখে অ্যাকাউন্ট চালু করবে।', 'The checking agent answers the moment you send it. Then the upazila agriculture office sees the original papers and opens the account.')}</p>
                  </>
                )}

                {step.id === 'phone' && (
                  <>
                    {field('phone', T('যে নম্বর আপনার হাতে আছে', 'The number you have with you'), { inputMode: 'tel', autoComplete: 'tel', placeholder: '01XXXXXXXXX', className: '!h-14 text-[22px] font-semibold tracking-wide', autoFocus: true })}
                    {errs.phone === 'exists' && <Link to={`/login?role=${role}`} className="inline-block font-bold text-primary-800 underline">{T('সাইন ইন পাতায় যান', 'Go to sign in')}</Link>}
                    <div data-err={tried && errs.otp ? '1' : undefined}>
                      <OtpBox value={phone ?? ''} valid={!!phone} proof={proofs.phone} onProof={(p) => { setProofs((x) => ({ ...x, phone: p })); setTried(false); }} />
                      {tried && !errs.phone && <FieldErr>{errs.otp && L(ERR.otp)}</FieldErr>}
                      {mayWait && phone && !proven && <label className="mt-4 flex min-h-11 cursor-pointer items-start gap-3 text-[15px] leading-6 text-ink/85">
                        <input type="checkbox" checked={later} onChange={(e) => { setLater(e.target.checked); setTried(false); }} className="mt-0.5 h-5 w-5 shrink-0 accent-primary-700" />
                        <span>{T('টেলিগ্রাম নেই বা কোড আসছে না? পরে নিশ্চিত করব। তত দিন নম্বরটি "নিশ্চিত নয়" লেখা থাকবে।', 'No Telegram, or the code does not come? I will confirm it later. Until then the number is marked "not confirmed".')}</span>
                      </label>}
                    </div>
                  </>
                )}

                {step.id === 'who' && (
                  <>
                    <p className="text-[15px] leading-6 text-muted">{T('এনআইডি কার্ডে যেমন লেখা আছে, তেমন লিখুন।', 'Write it as it is on your NID card.')}</p>
                    {field('name', T('পুরো নাম (বাংলায়)', 'Full name (in Bangla)'), { autoComplete: 'name' })}
                    {field('nid', T('এনআইডি নম্বর', 'NID number'), { inputMode: 'numeric', autoComplete: 'off' }, T('১০, ১৩ বা ১৭ অঙ্ক। শুধু উপজেলা অফিস শেষ ৪ অঙ্ক দেখে।', '10, 13 or 17 digits. Only the upazila office sees it, and only the last 4.'))}
                    <Dob value={f.dob} onChange={(v) => patch({ dob: v })} err={say('dob')} T={T} lang={s.lang} />
                    {field('guardian', L(ID_FIELDS.guardian))}
                    <Optional when={role === 'farmer'} T={T} label={T('ইংরেজি নাম ও লিঙ্গ (ঐচ্ছিক)', 'English name and gender (optional)')}>
                      {field('nameEn', L(ID_FIELDS.nameEn), { placeholder: 'Md. Karim Mia' })}
                      <fieldset data-err={say('gender') ? '1' : undefined}>
                        <legend className="mb-1 text-[15px] font-semibold">{L(ID_FIELDS.gender)}</legend>
                        <div className="grid grid-cols-3 gap-2">{Object.entries(GENDERS).map(([k, g]) => <Choice key={k} name="gender" on={f.gender === k} onChange={() => patch({ gender: k })}>{L(g)}</Choice>)}</div>
                        <FieldErr>{say('gender')}</FieldErr>
                      </fieldset>
                    </Optional>
                  </>
                )}

                {step.id === 'place' && (
                  <>
                    <Place f={f} patch={patch} err={say('upazila')} T={T} L={L} />
                    {field('union', L(ID_FIELDS.union))}
                    {field('address', T('গ্রাম বা মহল্লা, বাড়ি', 'Village or area, house'), { autoComplete: 'street-address' })}
                    <Optional when={role === 'farmer'} T={T} label={T('পোস্ট কোড (ঐচ্ছিক)', 'Post code (optional)')}>{field('postCode', L(ID_FIELDS.postCode), { inputMode: 'numeric', maxLength: 4 })}</Optional>
                    {f.upazila && <p className="text-[14.5px] leading-6 text-primary-900">{T(`আপনার আবেদন দেখবে ${upazilaName(f.upazila, 'bn')} উপজেলা কৃষি অফিস।`, `The ${upazilaName(f.upazila, 'en')} upazila agriculture office will look at your application.`)}</p>}
                  </>
                )}

                {step.id === 'land' && (
                  <>
                    <fieldset data-err={tried && landNow === null ? '1' : undefined}>
                      <legend className="mb-2 text-[16px] leading-7">{T('জমির তথ্য দিলে অফিস কাগজের সঙ্গে মিলিয়ে দেখবে, পরে সেবা পাওয়া সহজ হবে।', 'If you give your land details, the office compares them with the papers, and later services get easier.')}</legend>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <Choice name="landNow" on={landNow === true} onChange={() => setLandNow(true)}>{T('এখনই দিই', 'Give it now')}</Choice>
                        <Choice name="landNow" on={landNow === false} onChange={() => setLandNow(false)}>{T('পরে দেব', 'I will add it later')}</Choice>
                      </div>
                      {tried && landNow === null && <FieldErr>{T('একটি বেছে নিন', 'Choose one')}</FieldErr>}
                    </fieldset>
                    {landNow && <LandFields value={land} onChange={(v) => { setLand(v); setServer({}); }} show={tried} errors={Object.fromEntries(Object.entries(errs).filter(([k]) => k.startsWith('land_')).map(([k, v]) => [k.slice(5), v]))} />}
                  </>
                )}

                {step.id === 'papers' && (
                  <>
                    {role === 'seller' && (
                      <fieldset data-err={say('sells') ? '1' : undefined}>
                        <legend className="mb-1.5 text-[15px] font-semibold">{T('কী কী বেচেন? সব কটিতে টিক দিন', 'What do you sell? Tick all')}</legend>
                        <div className="grid gap-2 sm:grid-cols-2">{Object.entries(SELL_KINDS).map(([k, x]) => <Choice key={k} type="checkbox" on={f.sells.includes(k)} onChange={() => patch({ sells: f.sells.includes(k) ? f.sells.filter((y) => y !== k) : [...f.sells, k] })}>{L(x)}</Choice>)}</div>
                        <FieldErr>{say('sells')}</FieldErr>
                      </fieldset>
                    )}
                    {papers.filter((k) => k !== 'sells').map((k) => <div key={k}>{field(k, L(FIELD_RULES[k]), { type: /expiry/i.test(k) ? 'date' : 'text', inputMode: ['capacityT', 'routingNo'].includes(k) ? 'numeric' : undefined })}</div>)}
                    <p className="text-[14px] leading-6 text-muted">{T('অফিসে আসল কাগজ দেখাতে হবে। "যাচাই" মানে অফিস কাগজটি দেখেছে; লাইসেন্স যে সংস্থা দেয়, তারা নিশ্চিত করেছে এমন নয়।', 'You will show the originals at the office. "Checked" means the office saw the paper, not that the agency behind it confirmed it.')}</p>
                  </>
                )}

                {step.id === 'pass' && (
                  <>
                    <label className="block" data-err={say('password') ? '1' : undefined}>
                      <span className="mb-1 block text-[15px] font-semibold">{again ? T('এই অ্যাকাউন্টের পাসওয়ার্ড', 'This account’s password') : T(`পাসওয়ার্ড, কমপক্ষে ${num(PASSWORD_MIN, 'bn')} অক্ষর`, `Password, ${PASSWORD_MIN} characters or more`)}</span>
                      <PasswordInput value={f.password} onChange={set('password')} autoComplete={again ? 'current-password' : 'new-password'} />
                      {!again && <Strength f={f} T={T} L={L} />}
                      <FieldErr>{say('password')}</FieldErr>
                    </label>
                    {!again && <p className="text-[14px] leading-6 text-muted">{T('মনে রাখার সহজ উপায়: চারটি বাংলা শব্দ পাশাপাশি লিখুন। কাউকে বলবেন না, আমরাও কখনো চাইব না।', 'An easy way: write four words side by side. Tell nobody; we will never ask for it.')}</p>}
                    <Optional when T={T} label={T('ইমেইল ও টাকা পাওয়ার পথ (ঐচ্ছিক)', 'Email and how you are paid (optional)')} open={!!(f.email || f.payoutKind)}>
                      {field('email', L(ID_FIELDS.email), { type: 'email', autoComplete: 'email', placeholder: 'name@gmail.com' })}
                      {f.email && email.ok && (channels.email || channels.screen) && <OtpBox kind="email" value={email.value} valid proof={proofs.email} onProof={(p) => setProofs((x) => ({ ...x, email: p }))} />}
                      <div data-err={say('payout') ? '1' : undefined}>
                        <span className="mb-1 block text-[15px] font-semibold">{T('টাকা কোথায় পাবেন', 'Where you are paid')}</span>
                        <div className="grid gap-2 sm:grid-cols-[.8fr_1.2fr]">
                          <Select aria-label={T('পেমেন্টের ধরন', 'Payout method')} className="!h-12" value={f.payoutKind} onChange={set('payoutKind')}><option value="">{T('পরে দেব', 'Later')}</option>{Object.entries(PAYOUT_KINDS).map(([k, p]) => <option key={k} value={k}>{L(p)}</option>)}</Select>
                          {f.payoutKind && <Input aria-label={T('ওয়ালেট বা হিসাব নম্বর', 'Wallet or account number')} className="!h-12" value={f.payoutAccount} onChange={set('payoutAccount')} inputMode="numeric" />}
                        </div>
                        <FieldErr>{say('payout')}</FieldErr>
                      </div>
                    </Optional>
                  </>
                )}

                {step.id === 'send' && (
                  <>
                    <Review f={f} role={role} land={landNow ? land : null} papers={papers} goTo={(id) => go(steps.findIndex((x) => x.id === id))} T={T} L={L} lang={s.lang} />
                    {checked.value && Object.keys(checked.errors).every((k) => k === 'consent') && <AgentReply reply={false} agent={agentCheck({ ...checked.value, status: ROLES[role].approval === 'none' ? 'active' : 'pending', verified: { phone: !!proofs.phone?.confirmed } }, { now: new Date().toISOString() })} />}
                    <label className="flex items-start gap-3 rounded-xl border-2 border-border bg-white p-3.5 text-[15px] leading-7 has-[:checked]:border-primary-700" data-err={say('consent') ? '1' : undefined}>
                      <input type="checkbox" checked={f.consent} onChange={set('consent')} className="mt-1.5 h-5 w-5 shrink-0 accent-primary-700" />
                      <span>{T('তথ্যগুলো সত্য। উপজেলা কৃষি অফিস এগুলো দেখতে পারবে; ভুল তথ্য দিলে অ্যাকাউন্ট বন্ধ হতে পারে।', 'These details are true. The upazila agriculture office may see them, and false details can close the account.')}</span>
                    </label>
                    <FieldErr>{say('consent')}</FieldErr>
                  </>
                )}
                {fail && <Note tone="warn">{fail}</Note>}
              </div>

              <Button type="submit" loading={busy} className="mt-7 !h-14 w-full text-[17px]">{step.id === 'send' ? (ROLES[role].approval === 'none' ? T('অ্যাকাউন্ট খুলুন', 'Open my account') : T('অফিসে পাঠান', 'Send to the office')) : at === 0 ? T('সব আছে, শুরু করি', 'I have them, start') : T('পরের ধাপ', 'Next')}{step.id !== 'send' && <ChevronRight size={20} />}</Button>
              {step.id === 'send' && <div className="mt-4"><ModeNote mode={mode} T={T} /></div>}
            </form>
          )}
        </div>
      </div>
    </main>
  );
}

function Pick({ T, L, onPick }) {
  return (
    <>
      <h1 className="text-[32px] font-bold leading-tight">{T(`${PROJECT_NAME}-এ অ্যাকাউন্ট খুলুন`, `Open an ${PROJECT_NAME} account`)}</h1>
      <p className="mt-2 text-[17px] leading-7 text-muted">{T('আপনি কী কাজ করেন?', 'What do you do?')}</p>
      <ul className="mt-5 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-white">
        {SIGNUP_ROLES.map((k) => {
          const Icon = ROLE_ICON[k];
          return (
            <li key={k}>
              <button type="button" onClick={() => onPick(k)} className="flex min-h-[76px] w-full items-center gap-4 px-4 py-3 text-left transition-colors hover:bg-primary-50 focus-visible:bg-primary-50">
                <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl ${k === 'farmer' ? 'bg-primary-700 text-paddy-300' : 'bg-primary-100 text-primary-800'}`}><Icon size={24} /></span>
                <span className="min-w-0 flex-1"><span className="block text-[17.5px] font-bold">{L(ROLES[k])}</span><span className="block text-[14.5px] leading-6 text-muted">{L(ROLES[k].does)}</span></span>
                <span className={`hidden shrink-0 text-right text-[13px] font-semibold leading-5 sm:block ${ROLES[k].approval === 'none' ? 'text-emerald-800' : 'text-amber-900'}`}>{ROLES[k].approval === 'none' ? T('সঙ্গে সঙ্গে চালু', 'Opens at once') : T('অফিস দেখে চালু', 'Office opens it')}</span>
                <ChevronRight size={20} className="shrink-0 text-primary-600" />
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-5 text-[15px] leading-7 text-muted">{T('কৃষি কর্মকর্তার অ্যাকাউন্ট নিয়োগের পর তৈরি হয়, এখানে খোলা যায় না।', 'Agriculture officers’ accounts are made on appointment, not here.')} {T('অ্যাকাউন্ট আছে?', 'Have an account?')} <Link to="/login" className="font-bold text-primary-800 underline">{T('সাইন ইন', 'Sign in')}</Link></p>
    </>
  );
}

function Choice({ on, onChange, children, type = 'radio', name }) {
  return (
    <label className={`flex min-h-12 cursor-pointer items-center gap-2.5 rounded-xl border-2 px-3 py-2 text-[15px] font-semibold leading-tight has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-primary-500/25 ${on ? 'border-primary-700 bg-primary-50 text-primary-950' : 'border-border bg-white'}`}>
      <input type={type} name={name} checked={on} onChange={onChange} className="h-4 w-4 shrink-0 accent-primary-700" />{children}
    </label>
  );
}
// Things a farmer may skip stay folded; everyone else sees the same boxes open.
function Optional({ when, label, open = false, children }) {
  if (!when) return <>{children}</>;
  return <details open={open} className="group"><summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-[15px] font-bold text-primary-800"><ChevronRight size={18} className="transition-transform group-open:rotate-90 motion-reduce:transition-none" />{label}</summary><div className="space-y-5 pt-2">{children}</div></details>;
}

function Dob({ value, onChange, err, T, lang }) {
  const [y0, m0, d0] = value ? value.split('-') : ['', '', ''];
  const [p, setP] = useState({ y: y0, m: m0, d: d0 ? String(Number(d0)) : '' });
  const put = (k) => (e) => {
    const n = { ...p, [k]: k === 'm' ? e.target.value : normDigits(e.target.value).replace(/\D/g, '').slice(0, k === 'y' ? 4 : 2) };
    setP(n);
    onChange(n.y.length === 4 && n.m && n.d ? `${n.y}-${n.m}-${n.d.padStart(2, '0')}` : '');
  };
  return (
    <fieldset data-err={err ? '1' : undefined}>
      <legend className="mb-1 text-[15px] font-semibold">{T('জন্মতারিখ', 'Date of birth')}</legend>
      <div className="grid grid-cols-[.7fr_1.4fr_1fr] gap-2">
        <Input value={p.d} onChange={put('d')} inputMode="numeric" autoComplete="bday-day" placeholder={T('দিন', 'Day')} aria-label={T('দিন', 'Day')} className="!h-12 text-[16px]" />
        <Select value={p.m} onChange={put('m')} autoComplete="bday-month" aria-label={T('মাস', 'Month')} className="!h-12"><option value="">{T('মাস', 'Month')}</option>{MONTHS[lang === 'en' ? 'en' : 'bn'].map((m, i) => <option key={m} value={String(i + 1).padStart(2, '0')}>{m}</option>)}</Select>
        <Input value={p.y} onChange={put('y')} inputMode="numeric" autoComplete="bday-year" placeholder={T('বছর', 'Year')} aria-label={T('বছর', 'Year')} className="!h-12 text-[16px]" />
      </div>
      <FieldErr>{err}</FieldErr>
    </fieldset>
  );
}

function Place({ f, patch, err, T, L }) {
  const divisions = useMemo(() => getDivisions(), []);
  const districts = useMemo(() => (f.division ? getDistricts(f.division) : []), [f.division]);
  const upazilas = useMemo(() => (f.district ? getUpazilas(f.district, f.division) : []), [f.district, f.division]);
  const one = (label, value, onChange, list, key, off) => (
    <label className="block"><span className="mb-1 block text-[15px] font-semibold">{label}</span>
      <Select value={value} disabled={off} onChange={onChange} className="!h-12"><option value="">{T('বেছে নিন', 'Choose')}</option>{list.map((d) => <option key={d[key]} value={d[key]}>{L(d)}</option>)}</Select></label>
  );
  return (
    <div data-err={err ? '1' : undefined}>
      <div className="grid gap-3 sm:grid-cols-3">
        {one(T('বিভাগ', 'Division'), f.division, (e) => patch({ division: e.target.value, district: '', upazila: '' }), divisions, 'en')}
        {one(T('জেলা', 'District'), f.district, (e) => patch({ district: e.target.value, upazila: '' }), districts, 'en', !f.division)}
        {one(T('উপজেলা', 'Upazila'), f.upazila, (e) => patch({ upazila: e.target.value }), upazilas, 'id', !f.district)}
      </div>
      <FieldErr>{err}</FieldErr>
    </div>
  );
}

function Strength({ f, T, L }) {
  if (!f.password) return null;
  const pw = passwordCheck(f.password, { phone: f.phone, name: f.name });
  const n = pw.ok ? Math.max(1, pw.score) : 0;
  return (
    <span className="mt-2 block" aria-live="polite">
      <span className="flex gap-1">{[1, 2, 3, 4].map((i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= n ? (n < 2 ? 'bg-amber-400' : 'bg-emerald-600') : 'bg-border'}`} />)}</span>
      <span className={`mt-1 block text-[13px] font-semibold ${pw.ok ? 'text-emerald-800' : 'text-ink/70'}`}>{pw.ok ? (n < 2 ? T('চলবে; আরও লম্বা হলে ভালো', 'This works; longer is better') : T('শক্ত পাসওয়ার্ড', 'Strong password')) : L(PASSWORD_PROBLEM[pw.problems[0]])}</span>
    </span>
  );
}

function Review({ f, role, land, papers, goTo, T, L, lang }) {
  const rows = [
    ['phone', T('মোবাইল', 'Mobile'), f.phone],
    ['who', T('নাম', 'Name'), f.name], ['who', T('এনআইডি', 'NID'), `••••${normDigits(f.nid).slice(-4)}`],
    ['place', T('ঠিকানা', 'Address'), `${f.address}, ${f.union}, ${upazilaName(f.upazila, lang)}`],
    ...(role === 'farmer' ? [['land', T('জমি', 'Land'), land ? `${L(HOLDINGS[land.holding] ?? { bn: '', en: '' })}, ${land.mouza}${land.khatian ? T(`, খতিয়ান ${land.khatian}`, `, khatian ${land.khatian}`) : ''}${land.dag ? T(`, দাগ ${land.dag}`, `, dag ${land.dag}`) : ''}` : T('পরে দেবেন', 'To be added later')]] : []),
    ...papers.map((k) => ['papers', L(FIELD_RULES[k]), k === 'sells' ? f.sells.map((x) => L(SELL_KINDS[x])).join(', ') : f[k]]),
  ];
  return (
    <dl className="divide-y divide-border rounded-2xl border border-border bg-white px-4">
      {rows.map(([id, k, v]) => <div key={k} className="flex items-start gap-3 py-2.5 text-[15px]"><dt className="w-[34%] shrink-0 text-muted">{k}</dt><dd className="min-w-0 flex-1 break-words font-semibold">{v}</dd><button type="button" onClick={() => goTo(id)} aria-label={T(`${k} বদলান`, `Change ${k.toLowerCase()}`)} className="min-h-8 shrink-0 text-[14px] font-bold text-primary-800 underline">{T('বদলান', 'Change')}</button></div>)}
    </dl>
  );
}

// Each step can be heard: many farmers would rather listen than read.
function SPOKEN(id, role, again, needs, lang) {
  const bn = {
    ready: `শুরুর আগে এগুলো হাতে রাখুন। ${needs.join('। ')}।`, phone: 'আপনার মোবাইল নম্বর লিখুন। তারপর কোড নেওয়ার বোতাম চাপুন, আর যে ছয় অঙ্কের কোড আসবে সেটি লিখুন।',
    who: 'এনআইডি কার্ড দেখে আপনার নাম, এনআইডি নম্বর, জন্মতারিখ আর পিতা বা স্বামীর নাম লিখুন।', place: 'বিভাগ, জেলা আর উপজেলা বেছে নিন। তারপর ইউনিয়ন আর গ্রামের নাম লিখুন।',
    land: 'জমির তথ্য এখন দিতে পারেন, পরেও দিতে পারেন। এখন দিলে খতিয়ান দেখে মৌজা, খতিয়ান আর দাগ নম্বর লিখুন।', papers: 'আপনার কাজের কাগজ দেখে নম্বর আর মেয়াদ লিখুন। আসল কাগজ পরে অফিসে দেখাতে হবে।',
    pass: again ? 'এই অ্যাকাউন্টের আগের পাসওয়ার্ডটি লিখুন।' : 'একটি পাসওয়ার্ড দিন, কমপক্ষে দশ অক্ষরের। কাউকে বলবেন না।', send: 'সব তথ্য একবার দেখে নিন। ঠিক থাকলে টিক দিয়ে নিচের বোতাম চাপুন।',
  };
  const en = {
    ready: `Have these in hand before you start. ${needs.join('. ')}.`, phone: 'Type your mobile number. Then ask for the code, and type the six digits that arrive.', who: 'From your NID card, write your name, NID number, date of birth, and father’s or husband’s name.',
    place: 'Choose your division, district and upazila. Then write the union and village.', land: 'You can give your land details now or later. If now, copy the mouza, khatian and dag numbers from the khatian.', papers: 'Copy the numbers and expiry dates from your papers. You will show the originals at the office later.',
    pass: again ? 'Type the password this account already has.' : 'Set a password of at least ten characters. Tell nobody.', send: 'Read everything once. If it is right, tick the box and press the button.',
  };
  return { text: (lang === 'en' ? en : bn)[id], lang };
}
function Listen({ text }) {
  const { T } = useStore();
  const [on, setOn] = useState(false);
  const stop = () => { import('../../voice/speech').then((m) => m.stopSpeaking?.()); setOn(false); };
  useEffect(() => () => { if (on) import('../../voice/speech').then((m) => m.stopSpeaking?.()); }, [on, text.text]);
  const play = async () => {
    if (on) { stop(); return; }
    setOn(true);
    const end = () => setOn(false);
    try { const m = await import('../../voice/speech'); await m.speakNatural(text.text, text.lang, { onEnd: end, onError: end }); } catch { end(); }
  };
  return <button type="button" onClick={play} aria-pressed={on} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-paddy-100 px-4 text-[14.5px] font-bold text-paddy-700 hover:bg-paddy-300/60">{on ? <Square size={15} /> : <Volume2 size={18} />}{on ? T('থামান', 'Stop') : T('শুনুন', 'Listen')}</button>;
}

function Done({ done, T, L, onGo }) {
  const a = done.account, open = a.status === 'active';
  return (
    <div className="space-y-5">
      <div>
        <CheckCircle2 size={44} className={open ? 'text-emerald-600' : 'text-amber-500'} />
        <h1 className="mt-3 text-[30px] font-bold leading-tight">{open ? T('আপনার অ্যাকাউন্ট চালু', 'Your account is open') : T('আবেদন অফিসে গেছে', 'Your application is with the office')}</h1>
        {!open && <p className="mt-2 text-[16px] leading-7 text-ink/80">{T(`${upazilaName(a.upazila, 'bn')} উপজেলা কৃষি অফিস এখন আপনার তথ্য দেখবে। আপনি সাইন ইন আছেন; অবস্থা যেকোনো সময় নিজের পাতায় দেখতে পারবেন।`, `The ${upazilaName(a.upazila, 'en')} upazila agriculture office looks at it next. You are signed in, and can see where it stands on your own page.`)}</p>}
      </div>
      <AgentReply agent={a.agent} />
      <MemberCard account={a} />
      <Button className="!h-14 w-full text-[17px]" onClick={onGo}>{open ? T('কাজ শুরু করুন', 'Start') : T('আবেদনের অবস্থা দেখুন', 'See my application')}</Button>
    </div>
  );
}
