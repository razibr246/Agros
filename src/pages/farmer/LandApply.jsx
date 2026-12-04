// Farmer: apply to have a field's details checked by the upazila agriculture office, and track every application.
// The application is a record of what the farmer says (mouza, dag, khatian) plus the field drawn on the map; the
// office confirms farming details only. Nothing here gives or proves ownership.
import { useEffect, useMemo, useState } from 'react';
import { FileSignature, Send, Search, CheckCircle2, LogOut, Undo2, CircleSlash, AlertTriangle, CircleHelp, ShieldCheck, Share2, Save, Info, Plus, Ruler, Scale, Bot, Link2, Clock } from 'lucide-react';
import { useStore } from '../../store';
import { useAuth } from '../../auth/AuthProvider';
import { Card, Button, Input, Select, Textarea, Note, Badge, PageHeader, Tags } from '../../components/ui';
import { DrawField, ApplicationsMap } from '../../components/land/LandMap';
import { ChauhaddiEditor, ChauhaddiPanel } from '../../components/land/Chauhaddi';
import { GEO } from '../../data/geo';
import { STORAGE_PREFIX } from '../../config/brand';
import CreateAccount from '../../components/land/CreateAccount';
import { useLand, setLandToken, refreshLive } from '../../land/landStore';
import { UPAZILAS } from '../../data/upazilas';
import { UNIONS } from '../../data/demo';
import { LEVELS } from '../../data/stories';
import { RABI_CROPS, ROTATION_CROPS, cropName } from '../../engine/crops';

const CROP_IDS = [...Object.keys(RABI_CROPS), ...Object.keys(ROTATION_CROPS)];
import { num } from '../../engine/dates';
import { validateApplication, SURVEY_TYPES, STATUS, isApplicationId, allowedActions, ACTIONS, buildApplication, verifyApplication, BAND, SIDES, WAIT_TARGET_DAYS } from '../../engine/landApplication';
import { bnDigits } from '../../engine/dates';
import { measure, UNIT_M2 } from '../../engine/landgeom';
import { landCase, measureQuality, landSummary, TAX_FREE_BIGHA, CEILING_BIGHA } from '../../engine/landCase';
import { lawById } from '../../data/knowledge/landLaw';

const TONE = { sky: 'blue', amber: 'amber', violet: 'violet', green: 'green', red: 'red', gray: 'slate' };
export const StatusBadge = ({ status }) => { const { L } = useStore(); const s = STATUS[status]; return s ? <Badge tone={TONE[s.tone]}>{L(s)}</Badge> : null; };

export function useLandSession() {
  const auth = useAuth();
  const land = useLand();
  useEffect(() => { if (land.live) { setLandToken(auth.getAccessTokenSilently); refreshLive(); } }, [land.live, auth.isAuthenticated]); // eslint-disable-line react-hooks/exhaustive-deps
  return land;
}

