// Farmer: apply to have a field's details checked by the upazila agriculture office, and track every application.
// The application is a record of what the farmer says (mouza, dag, khatian) plus the field drawn on the map; the
// office confirms farming details only. Nothing here gives or proves ownership.
import { useEffect, useMemo, useState } from 'react';
import { FileSignature, Send, Search, CheckCircle2, LogOut, Undo2 } from 'lucide-react';
import { useStore } from '../../store';
import { useAuth } from '../../auth/AuthProvider';
import { Card, Button, Input, Select, Textarea, Note, Badge, PageHeader, Tags } from '../../components/ui';
import { DrawField } from '../../components/land/LandMap';
import CreateAccount from '../../components/land/CreateAccount';
import { useLand, setLandToken, refreshLive } from '../../land/landStore';
import { UPAZILAS } from '../../data/upazilas';
import { UNIONS } from '../../data/demo';
import { LEVELS } from '../../data/stories';
import { RABI_CROPS, ROTATION_CROPS, cropName } from '../../engine/crops';

const CROP_IDS = [...Object.keys(RABI_CROPS), ...Object.keys(ROTATION_CROPS)];
import { num } from '../../engine/dates';
import { validateApplication, SURVEY_TYPES, STATUS, isApplicationId, allowedActions, ACTIONS } from '../../engine/landApplication';
import { measure, UNIT_M2 } from '../../engine/landgeom';

const TONE = { sky: 'blue', amber: 'amber', violet: 'violet', green: 'green', red: 'red', gray: 'slate' };
export const StatusBadge = ({ status }) => { const { L } = useStore(); const s = STATUS[status]; return s ? <Badge tone={TONE[s.tone]}>{L(s)}</Badge> : null; };

export function useLandSession() {
  const auth = useAuth();
  const land = useLand();
  useEffect(() => { if (land.live) { setLandToken(auth.getAccessTokenSilently); refreshLive(); } }, [land.live, auth.isAuthenticated]); // eslint-disable-line react-hooks/exhaustive-deps
  return land;
}

