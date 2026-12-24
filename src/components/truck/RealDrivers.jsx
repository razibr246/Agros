// The way from the demo booking and the driver's trips to a real trip between two phones: the person's own requests and
// live trips once they are signed in and checked, otherwise how to get there. Shown only where the server keeps accounts.
import { Smartphone, LogIn, UserPlus } from 'lucide-react';
import { useStore } from '../../store';
import { Button, Card } from '../ui';
import { useAccounts } from '../../accounts/AccountsProvider';
import ConnectPanel from '../accounts/ConnectPanel';

/** `show`: 'mine' only the person's own requests, 'invite' only the way in; both by default. */
export default function RealDrivers({ role, show }) {
  const { T } = useStore();
  const { me, mode } = useAccounts();
  if (mode !== 'live') return null;
  if (me?.status === 'active' && me.role === role) return show === 'invite' ? null : <ConnectPanel me={me} />;
  if (show === 'mine') return null;
  const driver = role === 'driver';
  return (
    <Card className="flex flex-wrap items-center gap-4 p-5">
      <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-emerald-100 text-emerald-800"><Smartphone size={24} /></span>
      <div className="min-w-[220px] flex-1">
        <h2 className="text-[18px] font-bold">{driver ? T('আসল গ্রাহকের ট্রিপ, দুই ফোনে সরাসরি', 'Real customers, live on two phones') : T('আসল চালক, দুই ফোনে সরাসরি', 'A real driver, live on two phones')}</h2>
        <p className="mt-1 text-[14.5px] leading-6 text-muted">{driver ? T('অ্যাকাউন্টে অনুরোধ আসে। দুজনে রাজি হলে গ্রাহক কোথায়, কোন পথে যাবেন, ম্যাপেই দেখবেন।', 'Requests come to your account. Once you both agree, the map shows where the customer is and the way there.') : T('অ্যাকাউন্ট থেকে চালককে অনুরোধ পাঠান। দুজনে রাজি হলে ট্রাক কোথায় আছে তা ম্যাপে দেখবেন।', 'Send a driver a request from your account. Once you both agree, the map shows where the truck is.')}</p>
      </div>
      <div className="flex flex-wrap gap-2">{me ? <Button to="/me">{T('আমার অ্যাকাউন্ট', 'My account')}</Button> : <><Button to="/login"><LogIn size={16} />{T('সাইন ইন', 'Sign in')}</Button><Button variant="secondary" to={`/join?role=${role}`}><UserPlus size={16} />{T('অ্যাকাউন্ট খুলুন', 'Create an account')}</Button></>}</div>
    </Card>
  );
}
