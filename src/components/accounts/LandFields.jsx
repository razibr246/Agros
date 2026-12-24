// A farmer's land, asked in the words on the paper (khatian, dag, mouza). Used at sign-up and on /me. What is typed is
// the farmer's claim: the agent checks its form, the office compares it with the paper, and nothing here says who owns it.
import { useState } from 'react';
import { Camera, X } from 'lucide-react';
import { Input, Select } from '../ui';
import { FieldErr } from './roleUi';
import { useStore } from '../../store';
import { HOLDINGS, LAND_UNITS, LAND_FIELDS } from '../../engine/accounts';
import { SURVEY_TYPES } from '../../engine/landIds';
import { num } from '../../engine/dates';

export const EMPTY_LAND = { holding: '', area: '', unit: 'decimal', mouza: '', jl: '', khatian: '', dag: '', survey: '', deedNo: '', owner: '', photos: [] };
const ERR = {
  holding: { bn: 'একটি বেছে নিন', en: 'Choose one' }, area: { bn: 'জমির পরিমাণ সংখ্যায় লিখুন', en: 'Give the area as a number' },
  mouza: { bn: 'মৌজার নাম লিখুন', en: 'Give the mouza name' }, jl: { bn: 'জে.এল. নম্বর ১ থেকে ৪ অঙ্কের', en: 'A JL number has 1 to 4 digits' },
  khatian: { bn: 'খতিয়ান নম্বর শুধু সংখ্যা, ৬ অঙ্ক পর্যন্ত', en: 'A khatian number is digits only, up to 6' }, dag: { bn: 'দাগ নম্বর সংখ্যায়, যেমন ৪৫২ বা ৪৫২/১', en: 'A dag number is digits, such as 452 or 452/1' },
  deedNo: { bn: 'দলিল নম্বর ঠিক নেই', en: 'Check the deed number' },
};
async function fingerprint(file) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()));
  return Array.from(h, (x) => x.toString(16).padStart(2, '0')).join('');
}

