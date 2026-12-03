// Crop Guardian (ফসল প্রহরী): the step before and around the crop doctor. Disease weather for the forecast days (up to 16) from
// the live forecast (published rules only: Hutton for late blight, the wheat-blast rule at heading), a three-photo
// checklist checked on the phone (engine/photoQuality.js; the photos are never uploaded from this page), then the
// doctor, then the office. Calculations live in engine/weatherRisk.js and engine/photoQuality.js.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, CloudFog, Camera, Stethoscope, UserCheck, CheckCircle2, AlertTriangle, XCircle } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Note, PageHeader, Tags } from '../../components/ui';
import { fetchForecast, dayShort } from '../../engine/forecast';
import { diseaseDays, weatherWarnings } from '../../engine/weatherRisk';
import { photoQuality, fitSide, VIEWS } from '../../engine/photoQuality';
import { bnDigits } from '../../engine/dates';

const CROPS = [
  { id: 'tomato', bn: 'টমেটো', en: 'Tomato', rule: 'hutton' },
  { id: 'potato', bn: 'আলু', en: 'Potato', rule: 'hutton' },
  { id: 'wheat', bn: 'গম', en: 'Wheat', rule: 'blast' },
  { id: 'boro', bn: 'বোরো ধান', en: 'Boro rice', rule: null },
];
const VERDICT = {
  good: { Icon: CheckCircle2, c: 'text-emerald-700', bn: 'ছবি ঠিক আছে', en: 'Photo is good' },
  warn: { Icon: AlertTriangle, c: 'text-amber-700', bn: 'চলবে, তবে ভালো করা যায়', en: 'Usable, could be better' },
  retake: { Icon: XCircle, c: 'text-red-700', bn: 'আবার তুলুন', en: 'Take it again' },
};

/** Draw the chosen file small on a canvas and run the photo check on its pixels. */
async function checkFile(file) {
  const bmp = await createImageBitmap(file);
  const { width, height } = fitSide(bmp.width, bmp.height);
  const cv = document.createElement('canvas');
  cv.width = width; cv.height = height;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0, width, height);
  const r = photoQuality(ctx.getImageData(0, 0, width, height), { width: bmp.width, height: bmp.height });
  bmp.close?.();
  return r;
}

