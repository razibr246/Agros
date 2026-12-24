// The land agent's case file, shown the same way to the farmer and the office: each step, what it found, and the law
// in its own words. Everything comes from engine/landCase.js; the agent runs on the server as an application arrives.
import { useMemo } from 'react';
import { CheckCircle2, AlertTriangle, CircleHelp, Clock, Bot, Scale } from 'lucide-react';
import { useStore } from '../../store';
import { Tags } from '../ui';
import { landCase } from '../../engine/landCase';
import { ACTIONS } from '../../engine/landApplication';
import { lawById } from '../../data/knowledge/landLaw';
import { landCtx } from '../../land/landCtx';
import { bnDigits } from '../../engine/dates';

// Bangla digits in a Bangla sentence, but an application number (SL-2026-00001-R) stays as it is written.
const say = (x) => ({ en: x.en, bn: String(x.bn).replace(/(?<![A-Za-z0-9-])\d[\d.,/]*(?![A-Za-z0-9-])/g, bnDigits) });

/** One passage of law, in the law's own words, with its section and a link to the official page. */
export function LawQuote({ p }) {
  const { T, L } = useStore();
  if (!p) return null;
  return (
    <details className="mt-2 rounded-xl bg-white/70 p-2.5 text-[13px] ring-1 ring-border">
      <summary className="flex cursor-pointer items-start gap-1.5 font-semibold"><Scale size={14} className="mt-0.5 shrink-0 text-primary-700" /><span>{L(p.summary)} <span className="font-normal text-muted">({L(p.title)}, {p.section})</span></span></summary>
      <blockquote lang={p.lang} className="mt-1.5 border-l-2 border-primary-300 pl-2.5 leading-6">{p.quote}</blockquote>
      <p className="mt-1 text-[12px] text-muted">{T('আইনের নিজের ভাষা; সরকারি পাতা:', 'The law’s own words; official page:')} <a href={p.url} target="_blank" rel="noreferrer" className="text-primary-700 underline">bdlaws.minlaw.gov.bd</a>{p.reviewedBy ? '' : T(' · এখনো কোনো আইনজীবী মিলিয়ে দেখেননি', ' · not yet checked by a lawyer')} · {T('এটি আইনি পরামর্শ নয়।', 'This is not legal advice.')}</p>
    </details>
  );
}

const AGENT = {
  records: { bn: 'রেকর্ড', en: 'Records' }, surveyor: { bn: 'মাপজোখ', en: 'Surveyor' }, neighbours: { bn: 'প্রতিবেশী', en: 'Neighbours' },
  law: { bn: 'আইন', en: 'Law' }, office: { bn: 'অফিস', en: 'Office' },
};
const STATE_UI = {
  done: [CheckCircle2, 'text-primary-700', { bn: 'হয়েছে', en: 'Done' }], attention: [AlertTriangle, 'text-amber-600', { bn: 'দেখা দরকার', en: 'Needs a look' }],
  waiting: [Clock, 'text-sky-600', { bn: 'অপেক্ষায়', en: 'Waiting' }], not_available: [CircleHelp, 'text-slate-400', { bn: 'তথ্য নেই', en: 'No data' }],
};

/** The case file: each checker's step, what it found, the law that bears on it, and what comes next (engine/landCase.js). */
export default function CaseFile({ app, all, office = false }) {
  const { T, L } = useStore();
  const c = useMemo(() => landCase(app, landCtx(app, all)), [app, all]);
  return (
    <details open={office} className={`rounded-2xl bg-surface-2/50 p-3 ring-1 ring-border ${office ? '' : 'mt-3'}`}>
      <summary className="flex cursor-pointer flex-wrap items-center gap-2 text-[14px] font-bold"><Bot size={16} className="text-primary-700" />{T('জমি যাচাই এজেন্ট', 'Land check agent')} <Tags list={['RULE']} />
        <span className="text-[12.5px] font-semibold text-muted">{L(c.summary)}</span></summary>
      <ol className="mt-2 space-y-2">
        {c.steps.map((st) => { const [Icon, cls, label] = STATE_UI[st.state]; return (
          <li key={st.agent} className="rounded-xl bg-white/80 p-2.5 ring-1 ring-border">
            <p className="flex flex-wrap items-center gap-2 text-[13.5px] font-bold"><Icon size={15} className={cls} />{L(AGENT[st.agent])}: {L(st.title)} <span className={`text-[12px] font-semibold ${cls}`}>{L(label)}</span></p>
            {st.findings.length > 0 && <ul className="mt-1 space-y-0.5 text-[13px]">{st.findings.map((x) => <li key={x.id} className={x.status === 'fail' ? 'text-red-700' : x.status === 'warn' ? 'text-amber-800' : 'text-muted'}>{L(say(x.text))}</li>)}</ul>}
            {st.agent === 'law' && st.cites.length > 0 && (office
              ? <details className="mt-1 text-[13px]"><summary className="cursor-pointer font-semibold text-primary-800">{T(`${bnDigits(st.cites.length)}টি ধারা দেখুন`, `See ${st.cites.length} section(s)`)}</summary>{st.cites.map((id) => <LawQuote key={id} p={lawById(id)} />)}</details>
              : st.cites.map((id) => <LawQuote key={id} p={lawById(id)} />))}
          </li>
        ); })}
      </ol>
      {!office && c.next.farmer.length > 0 && (
        <div className="mt-2 text-[13px]"><p className="font-bold">{T('আপনি এখন যা করতে পারেন', 'What you can do now')}</p><ul className="list-disc pl-5">{c.next.farmer.map((x, i) => <li key={i}>{L(x)}</li>)}</ul></div>
      )}
      {!office && c.next.officer && <p className="mt-2 text-[13px]"><b>{T('অফিসের সম্ভাব্য পরের ধাপ', 'The office’s likely next step')}:</b> {L(ACTIONS[c.next.officer.action]?.label ?? { bn: c.next.officer.action, en: c.next.officer.action })}. {L(c.next.officer.why)}</p>}
      <p className="mt-2 text-[12px] text-muted">{T('এই ফাইল নিয়ম দিয়ে তৈরি, কোনো এআই নয়; একই আবেদনে সবসময় একই ফল। সিদ্ধান্ত শুধু কর্মকর্তা নেন, আর মালিকানা ঠিক করে ভূমি অফিস।', 'Made by fixed rules, not AI: the same application always gets the same file. Only the officer decides, and ownership is for the land office.')}</p>
    </details>
  );
}