export default function LandApply() {
  const { T, L, s, farmer, profile } = useStore();
  const land = useLandSession();
  const me = land.current;
  // The farmer is already signed in to the app: give them their land account on this device instead of asking them
  // to create one. Live mode (Auth0 + server) keeps its own verified sign-in.
  useEffect(() => {
    if (land.live || me || !farmer?.id) return;
    land.linkFarmer({ farmerId: farmer.id, name: farmer.name?.en || farmer.name?.bn, nameBn: farmer.name?.bn ?? null, phone: profile?.mobile ?? null, upazila: farmer.upazila, union: farmer.union });
  }, [land.live, me, farmer?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const mine = useMemo(() => (me ? land.apps.filter((a) => a.applicantId === me.id) : []), [land.apps, me]);
  const [showForm, setShowForm] = useState(false);
  const [done, setDone] = useState(null);

  return (
    <div className="space-y-5">
      <PageHeader eyebrow={T('জমির আবেদন', 'Land application')} title={T('জমির তথ্য উপজেলা অফিসে পাঠান', 'Send your field’s details to the upazila office')}
        subtitle={T('মৌজা, দাগ, খতিয়ান আর মানচিত্রে জমির সীমানা দিন। অফিস চাষের তথ্য যাচাই করবে; মালিকানা ঠিক করে ভূমি অফিস, এই অ্যাপ নয়।', 'Give the mouza, dag, khatian and the field’s boundary on the map. The office checks the farming details; ownership is decided by the land office, not this app.')} />
      {!land.live && <Note tone="gold">{T('ডেমো: আবেদন এই ব্রাউজারেই থাকে, কোনো অফিসে যায় না। আসল সার্ভার চালু হলে এই পাতা নিজে থেকেই সেখানে পাঠাবে।', 'Demo: applications stay in this browser and reach no office. When the live server is switched on, this page sends them there by itself.')}</Note>}

      <ProcessGuide />
      {!me ? (
        <Card className="max-w-xl p-5">
          <h2 className="mb-3 text-[18px] font-bold">{T('আগে অ্যাকাউন্ট খুলুন', 'First, create your account')}</h2>
          <CreateAccount />
          {!land.live && land.accounts.length > 0 && (
            <div className="mt-4 border-t border-border pt-3 text-[13.5px]">
              <p className="font-bold">{T('এই ফোনে আগের অ্যাকাউন্ট', 'Accounts on this phone')}</p>
              {land.accounts.map((a) => <button key={a.id} type="button" className="mt-1 block text-primary-700 underline" onClick={() => land.signIn(a.id)}>{a.name} · {a.email}</button>)}
            </div>
          )}
        </Card>
      ) : (<>
        <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div><p className="text-[16px] font-bold">{me.nameBn ? T(me.nameBn, me.name) : me.name}</p><p className="text-[13.5px] text-muted">{[me.email, me.phone, L(UPAZILAS[me.upazila]?.name ?? { bn: '', en: '' })].filter(Boolean).join(' · ')}</p>
            {me.linked && <p className="mt-0.5 flex items-center gap-1 text-[12.5px] font-semibold text-primary-800"><Link2 size={13} />{T('আপনার কৃষক অ্যাকাউন্টের সাথে যুক্ত; আলাদা অ্যাকাউন্ট লাগবে না।', 'Linked to your farmer account; no separate account needed.')}</p>}</div>
          <div className="flex gap-2">
            {!showForm && <Button onClick={() => { setShowForm(true); setDone(null); }}>{mine.length ? <Plus size={16} /> : <FileSignature size={16} />}{mine.length ? T('আরেকটি জমি যোগ করুন', 'Add another field') : T('প্রথম জমি যোগ করুন', 'Add your first field')}</Button>}
            {!land.live && !me.linked && <Button variant="ghost" onClick={land.signOut}><LogOut size={16} />{T('বের হোন', 'Sign out')}</Button>}
          </div>
        </Card>
        {done && <Note tone="ok"><span><b>{T('আবেদন জমা হয়েছে।', 'Application submitted.')}</b> {T('আবেদন নম্বর', 'Request ID')}: <b className="font-mono">{done.id}</b>. {T(`এটি ${UPAZILAS[done.officeUpazila]?.name.bn} উপজেলা কৃষি অফিসে গেছে।`, `It went to the ${UPAZILAS[done.officeUpazila]?.name.en} upazila agriculture office.`)}</span></Note>}
        {showForm && <ApplyForm me={me} onCancel={() => setShowForm(false)} onDone={(app) => { setShowForm(false); setDone(app); }} />}
        {mine.length > 0 && <MyFields apps={mine} onAdd={() => { setShowForm(true); setDone(null); }} adding={showForm} />}
        <Track apps={mine} me={me} />
      </>)}
      <TrackById apps={land.apps} lang={s.lang} />
    </div>
  );
}

function ApplyForm({ me, onDone, onCancel }) {
  const { T, L, s } = useStore();
  const land = useLand();
  const upzList = LEVELS.map((l) => UPAZILAS[l.upz]).filter(Boolean);
  // A half-filled form is kept on this phone, so a farmer can fetch the khatian copy and come back later.
  const DRAFT = `${STORAGE_PREFIX}.land.draft.${me.id}`;
  const draft = useMemo(() => { try { return JSON.parse(localStorage.getItem(DRAFT) ?? 'null'); } catch { return null; } }, [DRAFT]);
  const [f, setF] = useState(() => ({ upazila: me.upazila, union: me.union ?? '', mouza: '', jl: '', sheet: '', dag: '', khatian: '', survey: 'RS', declaredDec: '', crop: 'boro', consent: false, docs: [], chauhaddi: [], ...(draft?.f ?? {}) }));
  const [shape, setShape] = useState(() => draft?.shape ?? { boundary: null, source: null, gpsAccM: null });
  const [savedAt, setSavedAt] = useState(draft?.at ?? null);
  useEffect(() => {
    const t = setTimeout(() => { try { const at = new Date().toISOString(); localStorage.setItem(DRAFT, JSON.stringify({ f: { ...f, consent: false }, shape, at })); setSavedAt(at); } catch { /* storage full or blocked */ } }, 600);
    return () => clearTimeout(t);
  }, [f, shape, DRAFT]);
  const clearDraft = () => { try { localStorage.removeItem(DRAFT); } catch { /* ignore */ } };
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value, ...(k === 'upazila' ? { union: '' } : {}) });
  const unions = UNIONS.filter((u) => u.upazila === f.upazila);
  const u = unions.find((x) => x.id === f.union);
  const center = u ? [u.lat, u.lon] : UPAZILAS[f.upazila]?.center ?? [24.4667, 88.3306];
  const m = shape.boundary ? measure(shape.boundary) : null;

  const addDocs = async (e) => {
    // Only the file's name, size and SHA-256 fingerprint are kept: the file itself never leaves the phone in the demo.
    const files = [...(e.target.files ?? [])].slice(0, 5);
    const docs = await Promise.all(files.map(async (file) => {
      const buf = await file.arrayBuffer();
      const h = await crypto.subtle.digest('SHA-256', buf);
      return { name: file.name, size: file.size, sha256: [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('') };
    }));
    setF((x) => ({ ...x, docs }));
  };
  const submit = async (e) => {
    e.preventDefault();
    const v = validateApplication(form);
    setErrors(v.errors);
    if (!v.ok) return;
    setBusy(true);
    const app = await land.submit(me, v.value);
    setBusy(false);
    if (app) { clearDraft(); onDone(app); }
  };
  // The same rules the office runs, on the draft, before it is sent: a problem is fixed now, not after a week's wait.
  const form = { ...f, boundary: shape.boundary, boundarySource: shape.source, gpsAccM: shape.gpsAccM };
  const pre = useMemo(() => {
    const v = validateApplication({ ...form, consent: true });
    if (!form.boundary) return null;
    const draftApp = buildApplication({ id: me.id, name: me.name }, { ...v.value, chauhaddi: v.value.chauhaddi }, { id: 'DRAFT', at: new Date().toISOString() });
    return verifyApplication(draftApp, { upazilaRing: GEO[f.upazila]?.boundary?.ring, unionCentre: u ? { lat: u.lat, lon: u.lon } : null, others: land.apps });
  }, [JSON.stringify(form), land.apps]); // eslint-disable-line react-hooks/exhaustive-deps
  const steps = [
    { n: 1, bn: 'জায়গা', en: 'Place', ok: !!(f.upazila && f.union) },
    { n: 2, bn: 'রেকর্ড', en: 'Record', ok: !!(f.mouza && f.jl && f.dag && f.khatian) },
    { n: 3, bn: 'সীমানা', en: 'Boundary', ok: !!shape.boundary && Number(f.declaredDec) > 0 },
    { n: 4, bn: 'চৌহদ্দি', en: 'Four sides', ok: (f.chauhaddi ?? []).length > 0 },
    { n: 5, bn: 'কাগজ ও সম্মতি', en: 'Papers & consent', ok: f.consent },
  ];
  const err = (k) => errors[k] && <span className="mt-1 block text-[12.5px] font-semibold text-red-700" role="alert">{L(errors[k])}</span>;
  const lab = 'block text-[13.5px] font-bold text-ink';
  const field = (k, bn, en, props = {}) => <label className={lab}>{T(bn, en)}<Input value={f[k]} onChange={set(k)} className="mt-1" {...props} />{err(k)}</label>;

  return (
    <Card className="p-5">
      <form onSubmit={submit} noValidate className="space-y-5">
        <ol className="grid grid-cols-5 gap-1.5" aria-label={T('ধাপ', 'Steps')}>
          {steps.map((x) => <li key={x.n} className={`rounded-xl px-2 py-1.5 text-center text-[12px] font-semibold leading-4 ${x.ok ? 'bg-primary-50 text-primary-800 ring-1 ring-primary-200' : 'bg-surface-2 text-muted'}`}>
            {x.ok ? <CheckCircle2 size={14} className="mx-auto mb-0.5" /> : <span className="block">{T(bnDigits(x.n), String(x.n))}</span>}{T(x.bn, x.en)}</li>)}
        </ol>
        {savedAt && <p className="flex items-center gap-1.5 text-[12.5px] text-muted"><Save size={13} />{T('খসড়া এই ফোনে রাখা আছে; পরে এসে শেষ করতে পারবেন।', 'Draft kept on this phone; you can come back and finish later.')}</p>}
        <section>
          <h2 className="text-[17px] font-bold">{T('১. জমি কোথায়', '1. Where the field is')}</h2>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            <label className={lab}>{T('উপজেলা', 'Upazila')}<Select value={f.upazila} onChange={set('upazila')} className="mt-1">{upzList.map((x) => <option key={x.id} value={x.id}>{L(x.name)}</option>)}</Select>{err('upazila')}</label>
            <label className={lab}>{T('ইউনিয়ন', 'Union')}<Select value={f.union} onChange={set('union')} className="mt-1"><option value="">{T('বেছে নিন', 'Choose')}</option>{unions.map((x) => <option key={x.id} value={x.id}>{L(x)}</option>)}</Select>{err('union')}</label>
          </div>
        </section>
        <section>
          <h2 className="text-[17px] font-bold">{T('২. জমির রেকর্ডের তথ্য (আপনার দেওয়া)', '2. Land record details (as you give them)')}</h2>
          <p className="text-[13px] text-muted">{T('বাংলা বা ইংরেজি সংখ্যা দুটোই চলবে। অ্যাপ এগুলো সরকারি রেকর্ডের সাথে মেলাতে পারে না; কর্মকর্তা দেখবেন।', 'Bangla or English digits both work. The app cannot match these to government records; the officer checks them.')}</p>
          <details className="mt-1 text-[13px]"><summary className="flex cursor-pointer items-center gap-1 font-semibold text-primary-800"><Info size={14} />{T('এই নম্বরগুলো কোথায় পাব?', 'Where do I find these numbers?')}</summary>
            <p className="mt-1 leading-5 text-muted">{T('খতিয়ানের (পর্চা) কপির ওপরে মৌজার নাম, জে.এল. নম্বর আর খতিয়ান নম্বর লেখা থাকে; ভেতরের সারিতে আপনার দাগ নম্বর। কোন জরিপের খতিয়ান (সিএস, এসএ, আরএস, বিআরএস) তা-ও কপিতে লেখা থাকে। না থাকলে ইউনিয়ন ভূমি অফিসে জিজ্ঞেস করুন।', 'The khatian (porcha) copy shows the mouza name, JL number and khatian number at the top, and your dag number in its rows. It also says which survey it is from (CS, SA, RS, BRS). If you do not have one, ask at the union land office.')}</p></details>
          <div className="mt-2 grid gap-3 sm:grid-cols-3">
            {field('mouza', 'মৌজা', 'Mouza')}
            {field('jl', 'জে.এল. নম্বর', 'JL number', { inputMode: 'numeric' })}
            <label className={lab}>{T('জরিপ', 'Survey')}<Select value={f.survey} onChange={set('survey')} className="mt-1">{Object.entries(SURVEY_TYPES).map(([k, v]) => <option key={k} value={k}>{L(v)}</option>)}</Select>{err('survey')}</label>
            {field('sheet', 'শিট নম্বর (ঐচ্ছিক)', 'Sheet no. (optional)')}
            {field('dag', 'দাগ নম্বর', 'Dag (plot) number', { inputMode: 'numeric' })}
            {field('khatian', 'খতিয়ান নম্বর', 'Khatian number', { inputMode: 'numeric' })}
          </div>
        </section>
        <section>
          <h2 className="text-[17px] font-bold">{T('৩. মানচিত্রে জমির সীমানা', '3. The field’s boundary on the map')}</h2>
          <div className="mt-2"><DrawField key={`${f.upazila}-${f.union}`} center={center} onChange={setShape} initial={draft?.shape?.boundary ?? null} /></div>
          {err('boundary')}
          {m && <p className="mt-2 text-[14px]"><b>{T('আঁকা জমির মাপ', 'Drawn area')}: {num(m.areaM2 / UNIT_M2.decimal, s.lang, { dp: 1 })} {T('শতক', 'decimals')}</b> <Tags list={['RULE']} /> <span className="text-muted">({T('পৃথিবীর বাঁক ধরে মাপা', 'geodesic')})</span></p>}
          {shape.boundary && <MeasurePanel q={measureQuality(shape.boundary, { source: shape.source ?? 'drawn', gpsAccM: shape.gpsAccM, declaredDec: f.declaredDec })} />}
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {field('declaredDec', 'জমির পরিমাণ (শতক), আপনার হিসাবে', 'Land area (decimals), as you know it', { inputMode: 'decimal' })}
            <label className={lab}>{T('এখন কী চাষ হয়', 'What it grows now')}<Select value={f.crop} onChange={set('crop')} className="mt-1">{CROP_IDS.map((c) => <option key={c} value={c}>{cropName(c, s.lang)}</option>)}</Select></label>
          </div>
        </section>
        <section>
          <h2 className="text-[17px] font-bold">{T('৪. চৌহদ্দি: চার দিকে কী আছে', '4. Four sides: what is around the field')}</h2>
          <div className="mt-2"><ChauhaddiEditor boundary={shape.boundary} value={f.chauhaddi} onChange={(chauhaddi) => setF((x) => ({ ...x, chauhaddi }))} /></div>
        </section>
        <section>
          <h2 className="text-[17px] font-bold">{T('৫. কাগজ (ঐচ্ছিক) ও সম্মতি', '5. Papers (optional) and consent')}</h2>
          <input type="file" multiple accept="image/*,application/pdf" onChange={addDocs} className="mt-2 block text-[13.5px]" />
          {f.docs.length > 0 && <p className="mt-1 text-[12.5px] text-muted">{f.docs.map((d) => d.name).join(', ')} — {T('ডেমোতে শুধু নাম আর আঙুলছাপ (SHA-256) রাখা হয়, ফাইল নয়।', 'in the demo only the names and fingerprints (SHA-256) are kept, not the files.')}</p>}
          <label className="mt-3 flex items-start gap-2 text-[13.5px] leading-5"><input type="checkbox" checked={f.consent} onChange={set('consent')} className="mt-0.5 h-4 w-4" />
            <span>{T('আমি জানি এই আবেদন মালিকানা দেয় না; দেওয়া তথ্য আমার জানামতে সঠিক।', 'I understand this application does not give ownership; the details are true to my knowledge.')}</span></label>
          {err('consent')}
        </section>
        {pre && <PreCheck v={pre} />}
        <p className="text-[12.5px] text-muted">{T(`জমার পর: অফিস সাধারণত ${bnDigits(WAIT_TARGET_DAYS)} দিনের মধ্যে প্রথমবার দেখে (অ্যাপের লক্ষ্য, সরকারি নিয়ম নয়)। দরকার হলে তথ্য চাইবে বা মাঠে আসবে; শেষে চাষের তথ্য নিশ্চিত করবে বা মালিকানার প্রশ্ন হলে ভূমি অফিসে পাঠাবে।`, `After you send it: the office usually takes a first look within ${WAIT_TARGET_DAYS} days (the app’s target, not a government rule). It may ask for information or visit the field; at the end it confirms the farming details, or refers an ownership question to the land office.`)}</p>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" loading={busy}><Send size={16} />{T('জমা দিন', 'Submit')}</Button>
          <Button variant="ghost" onClick={onCancel}>{T('বাতিল', 'Cancel')}</Button>
        </div>
      </form>
    </Card>
  );
}

// What a farmer can do about each check that did not pass.
const FIX = {
  V1_GEOMETRY: { bn: 'সীমানা আবার আঁকুন; কোণগুলো পরপর চাপুন, দাগ যেন না কাটে।', en: 'Draw the boundary again; tap the corners in order so the sides do not cross.' },
  V2_AREA: { bn: 'আপনার লেখা শতক আর আঁকা জমি মেলেনি: কাগজের পরিমাণ দেখুন, বা সীমানা ঠিক করুন।', en: 'Your decimals and the drawn field disagree: check the area on your papers, or fix the boundary.' },
  V3_IN_UPAZILA: { bn: 'জমি বেছে নেওয়া উপজেলার ভেতরে পড়েনি: উপজেলা ঠিক আছে কি না দেখুন।', en: 'The field is not inside the upazila you chose: check the upazila.' },
  V4_NEAR_UNION: { bn: 'জমি বেছে নেওয়া ইউনিয়ন থেকে দূরে: ইউনিয়ন ঠিক আছে কি না দেখুন।', en: 'The field is far from the union you chose: check the union.' },
  V5_CAPTURE: { bn: 'পারলে জমির আইল ধরে জিপিএস দিয়ে হাঁটুন; তাতে সীমানা আরও নির্ভরযোগ্য হয়।', en: 'If you can, walk the bunds with GPS; that makes the boundary more reliable.' },
  V6_OVERLAP: { bn: 'অন্য একটি আবেদনের জমির সাথে মিলে যায়: সীমানা ঠিক কি না দেখুন; ঠিক হলে অফিস ভূমি অফিসে পাঠাবে।', en: 'It overlaps another application’s field: check your boundary; if it is right, the office will refer it to the land office.' },
  V7_DUPLICATE_CLAIM: { bn: 'একই দাগ অন্য কেউও দিয়েছেন: নম্বর আবার দেখুন; ঠিক হলে এটি ভূমি অফিসের বিষয়।', en: 'Someone else gave the same dag: check the number; if it is right, this is for the land office.' },
  V8_ID_FORMAT: { bn: 'মৌজা, জে.এল., দাগ বা খতিয়ানের ধাঁচ ঠিক নয়: খতিয়ানের কপি দেখে লিখুন।', en: 'A mouza, JL, dag or khatian entry is malformed: copy it from your khatian.' },
  V11_NEIGHBOURS: { bn: 'প্রতিবেশীদের বলুন অফিস ফোন করতে পারে; সবাই মানলে মাঠ পরিদর্শন কম লাগে।', en: 'Tell your neighbours the office may call; if they all agree, a field visit is less often needed.' },
};
const PRE_ICON = { pass: [CheckCircle2, 'text-primary-700'], warn: [AlertTriangle, 'text-amber-600'], fail: [CircleSlash, 'text-red-600'], unavailable: [CircleHelp, 'text-slate-400'] };

/** "Check before you send": the office's own rules on the draft, with what to do about each. */
function PreCheck({ v }) {
  const { T, L } = useStore();
  const open = v.checks.filter((c) => c.status === 'fail' || c.status === 'warn');
  return (
    <section className={`rounded-2xl p-4 ring-1 ${open.some((c) => c.status === 'fail') ? 'bg-red-50/60 ring-red-200' : open.length ? 'bg-amber-50/60 ring-amber-200' : 'bg-primary-50/60 ring-primary-200'}`}>
      <h2 className="flex flex-wrap items-center gap-2 text-[16px] font-bold"><ShieldCheck size={17} />{T('পাঠানোর আগে যাচাই', 'Check before you send')}: {v.score ?? '—'}/100 <Tags list={['RULE']} /></h2>
      <p className="text-[13px] text-muted">{L(BAND[v.band])} · {T('অফিস যে নিয়মে দেখবে, সেই নিয়মেই এখানে দেখা হলো। জমা দিতে বাধা নেই।', 'The same rules the office will use. They do not stop you from sending it.')}</p>
      {open.length ? (
        <ul className="mt-2 space-y-1.5">{open.map((c) => { const [Icon, cls] = PRE_ICON[c.status]; return (
          <li key={c.id} className="flex gap-2 text-[13.5px] leading-5"><Icon size={16} className={`mt-0.5 shrink-0 ${cls}`} /><span>{L(c.evidence)}{FIX[c.id] && <b className="block font-semibold">{L(FIX[c.id])}</b>}</span></li>
        ); })}</ul>
      ) : <p className="mt-1 text-[13.5px] font-semibold text-primary-800">{T('যা মেলানো গেছে সব মিলেছে।', 'Everything that could be checked is consistent.')}</p>}
    </section>
  );
}

// The application's path so far, from its audit log, and what normally comes next.
const STEP_TEXT = {
  submit: { bn: 'জমা দিলেন', en: 'You sent it' }, start_review: { bn: 'অফিস দেখা শুরু করল', en: 'Office started the review' },
  request_info: { bn: 'অফিস তথ্য চাইল', en: 'Office asked for information' }, reply: { bn: 'আপনি উত্তর দিলেন', en: 'You replied' },
  schedule_inspection: { bn: 'মাঠ পরিদর্শন ঠিক হলো', en: 'Field visit scheduled' }, confirm: { bn: 'চাষের তথ্য নিশ্চিত', en: 'Farming details confirmed' },
  refer: { bn: 'ভূমি অফিসে পাঠানো হলো', en: 'Referred to the land office' }, reject: { bn: 'গ্রহণ করা হয়নি', en: 'Not accepted' },
  withdraw: { bn: 'প্রত্যাহার করলেন', en: 'You withdrew it' }, witness: { bn: 'প্রতিবেশীর উত্তর লেখা হলো', en: 'A neighbour’s answer was recorded' },
};
function Timeline({ app }) {
  const { T, L } = useStore();
  return (
    <ol className="mt-2 space-y-1 border-l-2 border-primary-200 pl-3 text-[13px]">
      {app.audit.map((e) => <li key={e.seq}><b>{L(STEP_TEXT[e.action] ?? { bn: e.action, en: e.action })}</b> <span className="text-muted">· {new Date(e.at).toLocaleDateString()}{e.action === 'witness' && e.reason ? ` · ${e.reason.split(' ')[0] in SIDES ? L(SIDES[e.reason.split(' ')[0]]) : ''}` : ''}</span></li>)}
      {['submitted', 'pending_review'].includes(app.status) && <li className="text-muted">{T(`এরপর: অফিসের পর্যালোচনা (লক্ষ্য ${bnDigits(WAIT_TARGET_DAYS)} দিন)`, `Next: the office review (target ${WAIT_TARGET_DAYS} days)`)}</li>}
    </ol>
  );
}

/** A message the farmer can send to the neighbours they named, so the office's call is not a surprise. */
function ShareWithNeighbours({ app }) {
  const { T } = useStore();
  const [copied, setCopied] = useState(false);
  const names = (app.chauhaddi ?? []).filter((c) => c.kind === 'neighbour' && c.name).map((c) => c.name);
  if (!names.length || !['submitted', 'pending_review', 'info_required', 'field_inspection'].includes(app.status)) return null;
  const text = T(`আমি দাগ ${app.claim.dag} (মৌজা ${app.claim.mouza}) জমির তথ্য উপজেলা কৃষি অফিসে দিয়েছি, আবেদন নম্বর ${app.id}। আমাদের মাঝের আইল ঠিক আছে কি না জানতে অফিস আপনাকে ফোন করতে পারে। এটা মালিকানার বিষয় নয়।`,
    `I have sent the details of my field, dag ${app.claim.dag} (mouza ${app.claim.mouza}), to the upazila agriculture office, request ${app.id}. The office may call you to ask whether the bund between our fields is right. This is not about ownership.`);
  const share = async () => {
    try { if (navigator.share) { await navigator.share({ text }); return; } await navigator.clipboard.writeText(text); setCopied(true); } catch { /* cancelled */ }
  };
  return (
    <div className="mt-2 rounded-xl bg-surface-2/60 p-3 text-[13px]">
      <p className="font-semibold">{T(`প্রতিবেশীদের জানিয়ে দিন: ${names.join(', ')}`, `Let your neighbours know: ${names.join(', ')}`)}</p>
      <p className="mt-1 text-muted">“{text}”</p>
      <Button variant="secondary" className="mt-2" onClick={share}><Share2 size={15} />{copied ? T('কপি হয়েছে', 'Copied') : T('পাঠান বা কপি করুন', 'Share or copy')}</Button>
    </div>
  );
}

function Track({ apps, me }) {
  const { T, L } = useStore();
  const land = useLand();
  const [reply, setReply] = useState({});
  const [msg, setMsg] = useState(null);
  if (!apps.length) return <Card className="p-5 text-[14px] text-muted">{T('এখনো কোনো আবেদন নেই।', 'No applications yet.')}</Card>;
  const act = async (id, action) => { const r = await land.act(id, action, me, reply[id] ?? ''); setMsg(r.ok ? null : { id, text: L(r.error) }); if (r.ok) setReply({ ...reply, [id]: '' }); };
  return (
    <div className="space-y-3">
      <h2 className="text-[18px] font-bold">{T('আমার আবেদন', 'My applications')}</h2>
      {apps.map((a) => {
        const can = allowedActions(a, { ...me, role: 'farmer' });
        return (
          <Card key={a.id} className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-mono text-[15px] font-bold">{a.id}</span><StatusBadge status={a.status} /></div>
            <p className="mt-1 text-[13.5px] text-muted">{T('মৌজা', 'Mouza')} {a.claim.mouza} · JL {a.claim.jl} · {T('দাগ', 'Dag')} {a.claim.dag} · {T('খতিয়ান', 'Khatian')} {a.claim.khatian} · {a.declaredDec} {T('শতক', 'dec')}</p>
            {(a.messages ?? []).map((m, i) => <p key={i} className="mt-1 text-[13.5px]"><b>{m.by === 'officer' ? T('অফিস', 'Office') : T('আপনি', 'You')}:</b> {m.text}</p>)}
            <Timeline app={a} />
            <CaseFile app={a} all={land.apps} />
            {(a.chauhaddi ?? []).length > 0 && <div className="mt-3"><ChauhaddiPanel app={a} /></div>}
            <ShareWithNeighbours app={a} />
            {can.includes('reply') && (
              <div className="mt-2 flex gap-2"><Textarea rows={2} value={reply[a.id] ?? ''} onChange={(e) => setReply({ ...reply, [a.id]: e.target.value })} placeholder={T('অফিসের প্রশ্নের উত্তর', 'Your answer to the office')} />
                <Button onClick={() => act(a.id, 'reply')}><Send size={15} />{L(ACTIONS.reply.label)}</Button></div>
            )}
            {can.includes('withdraw') && <Button variant="ghost" className="mt-2" onClick={() => act(a.id, 'withdraw')}><Undo2 size={15} />{L(ACTIONS.withdraw.label)}</Button>}
            {msg?.id === a.id && <p className="mt-1 text-[12.5px] font-semibold text-red-700">{msg.text}</p>}
            {a.status === 'confirmed' && <p className="mt-2 flex items-center gap-1.5 text-[13px] text-primary-800"><CheckCircle2 size={15} />{T('অফিস চাষের তথ্য নিশ্চিত করেছে। এটি মালিকানার কাগজ নয়।', 'The office confirmed the farming details. This is not a proof of ownership.')}</p>}
          </Card>
        );
      })}
    </div>
  );
}

function TrackById({ apps }) {
  const { T } = useStore();
  const [q, setQ] = useState('');
  const id = q.trim().toUpperCase();
  const valid = isApplicationId(id);
  const hit = valid ? apps.find((a) => a.id === id) : null;
  return (
    <Card className="max-w-xl p-4">
      <h2 className="flex items-center gap-2 text-[16px] font-bold"><Search size={17} />{T('আবেদন নম্বর দিয়ে খুঁজুন', 'Track by Request ID')}</h2>
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="SL-2026-00001-X" className="mt-2 font-mono" />
      {q && !valid && <p className="mt-1 text-[13px] text-red-700">{T('নম্বরটি ঠিক নয় (শেষ অক্ষরটি মিলছে না)।', 'That ID is not valid (the last letter does not match).')}</p>}
      {valid && !hit && <p className="mt-1 text-[13px] text-muted">{T('এই ফোনে এই নম্বরের আবেদন নেই।', 'No application with this ID on this device.')}</p>}
      {hit && <p className="mt-2 flex items-center gap-2 text-[14px]"><StatusBadge status={hit.status} /> {T('শেষ বদল', 'Last change')}: {new Date(hit.updatedAt).toLocaleDateString()}</p>}
    </Card>
  );
}

// ---- my fields, measuring, the case file and the law -------------------------------------------------------------

const UNIT_ROWS = [['dec', 'শতক', 'decimal', 1], ['katha', 'কাঠা', 'katha', 1], ['bigha', 'বিঘা', 'bigha', 2], ['acre', 'একর', 'acre', 2]];

/** Every field this farmer has sent, on the satellite map, with the total and the two lines in the law it touches. */
function MyFields({ apps, onAdd, adding }) {
  const { T, L, s } = useStore();
  const [sel, setSel] = useState(null);
  const sum = useMemo(() => landSummary(apps), [apps]);
  const tax = lawById('ldt-s3'), ceiling = lawById('lra-s4');
  const centre = useMemo(() => { const c = measure(apps.find((a) => a.boundary)?.boundary)?.centre; return c ? [c.lat, c.lon] : UPAZILAS[apps[0]?.officeUpazila]?.center ?? [23.8, 90.3]; }, [apps]);
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-[18px] font-bold">{T('আমার জমি', 'My fields')}</h2>
        <Badge tone="slate">{T(`${bnDigits(sum.count)}টি জমি`, `${sum.count} field(s)`)}</Badge>
        {!adding && <Button variant="secondary" className="ml-auto" onClick={onAdd}><Plus size={15} />{T('আরেকটি জমি যোগ করুন', 'Add another field')}</Button>}
      </div>
      <div className="mt-3 overflow-hidden rounded-2xl"><ApplicationsMap apps={apps} selected={sel} onPick={setSel} height={300} center={centre} /></div>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {sum.fields.map((f) => (
          <li key={f.id}><button type="button" onClick={() => setSel(f.id)} className={`w-full rounded-xl p-3 text-left text-[13.5px] ring-1 ${sel === f.id ? 'bg-amber-50 ring-amber-300' : 'bg-surface-2/50 ring-border'}`}>
            <span className="flex items-center justify-between gap-2"><b className="font-mono">{f.id}</b><StatusBadge status={f.status} /></span>
            <span className="text-muted">{T('মৌজা', 'Mouza')} {f.mouza} · {T('দাগ', 'Dag')} {f.dag} · {num(f.dec, s.lang, { dp: 1 })} {T('শতক (আঁকা)', 'dec (drawn)')}</span>
          </button></li>
        ))}
      </ul>
      <div className="mt-3 rounded-2xl bg-primary-50/60 p-3 text-[13.5px] ring-1 ring-primary-100">
        <p className="font-bold">{T('মোট', 'In all')}: {num(sum.drawnDec, s.lang, { dp: 1 })} {T('শতক আঁকা', 'decimals drawn')} · {num(sum.declaredDec, s.lang, { dp: 1 })} {T('শতক লেখা', 'decimals declared')} · ≈ {num(sum.bigha, s.lang, { dp: 2 })} {T('প্রমিত বিঘা', 'standard bigha')} <Tags list={['RULE']} /></p>
        <p className="mt-1">{sum.taxWaived
          ? T(`মোট ${bnDigits(TAX_FREE_BIGHA)} বিঘার মধ্যে: আইনে এই পরিমাণ পর্যন্ত কৃষিজমির ভূমি উন্নয়ন কর মওকুফ।`, `Within ${TAX_FREE_BIGHA} bigha: the law waives land development tax on farm land up to this much.`)
          : T(`মোট ${bnDigits(TAX_FREE_BIGHA)} বিঘার বেশি: আইনে তখন পুরো কৃষিজমির কর দিতে হয়।`, `Over ${TAX_FREE_BIGHA} bigha: the law then charges tax on all the farm land.`)}
          {sum.overCeiling && T(` মোট ${bnDigits(CEILING_BIGHA)} বিঘার বেশি: নতুন কৃষিজমি কেনার সীমা আছে।`, ` Over ${CEILING_BIGHA} bigha: the law limits buying more farm land.`)}</p>
        <p className="mt-1 text-[12.5px] text-muted">{L(sum.note)}</p>
        <LawQuote p={tax} />
        {sum.overCeiling && <LawQuote p={ceiling} />}
      </div>
    </Card>
  );
}

