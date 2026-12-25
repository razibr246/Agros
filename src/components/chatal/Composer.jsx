// Write to Krishi Chatal: words, a photo (made small on the phone) or a voice note of up to 30 seconds. The post is kept
// on this device; nothing is sent. Rules in engine/chatal.js.
import { useEffect, useRef, useState } from 'react';
import { Camera, Mic, Send, Square, X } from 'lucide-react';
import { useStore } from '../../store';
import { num } from '../../engine/dates';
import { CATS, checkPost } from '../../engine/chatal';
import { shrinkPhoto } from '../photoShrink';
import { Button } from '../ui';
import { TOPICS } from './topics';

const MAX_SEC = 30;
const recordType = () => (typeof MediaRecorder === 'undefined' ? null : ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported?.(t)) ?? '');
const asDataUrl = (blob) => new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => bad(r.error); r.readAsDataURL(blob); });

export default function Composer({ me, avatar, onPost }) {
  const { s, T } = useStore(), lang = s.lang;
  const [open, setOpen] = useState(false);
  const [cat, setCat] = useState('help');
  const [body, setBody] = useState('');
  const [photo, setPhoto] = useState(null);
  const [voice, setVoice] = useState(null);         // { url, sec }
  const [recSec, setRecSec] = useState(null);       // seconds so far, null when not recording
  const [pool, setPool] = useState({ target: 5000, mine: '' });
  const [error, setError] = useState(null);
  const rec = useRef(null), file = useRef(null), box = useRef(null), alive = useRef(true);

  useEffect(() => { alive.current = true; return () => { alive.current = false; rec.current?.stop(); }; }, []);
  useEffect(() => {
    if (recSec == null) return undefined;
    if (recSec >= MAX_SEC) { rec.current?.stop(); return undefined; }
    const t = setTimeout(() => setRecSec((v) => (v == null ? v : v + 1)), 1000);
    return () => clearTimeout(t);
  }, [recSec]);

  const start = (then) => { setOpen(true); setError(null); if (then) then(); else setTimeout(() => box.current?.focus(), 0); };
  const pickPhoto = async (e) => {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    try { setPhoto(await shrinkPhoto(f)); setError(null); } catch { setError(T('ছবিটা খোলা গেল না। অন্য একটা ছবি দিন।', 'That photo could not be opened. Try another one.')); }
  };
  const record = async () => {
    if (rec.current) { rec.current.stop(); return; }
    const type = recordType();
    if (type == null || !navigator.mediaDevices?.getUserMedia) { setError(T('এই ব্রাউজারে রেকর্ড করা যায় না। লিখে দিন।', 'This browser cannot record. Please type instead.')); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const off = () => stream.getTracks().forEach((t) => t.stop());
      if (!alive.current) { off(); return; }
      const r = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 24000 }), parts = [], from = Date.now();
      r.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
      r.onstop = async () => {
        off(); rec.current = null;
        if (!alive.current) return;
        setRecSec(null);
        if (parts.length) setVoice({ url: await asDataUrl(new Blob(parts, { type: (r.mimeType || 'audio/webm').split(';')[0] })), sec: Math.max(1, Math.min(MAX_SEC, Math.round((Date.now() - from) / 1000))) });
      };
      rec.current = r; r.start(); setVoice(null); setRecSec(0); setError(null);
    } catch { setError(T('মাইক্রোফোন চালু করা গেল না। ব্রাউজারে অনুমতি দিন, তারপর আবার চাপুন।', 'The microphone did not start. Allow it in the browser, then tap again.')); }
  };
  const submit = (e) => {
    e.preventDefault();
    const bad = checkPost({ body, photoData: photo, voiceData: voice?.url });
    if (bad) {
      setError(bad === 'phone' ? T('পোস্টে ফোন নম্বর দেবেন না, সবাই দেখতে পায়। নম্বরটা মুছে আবার চাপুন।', 'Leave phone numbers out: everyone can see a post. Remove the number and post again.')
        : T('কিছু লিখুন, বা ছবি কিংবা ভয়েস দিন।', 'Write something, or add a photo or a voice note.'));
      box.current?.focus();
      return;
    }
    const isPool = cat === 'truck-pool', mine = isPool ? Math.min(pool.target, Math.max(0, Math.round(Number(pool.mine) || 0))) : 0, text = body.trim();
    onPost({ category: cat, title: { bn: '', en: '' }, body: { bn: text, en: text }, ...(photo ? { photoData: photo } : {}), ...(voice ? { voiceData: voice.url, voiceDurationSec: voice.sec } : {}),
      ...(isPool ? { poolTargetKg: pool.target, poolCurrentKg: mine, myKg: mine } : {}) });
    setBody(''); setPhoto(null); setVoice(null); setPool({ target: 5000, mine: '' }); setError(null); setOpen(false);
  };
  const recording = recSec != null;
  const tool = 'inline-flex min-h-11 items-center gap-2 rounded-full px-3.5 text-[13.5px] font-semibold cursor-pointer transition-colors';

  return (
    <section className="surface-card rounded-[22px] p-4 sm:p-5" aria-label={T('নতুন পোস্ট', 'New post')}>
      <input ref={file} type="file" accept="image/*" className="hidden" onChange={pickPhoto} aria-label={T('ছবি বাছুন', 'Choose a photo')} />
      {!open ? (
        <div className="flex items-center gap-3">
          {avatar}
          <button type="button" onClick={() => start()} className="min-h-11 min-w-0 flex-1 truncate rounded-full border border-border bg-canvas px-4 text-left text-[14.5px] text-muted hover:border-primary-300 cursor-pointer">
            {T('খেতের খবর, প্রশ্ন বা দরকার লিখুন…', 'Share news, a question or what you need…')}
          </button>
          <button type="button" onClick={() => start(() => file.current?.click())} aria-label={T('ছবি দিয়ে পোস্ট', 'Post a photo')} className="grid size-11 shrink-0 place-items-center rounded-full bg-primary-50 text-primary-800 hover:bg-primary-100 cursor-pointer"><Camera size={19} /></button>
          <button type="button" onClick={() => start(record)} aria-label={T('কথা বলে পোস্ট', 'Post a voice note')} className="hidden size-11 shrink-0 place-items-center rounded-full bg-primary-50 text-primary-800 hover:bg-primary-100 cursor-pointer min-[400px]:grid"><Mic size={19} /></button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-3.5">
          <div className="flex items-center gap-3">
            {avatar}
            <p className="min-w-0 flex-1 truncate text-[15px] font-bold text-ink">{me}</p>
            <button type="button" onClick={() => { rec.current?.stop(); setOpen(false); }} aria-label={T('বন্ধ করুন', 'Close')} className="grid size-11 place-items-center rounded-full text-muted hover:bg-canvas cursor-pointer"><X size={18} /></button>
          </div>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={T('কী নিয়ে পোস্ট', 'What it is about')}>
            {CATS.map((c) => { const { icon: Icon, bn, en } = TOPICS[c]; return (
              <button key={c} type="button" role="radio" aria-checked={cat === c} onClick={() => setCat(c)}
                className={`inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 text-[13.5px] font-semibold cursor-pointer ${cat === c ? 'border-primary-700 bg-primary-700 text-white' : 'border-border bg-white text-ink hover:border-primary-300'}`}>
                <Icon size={15} />{T(bn, en)}
              </button>); })}
          </div>
          <textarea ref={box} value={body} onChange={(e) => { setBody(e.target.value); setError(null); }} rows={4} maxLength={1200} aria-label={T('পোস্টের লেখা', 'Post text')}
            placeholder={T(TOPICS[cat].askBn, TOPICS[cat].askEn)} className="w-full rounded-2xl border border-border bg-white p-3.5 text-[15px] leading-7" />
          {cat === 'truck-pool' && (
            <div className="grid gap-3 rounded-2xl bg-canvas p-3.5 sm:grid-cols-2">
              <label className="text-[13.5px] font-semibold text-ink">{T('ট্রাক কত টনের', 'Truck size')}
                <select value={pool.target} onChange={(e) => setPool({ ...pool, target: Number(e.target.value) })} className="mt-1 h-11 w-full rounded-xl border border-border bg-white px-3 text-[15px]">
                  {[1500, 3000, 5000, 8000, 12000].map((k) => <option key={k} value={k}>{T(`${num(k / 1000, 'bn')} টন`, `${k / 1000} tons`)}</option>)}
                </select>
              </label>
              <label className="text-[13.5px] font-semibold text-ink">{T('আপনার মাল (কেজি)', 'Your load (kg)')}
                <input type="number" inputMode="numeric" min="0" max={pool.target} value={pool.mine} onChange={(e) => setPool({ ...pool, mine: e.target.value })} className="mt-1 h-11 w-full rounded-xl border border-border bg-white px-3 text-[15px]" />
              </label>
            </div>
          )}
          {photo && (
            <div className="relative w-fit">
              <img src={photo} alt={T('আপনার ছবি', 'Your photo')} className="max-h-56 rounded-2xl" />
              <button type="button" onClick={() => setPhoto(null)} aria-label={T('ছবি বাদ দিন', 'Remove the photo')} className="absolute right-2 top-2 grid size-9 place-items-center rounded-full bg-black/65 text-white cursor-pointer"><X size={16} /></button>
            </div>
          )}
          {voice && (
            <div className="flex items-center gap-2">
              <audio controls src={voice.url} className="h-11 min-w-0 flex-1" />
              <button type="button" onClick={() => setVoice(null)} aria-label={T('ভয়েস বাদ দিন', 'Remove the voice note')} className="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-canvas cursor-pointer"><X size={17} /></button>
            </div>
          )}
          {error && <p role="alert" className="text-[14px] font-semibold text-red-700">{error}</p>}
          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={() => file.current?.click()} className={`${tool} text-primary-800 hover:bg-primary-50`}><Camera size={18} />{T('ছবি', 'Photo')}</button>
            <button type="button" onClick={record} className={`${tool} ${recording ? 'bg-red-600 text-white' : 'text-primary-800 hover:bg-primary-50'}`}>
              {recording ? <><Square size={15} />{T(`থামান · ${num(recSec, 'bn')} সেকেন্ড`, `Stop · ${recSec}s`)}</> : <><Mic size={18} />{T('ভয়েস', 'Voice')}</>}
            </button>
            <Button type="submit" className="ml-auto" disabled={recording}><Send size={16} />{T('পোস্ট করুন', 'Post')}</Button>
          </div>
        </form>
      )}
    </section>
  );
}