export default function CropGuardian() {
  const { s, T, L, farmer, chosen } = useStore();
  const lang = s.lang;
  const dg = (x) => (lang === 'bn' ? bnDigits(x) : String(x));
  const [crop, setCrop] = useState(() => (CROPS.some((c) => c.id === chosen?.crop?.id) ? chosen.crop.id : 'tomato'));
  const c = CROPS.find((x) => x.id === crop);
  const [fc, setFc] = useState({ status: 'loading' });
  useEffect(() => {
    let live = true;
    setFc({ status: 'loading' });
    fetchForecast(farmer.lat, farmer.lon).then((f) => live && setFc({ status: 'ok', f })).catch(() => live && setFc({ status: 'error' }));
    return () => { live = false; };
  }, [farmer.lat, farmer.lon]);
  const days = useMemo(() => (fc.f ? diseaseDays(fc.f) : []), [fc.f]);
  const month = days[0] ? +days[0].date.slice(5, 7) : null;
  const warn = useMemo(() => (fc.f ? weatherWarnings(fc.f, { crops: new Set([crop]), month }).filter((w) => w.kind === 'disease') : []), [fc.f, crop, month]);
  const blastSeason = month === 2 || month === 3;
  const flagged = (d) => (c.rule === 'hutton' ? d.hutton : c.rule === 'blast' ? blastSeason && d.blast : false);
  const periods = c.rule === 'hutton' ? days.filter((d) => d.huttonPeriod).length : 0;

  // Photos: kept in this page's memory only (object URLs), never sent anywhere from here.
  const [shots, setShots] = useState({});
  const urls = useRef([]);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);
  const onPick = async (id, file) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    urls.current.push(url);
    setShots((x) => ({ ...x, [id]: { url, busy: true } }));
    try {
      const q = await checkFile(file);
      setShots((x) => ({ ...x, [id]: { url, q } }));
    } catch {
      setShots((x) => ({ ...x, [id]: { url, err: true } }));
    }
  };
  const ready = VIEWS.filter((v) => shots[v.id]?.q && shots[v.id].q.verdict !== 'retake').length;

  return (
    <div className="space-y-5">
      <PageHeader eyebrow={T('রোগ আসার আগে, আর এলে', 'Before disease comes, and when it does')} title={T('ফসল প্রহরী', 'Crop Guardian')}
        subtitle={T('সামনের দিনগুলোতে রোগের উপযোগী আবহাওয়া আছে কিনা, ডাক্তারকে দেখানোর জন্য তিনটি ভালো ছবি, আর তারপর কৃষি অফিসের যাচাই।', 'Whether the coming days bring disease weather, three good photos for the doctor, then a check by the agriculture office.')}
        tags={['MODEL', 'RULE']} />

      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={T('ফসল', 'Crop')}>
        {CROPS.map((x) => (
          <button key={x.id} type="button" role="radio" aria-checked={crop === x.id} onClick={() => setCrop(x.id)}
            className={`min-h-11 rounded-2xl px-4 text-[15px] font-bold ring-1 transition ${crop === x.id ? 'bg-primary-800 text-white ring-primary-800' : 'bg-white text-ink ring-line hover:bg-primary-50'}`}>
            {L(x)}
          </button>
        ))}
      </div>

      <Card className="p-5">
        <h2 className="flex items-center gap-2 text-[18px] font-bold"><CloudFog size={19} className="text-primary-700" aria-hidden />{days.length ? T(`রোগের আবহাওয়া, আগামী ${bnDigits(days.length)} দিন`, `Disease weather, next ${days.length} days`) : T('রোগের আবহাওয়া', 'Disease weather')} <Tags list={['MODEL', 'RULE']} /></h2>
        <p className="mt-1 text-[13px] text-muted">
          {c.rule === 'hutton' && T('হাটন মাপকাঠি (নাবি ধসা): সর্বনিম্ন তাপমাত্রা ১০° বা বেশি আর অন্তত ৬ ঘণ্টা আর্দ্রতা ৯০% বা বেশি; পরপর দুই দিন হলে ঝুঁকি।', 'Hutton criteria (late blight): a minimum of 10 °C or more and 6+ hours at 90%+ humidity; two such days in a row is a risk period.')}
          {c.rule === 'blast' && T('গমের ব্লাস্ট: শিষ আসার সময় (ফেব্রুয়ারি–মার্চ) গড় ২৫–৩০° আর ১০ ঘণ্টা বা বেশি আর্দ্রতা ৯০%+।', 'Wheat blast: at heading (February–March), a mean of 25–30 °C with 10+ hours at 90%+ humidity.')}
          {!c.rule && T('ধানের রোগের জন্য উৎসসহ কোনো আবহাওয়া-নিয়ম এই অ্যাপে এখনো নেই, তাই এখানে সতর্কতা দেখানো হয় না। নিচে প্রতিদিনের আর্দ্র ঘণ্টা শুধু তথ্য হিসেবে।', 'The app has no sourced weather rule for rice diseases yet, so no warning is shown. Daily humid hours below are for information only.')}
          {' '}{T('পূর্বাভাস Open-Meteo থেকে; পূর্বাভাস নিশ্চিত নয়।', 'Forecast from Open-Meteo; a forecast is not a certainty.')}
        </p>
        {fc.status === 'loading' && <p className="mt-3 text-[14px] text-muted">{T('পূর্বাভাস আনা হচ্ছে…', 'Loading the forecast…')}</p>}
        {fc.status === 'error' && <Note tone="gold" className="mt-3">{T('পূর্বাভাস আনা গেল না (ইন্টারনেট নেই?)। ছবির যাচাই নিচে তবুও চলবে।', 'Could not load the forecast (no internet?). The photo check below still works.')}</Note>}
        {days.length > 0 && (
          <>
            <ol className="mt-3 grid grid-cols-4 gap-1.5 sm:grid-cols-8" aria-label={T('দিনভিত্তিক', 'Day by day')}>
              {days.map((d) => {
                const hit = flagged(d);
                return (
                  <li key={d.date} className={`rounded-xl p-2 text-center ring-1 ${hit ? 'bg-red-50 ring-red-300' : 'bg-white ring-line'}`}>
                    <div className="text-[12px] font-bold">{dayShort(d.date, lang)} {dg(+d.date.slice(8, 10))}</div>
                    <div className="text-[12px] text-muted">{dg(Math.round(d.min))}°</div>
                    <div className={`text-[12px] font-semibold ${d.humidHours >= 6 ? 'text-sky-800' : 'text-muted'}`} title={T('আর্দ্রতা ৯০%+ এমন ঘণ্টা', 'Hours at 90%+ humidity')}>{dg(d.humidHours)} {T('ঘ', 'h')}</div>
                    {hit && <div className="text-[11px] font-bold text-red-700">{T('ঝুঁকি', 'Risk')}</div>}
                  </li>
                );
              })}
            </ol>
            <p className="mt-2 text-[12px] text-muted">{T('প্রতি ঘরে: দিন, সর্বনিম্ন তাপমাত্রা, আর্দ্রতা ৯০%+ এমন ঘণ্টা।', 'Each box: day, minimum temperature, hours at 90%+ humidity.')}</p>
            {c.rule === 'blast' && !blastSeason && <Note className="mt-3">{T('এখন শিষ আসার মৌসুম (ফেব্রুয়ারি–মার্চ) নয়, তাই ব্লাস্টের সতর্কতা দেওয়া হচ্ছে না।', 'It is not heading season (February–March), so no blast warning is given.')}</Note>}
            {warn.map((w) => (
              <Note key={w.id} tone="warn" className="mt-3"><b>{L(w.title)}.</b> {L(w.advice)} <span className="text-muted">({L(w.rule)})</span></Note>
            ))}
            {crop === 'potato' && periods > 0 && (
              <Note tone="warn" className="mt-3"><b>{T('আলুর নাবি ধসা রোগের আবহাওয়া।', 'Late blight weather for potato.')}</b> {T(`সামনে ${bnDigits(periods)} দিন হাটন মাপকাঠি পূরণ হচ্ছে। রোজ সকালে পাতা দেখুন; কালচে ভেজা দাগ দেখলেই কৃষি অফিসে জানান।`, `${periods} day(s) ahead meet the Hutton criteria. Check the leaves every morning; at the first dark water-soaked patch, tell the agriculture office.`)}</Note>
            )}
            {c.rule && !warn.length && !(crop === 'potato' && periods > 0) && (c.rule !== 'blast' || blastSeason) && (
              <Note tone="ok" className="mt-3">{T('পূর্বাভাসের এই দিনগুলোতে নিয়ম অনুযায়ী রোগের ঝুঁকির সময় নেই। তবুও সপ্তাহে একবার গাছ দেখুন।', 'No risk period by the rule in the forecast days. Still look over the crop once a week.')}</Note>
            )}
          </>
        )}
      </Card>

      <Card className="p-5">
        <h2 className="flex items-center gap-2 text-[18px] font-bold"><Camera size={19} className="text-primary-700" aria-hidden />{T('ডাক্তারের জন্য তিনটি ছবি', 'Three photos for the doctor')} <Tags list={['RULE']} /></h2>
        <p className="mt-1 text-[13px] text-muted">{T('প্রতিটি ছবি আপনার ফোনেই যাচাই হয়: আলো, ঝাপসা কিনা, গাছ দেখা যাচ্ছে কিনা, আকার। এই পাতা থেকে ছবি কোথাও পাঠানো হয় না।', 'Each photo is checked on your phone: light, blur, whether the plant shows, size. Nothing is sent anywhere from this page.')}</p>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          {VIEWS.map((v, i) => {
            const sh = shots[v.id];
            const V = sh?.q ? VERDICT[sh.q.verdict] : null;
            return (
              <div key={v.id} className="rounded-2xl p-3 ring-1 ring-line">
                <div className="text-[15px] font-bold">{dg(i + 1)}. {L(v)}</div>
                <div className="text-[13px] text-muted">{L(v.hint)}</div>
                {sh?.url && <img src={sh.url} alt={L(v)} className="mt-2 h-32 w-full rounded-xl object-cover" />}
                {sh?.busy && <p className="mt-2 text-[13px] text-muted">{T('যাচাই হচ্ছে…', 'Checking…')}</p>}
                {sh?.err && <p className="mt-2 text-[13px] text-red-700">{T('ছবিটি খোলা গেল না।', 'Could not open this photo.')}</p>}
                {V && (
                  <div className="mt-2">
                    <div className={`flex items-center gap-1.5 text-[14px] font-bold ${V.c}`}><V.Icon size={16} aria-hidden />{T(V.bn, V.en)}</div>
                    <ul className="mt-1 list-disc pl-5 text-[13px]">{sh.q.reasons.map((r) => <li key={r.id}>{L(r)}</li>)}</ul>
                  </div>
                )}
                <label className="mt-2 inline-flex min-h-11 cursor-pointer items-center rounded-xl bg-primary-50 px-3 text-[14px] font-bold text-primary-800 ring-1 ring-primary-200">
                  {sh ? T('আবার তুলুন', 'Retake') : T('ছবি তুলুন', 'Take photo')}
                  <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => onPick(v.id, e.target.files?.[0])} />
                </label>
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-[14px]">{T(`${bnDigits(ready)}/৩টি ছবি তৈরি।`, `${ready}/3 photos ready.`)}</p>
        <Note className="mt-2">{T('ছবির মাপকাঠি এই অ্যাপের ধরে নেওয়া সীমা, অ্যাপের নিজের মাঠের ছবি দিয়ে মেলানো; এগুলো রোগ চেনে না, শুধু বলে ছবিটা দেখার মতো কিনা।', 'The photo limits are this app’s assumptions, set on the app’s own field photos; they do not recognise disease, only whether a photo is clear enough to look at.')}</Note>
      </Card>

      <div className="grid gap-5 md:grid-cols-2">
        <Card className="p-5">
          <h2 className="flex items-center gap-2 text-[18px] font-bold"><Stethoscope size={19} className="text-primary-700" aria-hidden />{T('তারপর: ফসলের ডাক্তার', 'Next: the crop doctor')}</h2>
          <p className="mt-1 text-[14px]">{T('ডাক্তারে সবচেয়ে পরিষ্কার ছবিটি দিন (সাধারণত কাছ থেকে দাগের ছবি)। ডাক্তার নিশ্চিত না হলে উত্তর না দিয়ে কর্মকর্তার কাছে পাঠাতে বলে।', 'Give the doctor the clearest photo (usually the close-up). When it is not sure, it says so and asks you to send it to the officer.')}</p>
          <Link to="/farmer/doctor" className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-primary-800 px-4 text-[15px] font-bold text-white">{T('ডাক্তারের কাছে যান', 'Open the crop doctor')}</Link>
        </Card>
        <Card className="p-5">
          <h2 className="flex items-center gap-2 text-[18px] font-bold"><UserCheck size={19} className="text-primary-700" aria-hidden />{T('শেষে: কৃষি অফিসের যাচাই', 'Last: the office checks')}</h2>
          <p className="mt-1 text-[14px]">{T('ডাক্তারের উত্তর একটি পরামর্শ, রোগনির্ণয় নয়। ওষুধ বা মাত্রা দেওয়ার আগে উপসহকারী কৃষি কর্মকর্তা দেখে নিশ্চিত করেন; অনুরোধ সাহায্য পাতায় দেখা যায়।', 'The doctor’s answer is a suggestion, not a diagnosis. Before any spray or dose, the sub-assistant agriculture officer checks it; your request shows on the Help page.')}</p>
          <Link to="/farmer/help" className="mt-3 inline-flex min-h-11 items-center rounded-xl bg-white px-4 text-[15px] font-bold text-primary-800 ring-1 ring-primary-200">{T('সাহায্য পাতা', 'Help page')}</Link>
        </Card>
      </div>

      <Card className="p-5">
        <h2 className="flex items-center gap-2 text-[18px] font-bold"><ShieldCheck size={19} className="text-primary-700" aria-hidden />{T('যা এখনো নেই', 'What is not there yet')}</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-[14px]">
          <li>{T('বাংলাদেশের মাঠে তোলা, বিশেষজ্ঞের যাচাই করা রোগের ছবির কোনো সংগ্রহ এখনো নেই; ছবির মডেল বিদেশি তথ্যে (PlantVillage, PlantDoc) শেখা, তাই মাঠে ভুল হতে পারে।', 'There is no expert-checked set of disease photos taken in Bangladeshi fields yet; the image model learned from foreign data (PlantVillage, PlantDoc), so it can be wrong in the field.')}</li>
          <li>{T('ধানের রোগের (ব্লাস্ট, খোলপোড়া) আবহাওয়া-নিয়ম উৎসসহ যোগ হয়নি।', 'Weather rules for rice diseases (blast, sheath blight) have not been added with a source.')}</li>
          <li>{T('কীটপতঙ্গের দেশজুড়ে খবর (IPPC, GBIF) এখনো যুক্ত হয়নি।', 'National pest reports (IPPC, GBIF) are not connected yet.')}</li>
        </ul>
      </Card>
    </div>
  );
}