/** The drawn area in local units with its honest ± (engine/landCase.js measureQuality). */
function MeasurePanel({ q }) {
  const { T, L, s } = useStore();
  if (!q) return null;
  const tone = { good: 'bg-primary-50/70 ring-primary-200', fair: 'bg-amber-50/60 ring-amber-200', rough: 'bg-red-50/50 ring-red-200' }[q.grade];
  const grade = { good: T('ভালো মাপ', 'Good measurement'), fair: T('মোটামুটি মাপ', 'Fair measurement'), rough: T('আনুমানিক মাপ', 'Rough measurement') }[q.grade];
  return (
    <div className={`mt-3 rounded-2xl p-3 ring-1 ${tone}`}>
      <p className="flex flex-wrap items-center gap-2 text-[14px] font-bold"><Ruler size={16} />{grade}: {num(q.dec, s.lang, { dp: 1 })} ± {num(q.plusMinusDec, s.lang, { dp: 1 })} {T('শতক', 'decimals')} <Tags list={['RULE']} /></p>
      <dl className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-0.5 text-[13px] sm:grid-cols-4">
        {UNIT_ROWS.map(([k, bn, en, dp]) => <div key={k}><dt className="text-muted">{T(bn, en)}</dt><dd className="font-semibold tabular">{num(q[k], s.lang, { dp })}</dd></div>)}
      </dl>
      <p className="mt-1.5 text-[12.5px] text-muted">{T(
        `${num(q.lowDec, 'bn', { dp: 1 })} থেকে ${num(q.highDec, 'bn', { dp: 1 })} শতকের মধ্যে, প্রতিটি কোণ ±${num(q.posErrM, 'bn', { dp: 1 })} মিটার সরে থাকতে পারে ধরে (পরিধি ${num(q.perimeterM, 'bn')} মি)। বিঘা ও কাঠা সরকারি প্রমিত মাপে; কোনো কোনো এলাকায় স্থানীয় বিঘা আলাদা।`,
        `Between ${num(q.lowDec, 'en', { dp: 1 })} and ${num(q.highDec, 'en', { dp: 1 })} decimals, if each corner may be ±${num(q.posErrM, 'en', { dp: 1 })} m off (perimeter ${num(q.perimeterM, 'en')} m). Bigha and katha are the standard government units; a local bigha can differ.`)}</p>
      {q.declaredInRange === true && <p className="mt-1 text-[13px] font-semibold text-primary-800">{T('আপনার লেখা পরিমাণ মাপের সীমার ভেতরে।', 'The area you wrote is inside the measured range.')}</p>}
      {q.advice.length > 0 && <ul className="mt-1 list-disc pl-5 text-[13px]">{q.advice.map((a, i) => <li key={i}>{L(a)}</li>)}</ul>}
    </div>
  );
}

