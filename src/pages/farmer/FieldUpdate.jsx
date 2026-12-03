// Farmer's Update (খামারির হালনাগাদ, /farmer/update): the farmer's own short field report in four taps (crop, soil,
// work done, any problem), with an optional note and the time it was seen. Saving it reads the report against the live
// forecast and this place's 25-season NASA POWER record through fixed rules (engine/farmerUpdate.js) and shows one
// insight with its evidence, freshness, confidence and limits. A pest, disease or storm report can go to the upazila
// office as a help request. Everything here is farmer-reported and stays in this browser's demo; nothing is a
// measurement or a diagnosis, and no answer gives a dose. Plan and the ideas not built yet: docs/FARMER_UPDATE.md.
import { useMemo, useState } from 'react';
import { ClipboardCheck, Sprout, Droplets, Wrench, Bug, Send, ThumbsUp, ThumbsDown, History, Flame, ShieldCheck, Clock } from 'lucide-react';
import { useStore } from '../../store';
import { Button, Card, Note, PageHeader, Tags } from '../../components/ui';
import {
  CROP_STATUS, SOIL_STATUS, ACTIVITIES, PROBLEMS, CROP, SOIL, ACT, PROB, FRESH_LABEL, MAX_NOTE, MAX_BACKDATE_DAYS, RULE_VERSION,
  makeUpdate, newSyncKey, analyzeUpdate, rainBaseline, timelineOf, streak,
} from '../../engine/farmerUpdate';
import { bnDigits, num } from '../../engine/dates';

const SEV = {
  warning: ['border-red-300 bg-red-50', 'bg-red-600 text-white', 'সতর্কতা', 'Warning'],
  watch: ['border-amber-300 bg-amber-50', 'bg-amber-500 text-primary-950', 'নজর রাখুন', 'Watch'],
  info: ['border-primary-200 bg-primary-50', 'bg-primary-700 text-white', 'জানিয়ে রাখা', 'For your information'],
};
const FRESH_CLS = { fresh: 'bg-emerald-100 text-emerald-900', delayed: 'bg-amber-100 text-amber-900', stale: 'bg-red-100 text-red-900', unavailable: 'bg-slate-200 text-slate-800' };
const ERR = {
  cropStatus: ['ফসল কেমন আছে বেছে নিন', 'Pick how the crop looks'],
  soilStatus: ['মাটি কেমন আছে বেছে নিন', 'Pick how the soil feels'],
  activities: ['আজ কী কাজ করেছেন বেছে নিন ("কিছু না" অন্য কাজের সাথে নয়)', 'Pick what you did ("Nothing today" cannot go with other work)'],
  future: ['দেখার সময় ভবিষ্যতে হতে পারে না', 'The time seen cannot be in the future'],
  tooOld: [`${bnDigits(MAX_BACKDATE_DAYS)} দিনের বেশি পুরোনো কথা এখানে নয়`, `Reports older than ${MAX_BACKDATE_DAYS} days are not taken`],
  note: [`নোট ${bnDigits(MAX_NOTE)} অক্ষরের মধ্যে রাখুন`, `Keep the note under ${MAX_NOTE} characters`],
  noteNeeded: ['"অন্য" সমস্যা হলে দুই কথায় লিখুন কী দেখছেন', 'For "Something else", write a few words on what you see'],
  farmer: ['আগে একজন কৃষক বাছাই করুন', 'Pick a farmer first'],
};
const FEEDBACK_ACTIONS = [
  { id: 'checked_soil', bn: 'মাটি আবার দেখেছি', en: 'Checked the soil again' },
  { id: 'watered', bn: 'সেচ দিয়েছি', en: 'Watered' },
  { id: 'drained', bn: 'পানি বের করেছি', en: 'Drained the field' },
  { id: 'waited', bn: 'অপেক্ষা করছি', en: 'Waiting' },
  { id: 'called_office', bn: 'অফিসে জানিয়েছি', en: 'Told the office' },
];

