// Safe-harvest passport: the farmer writes each spray and the waiting period (PHI) printed on its label; the app gives
// the first safe day to pick and a sealed record with a QR a buyer can read. Idea from AgriPulse AI's AgroTrace Safe,
// rebuilt (engine/safeHarvest.js). Farmer-reported (OWN): it is not a residue test, and the app never supplies a PHI.
import { useEffect, useMemo, useState } from 'react';
import { ShieldCheck, Plus, Trash2 } from 'lucide-react';
import QRCode from 'qrcode';
import { useStore } from '../../store';
import { Tags, Note, Button } from '../ui';
import { safeHarvestDay, harvestStatus, sealPassport } from '../../engine/safeHarvest';
import { num, fmtDate, parseISO } from '../../engine/dates';
import { STORAGE_PREFIX } from '../../config/brand';

const KEY = `${STORAGE_PREFIX}:sprays`;
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };

export default function SafeHarvestPassport({ fieldId, fieldName, cropName, today }) {
  const { s, T } = useStore();
  const lang = s.lang;
  const [rows, setRows] = useState(() => read()[fieldId] || []);
  const [draft, setDraft] = useState({ product: '', date: today, phi: '' });
  const [sealed, setSealed] = useState(null);
  const [qr, setQr] = useState('');
  useEffect(() => { const all = read(); all[fieldId] = rows; localStorage.setItem(KEY, JSON.stringify(all)); }, [rows, fieldId]);
  const res = useMemo(() => (rows.length ? safeHarvestDay(rows) : null), [rows]);
  const st = res?.safeFrom ? harvestStatus(res.safeFrom, today) : null;
  const check = safeHarvestDay([{ ...draft, phi: draft.phi === '' ? NaN : Number(draft.phi) }]);
  const bad = new Set(check.errors.map((e) => e.k));

  useEffect(() => {
    let live = true;
    if (!res?.ok) { setSealed(null); setQr(''); return; }
    sealPassport({ crop: cropName, field: fieldName, sprays: res.sprays, safeFrom: res.safeFrom }).then((p) => {
      if (!live) return;
      setSealed(p);
      QRCode.toDataURL(`${p.text}\nSHA-256:${p.seal}`, { margin: 1, width: 220, errorCorrectionLevel: 'L' }).then((u) => live && setQr(u), () => {});
    });
    return () => { live = false; };
  }, [res, cropName, fieldName]);

  const add = (e) => {
    e.preventDefault();
    if (!check.ok) return;
    setRows((r) => [...r, { product: draft.product.trim(), date: draft.date, phi: Number(draft.phi) }]);
    setDraft({ product: '', date: today, phi: '' });
  };
  const d = (x) => fmtDate(parseISO(x), lang);
  const field = 'h-11 w-full rounded-xl border border-border bg-white px-3 text-[15px]';

  return (
    <section aria-labelledby="pass-h" className="rounded-[20px] bg-white/85 p-4 ring-1 ring-border sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="pass-h" className="flex items-center gap-2 text-[16.5px] font-bold"><ShieldCheck size={18} className="text-primary-700" aria-hidden="true" />{T('নিরাপদ ফসল তোলার পাসপোর্ট', 'Safe-harvest passport')}</h3>
        <Tags list={['OWN', 'RULE']} />
      </div>
      <p className="mt-1 text-[13.5px] leading-6 text-ink/80">{T('প্রতিবার কীটনাশক দিলে লিখুন: ওষুধের নাম, তারিখ, আর বোতলের লেবেলে লেখা "ফসল তোলার আগে অপেক্ষার দিন" (PHI)। অ্যাপ নিজে কোনো PHI বসায় না।', 'Write every pesticide spray: product, date, and the pre-harvest interval (PHI) printed on its label. The app never fills in a PHI itself.')}</p>

      <form onSubmit={add} className="mt-3 grid gap-2 sm:grid-cols-[1.4fr_1fr_.8fr_auto] sm:items-end">
        <label className="text-[13px] font-semibold">{T('ওষুধের নাম', 'Product')}<input className={field} value={draft.product} onChange={(e) => setDraft({ ...draft, product: e.target.value })} maxLength={80} /></label>
        <label className="text-[13px] font-semibold">{T('স্প্রের তারিখ', 'Spray date')}<input type="date" className={field} value={draft.date} max={today} onChange={(e) => setDraft({ ...draft, date: e.target.value })} /></label>
        <label className="text-[13px] font-semibold">{T('PHI (দিন, লেবেল থেকে)', 'PHI (days, from label)')}<input inputMode="numeric" className={field} value={draft.phi} onChange={(e) => setDraft({ ...draft, phi: e.target.value.replace(/[^0-9]/g, '') })} /></label>
        <Button type="submit" disabled={!check.ok} className="h-11"><Plus size={16} aria-hidden="true" />{T('যোগ করুন', 'Add')}</Button>
      </form>
      {draft.phi !== '' && bad.has('phi') && <p className="mt-1 text-[13px] text-red-700">{T('PHI ০ থেকে ১২০ দিনের মধ্যে হবে; লেবেল আবার দেখুন।', 'PHI must be 0 to 120 days; check the label again.')}</p>}

      {res?.sprays.length > 0 && (
        <>
          <ul className="mt-3 divide-y divide-border rounded-xl bg-canvas">
            {res.sprays.map((x, i) => (
              <li key={`${x.product}-${x.date}-${i}`} className="flex items-center justify-between gap-2 px-3 py-2 text-[14px]">
                <span><b>{x.product}</b> · {d(x.date)} · PHI {num(x.phi, lang)} {T('দিন', 'days')} → {T('নিরাপদ', 'safe')} {d(x.safeFrom)}</span>
                <button type="button" aria-label={T('মুছুন', 'Remove')} onClick={() => setRows((r) => r.filter((_, j) => j !== i))} className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-white"><Trash2 size={16} aria-hidden="true" /></button>
              </li>
            ))}
          </ul>
          {st && (st.status === 'safe'
            ? <Note tone="ok" className="mt-3">{T(`লেবেলের হিসাবে ${d(res.safeFrom)} থেকে তোলা যায়; আজ তোলা যাবে।`, `By the labels, picking is fine from ${d(res.safeFrom)}; today is fine.`)}</Note>
            : <Note tone="warn" className="mt-3">{T(`আরও ${num(st.daysLeft, 'bn')} দিন অপেক্ষা করুন: ${d(res.safeFrom)} থেকে তোলা যাবে।`, `Wait ${st.daysLeft} more days: picking is fine from ${d(res.safeFrom)}.`)}</Note>)}
          {sealed && (
            <div className="mt-3 flex flex-wrap items-center gap-4 rounded-xl bg-canvas p-3">
              {qr && <img src={qr} alt={T('পাসপোর্টের QR কোড', 'Passport QR code')} width={120} height={120} className="rounded-lg bg-white" />}
              <div className="text-[13px] leading-6">
                <p>{T('সিল (SHA-256)', 'Seal (SHA-256)')}: <code className="font-semibold">{sealed.short}</code></p>
                <p className="text-muted">{T('ক্রেতা QR পড়ে স্প্রের তালিকা দেখবেন। এটা কৃষকের নিজের লেখা, ল্যাবের অবশিষ্টাংশ পরীক্ষা নয়; পরে কিছু বদলালে সিলও বদলে যায়।', 'A buyer reads the spray list from the QR. It is the farmer’s own record, not a lab residue test; any later change gives a different seal.')}</p>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
