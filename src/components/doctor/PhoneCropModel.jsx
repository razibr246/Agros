// The on-phone model card for crops beyond tomato (wheat, mustard). Shown only when that crop's results file exists
// (src/data/models/colab/doctor_<crop>_results.json, written by notebooks/local/run_doctor_crops.py), and only for a real
// photo. It states the model's held-back test record beside every answer and names a class only at the cut-off chosen
// on validation photos; without one it shows its closest guesses and no name. The photo never leaves the phone.
import { useEffect, useRef, useState } from 'react';
import { Loader2, Smartphone } from 'lucide-react';
import { useStore } from '../../store';
import { Button, Note, Tags } from '../ui';
import { num, bnDigits } from '../../engine/dates';
import { MODELS, hasPhoneModel, runPhoneModel } from '../../ai/phoneDoctor';
import { treatmentFor, CROP_MODEL_LIMITS, MODEL_FOR, GATE_NAMES, HARVEST, baseCrop, isHarvest } from '../../engine/cropModels';
import { diseaseCard } from '../../engine/diseaseCard';
import { officerRoute, officerRequest } from '../../engine/doctorRouting';
import { visualEvidence } from '../../engine/visualEvidence';
import { compareOptions } from '../../engine/doctorCompare';
import { ladder, KINDS } from '../../engine/cropLadder';
import LadderCard, { LadderRecord } from './LadderCard';
import CompareCard from './CompareCard';
import SecondLook from './SecondLook';
import { combine, optionsWith, asCloud, RECORD } from '../../engine/secondLook';

export { hasPhoneModel };

/** The insect model, which serves every crop: its own card further down the page. */
export const PestModel = ({ crop, img }) => <ModelCard crop="pest" farmCrop={crop} img={img} />;

/** The crop's own model (rice for every rice season), shown right under the photo once "Ask Agros AI" starts it (`ask`). */
export default function PhoneCropModel({ crop, img, onCrop = null, sample = null, ask = 0, onAnswer = null }) {
  const { T, L } = useStore();
  const harvest = MODELS[HARVEST[crop]?.model] ? HARVEST[crop] : null;
  const [pick, setPick] = useState(null); // { img, part }: which part this photo shows, as the farmer said
  const part = harvest ? (pick?.img === img ? pick.part : sample?.part) ?? 'leaf' : 'leaf';
  const model = part === 'harvest' ? harvest.model : MODEL_FOR[crop];
  return (
    <>
      {harvest && img && (
        <fieldset className="mt-4">
          <legend className="text-[14px] font-semibold text-ink">{T('ছবিটি কিসের?', 'What does the photo show?')}</legend>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            {[['leaf', { bn: 'পাতা বা গাছ', en: 'Leaf or plant' }], ['harvest', harvest.part]].map(([id, name]) => (
              <button key={id} type="button" aria-pressed={part === id} onClick={() => setPick({ img, part: id })}
                className={`min-h-[44px] rounded-xl border px-3 text-[14px] font-semibold ${part === id ? 'border-primary-700 bg-primary-700 text-white' : 'border-border bg-white text-ink'}`}>{L(name)}</button>
            ))}
          </div>
        </fieldset>
      )}
      {model && <ModelCard key={model} crop={model} farmCrop={part === 'harvest' ? model : crop} img={img} onCrop={onCrop} sample={Boolean(sample)} ask={ask} onAnswer={onAnswer} />}
    </>
  );
}