/** One passage of law, in the law's own words, with its section and a link to the official page. */
function LawQuote({ p }) {
  const { T, L } = useStore();
  if (!p) return null;
  return (
    <details className="mt-2 rounded-xl bg-white/70 p-2.5 text-[13px] ring-1 ring-border">
      <summary className="flex cursor-pointer items-start gap-1.5 font-semibold"><Scale size={14} className="mt-0.5 shrink-0 text-primary-700" /><span>{L(p.summary)} <span className="font-normal text-muted">({L(p.title)}, {p.section})</span></span></summary>
      <blockquote lang={p.lang} className="mt-1.5 border-l-2 border-primary-300 pl-2.5 leading-6">{p.quote}</blockquote>
      <p className="mt-1 text-[12px] text-muted">{T('আইনের নিজের ভাষা; সরকারি পাতা:', 'The law’s own words; official page:')} <a href={p.url} target="_blank" rel="noreferrer" className="text-primary-700 underline">bdlaws.minlaw.gov.bd</a>{p.reviewedBy ? '' : T(' · এখনো কোনো আইনজীবী মিলিয়ে দেখেননি', ' · not yet checked by a lawyer')} · {T('এটি আইনি পরামর্শ নয়।', 'This is not legal advice.')}</p>
    </details>
  );
}

