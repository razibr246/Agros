// Agros AI on the Crop Doctor: one tap asks Agros's own model on this phone and, when the farmer allows it, the online second
// look (api/_secondlook.js: Google's AI, not told what the phone said). engine/doctorAnswer.js makes the two into one answer and
// AnswerCard draws it. The insect model, which serves every crop, is the small card at the end.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Bug, CheckCircle2, Loader2, Send } from 'lucide-react';
import { useStore } from '../../store';
import { Button, Note, Tags } from '../ui';
import { num, bnDigits } from '../../engine/dates';
import { MODELS, hasPhoneModel, runPhoneModel } from '../../ai/phoneDoctor';
import { treatmentFor, CROP_MODEL_LIMITS, MODEL_FOR, HARVEST, baseCrop, isHarvest } from '../../engine/cropModels';
import { diseaseCard } from '../../engine/diseaseCard';
import { doctorAnswer } from '../../engine/doctorAnswer';
import { officerRoute, officerRequest } from '../../engine/doctorRouting';
import { lookOnline, evidenceOf } from '../../ai/askDoctor';
import { compareOptions } from '../../engine/doctorCompare';
import { ladder, photoSolution } from '../../engine/cropLadder';
import { earlyVote } from '../../engine/firstUseful';
import { optionsWith, problemsFor, RECORD, shownRecord } from '../../engine/secondLook';
import { LadderRecord } from './LadderCard';
import CompareCard from './CompareCard';
import AnswerCard, { MatchedProblem, shortAnswer } from './AnswerCard';

export { hasPhoneModel };

/** Which part of the plant the photo shows, for the crops with a model of the fruit or tuber too. */
export function PartPicker({ crop, part, onPart }) {
  const { T, L } = useStore();
  if (!hasHarvestModel(crop)) return null;
  return (
    <fieldset className="mt-4">
      <legend className="text-[14px] font-semibold text-ink">{T('ছবিটি কিসের?', 'What does the photo show?')}</legend>
      <div className="mt-1.5 grid grid-cols-2 gap-2">
        {[['leaf', { bn: 'পাতা বা গাছ', en: 'Leaf or plant' }], ['harvest', HARVEST[crop].part]].map(([id, name]) => (
          <button key={id} type="button" aria-pressed={part === id} onClick={() => onPart(id)}
            className={`min-h-[44px] rounded-xl border px-3 text-[14px] font-semibold ${part === id ? 'border-primary-700 bg-primary-50 text-primary-900' : 'border-border bg-white text-ink'}`}>{L(name)}</button>
        ))}
      </div>
    </fieldset>
  );
}
const hasHarvestModel = (crop) => Boolean(MODELS[HARVEST[crop]?.model]);
/** The crop id the answer is about: the fruit or tuber model's own id when that part was chosen. */
export const askedCrop = (crop, part) => (part === 'harvest' && hasHarvestModel(crop) ? HARVEST[crop].model : crop);

const WAIT_PHONE = 3_000; // as in the chat (ai/askDoctor.js)

