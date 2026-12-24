// On /me: proves the account's own mobile number with a code, for someone who signed up without one. The number is shown
// masked, so it is typed again; the server accepts only a code sent to the number this account already has.
import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { Card, Input } from '../ui';
import OtpBox from './OtpBox';
import { FieldErr } from './roleUi';
import { useStore } from '../../store';
import { useAccounts } from '../../accounts/AccountsProvider';
import { normalisePhone } from '../../engine/officerRegistry';

export default function ConfirmPhone() {
  const { T, L } = useStore();
  const { me, mode, channels, verifyPhone } = useAccounts();
  const [typed, setTyped] = useState('');
  const [err, setErr] = useState(null);
  if (mode !== 'live' || !me || me.verified?.phone || !(channels.sms || channels.telegram)) return null;
  const phone = normalisePhone(typed);
  const done = async (p) => {
    const r = await verifyPhone(p.proof);
    setErr(r.ok ? null : L(r.message ?? { bn: 'নিশ্চিত করা গেল না। আবার চেষ্টা করুন।', en: 'It could not be confirmed. Try again.' }));
  };
  return (
    <Card className="p-5" id="confirm-phone">
      <h2 className="flex items-center gap-2 text-[17px] font-bold"><ShieldCheck size={18} />{T('মোবাইল নম্বর নিশ্চিত করুন', 'Confirm your mobile number')}</h2>
      <p className="mt-1.5 text-[14px] leading-6 text-muted">{T(`আপনার নম্বর ${me.phone}। পুরো নম্বরটি লিখে কোড নিন। নিশ্চিত হলে পাসওয়ার্ড ভুলে গেলেও নিজেই বদলাতে পারবেন।`, `Your number is ${me.phone}. Type it in full and get a code. You can then change a forgotten password yourself.`)}</p>
      <Input className="mt-3 max-w-xs" value={typed} onChange={(e) => { setTyped(e.target.value); setErr(null); }} inputMode="tel" autoComplete="tel" placeholder="01XXXXXXXXX" aria-label={T('মোবাইল নম্বর', 'Mobile number')} />
      <div className="mt-3"><OtpBox value={phone ?? ''} valid={!!phone} proof={null} onProof={done} /></div>
      <FieldErr>{err}</FieldErr>
    </Card>
  );
}
