// The photo's colours (engine/offlineVision.js), read on this device: how much of it is green, yellow, brown. A cue, never a
// diagnosis; the crop and problem lines are Agros AI's own answer. The colour map paints the same classes over the photo.
// The office tools (the cropped spot for the SAAO, Zapier, n8n) are folded at the end and act only on a person's tap.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { useStore } from '../../store';
import { Button, Tags } from '../ui';
import { num } from '../../engine/dates';
import { enforceDoctorSafety } from '../../engine/cropDoctor';
import { extractLeafMetrics, classifyLeafPixels, generateFalseColorSpectralMap } from '../../engine/offlineVision';
import { dispatchZapierEvent } from '../../engine/zapierBridge';
import { dispatchN8nEvent } from '../../engine/n8nBridge';

const load = (src) => new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = src; });
const draw = (im, w, h, from = null) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); if (from) x.drawImage(im, ...from, 0, 0, w, h); else x.drawImage(im, 0, 0, w, h); return { c, x }; };

// the middle of the photo, at most 384 px: small enough to send to the union's SAAO
async function croppedSpot(src) {
  const im = await load(src), W = im.naturalWidth, H = im.naturalHeight, w = Math.max(16, Math.round(W * 0.7)), h = Math.max(16, Math.round(H * 0.7)), k = Math.min(1, 384 / Math.max(w, h));
  return draw(im, Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)), [Math.round(W * 0.15), Math.round(H * 0.15), w, h]).c.toDataURL('image/jpeg', 0.72);
}