// A pill that can be picked; `multi` pills look like check boxes for screen readers.
function Pick({ on, onClick, children, multi = false }) {
  return (
    <button type="button" onClick={onClick} {...(multi ? { role: 'checkbox', 'aria-checked': on } : { 'aria-pressed': on })}
      className={`min-h-[44px] rounded-2xl px-3.5 py-2 text-[14.5px] font-semibold ring-1 transition-all duration-200 ${on ? 'bg-primary-700 text-white ring-primary-700 shadow-sm' : 'bg-white text-ink ring-line hover:bg-primary-50 hover:ring-primary-300'}`}>
      {children}
    </button>
  );
}
function Group({ icon: Icon, label, children }) {
  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 flex items-center gap-2 text-[15.5px] font-bold text-ink"><Icon size={18} className="text-primary-700" aria-hidden />{label}</legend>
      <div className="flex flex-wrap gap-2">{children}</div>
    </fieldset>
  );
}
// <input type="datetime-local"> wants local time without a zone.
const localInput = (t) => { const d = new Date(t - new Date(t).getTimezoneOffset() * 60e3); return d.toISOString().slice(0, 16); };

export default function FieldUpdate() {
  const { s, T, L, dispatch, toast, farmer, clim, today, weather, liveWeather, activeParcel, chosen } = useStore();
  const lang = s.lang;
  const [crop, setCrop] = useState(null);
  const [soil, setSoil] = useState(null);
  const [acts, setActs] = useState([]);
  const [problem, setProblem] = useState('none');
  const [note, setNote] = useState('');
  const [seen, setSeen] = useState(() => localInput(Date.now()));
  const [errors, setErrors] = useState([]);
  const [lastKey, setLastKey] = useState(null);

  const parcelId = activeParcel?.id ?? null;
  const updates = s.fieldUpdates ?? [];
  const timeline = useMemo(() => timelineOf(updates, { farmerId: farmer.id, parcelId }), [updates, farmer.id, parcelId]);
  const days = streak(timeline, today);
  const past = useMemo(() => rainBaseline(clim, today), [clim, today]);
  const next = useMemo(() => rainBaseline(clim, today, { dir: 'next' }), [clim, today]);
  const wx = liveWeather && !weather?.unavailable ? weather : null;
  const cropName = chosen?.crop?.name ? L(chosen.crop.name) : null;

  const last = timeline.find((u) => u.syncKey === lastKey) ?? null;
  const insight = useMemo(() => (last ? analyzeUpdate({ update: last, wx, now: Date.now(), past, next, cropName }) : null), [last, wx, past, next, cropName]);
  const fb = insight ? (s.updateFeedback ?? []).find((f) => f.updateKey === insight.updateKey) : null;

  const toggleAct = (id) => setActs((a) => (id === 'none' ? (a.includes('none') ? [] : ['none'])
    : a.includes(id) ? a.filter((x) => x !== id) : [...a.filter((x) => x !== 'none'), id]));

  const save = (e) => {
    e.preventDefault();
    const observedAt = new Date(seen).getTime();
    const r = makeUpdate({ farmerId: farmer.id, parcelId, cropId: chosen?.crop?.id ?? null, union: farmer.union ?? null,
      cropStatus: crop, soilStatus: soil, activities: acts, problem, note, observedAt, submittedAt: Date.now(), syncKey: newSyncKey() });
    if (!r.ok) { setErrors(r.errors); return; }
    setErrors([]);
    dispatch({ type: 'addFieldUpdate', update: r.update });
    setLastKey(r.update.syncKey);
    setCrop(null); setSoil(null); setActs([]); setProblem('none'); setNote(''); setSeen(localInput(Date.now()));
    toast('হালনাগাদ এই ফোনে রাখা হলো', 'Update saved on this phone');
  };

  const sendToOffice = () => {
    if (!insight || !last) return;
    const p = PROB[last.problem];
    dispatch({ type: 'addRequest', req: {
      id: `H-${farmer.id}-${Date.now().toString(36)}`, farmerId: farmer.id, union: farmer.union, village: farmer.village, villageBn: farmer.villageBn,
      lat: farmer.lat, lon: farmer.lon, crop: chosen?.crop?.id ?? null, symptom: last.problem, type: 'help',
      text: { bn: `খামারির হালনাগাদ: ${p.bn}। ফসল ${CROP[last.cropStatus].bn}, মাটি ${SOIL[last.soilStatus].bn}।${last.note ? ` ${last.note}` : ''}`,
        en: `Farmer's update: ${p.en}. Crop ${CROP[last.cropStatus].en.toLowerCase()}, soil ${SOIL[last.soilStatus].en.toLowerCase()}.${last.note ? ` ${last.note}` : ''}` },
      ai: null, image: null, created: today, status: 'open', priority: insight.severity === 'warning' ? 'High' : 'Medium',
      context: { field: activeParcel ? { name: activeParcel.name, area_dec: farmer.area_dec } : { name: null, area_dec: farmer.area_dec },
        update: { syncKey: last.syncKey, observedAt: last.observedAt, code: insight.code, rule: insight.rule },
        weather: wx ? { rain7: wx.rain7, rainNext3: wx.rainNext3 } : null },
      mine: true } });
    toast('অনুরোধটি এই ব্রাউজারের ডেমোতে রাখা হয়েছে; অফিসে পৌঁছায়নি', 'Request saved in this browser demo; not delivered to the office');
  };

  const answer = (helpful, action = fb?.action ?? null) => dispatch({ type: 'updateFeedback', entry: { updateKey: insight.updateKey, code: insight.code, helpful, action, at: Date.now() } });
  const when = (t) => new Date(t).toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

  return (
    <div className="space-y-5">
      <PageHeader eyebrow={T('আপনার জমি', 'Your field')} title={T('খামারির হালনাগাদ', 'Farmer’s update')}
        subtitle={T('চারটি চাপে জানান জমি আজ কেমন আছে। অ্যাপ আপনার কথা, আবহাওয়ার পূর্বাভাস আর এই জায়গার ২৫ মৌসুমের রেকর্ড মিলিয়ে একটি পরামর্শ দেবে — সাথে লেখা থাকবে কিসের ভিত্তিতে।', 'Four taps to say how the field is today. The app reads your report with the forecast and 25 seasons of record for this place, and says what its advice rests on.')}
        tags={['DEMO', 'MODEL', 'RULE']} />

      <div className="flex flex-wrap gap-2 text-[13.5px]">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 font-semibold ring-1 ring-line"><History size={15} className="text-primary-700" aria-hidden />{T(`${bnDigits(timeline.length)}টি হালনাগাদ`, `${timeline.length} update${timeline.length === 1 ? '' : 's'}`)}</span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 font-semibold ring-1 ring-line"><Flame size={15} className={days ? 'text-amber-600' : 'text-muted'} aria-hidden />{T(`টানা ${bnDigits(days)} দিন`, `${days}-day streak`)}</span>
        {activeParcel?.name && <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 font-semibold ring-1 ring-line"><Sprout size={15} className="text-primary-700" aria-hidden />{typeof activeParcel.name === 'object' ? L(activeParcel.name) : activeParcel.name}</span>}
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.05fr_.95fr]">
        <Card className="p-5 sm:p-6">
          <form onSubmit={save} className="space-y-5" noValidate>
            <Group icon={Sprout} label={T('১. ফসল কেমন দেখাচ্ছে?', '1. How does the crop look?')}>
              {CROP_STATUS.map((o) => <Pick key={o.id} on={crop === o.id} onClick={() => setCrop(o.id)}>{T(o.bn, o.en)}</Pick>)}
            </Group>
            <Group icon={Droplets} label={T('২. মাটি হাতে কেমন লাগছে?', '2. How does the soil feel in the hand?')}>
              {SOIL_STATUS.map((o) => <Pick key={o.id} on={soil === o.id} onClick={() => setSoil(o.id)}>{T(o.bn, o.en)}</Pick>)}
            </Group>
            <Group icon={Wrench} label={T('৩. আজ কী কাজ করেছেন? (একাধিক)', '3. What did you do today? (any)')}>
              {ACTIVITIES.map((o) => <Pick key={o.id} multi on={acts.includes(o.id)} onClick={() => toggleAct(o.id)}>{T(o.bn, o.en)}</Pick>)}
            </Group>
            <Group icon={Bug} label={T('৪. কোনো সমস্যা চোখে পড়েছে?', '4. Did you notice a problem?')}>
              {PROBLEMS.map((o) => <Pick key={o.id} on={problem === o.id} onClick={() => setProblem(o.id)}>{T(o.bn, o.en)}</Pick>)}
            </Group>

            <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
              <label className="block text-[14px] font-semibold">{T('নোট (ইচ্ছা হলে)', 'Note (optional)')}
                <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={MAX_NOTE + 20} rows={2}
                  className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2 text-[14.5px] font-normal" placeholder={T('যেমন: উত্তর কোণে পাতা হলুদ', 'e.g. yellow leaves in the north corner')} />
              </label>
              <label className="block text-[14px] font-semibold">{T('কখন দেখেছেন', 'When you saw it')}
                <input type="datetime-local" value={seen} onChange={(e) => setSeen(e.target.value)} className="mt-1 block w-full rounded-xl border border-line bg-white px-3 py-2 text-[14.5px] font-normal" />
              </label>
            </div>

            {errors.length > 0 && <Note tone="warn"><ul className="list-disc pl-4">{errors.map((k) => <li key={k}>{T(...(ERR[k] ?? ['আবার দেখুন', 'Please check this']))}</li>)}</ul></Note>}
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit"><ClipboardCheck size={18} />{T('হালনাগাদ রাখুন', 'Save update')}</Button>
              <span className="text-[12.5px] text-muted">{T('এই ফোনে রাখা হয়; একই হালনাগাদ দুবার গেলে একবারই গোনা হয়।', 'Kept on this phone; the same update sent twice is counted once.')}</span>
            </div>
          </form>
        </Card>

        <div className="space-y-4">
          {!insight ? (
            <Card className="p-5">
              <h2 className="flex items-center gap-2 text-[18px] font-bold"><ShieldCheck size={19} className="text-primary-700" aria-hidden />{T('হালনাগাদ রাখলে যা পাবেন', 'What you get when you save')}</h2>
              <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[14.5px] leading-6">
                <li>{T('একটি পরামর্শ, ঠিক করা নিয়মে (কোনো আন্দাজি সম্ভাবনা নয়)', 'One piece of advice from fixed rules (no made-up probability)')}</li>
                <li>{T('কিসের ভিত্তিতে: আপনার কথা, পূর্বাভাস, ২৫ মৌসুমের রেকর্ড', 'What it rests on: your report, the forecast, 25 seasons of record')}</li>
                <li>{T('আবহাওয়ার তথ্য কতটা হালনাগাদ, আর পরামর্শ কতটা নিশ্চিত', 'How fresh the weather is, and how sure the advice is')}</li>
                <li>{T('পোকা, রোগ বা ঝড় হলে অফিসে পাঠানোর বোতাম', 'For pests, disease or storm: a button to send it to the office')}</li>
              </ul>
              <p className="mt-3 text-[12.5px] text-muted">{T('কখনো সার বা ওষুধের মাত্রা বলা হয় না।', 'It never gives a fertiliser or pesticide dose.')}</p>
            </Card>
          ) : (
            <Card className={`border-2 p-5 ${SEV[insight.severity][0]}`} aria-live="polite">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full px-2.5 py-0.5 text-[12px] font-bold ${SEV[insight.severity][1]}`}>{T(SEV[insight.severity][2], SEV[insight.severity][3])}</span>
                <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[12px] font-bold ${FRESH_CLS[insight.freshness.status]}`}><Clock size={12} aria-hidden />{T('আবহাওয়া', 'Weather')}: {L(FRESH_LABEL[insight.freshness.status])}</span>
                <Tags list={['DEMO', 'MODEL', 'RULE']} />
              </div>
              <h2 className="mt-3 text-[19px] font-bold leading-snug">{L(insight.title)}</h2>
              <p className="mt-1.5 text-[14.5px] leading-6">{L(insight.why)}</p>
              <p className="mt-2 rounded-xl bg-white/80 px-3 py-2 text-[14.5px] font-semibold leading-6 ring-1 ring-line">{L(insight.next)}</p>

              <h3 className="mt-4 text-[13px] font-bold uppercase tracking-wide text-muted">{T('কিসের ভিত্তিতে', 'What this rests on')}</h3>
              <ul className="mt-1.5 space-y-1.5 text-[14px] leading-6">
                {insight.evidence.map((e, i) => <li key={i} className="flex flex-wrap items-start gap-2"><Tags list={[e.tag]} /><span className="min-w-0 flex-1">{L(e)}</span></li>)}
              </ul>
              <p className="mt-3 text-[14px]"><b>{T('কতটা নিশ্চিত', 'How sure')}:</b> {L(insight.confidence)}</p>
              <details className="mt-2 text-[13.5px] text-muted">
                <summary className="cursor-pointer font-semibold">{T('সীমাবদ্ধতা', 'Limits')} ({num(insight.limitations.length, lang)})</summary>
                <ul className="mt-1.5 list-disc space-y-1 pl-5">{insight.limitations.map((l, i) => <li key={i}>{L(l)}</li>)}</ul>
              </details>
              {insight.others.length > 0 && <p className="mt-2 text-[13.5px]">{T('আরও খেয়াল রাখুন', 'Also keep in mind')}: {insight.others.map((o) => L(o.title)).join(' · ')}</p>}
              <p className="mt-2 font-mono text-[11.5px] text-muted">{insight.code} · {T('নিয়ম', 'rule')} {RULE_VERSION}</p>

              {insight.refer && <Button className="mt-3" onClick={sendToOffice}><Send size={17} />{T('উপজেলা অফিসে পাঠান', 'Send to the upazila office')}</Button>}

              <div className="mt-4 border-t border-line pt-3">
                <p className="text-[14px] font-semibold">{T('পরামর্শটা কাজে লেগেছে?', 'Was this useful?')}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Pick on={fb?.helpful === true} onClick={() => answer(true)}><span className="inline-flex items-center gap-1.5"><ThumbsUp size={15} aria-hidden />{T('হ্যাঁ', 'Yes')}</span></Pick>
                  <Pick on={fb?.helpful === false} onClick={() => answer(false)}><span className="inline-flex items-center gap-1.5"><ThumbsDown size={15} aria-hidden />{T('না', 'No')}</span></Pick>
                </div>
                {fb && <div className="mt-2 flex flex-wrap gap-2">{FEEDBACK_ACTIONS.map((a) => <Pick key={a.id} on={fb.action === a.id} onClick={() => answer(fb.helpful, a.id)}>{T(a.bn, a.en)}</Pick>)}</div>}
              </div>
            </Card>
          )}

          <Card className="p-5">
            <h2 className="flex items-center gap-2 text-[17px] font-bold"><History size={18} className="text-primary-700" aria-hidden />{T('এই জমির হালনাগাদ', 'This field’s updates')}</h2>
            <p className="mt-1 text-[12.5px] text-muted">{T('কৃষকের জানানো · এই ব্রাউজারে রাখা', 'Farmer-reported · kept in this browser')}</p>
            {!timeline.length ? <p className="mt-3 text-[14px] text-muted">{T('এখনো কোনো হালনাগাদ নেই। প্রথমটি রাখুন।', 'No updates yet. Save the first one.')}</p> : (
              <ol className="mt-3 space-y-2">
                {timeline.slice(0, 8).map((u) => (
                  <li key={u.syncKey}>
                    <button type="button" onClick={() => setLastKey(u.syncKey)} className={`w-full rounded-xl px-3 py-2 text-left text-[14px] ring-1 transition-colors ${u.syncKey === lastKey ? 'bg-primary-50 ring-primary-300' : 'bg-white ring-line hover:bg-primary-50/60'}`}>
                      <span className="block text-[12.5px] text-muted">{when(u.observedAt)}{u.submittedAt - u.observedAt > 3 * 3600e3 && ` · ${T('পরে জানানো', 'reported later')}`}</span>
                      <span className="block font-semibold">{T('ফসল', 'Crop')} {L(CROP[u.cropStatus])} · {T('মাটি', 'soil')} {L(SOIL[u.soilStatus])}{u.problem !== 'none' && ` · ${L(PROB[u.problem])}`}</span>
                      <span className="block text-[13px] text-muted">{u.activities.map((a) => L(ACT[a])).join(', ')}{u.note && ` — ${u.note}`}</span>
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>
      </div>

      <Note tone="gold">
        <b>{T('এখনো তৈরি হয়নি (পরিকল্পনায় আছে)', 'Not built yet (planned)')}:</b>{' '}
        {T('ছবি জুড়ে দেওয়া, ভয়েসে হালনাগাদ, এসএমএসে হালনাগাদ, অফলাইনে জমিয়ে পরে পাঠানো সার্ভারে, আর অফিসের সাথে আসল সংযোগ। তালিকা: docs/FARMER_UPDATE.md।',
          'photos with an update, updates by voice, updates by SMS, an offline queue that syncs to a server, and a real link to the office. List: docs/FARMER_UPDATE.md.')}
      </Note>
    </div>
  );
}
