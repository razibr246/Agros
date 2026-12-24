// What the sign-up agent (engine/signupAgent.js) found, said plainly: its answer first, then each check. Fixed rules,
// so it wears RULE, never AI. The office sees the same list plus the lines about other accounts.
import { CheckCircle2, AlertTriangle, UserRoundCheck, Info } from 'lucide-react';
import { Tags } from '../ui';
import { useStore } from '../../store';
import { bnDigits } from '../../engine/dates';

const LOOK = { ok: [CheckCircle2, 'text-emerald-700'], fix: [AlertTriangle, 'text-red-700'], office: [UserRoundCheck, 'text-amber-700'], info: [Info, 'text-sky-700'] };
const ORDER = ['fix', 'office', 'info', 'ok'];

export default function AgentReply({ agent, reply = true, className = '' }) {
  const { T, L: raw, s } = useStore();
  const L = (x) => (s.lang === 'en' ? raw(x) : bnDigits(raw(x)));
  if (!agent) return null;
  const items = [...agent.items].sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state));
  return (
    <section className={`rounded-2xl bg-primary-50 p-4 ring-1 ring-primary-200 ${className}`} aria-label={T('যাচাই এজেন্টের উত্তর', 'The checking agent’s answer')}>
      <p className="flex items-center justify-between gap-2 text-[14.5px] font-bold text-primary-950">{T('যাচাই এজেন্ট', 'Checking agent')}<Tags list={['RULE']} /></p>
      {reply && <p className="mt-1.5 text-[15.5px] leading-7">{L(agent.reply)}</p>}
      <ul className="mt-2.5 space-y-1.5">
        {items.map((i) => {
          const [Icon, tone] = LOOK[i.state] ?? LOOK.info;
          return <li key={i.id} className="flex items-start gap-2 text-[14px] leading-6"><Icon size={16} className={`mt-1 shrink-0 ${tone}`} /><span>{L(i)}{i.officerOnly && <span className="ml-1.5 rounded bg-white px-1.5 text-[12px] text-muted ring-1 ring-border">{T('শুধু অফিস দেখে', 'office only')}</span>}</span></li>;
        })}
      </ul>
      <p className="mt-2.5 text-[12.5px] leading-5 text-muted">{T('এজেন্ট শুধু লেখা, তারিখ ও মিল দেখে। এনআইডি, বিআরটিএ, ডিএএম বা ভূমি রেকর্ডের সঙ্গে তার সংযোগ নেই; সিদ্ধান্ত নেন কর্মকর্তা।', 'The agent reads form, dates and matches only. It has no link to NID, BRTA, DAM or land records; an officer decides.')}</p>
    </section>
  );
}