/** Mounted once per photo and crop (the page gives it a key), so nothing here outlives the photo it is about. */
export default function AgrosAnswer({ farmCrop, img, found = null, sample = null, online, note = '', onAnswer, onCrop, onOther = null }) {
  const { s, T, dispatch, farmer, toast, today } = useStore();
  const model = MODEL_FOR[farmCrop] ?? farmCrop, rec = MODELS[model];
  const [phone, setPhone] = useState({ phase: 'running', out: null }); // running | done | error
  const [look, setLook] = useState({ phase: 'idle', vote: null }); // idle | asking | done | failed
  const [match, setMatch] = useState(null); // the example the farmer said looks like this photo
  const [sent, setSent] = useState(false);
  const [enough, setEnough] = useState(false); // the online look is in and the phone's model still downloads: its answer is shown now, and put right when the model has looked
  const sentRef = useRef(false), alive = useRef(true), aborts = useRef([]);
  useEffect(() => { alive.current = true; return () => { alive.current = false; aborts.current.forEach((c) => { c.stopped = true; c.abort(); }); }; }, []);

  const read = (cropKnown = false) => {
    setPhone((p) => ({ ...p, phase: 'running' }));
    return runPhoneModel(img, model, { cropKnown }).then((out) => { if (alive.current) setPhone({ phase: 'done', out: out && cropKnown ? { ...out, gate: null } : out }); return out; })
      .catch(() => { if (alive.current) setPhone({ phase: 'error', out: null }); return null; });
  };
  useEffect(() => { read(); }, []);

  const allowed = useRef(online); allowed.current = online; // read at the moment of sending: a photo leaves the phone only while the farmer allows it
  const askOnline = () => {
    if (!allowed.current || !problemsFor(farmCrop).length) return;
    const c = new AbortController(), timer = setTimeout(() => c.abort(), 90_000);
    aborts.current.push(c); setLook({ phase: 'asking', vote: null });
    lookOnline(img, farmCrop, c.signal)
      .then((vote) => { if (alive.current && allowed.current && !c.stopped) setLook({ phase: 'done', vote }); })
      .catch(() => { if (alive.current && allowed.current && !c.stopped) setLook({ phase: 'failed', vote: null }); }).finally(() => clearTimeout(timer));
  };
  const stopOnline = () => { aborts.current.forEach((c) => { c.stopped = true; c.abort(); }); aborts.current = []; setLook({ phase: 'idle', vote: null }); };
  // "phone only" ticked: a request on its way is stopped, and what the online look said is dropped
  useEffect(() => { if (!online) stopOnline(); }, [online]);
  // the online look starts at the same moment as the phone's model, only while the farmer allows it; when the phone finds the photo
  // too poor to read, the request on its way is stopped and the farmer is asked for another photo
  const settled = phone.phase !== 'running', ready = settled || enough || Boolean(phone.out), unreadable = phone.out?.quality?.verdict === 'retake';
  useEffect(() => {
    if (unreadable) { stopOnline(); return; }
    if (online && look.phase === 'idle') askOnline();
  }, [online, unreadable]);

  const { out } = phone, { vote } = look;
  useEffect(() => { if (settled || !vote) { setEnough(false); return undefined; } const t = setTimeout(() => setEnough(true), WAIT_PHONE); return () => clearTimeout(t); }, [settled, vote]);
  // the crop check misses many real photos of the right crop (crop_photo_score.mjs): when the online look sees this very crop, the crop's own model reads it after all
  useEffect(() => { if (vote?.crop_ok && out?.gate && !out.gate.ok) read(true); }, [vote, out]); // whichever of the two comes last

  // the crop was only guessed: until a look says it is this crop, a problem is suggested, never named on one opinion
  const a = useMemo(() => (ready ? doctorAnswer(farmCrop, out, found === 'guess' && !vote?.crop_ok ? earlyVote(vote) : vote, { guessed: found === 'guess' }) : null), [ready, farmCrop, out, vote, found]);
  const other = a?.state === 'other_crop' ? a.crop.switchTo : null;
  useEffect(() => { if (other) onOther?.(other); }, [other]);
  const label = a && !(phone.phase === 'error' && !vote) ? shortAnswer(a, T) : '';
  useEffect(() => { onAnswer?.({ img, running: !settled, answer: a, text: label, sure: a?.sure === 'both' || a?.sure === 'likely' }); }, [a, label, settled]);

  const visual = a && evidenceOf(farmCrop, a, out, vote);
  const sureCard = out?.phone?.sure && !out.phone.healthy && out.phone.top ? diseaseCard(farmCrop, out.phone.top.id) : null;
  const route = visual && officerRoute(visual, sureCard, { autoConsent: Boolean(s.doctorAutoOfficer) });
  const send = (auto) => {
    if (!farmer || sentRef.current) return;
    sentRef.current = true;
    const req = officerRequest({ farmer, crop: farmCrop, visual, card: sureCard, route: { ...route, auto }, image: img, match, phone: out?.phone ?? null, second: a.second, today, id: `CD-${farmer.id}-${Date.now().toString(36)}` });
    if (note) req.text = { bn: `${req.text.bn} কৃষক লিখেছেন: ${note}`, en: `${req.text.en} The farmer wrote: ${note}` };
    dispatch({ type: 'addRequest', req: { ...req, crop: baseCrop(farmCrop) } });
    setSent(true);
    toast('ছবিটি কর্মকর্তার তালিকায় গেছে (ডেমো: এই ব্রাউজারে রাখা)', 'The photo went to your officer’s list (demo: kept in this browser)');
  };
  // "always send unsure photos": with no tap, once both opinions are in (never a sample photo)
  const waiting = !settled || look.phase === 'asking' || (online && look.phase === 'idle' && !unreadable && problemsFor(farmCrop).length > 0);
  useEffect(() => { if (!waiting && route?.auto && !sample && phone.phase === 'done') send(true); }, [waiting, route?.auto]);

  const keepCrop = () => { if (vote) setLook({ phase: 'done', vote: { ...vote, crop_ok: null, clear: false } }); read(true); }; // the farmer knows the field, but the vote then names nothing alone
  const askChakra = () => {
    const name = a.problem, crop = a.crop.name;
    window.dispatchEvent(new CustomEvent('chakra-ask', { detail: {
      text: name ? T(`ফসলের ডাক্তার আমার ${crop.bn} ফসলের ছবিতে "${name.bn}" হতে পারে বলেছে, নিশ্চিত নয়। এখন আমার মাঠে কী করব?`, `The Crop Doctor says my ${crop.en} photo may show "${name.en}", not certain. What should I do in my field now?`)
        : T(`ফসলের ডাক্তার আমার ${crop.bn} ফসলের ছবি দেখে রোগের নাম নিশ্চিত করতে পারেনি। এখন কী খেয়াল রাখব?`, `The Crop Doctor could not name the problem on my ${crop.en} photo. What should I watch for now?`),
      doctorContext: { crop: baseCrop(farmCrop), visual, notSure: !visual.mayName, guesses: visual.candidates.map((c) => ({ key: c.key, en: c.en, likelihood: c.prob, source: c.source })), ...photoSolution(farmCrop, visual, out?.phone ?? null) },
    } }));
  };

  if (!a) return (
    <div className="grid min-h-48 place-items-center rounded-2xl border border-border bg-white p-6 text-center" role="status">
      <p className="flex items-center gap-2 text-[16px] font-semibold text-ink"><Loader2 size={20} className="animate-spin text-primary-700" />{T('Agros AI ছবিটা দেখছে…', 'Agros AI is looking at the photo…')}</p>
    </div>
  );
  if (phone.phase === 'error' && !vote) return look.phase === 'asking' ? (
    <p className="flex items-center gap-2 rounded-2xl border border-border bg-white p-5 text-[15px] font-semibold" role="status"><Loader2 size={18} className="animate-spin text-primary-700" />{T('ফোনের মডেল চালু হয়নি; অনলাইন AI দেখছে…', 'The phone model did not start; the online AI is looking…')}</p>
  ) : (
    <div className="rounded-2xl border border-border bg-white p-5" role="status">
      <p className="text-[17px] font-bold">{T('ছবিটা দেখা গেল না', 'The photo could not be checked')}</p>
      <p className="mt-1 text-[15px] leading-6">{T('মডেলটি এই ফোনে নামেনি বা চালু হয়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।', 'The model did not download or start on this phone. Check the internet and try again.')}</p>
      <Button className="mt-3 min-h-[48px]" onClick={() => { read(); askOnline(); }}>{T('আবার চেষ্টা করুন', 'Try again')}</Button>
    </div>
  );

  const all = out?.phone || vote ? (vote ? optionsWith(farmCrop, out?.phone ?? null, vote) : compareOptions(farmCrop, out.phone)) : [];
  const picked = match && match.id !== 'none' ? match : null;
  const daeCure = out?.phone?.sure && a.problem && a.problem.id === out.phone.top?.id ? treatmentFor(farmCrop, out.phone.top) : null; // only a sure answer may show control text that can name a spray
  const L_ = ladder(farmCrop, out?.phone ?? null), inList = shownRecord(farmCrop);
  return (
    <AnswerCard a={a} phoneLate={!settled && !out} found={found} quality={out?.quality} harvestMiss={out?.gate?.harvest && !vote?.crop_ok ? HARVEST[baseCrop(farmCrop)].part : null} withheld={out?.phone?.withheld && !a.problem ? out.phone.fieldMiss : null}
      online={!online || look.phase === 'done' || look.phase === 'idle' ? null : look.phase} onRetryOnline={askOnline} onCrop={onCrop} onKeepCrop={keepCrop} onChakra={askChakra}
      dae={daeCure && <Treatment cure={daeCure} T={T} />}
      compare={all.length > 1 && (
        <CompareCard options={all} img={img} picked={match} onPick={setMatch}
          note={vote && !isHarvest(farmCrop) ? T(`আলাদা রাখা ${num(inList.n, 'bn')}টি ${inList.guide ? 'সরকারি গাইডের' : 'ইন্টারনেটের'} ছবিতে (${num(inList.crops, 'bn')}টি ফসল) আসল সমস্যাটি এই তালিকায় ছিল ${num(inList.right, 'bn')}টিতে। `, `On ${inList.n} ${inList.guide ? 'government guide' : 'web'} photos kept aside (${inList.crops} crops), the real problem was in this list for ${inList.right}. `) : null}>
          {picked && <MatchedProblem crop={farmCrop} id={picked.id} />}
        </CompareCard>
      )}
      officer={route?.send && (sent
        ? <p className="flex gap-2 font-semibold text-primary-800"><CheckCircle2 size={19} className="mt-0.5 shrink-0" />{T('ছবিটি কর্মকর্তার তালিকায় গেছে। ডেমো: এই ব্রাউজারেই থাকে, কর্মকর্তার ফোনে যায় না।', 'The photo is on your officer’s list. Demo: it stays in this browser and does not reach an officer’s phone.')}</p>
        : <>
          <Button className="min-h-[48px] w-full" onClick={() => send(false)}><Send size={17} />{T('ছবিটি কৃষি কর্মকর্তাকে পাঠান', 'Send the photo to my agriculture officer')}</Button>
          <label className="mt-2 flex min-h-[44px] cursor-pointer items-center gap-2.5 text-[14px] leading-5 text-muted">
            <input type="checkbox" className="h-5 w-5 shrink-0 accent-primary-700" checked={Boolean(s.doctorAutoOfficer)} onChange={(e) => dispatch({ type: 'set', patch: { doctorAutoOfficer: e.target.checked } })} />
            <span>{T('নিশ্চিত না হলে ছবি ও ফলাফল সবসময় নিজে থেকেই পাঠাও (ডেমো)', 'When unsure, always send the photo and result by itself (demo)')}</span>
          </label>
        </>)}>
      {rec && <ModelRecord rec={rec} model={model} vote={vote}>{!isHarvest(farmCrop) && L_ && <LadderRecord answer={L_} />}</ModelRecord>}
    </AnswerCard>
  );
}