export default function LandApply() {
  const { T, L, s } = useStore();
  const land = useLandSession();
  const me = land.current;
  const mine = useMemo(() => (me ? land.apps.filter((a) => a.applicantId === me.id) : []), [land.apps, me]);
  const [showForm, setShowForm] = useState(false);
  const [done, setDone] = useState(null);

  return (
    <div className="space-y-5">
      <PageHeader eyebrow={T('জমির আবেদন', 'Land application')} title={T('জমির তথ্য উপজেলা অফিসে পাঠান', 'Send your field’s details to the upazila office')}
        subtitle={T('মৌজা, দাগ, খতিয়ান আর মানচিত্রে জমির সীমানা দিন। অফিস চাষের তথ্য যাচাই করবে; মালিকানা ঠিক করে ভূমি অফিস, এই অ্যাপ নয়।', 'Give the mouza, dag, khatian and the field’s boundary on the map. The office checks the farming details; ownership is decided by the land office, not this app.')} />
      {!land.live && <Note tone="gold">{T('ডেমো: আবেদন এই ব্রাউজারেই থাকে, কোনো অফিসে যায় না। আসল সার্ভার চালু হলে এই পাতা নিজে থেকেই সেখানে পাঠাবে।', 'Demo: applications stay in this browser and reach no office. When the live server is switched on, this page sends them there by itself.')}</Note>}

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
          <div><p className="text-[16px] font-bold">{me.name}</p><p className="text-[13.5px] text-muted">{me.email}{me.phone ? ` · ${me.phone}` : ''} · {L(UPAZILAS[me.upazila]?.name ?? { bn: '', en: '' })}</p></div>
          <div className="flex gap-2">
            {!showForm && <Button onClick={() => { setShowForm(true); setDone(null); }}><FileSignature size={16} />{T('নতুন আবেদন', 'New application')}</Button>}
            {!land.live && <Button variant="ghost" onClick={land.signOut}><LogOut size={16} />{T('বের হোন', 'Sign out')}</Button>}
          </div>
        </Card>
        {done && <Note tone="ok"><span><b>{T('আবেদন জমা হয়েছে।', 'Application submitted.')}</b> {T('আবেদন নম্বর', 'Request ID')}: <b className="font-mono">{done.id}</b>. {T(`এটি ${UPAZILAS[done.officeUpazila]?.name.bn} উপজেলা কৃষি অফিসে গেছে।`, `It went to the ${UPAZILAS[done.officeUpazila]?.name.en} upazila agriculture office.`)}</span></Note>}
        {showForm && <ApplyForm me={me} onCancel={() => setShowForm(false)} onDone={(app) => { setShowForm(false); setDone(app); }} />}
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
  const [f, setF] = useState({ upazila: me.upazila, union: me.union ?? '', mouza: '', jl: '', sheet: '', dag: '', khatian: '', survey: 'RS', declaredDec: '', crop: 'boro', consent: false, docs: [] });
  const [shape, setShape] = useState({ boundary: null, source: null, gpsAccM: null });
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
    const v = validateApplication({ ...f, boundary: shape.boundary, boundarySource: shape.source, gpsAccM: shape.gpsAccM });
    setErrors(v.errors);
    if (!v.ok) return;
    setBusy(true);
    const app = await land.submit(me, v.value);
    setBusy(false);
    if (app) onDone(app);
  };
  const err = (k) => errors[k] && <span className="mt-1 block text-[12.5px] font-semibold text-red-700" role="alert">{L(errors[k])}</span>;
  const lab = 'block text-[13.5px] font-bold text-ink';
  const field = (k, bn, en, props = {}) => <label className={lab}>{T(bn, en)}<Input value={f[k]} onChange={set(k)} className="mt-1" {...props} />{err(k)}</label>;

  return (
    <Card className="p-5">
      <form onSubmit={submit} noValidate className="space-y-5">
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
          <div className="mt-2"><DrawField key={`${f.upazila}-${f.union}`} center={center} onChange={setShape} /></div>
          {err('boundary')}
          {m && <p className="mt-2 text-[14px]"><b>{T('আঁকা জমির মাপ', 'Drawn area')}: {num(m.areaM2 / UNIT_M2.decimal, s.lang, { dp: 1 })} {T('শতক', 'decimals')}</b> <Tags list={['RULE']} /> <span className="text-muted">({T('পৃথিবীর বাঁক ধরে মাপা', 'geodesic')})</span></p>}
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {field('declaredDec', 'জমির পরিমাণ (শতক), আপনার হিসাবে', 'Land area (decimals), as you know it', { inputMode: 'decimal' })}
            <label className={lab}>{T('এখন কী চাষ হয়', 'What it grows now')}<Select value={f.crop} onChange={set('crop')} className="mt-1">{CROP_IDS.map((c) => <option key={c} value={c}>{cropName(c, s.lang)}</option>)}</Select></label>
          </div>
        </section>
        <section>
          <h2 className="text-[17px] font-bold">{T('৪. কাগজ (ঐচ্ছিক) ও সম্মতি', '4. Papers (optional) and consent')}</h2>
          <input type="file" multiple accept="image/*,application/pdf" onChange={addDocs} className="mt-2 block text-[13.5px]" />
          {f.docs.length > 0 && <p className="mt-1 text-[12.5px] text-muted">{f.docs.map((d) => d.name).join(', ')} — {T('ডেমোতে শুধু নাম আর আঙুলছাপ (SHA-256) রাখা হয়, ফাইল নয়।', 'in the demo only the names and fingerprints (SHA-256) are kept, not the files.')}</p>}
          <label className="mt-3 flex items-start gap-2 text-[13.5px] leading-5"><input type="checkbox" checked={f.consent} onChange={set('consent')} className="mt-0.5 h-4 w-4" />
            <span>{T('আমি জানি এই আবেদন মালিকানা দেয় না; দেওয়া তথ্য আমার জানামতে সঠিক।', 'I understand this application does not give ownership; the details are true to my knowledge.')}</span></label>
          {err('consent')}
        </section>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" loading={busy}><Send size={16} />{T('জমা দিন', 'Submit')}</Button>
          <Button variant="ghost" onClick={onCancel}>{T('বাতিল', 'Cancel')}</Button>
        </div>
      </form>
    </Card>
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
