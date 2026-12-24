// The story of one field, first thing on its satellite card: what really stands on it now and how much (engine/fieldStory.js),
// then its age, look, last winter, surroundings, disease and what to watch. The matcher's percentages come last, folded away.
import { useMemo } from 'react';
import { Sprout, CalendarDays, Leaf, ScanEye, History, Trees, Users, Bug, TriangleAlert, ScanLine, RefreshCw, Satellite, WifiOff } from 'lucide-react';
import { useStore } from '../../store';
import { Button, Tags } from '../ui';
import CropPicture from '../CropPicture';
import { fieldStory } from '../../engine/fieldStory';
import { savedAround } from '../../data/fieldWatch';
import { LEVEL_LOOK } from './FieldsMap';
import { boundaryOf, measure } from '../../engine/landgeom';
import { num, fmtDate, parseISO } from '../../engine/dates';

const ICON = { crop: Sprout, age: CalendarDays, stage: Leaf, condition: ScanEye, even: ScanEye, before: History, around: Trees, neighbours: Users, disease: Bug };
const LABEL = {
  crop: ['এখন জমিতে', 'On the field now'], age: ['ফসলের বয়স', 'Age of the crop'], stage: ['কোন পর্যায়ে', 'Stage'], condition: ['ফসলের অবস্থা', 'How it looks'], even: ['জমির ভেতরে', 'Inside the field'],
  before: ['গত শীতে', 'Last winter'], around: ['চারপাশে', 'Around it'], neighbours: ['পাশের জমি', 'Neighbouring land'], disease: ['রোগ', 'Disease'],
};
const TONE = { ok: 'text-primary-800', watch: 'text-amber-900', warn: 'text-red-800' };

// What the farmer's last leaf photo came to (engine/doctorRouting.js officerRequest), or null. Its closest guess stays a guess.
export function lastLeafAnswer(requests, farmerId) {
  const q = (requests ?? []).filter((r) => r.mine && r.farmerId === farmerId && r.type === 'crop_doctor' && r.visual?.candidates?.[0]).sort((a, b) => b.created - a.created)[0];
  if (!q) return null;
  const c = q.visual.candidates[0], sure = q.visual.level === 'confirmed';
  return { name: sure ? { bn: c.bn, en: c.en } : { bn: `সম্ভবত ${c.bn}, কর্মকর্তা দেখবেন`, en: `perhaps ${c.en}, for the officer to check` }, date: q.created };
}