/** How often this model was right when it was measured, folded: for the person who asks. */
function ModelRecord({ rec, model, vote, children }) {
  const { s, T } = useStore();
  const pct = (x) => (s.lang === 'bn' ? num(Math.round(x * 100), 'bn') : Math.round(x * 100));
  const v = (rec.field ?? []).map((f) => Math.round(f.accuracy * 100)), range = [...new Set([Math.min(...v), Math.max(...v)])].join('–');
  return (
    <details className="text-[13px] leading-5 text-muted">
      <summary className="flex min-h-[44px] cursor-pointer items-center underline">{v.length ? T(`এই মডেল কতটা ঠিক? অন্য উৎসের ছবিতে ${bnDigits(range)}% ঠিক`, `How often is it right? ${range}% on photos from other sources`)
        : T(`এই মডেল কতটা ঠিক? আলাদা রাখা ছবিতে ${pct(rec.accuracy)}% ঠিক`, `How often is it right? ${pct(rec.accuracy)}% on held-back photos`)}</summary>
      <div className="space-y-1.5 pb-3">
        <p>{rec.cut != null
          ? T(`আলাদা রাখা ${bnDigits(rec.n)}টি পরীক্ষার ছবিতে (একই ডেটাসেট, অন্য খামার নয়): সব ধরলে ${pct(rec.accuracy)}% ঠিক; নিশ্চিত হয়ে উত্তর দিয়েছে ${bnDigits(rec.answered)}টিতে, তার ${bnDigits(rec.right)}টি ঠিক। ${CROP_MODEL_LIMITS[model]?.bn ?? ''}`,
            `On ${rec.n} held-back test photos (same dataset, not other farms): ${pct(rec.accuracy)}% right over all; it was sure on ${rec.answered} and right on ${rec.right} of those. ${CROP_MODEL_LIMITS[model]?.en ?? ''}`)
          : T(`আলাদা রাখা ${bnDigits(rec.n)}টি পরীক্ষার ছবিতে ${pct(rec.accuracy)}% ঠিক, কিন্তু যাচাইয়ের ছবিতে ${pct(rec.target)}% নিশ্চিত-ঠিক হয়নি, তাই এটি শুধু কাছাকাছি অনুমান দেখায়। ${CROP_MODEL_LIMITS[model]?.bn ?? ''}`,
            `${pct(rec.accuracy)}% right on ${rec.n} held-back test photos, but it never reached ${pct(rec.target)}% when sure, so it shows only its closest guesses. ${CROP_MODEL_LIMITS[model]?.en ?? ''}`)}</p>
        {rec.field?.map((f) => <p key={f.source}>{T(`মাঠ যাচাই: অন্য উৎসের ${bnDigits(f.n)}টি ছবিতে (${f.source}, এই মডেল এগুলো থেকে শেখেনি) ${pct(f.accuracy)}% ঠিক।`, `Field check: ${pct(f.accuracy)}% right on ${f.n} photos from another source (${f.source}) it never trained on.`)}</p>)}
        {children}
        {vote && <p>{T(`অনলাইন AI (Google): ৩৭টি ফসলের ${num(RECORD.crop.n, 'bn')}টি আসল ছবির ${num(RECORD.crop.right, 'bn')}টিতে ঠিক ফসল চিনেছে। ছবি: iNaturalist।`, `Online AI (Google): it named the right crop on ${RECORD.crop.right} of ${RECORD.crop.n} real photos of 37 crops. Photos: iNaturalist.`)}</p>}
      </div>
    </details>
  );
}