export default function ColourCheck({ img, crop, answer, label, running = false, context, note }) {
  const { s, T, dispatch, farmer, today, toast, upazila, union } = useStore(), lang = s.lang;
  const [rep, setRep] = useState(null), [spot, setSpot] = useState(null), [map, setMap] = useState(false), [sent, setSent] = useState({});
  const canvas = useRef(null);
  useEffect(() => {
    let on = true;
    load(img).then((im) => {
      if (!on) return;
      const px = { data: draw(im, 128, 128).x.getImageData(0, 0, 128, 128).data, width: 128, height: 128 }, metrics = extractLeafMetrics(px);
      setRep({ ...classifyLeafPixels({ metrics, crop, lang }), shares: generateFalseColorSpectralMap(px).stats });
    }).catch(() => { if (on) setRep(null); });
    croppedSpot(img).then((u) => { if (on) setSpot(u); }).catch(() => {});
    return () => { on = false; };
  }, [img, crop, lang]);
  useEffect(() => {
    if (!map || !canvas.current) return;
    load(img).then((im) => {
      const k = Math.min(1, 560 / im.naturalWidth), w = Math.round(im.naturalWidth * k), h = Math.round(im.naturalHeight * k), px = draw(im, w, h).x.getImageData(0, 0, w, h);
      const { falseColorData } = generateFalseColorSpectralMap({ data: px.data, width: w, height: h });
      if (!falseColorData || !canvas.current) return;
      canvas.current.width = w; canvas.current.height = h; canvas.current.getContext('2d').putImageData(new ImageData(falseColorData, w, h), 0, 0);
    }).catch(() => {});
  }, [map, img]);
  const safe = useMemo(() => rep && enforceDoctorSafety({ report: { ...rep, is_crop_photo: rep.is_crop_photo ?? null, image_quality: rep.image_quality ?? 'fair' }, crop, context: { ...context, note }, lang, croppedImageB64: spot?.split(',')[1] ?? null, metrics: rep.vision_metrics ?? null }), [rep, crop, lang, note, spot]);
  if (!rep) return null;

  const c = answer?.crop, right = c?.how === 'seen';
  const bars = [[T('সবুজ', 'Green'), rep.shares?.greenPct, 'bg-emerald-600'], [T('হলুদ', 'Yellow'), rep.shares?.chlorosisPct, 'bg-amber-500'], [T('বাদামি বা কালচে', 'Brown or dark'), rep.shares?.necroticPct, 'bg-red-700'], [T('অন্য রং', 'Other'), rep.shares?.otherPct, 'bg-slate-400']];
  const payload = { crop, topFinding: answer?.problem ? { key: answer.problem.id, bn: answer.problem.bn, en: answer.problem.en } : null, urgency: rep.urgency ?? 'low', abstained: true, summary: rep.summary };
  const mark = (k, v) => setSent((x) => ({ ...x, [k]: v }));
  const toSaao = () => {
    dispatch({ type: 'addRequest', req: { id: `CD-${farmer.id}-${Date.now().toString(36)}`, farmerId: farmer.id, union: farmer.union, village: farmer.village, villageBn: farmer.villageBn, lat: farmer.lat, lon: farmer.lon, crop, symptom: answer?.problem?.id ?? 'question', type: 'crop_doctor',
      text: { bn: `দাগের কাটা ছবি পাঠানো হয়েছে। ${lang === 'bn' ? rep.summary : ''}`.trim(), en: `Cropped spot sent. ${lang === 'en' ? rep.summary : ''}`.trim() }, saaoEscalation: safe?.saao_escalation ?? null, image: spot ?? img, created: today, status: 'open', priority: 'Medium', mine: true } });
    mark('saao', 'sent'); toast('কাটা ছবিটি এই ব্রাউজারের ডেমোতে রাখা হয়েছে', 'The cropped photo is saved in this browser demo');
  };
  const relay = (key, go, extra) => async () => {
    mark(key, 'sending');
    const r = await go({ event: 'crop_doctor_escalation', approvedByHuman: true, lang, baseUrl: import.meta.env.BASE_URL || './', ...extra });
    mark(key, r.ok ? 'sent' : r.mode === 'queued-offline' ? 'queued' : 'error');
  };
  const state = (k, name) => ({ sent: T(`${name}: গেছে ✓`, `${name}: sent ✓`), queued: T(`${name}: এই ফোনের তালিকায় রাখা`, `${name}: kept in this device’s queue`), error: T(`${name}: যায়নি, আবার চাপুন`, `${name}: failed, tap again`) }[sent[k]] ?? T(`${name}-এ পাঠান`, `Send to ${name}`));
  const box = (ok) => `rounded-xl border p-3 text-[14px] leading-5 ${ok ? 'border-primary-200 bg-primary-50/60' : 'border-amber-200 bg-amber-50/60'}`;
  return (
    <section className="rounded-2xl border border-border bg-white p-4 text-ink sm:p-5" aria-labelledby="col-title">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 id="col-title" className="text-[17px] font-bold">{T('ছবির রঙের ইঙ্গিত, রোগ নির্ণয় নয়', 'Photo colour cues, not a diagnosis')}</h2>
        <Tags list={['RULE']} />
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <div className={box(right)}><b>{T('ধাপ ১: কোন ফসল', 'Step 1: Which crop')}</b>
          <p className="mt-1">{running ? T('Agros AI দেখছে…', 'Agros AI is looking…') : !answer ? T('ওপরের Ask Agros AI-তে টিক দিন, সে ছবি দেখে ফসল মিলিয়ে দেবে।', 'Tick Ask Agros AI and it will check the crop from the photo.') : answer.state === 'retake' ? T('ছবিটি পরিষ্কার নয়।', 'The photo is not clear.')
            : <><b className="block text-[15px]">{T(c.name.bn, c.name.en)}{right ? ' ✓' : ''}</b>{right ? T('Agros AI ছবি দেখে চিনেছে।', 'Agros AI recognised it from the photo.') : c.how === 'other' ? T('আপনার বাছাইয়ের সঙ্গে মেলেনি।', 'It does not match your choice.') : T('আপনার বাছাই।', 'Your choice.')}</>}</p></div>
        <div className={box(answer?.state === 'healthy')}><b>{T('ধাপ ২: রোগ ও স্প্রে', 'Step 2: Problem and spray')}</b>
          <p className="mt-1">{label && <b className="block text-[15px]">{label}</b>}{T('কর্মকর্তা নিশ্চিত না করা পর্যন্ত স্প্রের পরামর্শ দেখানো হয় না।', 'No spray advice until an officer confirms it.')}</p></div>
      </div>
      {rep.shares && (
        <dl className="mt-4 grid gap-2">
          {bars.map(([name, v, bar]) => (
            <div key={name} className="grid grid-cols-[7.5rem_1fr_3rem] items-center gap-2 text-[14px]">
              <dt>{name}</dt><dd aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-black/[.07]"><span className={`block h-full rounded-full ${bar}`} style={{ width: `${v}%` }} /></dd>
              <dd className="text-right font-bold tabular">{num(Math.round(v), lang)}%</dd>
            </div>
          ))}
        </dl>
      )}
      <p className="mt-3 text-[15px] leading-6">{rep.summary}</p>
      <p className="mt-1 text-[13px] leading-5 text-muted">{T('ছবির কতটা জুড়ে কোন রং, তা এই ফোনেই মাপা। আলো, মাটি ও পেছনের জিনিসের রংও এতে ধরা পড়ে।', 'How much of the photo each colour covers, measured on this phone. Light, soil and the background count too.')}</p>
      <details className="mt-1 text-[14px]" onToggle={(e) => setMap(e.currentTarget.open)}>
        <summary className="flex min-h-[44px] cursor-pointer items-center font-semibold text-primary-800 underline">{T('রঙের মানচিত্র দেখুন', 'See the colour map')}</summary>
        <canvas ref={canvas} className="w-full rounded-xl" aria-label={T('ছবির ওপর রঙের মানচিত্র', 'Colour map over the photo')} />
        <p className="mt-1 text-[13px] leading-5 text-muted">{T('সাধারণ ক্যামেরার রং থেকে আঁকা; উপগ্রহের ছবি বা NDVI নয়।', 'Drawn from ordinary camera colours; not a satellite image or NDVI.')}</p>
      </details>
      <details className="text-[14px]">
        <summary className="flex min-h-[44px] cursor-pointer items-center font-semibold text-primary-800 underline">{T('অফিসের জন্য (SAAO, Zapier, n8n)', 'For the office (SAAO, Zapier, n8n)')}</summary>
        <p className="flex gap-2 leading-6"><ShieldAlert size={17} className="mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />{safe?.saao_escalation?.escalationSummary ?? T('রঙ দেখে রোগ বলা যায় না, তাই কর্মকর্তাকে দেখান।', 'Colours cannot name a disease, so show your officer.')}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2 pb-1">
          {spot && <img src={spot} alt={T('পাঠানোর জন্য কাটা ছবি', 'Cropped photo to send')} className="size-12 rounded-lg object-cover" />}
          <Button variant="secondary" className="min-h-[44px]" disabled={sent.saao === 'sent'} onClick={toSaao}>{state('saao', 'SAAO')}</Button>
          <Button variant="secondary" className="min-h-[44px]" disabled={['sending', 'sent'].includes(sent.zapier)} onClick={relay('zapier', dispatchZapierEvent, { payload: { ...payload, upazila: upazila?.name?.en, union: union?.meta?.en } })}>{state('zapier', 'Zapier')}</Button>
          <Button variant="secondary" className="min-h-[44px]" disabled={['sending', 'sent'].includes(sent.n8n)} onClick={relay('n8n', dispatchN8nEvent, { upazila: upazila?.id, payload })}>{state('n8n', 'n8n')}</Button>
        </div>
        <p className="text-[13px] text-muted">{T('SAAO-র অনুরোধ ডেমো: এই ব্রাউজারেই থাকে।', 'The SAAO request is a demo: it stays in this browser.')}</p>
      </details>
    </section>
  );
}
