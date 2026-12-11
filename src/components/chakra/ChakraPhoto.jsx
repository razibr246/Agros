// Photo button for the Chakra chat: pick or take a crop photo, see it, agree to send it, and the crop doctor's first
// look (api/doctor.js) comes back as a card in the conversation (useChakra sendPhoto), with the findings as doctorContext.
// Helpers and wording rules: src/engine/chakraPhoto.js. The photo is shrunk and re-encoded in the browser (drops
// EXIF/GPS) and never stored; only the doctor's short findings reach Chakra.
import { useRef, useState } from 'react';
import { ImagePlus, X, Send } from 'lucide-react';
import { useStore } from '../../store';
import { PHOTO_CROPS, defaultPhotoCrop, photoProblem } from '../../engine/chakraPhoto';

const MAX_SIDE = 1568;
async function shrink(dataUrl) {
  const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = dataUrl; });
  const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.86);
}

export default function ChakraPhoto({ c }) {
  const { T, s, plan } = useStore();
  const lang = s?.lang === 'en' ? 'en' : 'bn';
  const fileRef = useRef(null);
  const [img, setImg] = useState(null);
  const [crop, setCrop] = useState(() => defaultPhotoCrop(plan?.crop?.id ?? plan?.crop ?? s?.crop));
  const [err, setErr] = useState(null);

  const pick = (e) => {
    const f = e.target.files?.[0]; e.target.value = '';
    const bad = photoProblem(f);
    if (bad) { setErr(bad); return; }
    setErr(null);
    const r = new FileReader();
    r.onload = async () => { try { setImg(await shrink(r.result)); } catch { setErr({ bn: 'ছবিটি খোলা যাচ্ছে না।', en: 'Could not open that photo.' }); } };
    r.readAsDataURL(f);
  };

  // the chat shows the photo at once and the doctor's card when it answers (useChakra sendPhoto)
  const send = () => { const dataUrl = img; setImg(null); setErr(null); c.sendPhoto({ dataUrl, crop }); };

  return (
    <>
      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={pick} />
      <button type="button" onClick={() => fileRef.current?.click()} className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20" aria-label={T('ফসলের ছবি পাঠান', 'Send a crop photo')} title={T('ফসলের ছবি পাঠান', 'Send a crop photo')}>
        <ImagePlus size={17} />
      </button>
      {(img || err) && (
        <div className="absolute bottom-full left-0 right-0 z-20 mb-2 rounded-2xl bg-primary-950/95 p-3 text-white shadow-xl ring-1 ring-white/15">
          {err && <p className="text-[13px] text-amber-200">{lang === 'en' ? err.en : err.bn}</p>}
          {img && (
            <div className="flex gap-3">
              <img src={img} alt={T('বাছা ছবি', 'Chosen photo')} className="h-20 w-20 shrink-0 rounded-xl object-cover" />
              <div className="min-w-0 flex-1 space-y-2">
                <select value={crop} onChange={(e) => setCrop(e.target.value)} className="w-full rounded-lg bg-white/10 px-2 py-1.5 text-[13px]" aria-label={T('কোন ফসল', 'Which crop')}>
                  {PHOTO_CROPS.map((c) => <option key={c.key} value={c.key} className="text-black">{lang === 'en' ? c.en : c.bn}</option>)}
                </select>
                <p className="text-[11.5px] leading-4 text-white/70">{T('ছবিটি এআই (Gemini) দিয়ে দেখা হবে, রাখা হবে না। এটি প্রথম ধারণা, নিশ্চিত রোগ নির্ণয় নয়।', 'The photo is checked by AI (Gemini) and not kept. It is a first look, not a confirmed diagnosis.')}</p>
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