/** The insect model, which serves every crop: a small card of its own. */
export function PestModel({ crop, img }) {
  const { s, T, L } = useStore();
  const [st, setSt] = useState(null); // { img, phase, out }
  const now = st?.img === img ? st : null, out = now?.out, r = out?.phone;
  if (!MODELS.pest || !img) return null;
  const run = () => { setSt({ img, phase: 'running' });
    runPhoneModel(img, 'pest').then((o) => setSt((c) => (c?.img === img ? { img, phase: 'done', out: o } : c))).catch(() => setSt((c) => (c?.img === img ? { img, phase: 'error' } : c))); };
  const top = r && !r.withheld ? r.top ?? r.ranked?.[0] : null, named = r && (r.sure || r.gated);
  return (
    <section className="rounded-2xl border border-border bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="flex items-center gap-2 text-[16px] font-bold"><Bug size={18} className="text-primary-700" />{T('ছবিতে পোকা আছে?', 'Is there an insect in the photo?')}</h3><Tags list={['MODEL']} /></div>
      {out?.quality?.verdict === 'retake' ? <Note tone="warn" className="mt-3">{out.quality.reasons.filter((x) => x.id).map((x) => L(x)).join(' ')}</Note>
        : out?.gate && !out.gate.ok ? <p className="mt-2 text-[15px] leading-6">{T('ছবিতে কোনো গাছ বা পোকা দেখা যাচ্ছে না। পোকার কাছ থেকে পরিষ্কার ছবি তুলুন।', 'No plant or insect can be seen. Take a clear close-up of the insect.')}</p>
        : r ? (
          <div className="mt-2 text-[15px] leading-6">
            <p className="text-[18px] font-bold">{!top ? T('এই মডেল কোনো নাম বলবে না', 'No name from this model') : named ? `${r.sure ? T('সম্ভবত: ', 'Likely: ') : T('হতে পারে: ', 'Possibly: ')}${L(top)}` : T('কোন পোকা, নিশ্চিত নয়', 'Which insect is not certain')}</p>
            {top && !named && <p className="text-muted">{T('কাছাকাছি নাম: ', 'Closest names: ')}{r.ranked.slice(0, 3).map((x) => `${L(x)} ${s.lang === 'bn' ? num(Math.round(x.prob * 100), 'bn') : Math.round(x.prob * 100)}%`).join(', ')}</p>}
            {r.sure && !r.healthy && <Treatment cure={treatmentFor(crop, top)} T={T} />}
            <p className="mt-1 text-[14px] text-muted">{T('এটি অনুমান। ওষুধের আগে কর্মকর্তাকে দেখান।', 'An estimate. Show your officer before any spray.')}</p>
          </div>
        ) : (
          <>
            {now?.phase === 'error' && <p className="mt-2 text-[15px]">{T('মডেলটি চালু হলো না। আবার চেষ্টা করুন।', 'The model could not start. Try again.')}</p>}
            <Button variant="secondary" className="mt-3 min-h-[44px]" loading={now?.phase === 'running'} onClick={run}>{T('পোকা চিনুন', 'Name the insect')}</Button>
          </>
        )}
      {r && <ModelRecord rec={MODELS.pest} model="pest" />}
    </section>
  );
}