function ModelCard({ crop, farmCrop, img, onCrop, sample, ask = 0, onAnswer = null }) {
  const { s, T, L, dispatch, farmer, toast, today } = useStore();
  const lang = s.lang;
  const rec = MODELS[crop];
  const runRef = useRef(null);
  // "Ask Agros AI" on the page starts the crop's own model
  useEffect(() => { if (ask && crop !== 'pest') runRef.current?.(); }, [ask]);
  const [st, setSt] = useState(null); // { img, crop, phase: running | done | error, res }
  const [sentFor, setSentFor] = useState(null); // the photo whose officer request was made (one per photo)
  const [match, setMatch] = useState(null); // { img, crop, pick }: the example the farmer said looks like this photo
  const [look, setLook] = useState(null); // { img, crop, vote }: the second look's answer (engine/secondLook.js), only after a tap
  // the crop's own model routes the case; the insect model, shown beside it, does not send a second request
  const routes = crop !== 'pest';
  const vote = look?.img === img && look.crop === farmCrop ? look.vote : null;
  const caseOf = (out) => {
    const second = combine(farmCrop, out?.res ?? null, vote);
    // the crop check misses many real photos of the right crop (crop_photo_score.mjs), so a second look that sees this crop overrules it
    const visual = visualEvidence({ crop: farmCrop, quality: out?.quality ?? null, gate: vote?.crop_ok ? null : out?.gate ?? null, phone: out?.res ?? null, cloud: asCloud(second) });
    const card = out?.res?.sure && !out.res.healthy && out.res.top ? diseaseCard(farmCrop, out.res.top.id) : null;
    return { visual, card, second, route: officerRoute(visual, card, { autoConsent: Boolean(s.doctorAutoOfficer) }) };
  };
  const sendToOfficer = (out, auto) => {
    if (!farmer || sentFor === img) return;
    const { visual, card, route, second } = caseOf(out);
    const id = `CD-${farmer.id}-${Date.now().toString(36)}`;
    dispatch({ type: 'addRequest', req: { ...officerRequest({ farmer, crop: farmCrop, visual, card, route: { ...route, auto }, image: img, match: match?.img === img && match.crop === crop ? match.pick : null,
      phone: out?.res ?? null, second, today, id }), crop: baseCrop(farmCrop) } });
    setSentFor(img);
    toast(auto ? 'নিশ্চিত না হওয়া ছবিটি কর্মকর্তার তালিকায় গেছে (ডেমো: এই ব্রাউজারে রাখা)' : 'ছবিটি কর্মকর্তার তালিকায় গেছে (ডেমো: এই ব্রাউজারে রাখা)',
      auto ? 'The unsure photo went to your officer’s list (demo: kept in this browser)' : 'The photo went to your officer’s list (demo: kept in this browser)');
  };
  // the short answer the page writes on the photo itself: { img, phase, text, sure }
  const shown = st?.img === img && st.crop === crop ? st : null;
  useEffect(() => {
    if (!onAnswer || !img || !shown) return;
    const r = shown.res, p = r?.top ? `${bnDigitsIf(lang, Math.round(r.top.prob * 100))}%` : '';
    const text = shown.phase === 'error' ? T('মডেলটি চালু হলো না', 'The model could not start')
      : shown.quality ? T('ছবিটি আবার তুলুন', 'Take the photo again')
      : shown.gate && !shown.gate.ok ? T('এই ফসলের ছবি মনে হচ্ছে না', 'Does not look like this crop')
      : !r ? '' : r.withheld ? T('নাম বলা যাচ্ছে না', 'No name from this model')
      : r.sure ? T(`সম্ভবত: ${r.top.bn} ${p}`, `Likely: ${r.top.en} ${p}`)
      : r.gated ? T(`হতে পারে: ${r.top.bn} ${p}`, `Possibly: ${r.top.en} ${p}`) : T('নিশ্চিত নয়, বিস্তারিত দেখুন', 'Not sure, see the details');
    onAnswer({ img, phase: shown.phase, text, sure: Boolean(r?.sure), gate: shown.gate ?? null, read: Boolean(r) && !r.withheld });
  }, [st, img, lang]);
  if (!rec || !img) return null;
  // a result belongs to the photo and the crop it was run on: after a change of crop the photo is checked again
  const now = st?.img === img && st.crop === crop ? st : null;
  const finish = (more) => setSt((cur) => (cur?.img === img && cur.crop === crop ? { img, crop, ...more } : cur));
  const pct = (x) => (lang === 'bn' ? num(Math.round(x * 100), 'bn') : Math.round(x * 100));

  const fieldRange = (l) => { const v = rec.field.map((f) => Math.round(f.accuracy * 100)), r = [...new Set([Math.min(...v), Math.max(...v)])].join('–'); return l === 'bn' ? bnDigits(r) : r; };

  const run = async () => {
    if (now?.phase === 'running') return;
    setSt({ img, crop, phase: 'running' });
    try {
      const out = await runPhoneModel(img, crop);
      const { quality, gate, phone: res } = out ?? {};
      if (quality?.verdict === 'retake') { finish({ phase: 'done', quality }); return; }
      if (gate && !gate.ok) { finish({ phase: 'done', gate }); return; }
      finish({ phase: 'done', res, gate });
      // the farmer turned on "always send unsure photos": the case goes to the officer with no tap (never a sample photo)
      if (routes) { const r = caseOf({ res, gate, quality }).route; if (r.auto && !sample) sendToOfficer({ res, gate, quality }, true); }
    } catch {
      finish({ phase: 'error' });
    }
  };

  runRef.current = run;
  if (routes && !now) return null; // the page's own button and tick start it
  return (
    <div className="mt-4 rounded-xl border border-primary-200 bg-primary-50/70 p-3 text-[12.5px] leading-5 text-primary-950 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 font-bold text-primary-900">
          <Smartphone size={15} className="text-primary-700" />
          {crop === 'pest'
            ? T('কোন পোকা? ফোনের মডেলে চিনুন · ইন্টারনেট লাগে না', 'Which insect? Phone model · no internet needed')
            : T('Agros AI-এর উত্তর', 'Agros AI’s answer')}
        </span>
        <Tags list={['MODEL']} />
      </div>
      {!now || now.phase === 'error' ? (
        <>
          {now?.phase === 'error' && <Note tone="warn" className="mt-2">{T('এই যন্ত্রে মডেলটি চালু হলো না। অনলাইন ডাক্তার বা কর্মকর্তাকে দেখান।', 'The model could not start on this device. Use the online doctor or show your officer.')}</Note>}
          <Button variant="secondary" className="mt-2.5" onClick={run}>
            <Smartphone size={16} />{crop === 'pest' ? T('পোকা চিনুন', 'Name the insect') : T('আবার চেষ্টা করুন', 'Try again')}
          </Button>
        </>
      ) : now.phase === 'running' ? (
        <p className="mt-2.5 flex items-center gap-1.5 font-semibold"><Loader2 size={15} className="animate-spin" />{T('মডেল ছবিটা দেখছে…', 'The model is looking at the photo…')}</p>
      ) : now.quality ? (
        <Note tone="warn" className="mt-2.5">
          <b>{T('ছবিটি আবার তুলুন: ', 'Please take the photo again: ')}</b>
          {now.quality.reasons.filter((r) => r.id).map((r) => L(r)).join(' ')}
        </Note>
      ) : now.gate && !now.gate.ok ? (
        <Note tone="warn" className="mt-2.5">
          {now.gate.harvest
            ? T(`এটি ${L(HARVEST[baseCrop(crop)].part)}-এর ছবি মনে হচ্ছে না। পাতা হলে ওপরে "পাতা বা গাছ" বেছে নিন, নইলে কাছ থেকে আবার তুলুন।`, `This does not look like a photo of a ${HARVEST[baseCrop(crop)].part.en.toLowerCase()}. For a leaf choose "Leaf or plant" above, or take a closer photo.`)
            : crop === 'pest'
            ? T('ছবিতে কোনো গাছ বা পোকা দেখা যাচ্ছে না। ফসলের পাতা বা পোকার কাছ থেকে পরিষ্কার ছবি তুলুন।', 'This photo does not show a plant or an insect. Take a clear close-up of the crop leaf or the insect.')
            : T(`এটি ${GATE_NAMES[crop]?.bn ?? crop}-এর ছবি মনে হচ্ছে না (দেখে মনে হচ্ছে: ${GATE_NAMES[now.gate.seen]?.bn ?? now.gate.seen}), তাই কোনো রোগের নাম বলা হলো না। ${now.gate.insect ? 'পোকা হলে নিচের পোকার মডেলে দেখুন। ' : ''}ঠিক ফসল বেছে নিন বা আক্রান্ত পাতার কাছ থেকে ছবি তুলুন।`,
              `This does not look like a ${GATE_NAMES[crop]?.en ?? crop} photo (it looks like ${GATE_NAMES[now.gate.seen]?.en ?? now.gate.seen}), so no disease is named. ${now.gate.insect ? 'For an insect, use the insect model below. ' : ''}Choose the right crop or take a close-up of the affected leaf.`)}
        </Note>
      ) : (
        <div className="mt-2.5 rounded-xl border border-primary-200/80 bg-white p-3.5">
          {now.gate?.unsure && !routes && <p className="mb-1 text-[12px] text-amber-800">{T('পোকা কি না, নিশ্চিত নয়; উত্তরটি সাবধানে দেখুন।', 'Not certain this is an insect; read the answer with care.')}</p>}
          {now.res.withheld ? (
            <>
              <p className="text-[14px] font-bold text-ink">{T('এই মডেল কোনো নাম বলবে না', 'No name from this model')}</p>
              <p className="mt-0.5 text-[12px] text-amber-800">
                {T(`অন্য খামারের ছবিতে এর নিশ্চিত উত্তর ${num(now.res.fieldMiss.sure, 'bn')}টির মধ্যে মাত্র ${num(now.res.fieldMiss.right, 'bn')}টি ঠিক হয়েছে, তাই এর অনুমান দেখানো হচ্ছে না। ছবিটি কর্মকর্তাকে দেখান বা অনলাইন ডাক্তারে পাঠান।`,
                  `On photos from other farms only ${now.res.fieldMiss.right} of its ${now.res.fieldMiss.sure} sure answers were right, so its guesses are not shown. Show the photo to your officer or send it to the online doctor.`)}
              </p>
            </>
          ) : (<>
          {(() => {
            const r = now.res, top = r.top ?? r.ranked[0], named = r.sure || r.gated, card = named && !r.healthy ? diseaseCard(farmCrop, top.id) : null;
            const sickKind = !named && !isHarvest(crop) && routes ? ladder(farmCrop, r)?.kind : null;
            return (
              <>
                {routes && (
                  <p className="text-[13px] text-muted">{T('ফসল: ', 'Crop: ')}<b className="text-ink">{L(isHarvest(crop) ? rec.name : GATE_NAMES[crop] ?? rec.name)}</b>
                    {now.gate?.checked && !now.gate.unsure ? T(' ✓ ছবির সঙ্গে মিলেছে', ' ✓ matches the photo') : now.gate?.unsure ? T(' · ছবি দেখে নিশ্চিত নয়, ঠিক ফসল বেছেছেন কিনা দেখুন', ' · not certain from the photo, check that you chose the right crop') : ''}</p>
                )}
                <p className="mt-0.5 text-[19px] font-bold leading-tight text-ink">
                  {r.sure ? T(`সম্ভবত: ${top.bn}`, `Likely: ${top.en}`) : r.gated ? T(`হতে পারে: ${top.bn}`, `Possibly: ${top.en}`)
                    : sickKind ? T(`সম্ভবত ${KINDS[sickKind.id].bn}, তবে রোগের নাম নিশ্চিত নয়`, `Probably ${KINDS[sickKind.id].en}, but the exact disease is not certain`)
                    : T('রোগের নাম নিশ্চিত নয়', 'The exact problem is not certain')}
                </p>
                <ul className="mt-2 grid gap-1" aria-label={T('কাছাকাছি নাম', 'Closest names')}>
                  {r.ranked.slice(0, 3).map((x, i) => (
                    <li key={x.id} className="grid grid-cols-[minmax(0,1fr)_minmax(4.5rem,1.6fr)_2.75rem] items-center gap-2 text-[12.5px]">
                      <span className={i ? 'text-muted' : 'font-semibold text-ink'}>{L(x)}</span>
                      <span aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-black/[.07]"><span className={`block h-full rounded-full ${i ? 'bg-primary-300' : 'bg-primary-700'}`} style={{ width: `${Math.round(x.prob * 100)}%` }} /></span>
                      <span className="text-right font-bold tabular">{pct(x.prob)}%</span>
                    </li>
                  ))}
                </ul>
                {/* only a sure answer may show control text that can name a spray */}
                {card ? <CardView card={card} T={T} observed={!r.sure} /> : r.sure && !r.healthy ? <Treatment cure={treatmentFor(farmCrop, top)} T={T} /> : null}
                {!r.healthy && <p className="mt-2 text-[12.5px] font-semibold text-amber-900">{named
                  ? T('এটি অনুমান, রোগ নির্ণয় নয়। ওষুধ দেওয়ার আগে কৃষি কর্মকর্তাকে দেখান।', 'This is an estimate, not a diagnosis. Show your agriculture officer before any spray.')
                  : T('নিশ্চিত হতে নিচে দ্বিতীয় দেখা নিন, বা ছবিটি কর্মকর্তাকে পাঠান।', 'To be surer, take the second look below or send the photo to your officer.')}</p>}
              </>
            );
          })()}
          </>)}
        </div>
      )}
      {/* the ladder's record was measured on leaves only */}
      {routes && !isHarvest(crop) && now?.phase === 'done' && now.res && !(now.res.sure || now.res.gated) && <LadderCard answer={ladder(farmCrop, now.res)} />}
      {routes && now && (now.phase === 'error' || (now.phase === 'done' && !now.quality)) && (
        <SecondLook key={`${farmCrop}:${img.length}`} farmCrop={farmCrop} img={img} vote={vote} result={combine(farmCrop, now.res ?? null, vote)}
          onVote={(v) => {
            setLook(v && { img, crop: farmCrop, vote: v });
            // the crop check had refused a photo the second look recognises: let the crop's own model read it after all
            if (v?.crop_ok && now.gate && !now.gate.ok) runPhoneModel(img, crop, { cropKnown: true }).then((o) => { if (o?.phone) finish({ phase: 'done', res: o.phone, gate: null }); }).catch(() => {});
          }} onCrop={onCrop}
          renderCard={(id) => { const c = diseaseCard(farmCrop, id); return c && <CardView card={c} T={T} observed />; }} />
      )}
      {routes && now?.phase === 'done' && (now.res || vote) && (() => {
        const options = vote ? optionsWith(farmCrop, now.res ?? null, vote) : compareOptions(farmCrop, now.res), pick = match?.img === img && match.crop === crop ? match.pick : null;
        const card = pick && pick.id !== 'none' ? diseaseCard(farmCrop, pick.id) : null;
        return (
          <CompareCard options={options.length > 1 ? options : []} img={img} picked={pick}
            note={vote && !isHarvest(crop) ? T(`আলাদা রাখা ${num(RECORD.shown.n, 'bn')}টি ইন্টারনেটের ছবিতে (৯টি ফসল) আসল সমস্যাটি এই তালিকায় ছিল ${num(RECORD.shown.right, 'bn')}টিতে। `, `On ${RECORD.shown.n} web photos kept aside (9 crops), the real problem was in this list for ${RECORD.shown.right}. `) : null} onPick={(p) => setMatch(p && { img, crop, pick: p })}>
            {card && <CardView card={card} T={T} observed />}
          </CompareCard>
        );
      })()}
      {routes && now?.phase === 'done' && (() => {
        const { route } = caseOf(now);
        if (!route.send) return null;
        return (
          <div className="mt-2.5 rounded-lg border border-sky-200 bg-sky-50 p-2.5 text-[12.5px] leading-5 text-sky-950">
            <p className="font-semibold">{L(route.why)}</p>
            {sentFor === img
              ? <p className="mt-1 font-bold text-emerald-800">{T('✓ কর্মকর্তার তালিকায় গেছে। ডেমো: অনুরোধটি এই ব্রাউজারে থাকে, কর্মকর্তার ফোনে যায় না।', '✓ Sent to your officer’s list. Demo: the request stays in this browser and does not reach an officer’s phone.')}</p>
              : <Button className="mt-2" onClick={() => sendToOfficer(now, false)}>{T('ছবিটি কর্মকর্তাকে পাঠান', 'Send the photo to my officer')}</Button>}
            <label className="mt-2 flex items-start gap-2 text-[12px]">
              <input type="checkbox" className="mt-0.5" checked={Boolean(s.doctorAutoOfficer)}
                onChange={(e) => dispatch({ type: 'set', patch: { doctorAutoOfficer: e.target.checked } })} />
              <span>{T('মডেল নিশ্চিত না হলে ছবিটি সবসময় নিজে থেকেই আমার কৃষি কর্মকর্তার কাছে পাঠাও (ছবি ও ফলাফল যাবে; যেকোনো সময় বন্ধ করা যায়)',
                'Always send the photo to my agriculture officer by itself when the model is not sure (the photo and result go; turn off any time)')}</span>
            </label>
          </div>
        );
      })()}
      <details className="mt-2 text-[12px]">
        <summary className="flex min-h-[44px] cursor-pointer items-center text-primary-900/80 underline">
          {rec.field?.length
            ? T(`এই মডেল কতটা ঠিক? অন্য উৎসের ছবিতে ${fieldRange('bn')}% ঠিক`, `How often is it right? ${fieldRange('en')}% on photos from other sources`)
            : T(`এই মডেল কতটা ঠিক? আলাদা রাখা ছবিতে ${pct(rec.accuracy)}% ঠিক`, `How often is it right? ${pct(rec.accuracy)}% on held-back photos`)}
        </summary>
      <p className="mt-1 text-primary-900/90">
        {rec.cut != null
          ? T(
            `আলাদা রাখা ${bnDigits(rec.n)}টি পরীক্ষার ছবিতে (একই ডেটাসেট, অন্য খামার নয়): সব ধরলে ${pct(rec.accuracy)}% ঠিক; নিশ্চিত হয়ে উত্তর দিয়েছে ${bnDigits(rec.answered)}টিতে, তার ${bnDigits(rec.right)}টি ঠিক। ${CROP_MODEL_LIMITS[crop]?.bn ?? ''} ছবি ফোনের বাইরে যায় না।`,
            `On ${rec.n} held-back test photos (same dataset, not other farms): ${pct(rec.accuracy)}% right over all; it was sure on ${rec.answered} and right on ${rec.right} of those. ${CROP_MODEL_LIMITS[crop]?.en ?? ''} The photo stays on the phone.`,
          )
          : T(
            `আলাদা রাখা ${bnDigits(rec.n)}টি পরীক্ষার ছবিতে ${pct(rec.accuracy)}% ঠিক, কিন্তু যাচাইয়ের ছবিতে কোনো স্তরেই ${pct(rec.target)}% নিশ্চিত-ঠিক হয়নি, তাই এটি নাম বলে না, শুধু কাছাকাছি অনুমান দেখায়। ${CROP_MODEL_LIMITS[crop]?.bn ?? ''}`,
            `${pct(rec.accuracy)}% right on ${rec.n} held-back test photos, but on validation photos it never reached ${pct(rec.target)}% when sure, so it names nothing and shows only its closest guesses. ${CROP_MODEL_LIMITS[crop]?.en ?? ''}`,
          )}
      </p>
      {rec.field?.map((f) => (
        <p key={f.source} className="mt-1 text-[12px] text-primary-900/80">
          {T(`মাঠ যাচাই: অন্য উৎসের ${bnDigits(f.n)}টি ছবিতে (${f.source}, এই মডেল এগুলো থেকে শেখেনি) ${pct(f.accuracy)}% ঠিক।`,
            `Field check: ${pct(f.accuracy)}% right on ${f.n} photos from another source (${f.source}) it never trained on.`)}
        </p>
      ))}
        {routes && !isHarvest(crop) && now?.phase === 'done' && now.res && <LadderRecord answer={ladder(farmCrop, now.res)} />}
      </details>
    </div>
  );
}