const AGENT = {
  records: { bn: 'রেকর্ড', en: 'Records' }, surveyor: { bn: 'মাপজোখ', en: 'Surveyor' }, neighbours: { bn: 'প্রতিবেশী', en: 'Neighbours' },
  law: { bn: 'আইন', en: 'Law' }, office: { bn: 'অফিস', en: 'Office' },
};
const STATE_UI = {
  done: [CheckCircle2, 'text-primary-700', { bn: 'হয়েছে', en: 'Done' }], attention: [AlertTriangle, 'text-amber-600', { bn: 'দেখা দরকার', en: 'Needs a look' }],
  waiting: [Clock, 'text-sky-600', { bn: 'অপেক্ষায়', en: 'Waiting' }], not_available: [CircleHelp, 'text-slate-400', { bn: 'তথ্য নেই', en: 'No data' }],
};

/** The case file: each checker's step, what it found, the law that bears on it, and what comes next (engine/landCase.js). */
function CaseFile({ app, all }) {
  const { T, L } = useStore();
  const c = useMemo(() => {
    const u = UNIONS.find((x) => x.id === app.union);
    return landCase(app, { upazilaRing: GEO[app.officeUpazila]?.boundary?.ring, unionCentre: u ? { lat: u.lat, lon: u.lon } : null, others: all });
  }, [app, all]);
  return (
    <details className="mt-3 rounded-2xl bg-surface-2/50 p-3 ring-1 ring-border">
      <summary className="flex cursor-pointer flex-wrap items-center gap-2 text-[14px] font-bold"><Bot size={16} className="text-primary-700" />{T('কেস ফাইল: ধাপে ধাপে যাচাই', 'Case file: checked step by step')} <Tags list={['RULE']} />
        <span className="text-[12.5px] font-semibold text-muted">{L(c.summary)}</span></summary>
      <ol className="mt-2 space-y-2">
        {c.steps.map((st) => { const [Icon, cls, label] = STATE_UI[st.state]; return (
          <li key={st.agent} className="rounded-xl bg-white/80 p-2.5 ring-1 ring-border">
            <p className="flex flex-wrap items-center gap-2 text-[13.5px] font-bold"><Icon size={15} className={cls} />{L(AGENT[st.agent])}: {L(st.title)} <span className={`text-[12px] font-semibold ${cls}`}>{L(label)}</span></p>
            {st.findings.length > 0 && <ul className="mt-1 space-y-0.5 text-[13px]">{st.findings.map((x) => <li key={x.id} className={x.status === 'fail' ? 'text-red-700' : x.status === 'warn' ? 'text-amber-800' : 'text-muted'}>{L(x.text)}</li>)}</ul>}
            {st.agent === 'law' && st.cites.map((id) => <LawQuote key={id} p={lawById(id)} />)}
          </li>
        ); })}
      </ol>
      {c.next.farmer.length > 0 && (
        <div className="mt-2 text-[13px]"><p className="font-bold">{T('আপনি এখন যা করতে পারেন', 'What you can do now')}</p><ul className="list-disc pl-5">{c.next.farmer.map((x, i) => <li key={i}>{L(x)}</li>)}</ul></div>
      )}
      {c.next.officer && <p className="mt-2 text-[13px]"><b>{T('অফিসের সম্ভাব্য পরের ধাপ', 'The office’s likely next step')}:</b> {L(ACTIONS[c.next.officer.action]?.label ?? { bn: c.next.officer.action, en: c.next.officer.action })}. {L(c.next.officer.why)}</p>}
      <p className="mt-2 text-[12px] text-muted">{T('এই ফাইল নিয়ম দিয়ে তৈরি, কোনো এআই নয়; একই আবেদনে সবসময় একই ফল। সিদ্ধান্ত শুধু কর্মকর্তা নেন, আর মালিকানা ঠিক করে ভূমি অফিস।', 'Made by fixed rules, not AI: the same application always gets the same file. Only the officer decides, and ownership is for the land office.')}</p>
    </details>
  );
}