/** DAE's own words for the named problem (quoted, with the page), or a plain "no DAE entry" when there is none. */
function Treatment({ cure, T }) {
  if (!cure) {
    return (
      <p className="mt-2 rounded-md bg-amber-50 px-2 py-1.5 text-[12px] text-amber-900">
        {T('এই সমস্যার জন্য কৃষি সম্প্রসারণ অধিদপ্তরের (DAE) লেখা কোনো দমন-পরামর্শ অ্যাপে নেই। কী করবেন, উপসহকারী কৃষি কর্মকর্তাকে জিজ্ঞেস করুন।',
          'The app has no written DAE control advice for this problem. Ask your Sub-Assistant Agriculture Officer what to do.')}
      </p>
    );
  }
  return (
    <div className="mt-2 rounded-md border border-emerald-200 bg-emerald-50/70 p-2 text-[12px] leading-5 text-emerald-950">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <b>{T(`প্রতিকার (DAE): ${cure.name}`, `Treatment (DAE): ${cure.name}`)}</b>
        <Tags list={cure.tags} />
      </div>
      <ul className="mt-1 list-disc pl-4">
        {cure.control.map((c, i) => (
          <li key={i}>{c.text}{c.trade ? <span className="text-emerald-900/70">{T(' (বাজারের নাম: ', ' (trade names: ')}{c.trade})</span> : null}</li>
        ))}
      </ul>
      <p className="mt-1 text-emerald-900/80">
        {T('কৃষি সম্প্রসারণ অধিদপ্তরের BAMIS পাতা থেকে হুবহু', 'Quoted from the DAE BAMIS page')}{' · '}
        <a className="underline" href={cure.url} target="_blank" rel="noreferrer">{T('উৎস', 'source')}</a>
        {!cure.reviewedBy && T(' · কোনো ব্যক্তি এখনো পাতার সাথে মিলিয়ে দেখেননি', ' · not yet checked against the page by a person')}
        {T('। স্প্রে করার আগে কৃষি কর্মকর্তাকে দেখান; লেবেলের মাত্রা ও নিরাপত্তা মেনে চলুন।', '. Show your officer before any spray; follow the label dose and safety rules.')}
      </p>
    </div>
  );
}
