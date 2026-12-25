// Crop doctor: one photo, one button, one answer. "Ask Agros AI" runs Agros's own model on this phone and, with the farmer's
// tick, an online second look; components/doctor/PhoneCropModel.jsx joins them and AnswerCard.jsx says crop, problem, cause and
// what to do. It is a first look, not a diagnosis: every answer says how sure it is and can go to the agriculture officer.
// Order on a phone: photo, answer, colours, then samples and the rest. On a wide screen the answer stands to the right.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, ImagePlus, CheckCircle2, X } from 'lucide-react';
import { useStore } from '../../store';
import { PageHeader, Button, Tags, Note, Badge, Input } from '../../components/ui';
import AiDisclosure from '../../components/compliance/AiDisclosure';
import { CROP_SAMPLES } from '../../data/crop_samples';
import { isolateDoctorNote } from '../../engine/cropDoctor';
import { assessPreWilting, computeVpdKpa } from '../../engine/preWilt';
import { fetchForecast } from '../../engine/forecast';
import { RABI_CROPS } from '../../engine/crops';
import { requestSeason } from '../../data/demo';
import { useFieldWatch } from '../../components/fields/useFieldWatch';
import { readField } from '../../engine/fieldwatch';
import { num, bnDigits } from '../../engine/dates';
import { bnOf } from '../../engine/text';
import AgrosAnswer, { hasPhoneModel, PartPicker, PestModel, askedCrop } from '../../components/doctor/PhoneCropModel';
import CropFinder from '../../components/doctor/CropFinder';
import ColourCheck from '../../components/doctor/ColourCheck';
import LeafRoll from '../../components/doctor/LeafRoll';
import { PHOTO_MODEL_CROPS } from '../../engine/cropModels';
import { photoCoverage } from '../../engine/photoCoverage';
import cropSets95 from '../../data/models/colab/crop_disease_results.json';

const MAX_SIDE = 1568; // cap the photo's size before anything reads or sends it

// Shrink and re-encode in the browser: a small JPEG uploads fast on a rural connection, and re-encoding drops the
// phone's EXIF data (including GPS) from the photo itself.
async function shrink(dataUrl) {
  const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = dataUrl; });
  const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.86);
}

const AMAN = { id: 'aman', name: { bn: 'আমন ধান', en: 'Aman rice' } };
const COVERAGE = photoCoverage({ 95: cropSets95 }); // measured, not shipped: see engine/photoCoverage.js
const FIRST = 11; // crop buttons shown before "more crops"
const BOX = 'rounded-2xl border border-border bg-white p-4 sm:p-5';

