// Photo button for the Chakra chat: pick or take a crop photo, see it, agree to send it, and the crop doctor's first
// answer (ai/askDoctor.js) comes back as a card in the conversation (useChakra sendPhoto), with the findings as doctorContext.
// Helpers and wording rules: src/engine/chakraPhoto.js. The photo is shrunk and re-encoded in the browser (drops
// EXIF/GPS) and never stored; only the doctor's short findings reach Chakra. A photo can also be pasted or dropped
// into the chat box (ChakraAgent calls api.take); what the person typed goes with it as their question.
import { useEffect, useRef, useState } from 'react';
import { ImagePlus, X, Send } from 'lucide-react';
import { useStore } from '../../store';
import { photoProblem } from '../../engine/chakraPhoto';
import { PHOTO_MODEL_CROPS } from '../../engine/cropModels';
import { RABI_CROPS } from '../../engine/crops';

const CROPS = [{ id: 'aman', name: { bn: 'আমন ধান', en: 'Aman rice' } }, ...Object.values(RABI_CROPS), ...PHOTO_MODEL_CROPS]; // the Crop Doctor's own list

const MAX_SIDE = 1568;
async function shrink(dataUrl) {
  const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = dataUrl; });
  const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.86);
}

export default function ChakraPhoto({ c, api, note = '', onSent }) {
  const { T, s } = useStore();
  const lang = s?.lang === 'en' ? 'en' : 'bn';
  const fileRef = useRef(null);
  const [img, setImg] = useState(null);
  const [crop, setCrop] = useState('');
  const [err, setErr] = useState(null);

  const take = (f) => {
    const bad = photoProblem(f);
    if (bad) { setErr(bad); return; }
    setErr(null);
    const r = new FileReader();
    r.onload = async () => { try { setImg(await shrink(r.result)); } catch { setErr({ bn: 'ছবিটি খোলা যাচ্ছে না।', en: 'Could not open that photo.' }); } };
    r.readAsDataURL(f);
  };
  // the phone's models start to download while the person looks at the photo, not after they press send
  useEffect(() => { if (img) import('../../ai/askDoctor').then((m) => m.warmDoctor(crop || null)).catch(() => {}); }, [img, crop]);
  const pick = (e) => { const f = e.target.files?.[0]; e.target.value = ''; take(f); };

  // the chat shows the photo at once and the doctor's card when it answers (useChakra sendPhoto); the typed text, if
  // any, is the person's own question about it
  const send = () => { if (!img || c.phase === 'thinking') return; const dataUrl = img; setImg(null); setErr(null); c.sendPhoto({ dataUrl, crop: crop || null, note: note.trim() }); onSent?.(); };
  useEffect(() => { if (api) api.current = { take, staged: !!img, send }; });

  return (
    <>
      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={pick} />
      <button type="button" onClick={() => fileRef.current?.click()} className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20" aria-label={T('ফসলের ছবি পাঠান', 'Send a crop photo')} title={T('ফসলের ছবি পাঠান', 'Send a crop photo')}>
        <ImagePlus size={17} />
      </button>
      {(img || err) && (
        <div className="absolute bottom-full left-0 right-0 z-30 mb-2 rounded-2xl bg-[#13261b] p-3 text-white shadow-xl ring-1 ring-white/15">
          {err && <p className="text-[13px] text-amber-200">{lang === 'en' ? err.en : err.bn}</p>}
          {img && (
            <div className="flex gap-3">
              <img src={img} alt={T('বাছা ছবি', 'Chosen photo')} className="h-20 w-20 shrink-0 rounded-xl object-cover" />
              <div className="min-w-0 flex-1 space-y-2">
                <select value={crop} onChange={(e) => setCrop(e.target.value)} className="w-full rounded-lg bg-white/10 px-2 py-1.5 text-[13px]" aria-label={T('কোন ফসল', 'Which crop')}>
                  <option value="" className="text-black">{T('কোন ফসল, নিজে চিনে নিন', 'See for yourself which crop')}</option>
                  {CROPS.map((x) => <option key={x.id} value={x.id} className="text-black">{lang === 'en' ? x.name.en : x.name.bn}</option>)}
                </select>
                <p className="text-[11.5px] leading-4 text-white/70">{s?.doctorPhoneOnly ? T('Agros-এর নিজের মডেল এই ফোনেই ছবিটি দেখবে।', 'Agros’s own model reads the photo on this phone.') : T('Agros-এর নিজের মডেল ছবিটি দেখবে, আর মিলিয়ে নিতে ছবিটি Google-এর এআই-তেও যাবে। নিশ্চিত রোগ নির্ণয় নয়।', 'Agros’s own model reads the photo, and it also goes to Google’s AI for a second look. It is not a confirmed diagnosis.')}{note.trim() ? T(' নিচে লেখা প্রশ্নটিও সঙ্গে যাবে।', ' Your typed question goes with it.') : T(' চাইলে নিচে প্রশ্নও লিখুন।', ' You can type a question below too.')}</p>
                <div className="flex gap-2">
                  <button type="button" disabled={c.phase === 'thinking'} onClick={send} className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[13px] font-semibold text-primary-950 disabled:opacity-60">
                    <Send size={14} />{T('পাঠান', 'Send')}
                  </button>
                  <button type="button" onClick={() => { setImg(null); setErr(null); }} className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1.5 text-[13px]"><X size={14} />{T('বাতিল', 'Cancel')}</button>
                </div>
              </div>
            </div>
          )}
          {!img && err && <button type="button" onClick={() => setErr(null)} className="mt-2 text-[12px] underline">{T('ঠিক আছে', 'OK')}</button>}
        </div>
      )}
    </>
  );
}