export default function LandFields({ value, onChange, errors = {}, show = false }) {
  const { T, L, s } = useStore();
  const [names, setNames] = useState({});
  const [more, setMore] = useState(false);
  const set = (k) => (e) => onChange({ ...value, [k]: e.target.value });
  const plot = HOLDINGS[value.holding]?.needsPlot;
  const err = (k) => (show && errors[k] ? L(ERR[k] ?? { bn: 'ঠিক নেই', en: 'Not right' }) : null);
  const one = (k, props = {}, optional = false) => (
    <label className="block" data-err={err(k) ? '1' : undefined}>
      <span className="mb-1 block text-[14.5px] font-semibold">{L(LAND_FIELDS[k])}{optional && <span className="font-normal text-muted"> {T('(না জানলে খালি রাখুন)', '(leave empty if unsure)')}</span>}</span>
      <Input value={value[k]} onChange={set(k)} className="!h-12" {...props} />
      <FieldErr>{err(k)}</FieldErr>
    </label>
  );
  const add = async (e) => {
    const files = [...(e.target.files ?? [])].slice(0, 5 - value.photos.length);
    e.target.value = '';
    const hs = await Promise.all(files.map(fingerprint));
    setNames((n) => ({ ...n, ...Object.fromEntries(hs.map((h, i) => [h, files[i].name])) }));
    onChange({ ...value, photos: [...new Set([...value.photos, ...hs])] });
  };
  return (
    <div className="space-y-4">
      <fieldset data-err={err('holding') ? '1' : undefined}>
        <legend className="mb-1.5 text-[14.5px] font-semibold">{T('জমিটি কার?', 'Whose land is it?')}</legend>
        <div className="grid grid-cols-2 gap-2">
          {Object.entries(HOLDINGS).map(([k, h]) => (
            <label key={k} className={`flex min-h-12 cursor-pointer items-center gap-2.5 rounded-xl border-2 px-3 text-[15px] font-semibold has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-primary-500/25 ${value.holding === k ? 'border-primary-700 bg-primary-50 text-primary-950' : 'border-border bg-white'}`}>
              <input type="radio" name="holding" checked={value.holding === k} onChange={() => onChange({ ...value, holding: k })} className="h-4 w-4 accent-primary-700" />{L(h)}
            </label>
          ))}
        </div>
        <FieldErr>{err('holding')}</FieldErr>
      </fieldset>
      <div data-err={err('area') ? '1' : undefined}>
        <span className="mb-1 block text-[14.5px] font-semibold">{T('কতটুকু জমি?', 'How much land?')}</span>
        <div className="grid grid-cols-[1fr_1.3fr] gap-2">
          <Input value={value.area} onChange={set('area')} inputMode="decimal" className="!h-12 text-[17px]" aria-label={L(LAND_FIELDS.area)} />
          <Select value={value.unit} onChange={set('unit')} className="!h-12" aria-label={T('একক', 'Unit')}>{Object.entries(LAND_UNITS).map(([k, u]) => <option key={k} value={k}>{L(u)}</option>)}</Select>
        </div>
        <FieldErr>{err('area')}</FieldErr>
      </div>
      {one('mouza')}
      {value.holding && !plot && one('owner', {}, true)}
      {plot && (
        <>
          <p className="text-[14px] leading-6 text-muted">{T('খতিয়ান (পর্চা) হাতে নিয়ে এই নম্বর দুটি দেখে লিখুন।', 'Take the khatian (porcha) in hand and copy these two numbers from it.')}</p>
          <div className="grid gap-3 sm:grid-cols-2">{one('khatian', { inputMode: 'numeric' })}{one('dag')}</div>
        </>
      )}
      {value.holding && (more ? (
        <div className="space-y-4 border-l-4 border-primary-200 pl-4">
          <div className="grid gap-3 sm:grid-cols-2">
            {one('jl', { inputMode: 'numeric' }, true)}
            <label className="block"><span className="mb-1 block text-[14.5px] font-semibold">{L(LAND_FIELDS.survey)}</span><Select value={value.survey} onChange={set('survey')} className="!h-12"><option value="">{T('জানি না', 'Not sure')}</option>{Object.entries(SURVEY_TYPES).map(([k, x]) => <option key={k} value={k}>{L(x)}</option>)}</Select></label>
          </div>
          {plot && one('deedNo', {}, true)}
          <div>
            <span className="mb-1 block text-[14.5px] font-semibold">{T('কাগজের ছবি', 'Photo of the paper')}</span>
            <label className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border-2 border-primary-300 bg-white px-4 text-[14.5px] font-bold text-primary-800 hover:bg-primary-50 has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-primary-500/25"><Camera size={18} />{T('ছবি বেছে নিন', 'Choose a photo')}<input type="file" accept="image/*,application/pdf" multiple onChange={add} className="sr-only" /></label>
            {value.photos.map((h) => <span key={h} className="mt-2 flex items-center gap-2 text-[13px]"><span className="min-w-0 truncate">{names[h] ?? T('আগে বাছা ছবি', 'Photo chosen earlier')} <span className="font-mono text-muted">{h.slice(0, 10)}</span></span><button type="button" onClick={() => onChange({ ...value, photos: value.photos.filter((x) => x !== h) })} aria-label={T('ছবি বাদ দিন', 'Remove photo')} className="grid h-8 w-8 place-items-center rounded-lg text-red-700 hover:bg-red-50"><X size={16} /></button></span>)}
            <p className="mt-1.5 text-[13px] leading-5 text-muted">{T('ছবিটি আপনার ফোনেই থাকে। শুধু তার আঙুলের ছাপ (SHA-256) যায়, যাতে অফিস বোঝে আপনি এই কাগজটিই দেখাচ্ছেন। ছবিটি রেখে দিন।', 'The photo stays on your phone. Only its fingerprint (SHA-256) is sent, so the office can tell that the paper you show is this one. Keep the photo.')}</p>
          </div>
        </div>
      ) : <button type="button" onClick={() => setMore(true)} className="min-h-10 text-[14.5px] font-bold text-primary-800 underline">{T(`আরও লিখতে চাই (${plot ? 'জে.এল., জরিপ, দলিল, ছবি' : 'জে.এল., জরিপ, ছবি'})`, `Add more (${plot ? 'JL, survey, deed, photo' : 'JL, survey, photo'})`)}</button>)}
      {value.unit === 'bigha' && Number(value.area) > 0 && <p className="text-[13px] text-muted">{T(`= ${num(Number(value.area) * 33, s.lang)} শতক`, `= ${num(Number(value.area) * 33, s.lang)} decimals`)}</p>}
    </div>
  );
}