export default function CropDoctor() {
  const { s, dispatch, T, L, farmer, chosen, today, daysAfter, stage, liveWeather, soil, activeParcel, union, upazila } = useStore();
  const lang = s.lang;
  // In Bhadra–Kartik, before the Rabi is sown, the crop in the field is the Aman, so the doctor starts there.
  const amanNow = daysAfter < 0 && requestSeason(today) === 'aman';
  const [crop, setCrop] = useState(amanNow ? 'aman' : chosen.crop.id);
  const [auto, setAuto] = useState(true); // the crop is read from the photo unless the farmer chooses one
  const [found, setFound] = useState(null); // { img, how, choices, moved }: `crop` was found in this very photo
  const [picking, setPicking] = useState(false); // the crop buttons are open
  const [more, setMore] = useState(false);
  const [img, setImg] = useState(null);
  const [selectedSample, setSelectedSample] = useState(null);
  const [part, setPart] = useState(null); // { img, part }: leaf or harvest, as the farmer said for this photo
  const [said, setSaid] = useState(null); // what AgrosAnswer found, for the line on the photo and the colour card
  const [note, setNote] = useState('');
  const [err, setErr] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef(), camRef = useRef(), photoRef = useRef(null), workRef = useRef(0);
  const [liveFc, setLiveFc] = useState(null);
  const [lwMm, setLwMm] = useState('');
  const [lnMm, setLnMm] = useState('');

  const crops = [...(amanNow ? [AMAN] : []), ...Object.values(RABI_CROPS), ...PHOTO_MODEL_CROPS.filter((c) => hasPhoneModel(c.id))];
  const cropById = (id) => (id === 'aman' ? AMAN : RABI_CROPS[id] ?? PHOTO_MODEL_CROPS.find((c) => c.id === id));
  const cropObj = cropById(crop) ?? chosen.crop;
  const riceNow = amanNow ? 'aman' : 'boro'; // this season's rice
  const sample = CROP_SAMPLES.find((x) => x.id === selectedSample) ?? null;
  const sampleCropName = (x) => (x.crop === 'rice' ? { bn: 'ধান', en: 'Rice' } : cropById(x.crop).name);
  const thisPart = (part?.img === img ? part.part : sample?.part) ?? 'leaf', farmCrop = askedCrop(crop, thisPart);
  const known = !auto || found?.img === img, seeking = Boolean(img) && !known; // seeking: a photo whose crop nobody has said yet
  const asks = Boolean(s.doctorAsk) && (seeking || hasPhoneModel(crop)), online = asks && !s.doctorPhoneOnly;
  const answer = asks && said?.img === img ? said : null;
  useEffect(() => { setSaid(null); }, [img, farmCrop, asks]);

  const fw = useFieldWatch(activeParcel); // the same latest pass the Today page shows
  const sat = useMemo(() => (fw.watch ? readField(fw.watch, { today }) : null), [fw.watch, today]);
  const w = liveWeather ? s.live : null;
  const noteGuard = useMemo(() => isolateDoctorNote(note), [note]);

  useEffect(() => {
    let alive = true;
    fetchForecast(farmer.lat, farmer.lon).then((fc) => { if (alive) setLiveFc(fc); }).catch(() => {});
    return () => { alive = false; };
  }, [farmer.lat, farmer.lon]);
  useEffect(() => () => { workRef.current += 1; }, []);

  const liveVpdKpa = useMemo(() => {
    const v = liveFc?.current?.vpd ?? liveFc?.days?.[0]?.vpdMax;
    return Number.isFinite(v) ? Math.round(v * 100) / 100 : computeVpdKpa(w?.tmax ?? 33, 52);
  }, [liveFc, w?.tmax]);
  const liveTempC = liveFc?.current?.temp ?? w?.tmax ?? 33, isDayNow = liveFc?.current?.day ?? true;
  const preWilt = useMemo(() => assessPreWilting({ lwMm: parseFloat(lwMm), lnMm: parseFloat(lnMm), vpdKpa: liveVpdKpa, daytimeTempC: liveTempC, isDay: isDayNow }), [lwMm, lnMm, liveVpdKpa, liveTempC, isDayNow]);
  const context = {
    place: `${farmer.village}, ${union.meta.en} union, ${upazila.name.en} upazila, Bangladesh`,
    daysAfter: crop === chosen.crop.id ? daysAfter : null, stage: crop === chosen.crop.id ? stage.en : null,
    preWilt: preWilt.valid ? { level: preWilt.severity, lriPct: preWilt.lri, vpdKpa: liveVpdKpa } : null, // only what the farmer measured
  };

  const chooseCrop = (id) => { setAuto(false); setPicking(false); setCrop(id); }; // the photo stays: it is read again as this crop
  const farmId = (id) => (id === 'rice' ? riceNow : id);
  const cropFound = (id, how, choices = []) => { setFound({ img, how, choices: choices.map(farmId), moved: false }); setCrop(farmId(id)); };
  // a closer look saw another crop: read once more as that one, by itself, and only once a photo
  const cropMoved = (id) => { if (!auto || found?.img !== img || found.moved || farmId(id) === crop) return; setFound({ ...found, how: 'guess', moved: true, choices: [...new Set([farmId(id), ...found.choices, crop])].slice(0, 4) }); setCrop(farmId(id)); };
  const reset = () => { workRef.current += 1; setImg(null); setSelectedSample(null); setNote(''); setErr(null); };
  const show = async (src, id) => {
    const image = await shrink(src);
    if (id !== workRef.current) return;
    setImg(image);
    // the photo stays in view on a wide screen, the answer comes right under it on a phone
    setTimeout(() => photoRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  };
  const pickSample = async (smp) => {
    const id = ++workRef.current;
    setErr(null); setImg(null); setSelectedSample(smp.id); setNote(''); if (!auto) setCrop(smp.crop === 'rice' ? riceNow : smp.crop);
    try { await show(`${import.meta.env.BASE_URL || '/'}${smp.file}`, id); }
    catch { if (id === workRef.current) setErr({ bn: 'নমুনা ছবিটি খোলা যায়নি। আবার চেষ্টা করুন।', en: 'Could not open the sample photo. Please try again.' }); }
  };
  const handleFile = (f) => {
    if (!f) return;
    if (!f.type.startsWith('image/')) { setErr({ bn: 'শুধু ছবি দেওয়া যাবে (jpg, png)।', en: 'Please choose a photo (jpg or png).' }); return; }
    if (f.size > 25 * 1024 * 1024) { setErr({ bn: 'ছবিটা খুব বড় (২৫ মেগাবাইটের বেশি)।', en: 'That photo is too large (over 25 MB).' }); return; }
    const id = ++workRef.current, url = URL.createObjectURL(f);
    setErr(null); setSelectedSample(null); setImg(null);
    show(url, id).catch(() => { if (id === workRef.current) setErr({ bn: 'ছবিটি খোলা যাচ্ছে না। JPG বা PNG ছবি দিয়ে আবার চেষ্টা করুন।', en: 'Could not read that image. Please try a JPG or PNG photo.' }); }).finally(() => URL.revokeObjectURL(url));
  };
  const onFile = (e) => { const f = e.target.files?.[0]; e.target.value = ''; handleFile(f); };

  // one control: the green button is the tick. Ticked, this photo and every later one is answered by itself
  const askAgros = auto || hasPhoneModel(crop) ? (
    <div>
      <label className="flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-3 rounded-xl bg-primary-700 px-4 text-[17px] font-bold text-white hover:bg-primary-800 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary-700">
        <input type="checkbox" checked={Boolean(s.doctorAsk)} onChange={(e) => dispatch({ type: 'set', patch: { doctorAsk: e.target.checked } })} className="h-5 w-5 shrink-0 cursor-pointer accent-white" />
        Ask Agros AI
      </label>
      <p className="mt-2 text-[13px] leading-5 text-muted">{s.doctorPhoneOnly
        ? T('টিক দিলে প্রতিটি ছবি শুধু এই ফোনেই দেখা হয়; ছবি কোথাও যায় না। প্রথমবার মডেল নামে (~৩০ এমবি)।', 'Ticked, every photo is read on this phone only and goes nowhere. The first time it downloads the model (~30 MB).')
        : T('টিক দিলে প্রতিটি ছবি আগে এই ফোনে Agros-এর নিজের মডেল দেখে, তারপর দ্বিতীয় মতের জন্য ইন্টারনেটে Google-এর AI-তে যায়। Agros ছবি জমা রাখে না। প্রথমবার মডেল নামে (~৩০ এমবি)।', 'Ticked, every photo is first read on this phone by Agros’s own model, then goes over the internet to Google’s AI for a second opinion. Agros does not store it. The first time it downloads the model (~30 MB).')}</p>
      <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-[14px] text-ink">
        <input type="checkbox" checked={Boolean(s.doctorPhoneOnly)} onChange={(e) => dispatch({ type: 'set', patch: { doctorPhoneOnly: e.target.checked } })} className="h-5 w-5 shrink-0 accent-primary-700" />
        {T('শুধু ফোনে দেখুন, ছবি কোথাও পাঠাবেন না', 'Phone only, do not send the photo anywhere')}
      </label>
    </div>
  ) : <Note tone="gold">{T('এই ফসলের ছবি চেনার মডেল এখনো নেই। ছবিটি কৃষি কর্মকর্তাকে দেখান।', 'There is no photo model for this crop yet. Show the photo to your agriculture officer.')}</Note>;

  const shown = more ? crops : crops.filter((c, i) => i < FIRST || c.id === crop);
  const facts = [
    [T('ফসলের বয়স', 'Crop age'), crop !== chosen.crop.id ? '–' : daysAfter >= 0 ? T(`${bnDigits(daysAfter)} দিন`, `Day ${daysAfter}`) : T('লাগানো হয়নি', 'Not sown yet')],
    [T('৭ দিনের বৃষ্টি', 'Rain, 7 days'), w?.rain7 != null ? T(`${num(Math.round(w.rain7), 'bn')} মিমি`, `${Math.round(w.rain7)} mm`) : '–'],
    [T('উপগ্রহে সবুজ (NDVI)', 'Satellite green (NDVI)'), sat ? num(sat.last.ndvi, lang, { dp: 2 }) : '–'],
    [T('মাটির pH', 'Soil pH'), soil?.ph != null ? num(soil.ph, lang, { dp: 1 }) : '–'],
  ];

  return (
    <div>
      <PageHeader
        eyebrow={T('ফসলের ডাক্তার', 'Crop doctor')}
        title={T('ছবি দিন, রোগ আর সমাধান জানুন', 'Add a photo, learn the problem and what to do')}
        subtitle={T('কোন ফসল, কী রোগ, কেন হয়, এখন কী করবেন: এক জায়গায়। এটি প্রথম ধারণা; নিশ্চিত করবেন কৃষি কর্মকর্তা।', 'Which crop, which problem, why it happens and what to do now, in one place. It is a first look; your agriculture officer confirms.')}
      />

      <div className="grid gap-5 lg:grid-cols-2 lg:grid-rows-[auto_1fr] lg:items-start">
        <section data-tour="doc-photo" className={BOX}>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <h2 className="text-[17px] font-bold text-ink">{T('ফসল: ', 'Crop: ')}<span className="text-primary-800">{!auto || (img && known) ? L(cropObj.name) : T('ছবি দেখে নিজেই চিনবে', 'read from the photo')}</span></h2>
            <button type="button" onClick={() => setPicking(!picking)} aria-expanded={picking} className="min-h-[44px] text-[14px] font-semibold text-primary-800 underline">{picking ? T('বন্ধ করুন', 'Close') : !auto || (img && known) ? T('ফসল বদলান', 'Change crop') : T('নিজে বাছতে চাই', 'Choose it myself')}</button>
          </div>
          {auto && img && known && found.how === 'guess' && found.choices.length > 1 && !picking && (
            <div className="mb-1 flex flex-wrap items-center gap-2 text-[14px] text-ink"><span>{T('নিশ্চিত নই। আসলে কি এটা:', 'Not certain. Is it really:')}</span>
              {found.choices.filter((id) => id !== crop).map((id) => <button key={id} type="button" onClick={() => { setFound({ ...found, how: 'farmer' }); setCrop(id); }} className="min-h-[44px] rounded-full border border-border bg-white px-4 text-[14px] font-semibold text-ink hover:border-primary-400">{L(cropById(id)?.name ?? { bn: id, en: id })}</button>)}
            </div>
          )}
          {picking && <div className="mt-1.5 flex flex-wrap gap-2">
            <button type="button" onClick={() => { setAuto(true); setPicking(false); setFound(null); }} aria-pressed={auto} className={`min-h-[44px] rounded-full border px-4 text-[14px] font-semibold ${auto ? 'border-primary-700 bg-primary-700 text-white' : 'border-border bg-white text-ink hover:border-primary-400'}`}>{T('ছবি দেখে চিনুক', 'Read from the photo')}</button>
            {shown.map((c) => (
              <button key={c.id} type="button" onClick={() => chooseCrop(c.id)} aria-pressed={!auto && crop === c.id}
                className={`min-h-[44px] rounded-full border px-4 text-[14px] font-semibold ${!auto && crop === c.id ? 'border-primary-700 bg-primary-700 text-white' : 'border-border bg-white text-ink hover:border-primary-400'}`}>{L(c.name)}</button>
            ))}
            {crops.length > FIRST && <button type="button" onClick={() => setMore(!more)} aria-expanded={more} className="min-h-[44px] px-3 text-[14px] font-semibold text-primary-800 underline">{more ? T('কম দেখান', 'Show fewer') : T(`আরও ${num(crops.length - shown.length, 'bn')}টি ফসল`, `${crops.length - shown.length} more crops`)}</button>}
          </div>}

          <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onFile} />
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onFile} />
          {img ? (
            <div ref={photoRef} className="mt-4 scroll-mt-24">
              <div className="relative overflow-hidden rounded-xl bg-canvas">
                <img src={img} alt={T('আপনার তোলা ফসলের ছবি', 'Your crop photo')} className="mx-auto max-h-[26rem] w-full object-contain" />
                {answer?.running && <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden"><div className="scan-laser-beam" /></div>}
                {answer?.text && <p className={`absolute inset-x-0 bottom-0 px-3 py-2 text-center text-[16px] font-bold leading-6 text-white ${answer.sure ? 'bg-primary-800/95' : 'bg-black/75'}`}>{answer.text}</p>}
              </div>
              {sample && <p className="mt-2 text-[13px] leading-5 text-muted">{T('নমুনা ছবি, আপনার খেতের নয়। উৎসে লেখা: ', 'A sample photo, not your field. Its source says: ')}<b>{L(sample.name)}</b>{sample.place ? ` (${L(sample.place)})` : ''}{T('। Agros AI-কে এটা জানানো হয় না।', '. Agros AI is not told this.')}</p>}
              {!seeking && <PartPicker crop={crop} part={thisPart} onPart={(p) => setPart({ img, part: p })} />}
              <div className="mt-3">{askAgros}</div>
              <Button variant="secondary" className="mt-2 min-h-[48px] w-full" onClick={reset}><X size={16} />{T('অন্য ছবি দিন', 'Use another photo')}</Button>
            </div>
          ) : (
            <>
              <div onDragOver={(e) => { e.preventDefault(); setDragOver(true); }} onDragLeave={() => setDragOver(false)} onDrop={(e) => { e.preventDefault(); setDragOver(false); handleFile(e.dataTransfer.files?.[0]); }}
                className={`mt-4 rounded-xl border-2 border-dashed px-4 py-8 text-center ${dragOver ? 'border-primary-600 bg-primary-50' : 'border-primary-300 bg-primary-50/40'}`}>
                <h3 className="text-[19px] font-bold text-ink">{auto ? T('ফসলের পরিষ্কার একটা ছবি দিন', 'Add a clear photo of your crop') : T(`${bnOf(cropObj.name.bn)} পরিষ্কার একটা ছবি দিন`, `Add a clear photo of the ${cropObj.name.en.toLowerCase()}`)}</h3>
                <p className="mx-auto mt-1 max-w-sm text-[15px] leading-6 text-muted">{T('দিনের আলোয়, কাছ থেকে, দাগ বা পোকা যেন স্পষ্ট দেখা যায়।', 'In daylight, up close, with the spots or insects clearly visible.')}</p>
                <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                  <Button className="min-h-[48px]" onClick={() => camRef.current?.click()}><Camera size={18} />{T('ছবি তুলুন', 'Take a photo')}</Button>
                  <Button variant="secondary" className="min-h-[48px]" onClick={() => fileRef.current?.click()}><ImagePlus size={18} />{T('গ্যালারি থেকে দিন', 'Choose from gallery')}</Button>
                </div>
              </div>
              <div className="mt-3">{askAgros}</div>
            </>
          )}
          {err && <Note tone="warn" className="mt-3">{L(err)}</Note>}
        </section>

        <div data-tour="doc-result" className="grid min-w-0 gap-5 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          {img && asks && seeking ? <CropFinder img={img} online={online} onFound={cropFound} onOther={() => { setPicking(true); setMore(true); }} />
            : img && asks ? <AgrosAnswer found={auto ? found?.how : null} onOther={auto && !found?.moved ? cropMoved : null} key={`${farmCrop}:${img.length}:${img.slice(-48)}`} farmCrop={farmCrop} img={img} sample={sample} online={online} note={noteGuard.flagged ? '' : noteGuard.clean} onAnswer={setSaid} onCrop={(id) => { if (!auto) setSelectedSample(null); setCrop(id === 'rice' ? riceNow : id); }} />
            : (
              <section className={BOX}>
                <h2 className="text-[17px] font-bold text-ink">{T('এখানে উত্তর আসবে', 'The answer comes here')}</h2>
                <ol className="mt-2 grid gap-2 text-[15px] leading-6 text-ink">
                  {[T('কোন ফসল', 'Which crop'), T('কী রোগ বা পোকা, কতটা নিশ্চিত', 'Which disease or pest, and how sure'), T('কেন হয়', 'Why it happens'), T('কী করবেন: ওষুধ ছাড়া, ওষুধ দিয়ে, আর পরের ফসলে', 'What to do: without a medicine, with one, and for the next crop')].map((x, i) => (
                    <li key={x} className="flex gap-3"><span className="w-4 shrink-0 font-bold text-primary-700">{num(i + 1, lang)}</span>{x}</li>))}
                </ol>
                {img && (auto || hasPhoneModel(crop)) && <p className="mt-3 text-[15px] font-semibold text-primary-800">{T('ছবির নিচে Ask Agros AI-তে চাপুন।', 'Tap Ask Agros AI under the photo.')}</p>}
              </section>
            )}
          {img && !seeking && <ColourCheck key={img.length} img={img} crop={crop} answer={answer?.answer ?? null} label={answer?.text ?? ''} running={asks && (!answer || answer.running)} context={context} note={note} />}
        </div>

        <div className="grid min-w-0 gap-5 lg:col-start-1">
          <section className={BOX}>
            <h2 className="text-[17px] font-bold text-ink">{T('নিজের ছবি নেই? আসল মাঠের ছবি দিয়ে দেখুন', 'No photo of your own? Try a real field photo')}</h2>
            <ul className="mt-3 grid grid-cols-3 gap-2.5 sm:grid-cols-5 lg:grid-cols-4 xl:grid-cols-5">
              {CROP_SAMPLES.map((x) => (
                <li key={x.id}>
                  <button type="button" onClick={() => pickSample(x)} aria-pressed={selectedSample === x.id} className={`h-full w-full overflow-hidden rounded-xl border text-left ${selectedSample === x.id ? 'border-primary-700 ring-1 ring-primary-700' : 'border-border hover:border-primary-400'}`}>
                    <img src={`${import.meta.env.BASE_URL || '/'}${x.file}`} alt="" title={x.credit} loading="lazy" decoding="async" className="aspect-square w-full object-cover" />
                    <span className="block px-2 pt-1.5 text-[13px] font-bold leading-5 text-ink">{L(sampleCropName(x))}</span>
                    <span className="block px-2 pb-2 text-[12px] leading-4 text-muted">{L(x.name)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <PestModel crop={crop} img={img} />

          <section className={BOX}>
            <label htmlFor="cd-note" className="text-[15px] font-semibold text-ink">{T('কী দেখছেন, লিখুন', 'Write what you see')} <span className="font-normal text-muted">{T('(না লিখলেও চলে; কর্মকর্তার কাছে ছবির সঙ্গে যায়)', '(optional; goes to the officer with the photo)')}</span></label>
            <Input id="cd-note" value={note} onChange={(e) => setNote(e.target.value)} className="mt-1.5 min-h-[48px]" placeholder={T('যেমন: তিন দিন ধরে নিচের পাতা হলুদ হচ্ছে', 'e.g. lower leaves yellowing for three days')} />
            {noteGuard.flagged && <Note tone="warn" className="mt-2">{T('নিরাপত্তার নিয়মে এই লেখাটি আলাদা রাখা হলো; ছবির সঙ্গে যাবে না।', 'For safety this text is set aside and will not go with the photo.')}</Note>}
            <dl data-tour="doc-context" className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
              {facts.map(([k, v]) => <div key={k}><dt className="text-[13px] leading-5 text-muted">{k}</dt><dd className="text-[16px] font-bold tabular text-ink">{v}</dd></div>)}
            </dl>
            <div className="mt-2"><Tags list={['MODEL', 'SAT']} /></div>
          </section>
        </div>
      </div>

      <div className="mt-5 grid gap-5">
        <LeafRoll preWilt={preWilt} lw={lwMm} ln={lnMm} onLw={setLwMm} onLn={setLnMm} tempC={liveTempC} />
      <section className="rounded-2xl border border-border bg-white p-4 sm:p-5">
        <details>
          <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2">
            <span className="text-[17px] font-bold text-ink">{T('কোন ফসলের ছবি-মডেল মেপে দেখা হয়েছে', 'Which crops have a measured photo model')}</span>
            <Tags list={['MODEL']} />
          </summary>
          <p className="mt-2 text-[13px] leading-5 text-muted">
            {T(
              `${bnDigits(COVERAGE.sets)}টি প্রকাশিত ছবির সেটে (${bnDigits(COVERAGE.photos.toLocaleString('en-US'))}টি ছবি) মডেল মাপা হয়েছে; ${bnDigits(COVERAGE.pass[95])}টি সেটে নিশ্চিত হলে অন্তত ৯৫% ঠিক বলেছে (✓)। ঐ ৭৩টি সেটের শুধু মাপ রাখা আছে (ওজন নয়); তবে আলাদাভাবে অ্যাপে এখন ১৩টি অন-ডিভাইস ONNX মডেল (১১টি ফসল, পোকা ও ফসল-যাচাই গেট) চালু আছে, যেগুলো কেবল স্বাধীন মাঠ-যাচাইয়ে উত্তীর্ণ হলেই নিশ্চিত রোগের নাম বলে।`,
              `Models were measured on ${COVERAGE.sets} published photo sets (${COVERAGE.photos.toLocaleString('en-US')} photos); on ${COVERAGE.pass[95]} sets they were right at least 95% of the time when sure (✓). Those benchmark sets keep scores only (not weights); separately, this app ships 13 on-device ONNX models (11 crops, pest, and crop-check gate), naming a disease on their own only when independent field checks pass.`,
            )}
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {COVERAGE.groups.map((g) => {
              const ok = g.sets.some((x) => x.pass95);
              return (
                <Badge key={g.bn} tone={ok ? 'green' : 'slate'}>
                  {ok && <CheckCircle2 size={12} />}{lang === 'bn' ? g.bn : g.crop}{g.sets.length > 1 ? ` ×${lang === 'bn' ? bnDigits(g.sets.length) : g.sets.length}` : ''}
                </Badge>
              );
            })}
          </div>
        </details>
      </section>
        <AiDisclosure surface="crop_doctor" compact />
      </div>
    </div>
  );
}