const ROUTE = [
  { bn: 'আপনি জমির রেকর্ডের তথ্য আর মানচিত্রে সীমানা দেন; প্রতিটি জমি আলাদা আবেদন।', en: 'You give the record details and the boundary on the map; each field is its own application.' },
  { bn: 'অ্যাপের নিয়ম সাথে সাথে কেস ফাইল বানায়: মাপ, উপজেলার ভেতরে কি না, অন্য আবেদনের সাথে মিল, নম্বরের ধাঁচ।', en: 'The app’s rules build the case file at once: the measurement, whether it lies in the upazila, clashes with other applications, the number formats.' },
  { bn: 'চার দিকের প্রতিবেশীরা মাঝের আইল মানেন কি না জানান (অফিস ফোন করে বা তাঁরা নিজের অ্যাকাউন্ট থেকে)।', en: 'The neighbours on each side say whether the shared bund is right (the office calls them, or they answer from their own account).' },
  { bn: 'উপজেলা কৃষি অফিস দেখে, দরকারে তথ্য চায় বা মাঠে আসে।', en: 'The upazila agriculture office reviews it, and asks for information or visits if needed.' },
  { bn: 'অফিস চাষের তথ্য নিশ্চিত করে; মালিকানা, নামজারি বা দাগের বিরোধ হলে এসি ল্যান্ড (ভূমি অফিস) এ পাঠায়।', en: 'The office confirms the farming details; an ownership, mutation (namjari) or dag dispute goes to the AC Land (land office).' },
];

/** How a field gets checked, end to end, with the law on who keeps the land record. */
function ProcessGuide() {
  const { T, L } = useStore();
  return (
    <details className="rounded-2xl bg-white p-4 ring-1 ring-border">
      <summary className="flex cursor-pointer items-center gap-2 text-[15px] font-bold"><Scale size={17} className="text-primary-700" />{T('যাচাই কীভাবে হয়, আর আইন কী বলে', 'How the check works, and what the law says')}</summary>
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-[13.5px] leading-5">{ROUTE.map((r, i) => <li key={i}>{L(r)}</li>)}</ol>
      <p className="mt-2 text-[13px] text-muted">{T('জমির রেকর্ড (খতিয়ান) হালনাগাদ রাখে ভূমি অফিস; এই অ্যাপ সেটা বদলায় না, শুধু চাষের তথ্য যাচাইয়ে সাহায্য করে।', 'The land office keeps the record-of-rights (khatian) up to date; this app does not change it, it only helps check farming details.')}</p>
      {['sat-143', 'sat-144a', 'lcpa-s4', 'lcpa-s10', 'lcpa-s23'].map((id) => <LawQuote key={id} p={lawById(id)} />)}
    </details>
  );
}
