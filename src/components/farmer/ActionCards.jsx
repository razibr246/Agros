// The two most urgent jobs for the active field (engine/farmerHome.js topActions). Each card keeps three things apart:
// the numbers the engine calculated, the published passage behind the advice, and AI wording (none here: the words
// come from the app's own rules). "I did this" logs the job as the farmer reported it, once a day.
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Calculator, BookOpen, Bot, CheckCircle2, Undo2 } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Note, Tags } from '../ui';
import { topActions, actionKey, doneToday } from '../../engine/farmerHome';
import { bnDigits, iso, parseISO, fmtDate } from '../../engine/dates';
import CitedPassages from './CitedPassages';

const SEV = {
  high: ['bg-red-100 text-red-800', 'জরুরি', 'Urgent'], medium: ['bg-amber-100 text-amber-900', 'সতর্ক থাকুন', 'Watch'],
  plan: ['bg-sky-100 text-sky-900', 'পরিকল্পনা', 'Planned'], practice: ['bg-primary-100 text-primary-900', 'নিয়মিত কাজ', 'Routine'],
};

function Part({ icon: Icon, title, tags, children }) {
  return (
    <div className="rounded-xl bg-canvas px-3 py-2.5">
      <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[12.5px] font-bold text-ink"><Icon size={14} className="text-primary-700" aria-hidden />{title}{tags && <Tags list={tags} />}</div>
      {children}
    </div>
  );
}

export default function ActionCards({ n = 2 }) {
  const { s, dispatch, T, L, toast, hazards, plan, chosen, stage, today, farmer } = useStore();
  const acts = useMemo(() => topActions({ hz: hazards, plan, crop: chosen.crop, stage, today, n }), [hazards, plan, chosen.crop, stage, today, n]);
  const todayISO = iso(today);
  const when = (a) => (a.daysAhead == null ? null : a.daysAhead <= 0 ? T('আজ', 'Today') : a.daysAhead === 1 ? T('কাল', 'Tomorrow') : T(`${bnDigits(a.daysAhead)} দিন পরে`, `In ${a.daysAhead} days`));
  const fmt = (c) => (c.date ? fmtDate(parseISO(c.date), s.lang) : L(c.value));

  if (!acts.length) {
    return <Note tone="ok">{s.live === null ? T('পূর্বাভাস আসছে…', 'The forecast is on its way…') : T('আজ জমিতে জরুরি কোনো কাজ নেই। প্রতিদিন নতুন করে দেখা হয়।', 'No urgent job on the field today. This is checked again every day.')}</Note>;
  }
  return (
    <section aria-labelledby="actions-h" className="space-y-3" data-tour="top-actions">
      <h2 id="actions-h" className="text-[18px] font-bold">{T('এখন সবচেয়ে জরুরি', 'Most urgent now')}</h2>
      <div className="grid gap-3 lg:grid-cols-2">
        {acts.map((a) => {
          const [cls, bn, en] = SEV[a.severity] ?? SEV.medium;
          const entry = { farmerId: farmer.id, actionId: a.id, hazardId: a.hazardId, d: todayISO };
          const done = doneToday(s.actionLog, { farmerId: farmer.id, actionId: a.id, todayISO });
          return (
            <Card key={a.id} className="p-4 sm:p-5">
              <div className="flex flex-wrap items-center gap-2 text-[12.5px] font-semibold">
                <span className={`rounded-full px-2.5 py-0.5 ${cls}`}>{T(bn, en)}</span>
                <span className="text-ink">{L(a.name)}</span>
                {when(a) && <span className="text-muted">· {when(a)}</span>}
              </div>
              <h3 className="mt-1.5 text-[17px] font-bold leading-snug text-ink">{L(a.title)}</h3>
              {a.more.length > 0 && <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[13.5px] text-muted">{a.more.map((m, i) => <li key={i}>{L(m)}</li>)}</ul>}
              <div className="mt-3 space-y-2">
                <Part icon={Calculator} title={T('হিসাব', 'Calculated')} tags={a.tags}>
                  {a.calc.length
                    ? <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[13.5px]">{a.calc.map((c, i) => <div key={i} className="contents"><dt className="text-muted">{L(c.label)}</dt><dd className="font-semibold tabular text-ink">{fmt(c)}</dd></div>)}</dl>
                    : <p className="text-[13px] text-muted">{L(a.rule)}</p>}
                  {a.calc.length > 0 && a.rule && <p className="mt-1 text-[12px] leading-5 text-muted">{L(a.rule)}</p>}
                  {a.note && <p className="mt-1 text-[12px] text-muted">{L(a.note)}</p>}
                </Part>
                <Part icon={BookOpen} title={T('প্রকাশিত গবেষণা', 'Cited research')} tags={a.cites.length ? ['RECORD'] : null}><CitedPassages ids={a.cites} /></Part>
                <Part icon={Bot} title={T('এআই-এর ভাষা', 'AI wording')}>
                  <p className="text-[13px] text-muted">{a.ai ? L(a.ai) : T('এই কার্ডে এআই নেই: কথাগুলো অ্যাপের নিয়ম থেকে।', 'No AI in this card: the words come from the app’s rules.')}</p>
                </Part>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {done ? (
                  <>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1.5 text-[13.5px] font-semibold text-emerald-900"><CheckCircle2 size={16} aria-hidden />{T('করেছি (আপনার জানানো)', 'Done (as you reported)')}</span>
                    <button type="button" onClick={() => dispatch({ type: 'undoAction', key: actionKey(entry) })} className="inline-flex min-h-[40px] items-center gap-1 rounded-full px-3 text-[13px] font-semibold text-muted hover:bg-canvas"><Undo2 size={14} aria-hidden />{T('ফিরিয়ে নিন', 'Undo')}</button>
                  </>
                ) : (
                  <button type="button" onClick={() => { dispatch({ type: 'logAction', entry }); toast('লেখা হলো: আপনি কাজটি করেছেন', 'Noted: you did this'); }}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-primary-700 px-4 text-[14.5px] font-semibold text-white shadow-sm hover:bg-primary-800 active:scale-[0.98]"><CheckCircle2 size={17} aria-hidden />{T('আমি করেছি', 'I did this')}</button>
                )}
                <Link to="/farmer/impact" className="text-[13px] font-semibold text-primary-700 hover:underline">{T('আপনার প্রভাব', 'Your impact')}</Link>
              </div>
            </Card>
          );
        })}
      </div>
    </section>
  );
}