export default function FieldStory({ parcel, reading, status, progress, onRefresh, children }) {
  const { s, T, L, farmer } = useStore();
  const lang = s.lang;
  const b = boundaryOf(parcel);
  const st = useMemo(() => fieldStory({
    reading, areaDec: b ? measure(b).area.decimal : parcel.area_dec, around: savedAround(parcel),
    doctor: lastLeafAnswer(s.requests, farmer?.id),
  }), [reading, parcel, s.requests, farmer?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!st) return null;
  const busy = status === 'loading';
  const age = reading.ageDays, look = LEVEL_LOOK[st.level];
  return (
    <section aria-label={T('জমির কাহিনি', 'The story of this field')} className="grid gap-6 p-4 sm:p-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,.9fr)]">
      <div className="min-w-0" data-testid="field-story">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[17px] font-bold">{T('জমির কাহিনি', 'The story of this field')}</h3>
        <button type="button" onClick={onRefresh} disabled={busy} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-2 text-[13px] font-semibold text-primary-700 hover:bg-primary-50 disabled:opacity-70">
          {status === 'offline' ? <WifiOff size={14} /> : busy ? <RefreshCw size={14} className="animate-spin motion-reduce:animate-none" /> : <Satellite size={14} />}
          {busy ? T('উপগ্রহে নতুন ছবি খোঁজা হচ্ছে…', 'Looking for a new satellite picture…') + (progress?.total ? ` ${num(progress.done, lang)}/${num(progress.total, lang)}` : '')
            : status === 'offline' ? T('ইন্টারনেট নেই, আগের ছবি', 'Offline, showing the last picture')
              : status === 'error' ? T('নতুন ছবি আনা যায়নি, আবার চেষ্টা', 'Could not fetch, try again')
                : T(`উপগ্রহের শেষ ছবি ${fmtDate(parseISO(st.day), 'bn')}${age > 0 ? `, ${num(age, 'bn')} দিন আগে` : ', আজ'}`, `Last satellite picture ${fmtDate(parseISO(st.day), 'en')}${age > 0 ? `, ${age} days ago` : ', today'}`)}
        </button>
      </div>

      <div className="mt-2 flex items-center gap-4">
        {st.crop && st.crop !== 'vegetables' && st.crop !== 'late_rabi' && <CropPicture crop={st.crop} className="h-20 w-20 shrink-0 rounded-2xl sm:h-24 sm:w-24" sizes="96px" />}
        <div className="min-w-0">
          <div className="font-display text-[28px] font-bold leading-tight sm:text-[34px]" data-testid="field-story-title">{L(st.title)}</div>
          <div className="mt-0.5 text-[17px] font-semibold text-ink/85" data-testid="field-story-area">{L(st.area)}</div>
          {(st.crop || st.level !== 'ok') && <span className="mt-1.5 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[13.5px] font-bold text-white" style={{ background: look.color }}><look.icon size={14} aria-hidden="true" />{L(look)}</span>}
        </div>
      </div>

      <dl className="mt-4 divide-y divide-border">
        {st.lines.map((x) => {
          const I = ICON[x.key] ?? Leaf;
          return (
            <div key={x.key} className="grid grid-cols-[24px_minmax(0,1fr)] gap-x-3 py-2.5 sm:grid-cols-[24px_130px_minmax(0,1fr)]">
              <I size={18} aria-hidden="true" className="mt-0.5 text-primary-700" />
              <dt className="text-[13.5px] font-semibold text-muted">{T(...LABEL[x.key])}</dt>
              <dd className={`col-start-2 text-[15px] leading-6 sm:col-start-3 ${TONE[x.tone] ?? ''}`}>{L(x)}</dd>
            </div>
          );
        })}
        {(st.problems.length > 0 || st.risks?.length > 0) && (
          <div className="grid grid-cols-[24px_minmax(0,1fr)] gap-x-3 py-2.5 sm:grid-cols-[24px_130px_minmax(0,1fr)]">
            <TriangleAlert size={18} aria-hidden="true" className="mt-0.5 text-amber-700" />
            <dt className="text-[13.5px] font-semibold text-muted">{T('যা দেখতে হবে', 'What to check')}</dt>
            <dd className="col-start-2 space-y-1 text-[15px] leading-6 sm:col-start-3">
              {st.problems.map((f, i) => <p key={i} className={TONE[f.tone]}>{L(f)}</p>)}
              {st.risks?.map((x, i) => <p key={`r${i}`}>{L(x)}</p>)}
            </dd>
          </div>
        )}
      </dl>

      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button to="/farmer/doctor" variant="secondary" className="!py-2"><ScanLine size={16} />{T('পাতার ছবি তুলে দেখান', 'Photograph a leaf')}</Button>
        <Tags list={['SAT', 'AI', 'RULE']} />
      </div>
      {st.candidates.length > 0 && (
        <details className="mt-3 text-[13px] text-muted">
          <summary className="cursor-pointer font-semibold">{T('কীভাবে বুঝলাম, কতটা নিশ্চিত', 'How this was worked out, and how sure it is')}</summary>
          <p className="mt-1.5 leading-6">{T('জমির দাগের ভেতরের সবুজ এই শীতে আর গত শীতে কীভাবে বেড়েছে-কমেছে, তা প্রতিটি ফসলের চেনা ধারার সাথে মেলানো হয়েছে। এটি অনুমান; মাঠে গিয়ে মাপা নয়।', 'The green inside the field’s outline, this winter and last, is compared with each crop’s known rise and fall. It is an estimate, not a visit to the field.')}{' '}
            {st.state === 'standing' || st.state === 'young' ? '' : T('নিচেরগুলো এরপর যা আসতে পারে।', 'These are what may come next.')}</p>
          <p className="tabular mt-1">{st.candidates.map((c) => `${L(c.name)} ${num(Math.round(c.p * 100), lang)}%`).join(', ')}</p>
          <p className="mt-1 leading-6">{T('সেন্টিনেল-২ প্রায় ৫ দিন পরপর একই জায়গার ওপর দিয়ে যায়; মেঘ থাকলে সেই ছবি বাদ পড়ে। পাতা খোলা থাকলে নতুন ছবি নিজে থেকেই আসে।', 'Sentinel-2 passes over a place about every 5 days, and a cloudy picture is left out. While this page is open, a new picture comes in by itself.')}</p>
        </details>
      )}
      </div>
      {children}
    </section>
  );
}