const bnDigitsIf = (lang, n) => (lang === 'bn' ? num(n, 'bn') : n);
const KIND_BN = { fungus: 'ছত্রাক', bacterium: 'ব্যাকটেরিয়া', virus: 'ভাইরাস', phytoplasma: 'ফাইটোপ্লাজমা', alga: 'শৈবাল', pest: 'পোকা বা মাকড়' };

/** The answer card: what the disease is, its cause, the weather it likes, and what to do, each line with its source. */
// `observed`: the farmer matched it by eye, so no control text that names a spray is shown (only a confirmed name may).
function CardView({ card, T, observed = false }) {
  return (
    <div className="mt-3 space-y-1.5 border-t border-border/70 pt-3 text-[14px] leading-6">
      <p><b>{T('রোগ/সমস্যা: ', 'Problem: ')}</b>{T(card.name.bn, card.name.en)}</p>
      <p><b>{T('কারণ: ', 'Cause: ')}</b>
        {card.kind
          ? <>{T(KIND_BN[card.kind] ?? card.kindName.bn, card.kindName.en)}{card.agent ? <i> ({card.agent})</i> : null}{card.agent && <span className="text-muted"> · TNAU</span>}</>
          : T('যাচাই করা কোনো উৎসে এর কারণ পাওয়া যায়নি; কর্মকর্তা বলবেন।', 'No checked source gives its cause in the app; your officer will say.')}
      </p>
      {card.weather && <p><b>{T('কোন আবহাওয়ায় বাড়ে: ', 'Weather it likes: ')}</b>{card.weather} <span className="text-muted">· {card.weatherSource}</span></p>}
      {card.guide && (card.guide.now.length + card.guide.next.length > 0) && (
        <div>
          {[[card.guide.now, T('এখন যা করবেন (ওষুধ ছাড়া):', 'What to do now (no spray):')], [card.guide.next, T('পরের ফসলের জন্য:', 'For the next crop:')]].map(([list, title]) => list.length > 0 && (
            <div key={title} className="mt-1"><b>{title}</b>
              <ul className="mt-0.5 list-disc pl-4">{list.map((x) => <li key={x.id}>{T(x.bn, x.en)}</li>)}</ul></div>
          ))}
          {!card.guide.now.length && <p className="mt-1">{T('এই ফসলে এখন ওষুধ ছাড়া করার মতো ধাপ উৎসে নেই; কৃষি কর্মকর্তাকে দেখান।', 'The sources give no spray-free step for this crop now; show your agriculture officer.')}</p>}
          <p className="text-[11.5px] text-muted">{T(`ধাপগুলো ${card.guide.sources.map((x) => x.name.bn).join(' ও ')} থেকে, আমাদের সহজ ভাষায়।`, `Steps from ${card.guide.sources.map((x) => x.name.en).join(' and ')}, in our own words.`)}</p>
        </div>
      )}
      {!observed && card.guide?.video && (
        <p><b>{T('ভিডিও দেখুন: ', 'Watch: ')}</b><a className="underline" href={card.guide.video.url} target="_blank" rel="noreferrer">{card.guide.video.title}</a>
          <span className="text-muted"> · {T(card.guide.video.by.bn, card.guide.video.by.en)}. {T('ভিডিওতে ওষুধের কথা থাকলে আগে কর্মকর্তাকে জিজ্ঞেস করুন।', 'If it names a spray, ask your officer first.')}</span></p>
      )}
      {!card.guide && card.steps.length > 0 && (
        <div>
          <b>{T('যা করবেন (চাষের পদ্ধতি, TNAU, ভারত; ইংরেজিতে হুবহু):', 'Good practice (TNAU, India; quoted):')}</b>
          <ul className="mt-0.5 list-disc pl-4">{card.steps.map((x) => <li key={x}>{x}</li>)}</ul>
        </div>
      )}
      {!observed && <Treatment cure={card.dae} T={T} />}
      {card.sprayLeftOut && !card.dae && (
        <p className="text-[12px] text-amber-900">{T('ভারতীয় উৎসের ওষুধ ও মাত্রা এখানে দেখানো হয় না: কোন ওষুধ, কতটুকু, তা কৃষি কর্মকর্তা বলবেন।', 'Sprays and doses from the Indian source are not shown here: your agriculture officer will name any spray and dose.')}</p>
      )}
      {card.sources.length > 0 && <p className="text-[11.5px] text-muted">{T('উৎস: ', 'Sources: ')}{card.sources.map((x, i) => (
        <span key={x.url}>{i ? ' · ' : ''}<a className="underline" href={x.url} target="_blank" rel="noreferrer">{x.name}</a></span>))}</p>}
    </div>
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
