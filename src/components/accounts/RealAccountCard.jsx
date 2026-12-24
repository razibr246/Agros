// On the pages that show sample traders: the way to the real ones. Signed in, it opens the bazar board and the person's
// own requests; otherwise it says how to get there. Shown only where the server keeps accounts.
import { LogIn, MessagesSquare, Store, UserPlus } from 'lucide-react';
import { useStore } from '../../store';
import { useAccounts } from '../../accounts/AccountsProvider';
import { useInbox } from '../../accounts/InboxProvider';
import { num } from '../../engine/dates';
import { Button, Card } from '../ui';

export default function RealAccountCard({ role }) {
  const { T, s } = useStore();
  const { me, mode } = useAccounts();
  const inbox = useInbox();
  if (mode !== 'live') return null;
  const mine = me?.role === role;
  return (
    <Card className="flex flex-wrap items-center gap-4 border-2 !border-primary-300 p-5">
      <div className="min-w-[220px] flex-1">
        <h2 className="text-[19px] font-bold">{mine ? T(`${me.name}, আপনার আসল বাজার`, `${me.name}, your real market`) : T('আসল কৃষকের কাছ থেকে কিনুন', 'Buy from real farmers')}</h2>
        <p className="mt-1 text-[14.5px] leading-6 text-muted">{mine ? T('বাজারে কৃষকের নিজের দেওয়া ফসল দেখুন, দর দিন। ট্রাক, হিমাগার আর ব্যাংকের কথাও এখান থেকে। এই পাতার নিচের লটগুলো নমুনা।', 'See the crops farmers posted themselves and make an offer. Trucks, cold stores and banks are here too. The lots below on this page are samples.') : T('নিচের লটগুলো নমুনা। অ্যাকাউন্ট খুললে কৃষকের নিজের পোস্টে দর দিতে পারবেন।', 'The lots below are samples. With an account you can make offers on farmers’ own posts.')}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {mine ? <><Button to="/bazar"><Store size={17} />{T('বাজারে যান', 'Open the bazar')}</Button>{inbox.on && <Button variant="secondary" onClick={() => inbox.open()}><MessagesSquare size={17} />{T('অনুরোধ ও বার্তা', 'Requests and messages')}{inbox.count > 0 && ` (${num(inbox.count, s.lang)})`}</Button>}</>
          : me ? <Button to="/me">{T('আমার অ্যাকাউন্ট', 'My account')}</Button>
            : <><Button to="/login"><LogIn size={17} />{T('সাইন ইন', 'Sign in')}</Button><Button variant="secondary" to={`/join?role=${role}`}><UserPlus size={17} />{T('অ্যাকাউন্ট খুলুন', 'Create an account')}</Button></>}
      </div>
    </Card>
  );
}
