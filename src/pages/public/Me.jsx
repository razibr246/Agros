// /me: the signed-in person's own profile. Every line here is their own account or their own desk records: no sample
// people. Phone, NID and payout account are shown masked (engine/accounts.js publicAccount). Money is summed from the
// owner's escrow and sale-lot records (engine/deskRecords.js moneySummary); the app itself moves no money yet.
import { Fragment } from 'react';
import { Link } from 'react-router-dom';
import { UserRound, Phone, MapPin, Wallet, ShieldCheck, Clock3, LogOut, Banknote, Lock, Undo2, Gavel, ArrowRight, LogIn, UserPlus, IdCard } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Button, PageHeader, StatCard, EmptyState, Tags } from '../../components/ui';
import { useAccounts } from '../../accounts/AccountsProvider';
import { useDeskRecords } from '../../accounts/useDeskRecords';
import { useBazar } from '../../accounts/useBazar';
import { ROLES, STATUS, FIELD_RULES, PAYOUT_KINDS } from '../../engine/accounts';
import { moneySummary, KINDS } from '../../engine/deskRecords';
import { upazilaName } from '../../engine/upazilaIds';
import { num } from '../../engine/dates';
import { DESK_OF } from '../desk/Desk';
import { ROLE_ICON, APPOINTED, STATUS_TONE as TONE, HOME_OF } from '../../components/accounts/roleUi';
import MemberCard from '../../components/accounts/MemberCard';
import { Application, LandCard, SealCard, when } from '../../components/accounts/AccountSections';
import ConfirmPhone from '../../components/accounts/ConfirmPhone';
import ConnectPanel from '../../components/accounts/ConnectPanel';


export default function Me() {
  const { T, L, s } = useStore();
  const { me, mode, logout } = useAccounts();
  const { records } = useDeskRecords(null);
  const bz = useBazar();
  const n = (x) => num(x, s.lang);
  const tk = (x) => `৳${n(x)}`;
  if (mode === 'checking') return <div className="mx-auto max-w-4xl px-4 py-10 text-muted">{T('অ্যাকাউন্ট দেখা হচ্ছে…', 'Checking your account…')}</div>;
  if (!me) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10">
        <EmptyState icon={UserRound} title={T('আপনার প্রোফাইল', 'Your profile')} text={T('সাইন ইন করলে এখানে আপনার অ্যাকাউন্ট, টাকা পাওয়ার পথ আর লেনদেনের হিসাব দেখবেন।', 'Sign in to see your account, how you are paid, and your money on record.')}
          action={<div className="flex flex-wrap justify-center gap-2"><Button to="/login"><LogIn size={16} />{T('সাইন ইন', 'Sign in')}</Button><Button to="/join" variant="secondary"><UserPlus size={16} />{T('অ্যাকাউন্ট খুলুন', 'Create an account')}</Button></div>} />
      </div>
    );
  }
  const Icon = ROLE_ICON[me.role] ?? UserRound;
  const money = moneySummary(records);
  const details = Object.entries(me.details ?? {}).filter(([k, v]) => FIELD_RULES[k] && v !== '' && v != null);
  const desk = DESK_OF[me.role];
  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:px-6">
      <PageHeader eyebrow={T('আমার প্রোফাইল', 'My profile')} title={me.name} subtitle={L(ROLES[me.role]?.does ?? { bn: '', en: '' })} tags={['OWN']} />
      <Card className="p-5">
        <div className="flex flex-wrap items-start gap-4">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-primary-100 text-primary-800"><Icon size={26} /></span>
          <div className="min-w-0 flex-1 basis-56 space-y-1.5 text-[14.5px]">
            <p className="flex flex-wrap items-center gap-2"><b className="text-[17px]">{L(ROLES[me.role] ?? APPOINTED[me.role] ?? { bn: me.role, en: me.role })}</b><span className={`rounded-full px-2.5 py-0.5 text-[12px] font-bold ${TONE[me.status] ?? ''}`}>{L(STATUS[me.status] ?? { bn: me.status, en: me.status })}</span></p>
            <p className="flex items-center gap-2 text-muted"><Phone size={15} />{me.phone}</p>
            {me.upazila && <p className="flex items-center gap-2 text-muted"><MapPin size={15} />{upazilaName(me.upazila, s.lang)}</p>}
            {me.verified && <p className="flex items-center gap-2 text-muted"><ShieldCheck size={15} />{T('মোবাইল', 'Mobile')}: {me.verified.phone ? T('কোডে যাচাই', 'confirmed by code') : T('অফিস নিশ্চিত করবে', 'office will confirm')}{me.profile?.email ? ` · ${me.profile.email}: ${me.verified.email ? T('যাচাই', 'confirmed') : T('যাচাই হয়নি', 'not confirmed')}` : ''}</p>}
            <p className="flex items-center gap-2 text-muted"><IdCard size={15} />{me.hasNid ? T('এনআইডি দেওয়া আছে (দেখানো হয় না)', 'NID on file (not shown)') : T('এনআইডি দেওয়া নেই', 'No NID given')}</p>
            {me.createdAt && <p className="flex items-center gap-2 text-muted"><Clock3 size={15} />{T('অ্যাকাউন্ট খোলা', 'Opened')} {when(me.createdAt, s.lang)}</p>}
          </div>
          <div className="flex flex-wrap gap-2">{me.status === 'active' && <Button to={HOME_OF[me.role] ?? '/'}>{T('কাজের পাতায় যান', 'Go to my work page')}<ArrowRight size={16} /></Button>}<Button variant="secondary" onClick={logout}><LogOut size={16} />{T('সাইন আউট', 'Sign out')}</Button></div>
        </div>
      </Card>

      <ConfirmPhone />
      {me.agent && me.status !== 'active' && <Application me={me} />}
      {me.status === 'active' && <ConnectPanel me={me} />}
      {me.role === 'farmer' && me.status === 'active' && <LandCard me={me} />}
      <MemberCard account={me} />
      <SealCard />

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-5">
          <h2 className="flex items-center gap-2 text-[17px] font-bold"><Wallet size={18} />{T('টাকা পাওয়ার পথ', 'How you are paid')}</h2>
          {me.payout ? <p className="mt-2 text-[15px]"><b>{L(PAYOUT_KINDS[me.payout.kind] ?? { bn: me.payout.kind, en: me.payout.kind })}</b> · <span className="font-mono">{me.payout.account}</span></p>
            : <p className="mt-2 text-[14px] text-muted">{T('সাইন-আপের সময় কোনো পথ দেওয়া হয়নি।', 'None was given at sign-up.')}</p>}
          <p className="mt-2 text-[12.5px] text-muted">{T('নম্বরের মাঝের অংশ লুকানো থাকে। পরিবর্তন করতে উপজেলা অফিসে যোগাযোগ করুন।', 'The middle of the number is hidden. To change it, contact the upazila office.')}</p>
        </Card>
        <Card className="p-5">
          <h2 className="flex items-center gap-2 text-[17px] font-bold"><ShieldCheck size={18} />{T('অ্যাকাউন্টের তথ্য', 'Account details')}</h2>
          {details.length ? <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[14px]">{details.map(([k, v]) => <Fragment key={k}><dt className="text-muted">{L(FIELD_RULES[k])}</dt><dd className="font-semibold">{String(v)}</dd></Fragment>)}</dl>
            : <p className="mt-2 text-[14px] text-muted">{T('এই ধরনের অ্যাকাউন্টে আলাদা তথ্য লাগে না।', 'This kind of account needs no extra details.')}</p>}
        </Card>
      </div>

      {records?.length > 0 && <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-[19px] font-bold"><Banknote size={20} />{T('আপনার রেকর্ডের টাকা', 'Money on your records')} <Tags list={['OWN', 'RULE']} /></h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <StatCard icon={Lock} label={T('এসক্রোতে আটকে', 'Held in escrow')} value={tk(money.heldBdt)} />
          <StatCard icon={Banknote} label={T('বিক্রেতাকে ছাড়া', 'Released to sellers')} value={tk(money.releasedBdt)} tone="mint" />
          <StatCard icon={Undo2} label={T('ক্রেতাকে ফেরত', 'Refunded to buyers')} value={tk(money.refundedBdt)} />
          <StatCard icon={Gavel} label={T('বিক্রি (দর নেওয়া)', 'Sales (bids accepted)')} value={tk(money.salesBdt)} tone="mint" />
          <StatCard icon={Lock} label={T('চলমান আটকানোর জমা', 'Hold deposits running')} value={tk(money.depositsHeldBdt)} />
          <StatCard icon={Banknote} label={T('সময় পেরোনো জমা (আপনার)', 'Lapsed deposits (yours)')} value={tk(money.depositsKeptBdt)} />
        </div>
        <p className="text-[12.5px] text-muted">{T('এই হিসাব শুধু আপনার নিজের লেখা রেকর্ড থেকে। মার্চেন্ট অ্যাকাউন্ট যুক্ত না হওয়া পর্যন্ত অ্যাপ নিজে টাকা ধরে রাখে না বা পাঠায় না।', 'These sums come only from records you wrote yourself. Until a merchant account is connected, the app itself neither holds nor sends money.')}</p>
        {Object.keys(money.counts).length > 0 && <p className="text-[13.5px]">{Object.entries(money.counts).map(([k, c]) => `${L(KINDS[k])}: ${n(c)}`).join(' · ')}</p>}
      </section>}
      <div className="flex flex-wrap gap-4"><Link to={['farmer', 'coop'].includes(me.role) ? '/bazar?tab=sell' : ['officer', 'admin'].includes(me.role) ? '/officer/bazar?tab=trade' : '/bazar?tab=offers'} className="inline-flex items-center gap-1.5 text-[14.5px] font-bold text-primary-800 underline">{T('বাজারে আমার বেচা-কেনা', 'My bazar trade')}{bz.unseenTotal > 0 && <span className="rounded-full bg-coral-500 px-2 text-[12px] text-white">{n(bz.unseenTotal)}</span>}<ArrowRight size={15} /></Link>
        {desk && <Link to={`/desk/${desk}`} className="inline-flex items-center gap-1.5 text-[14.5px] font-bold text-primary-800 underline">{T('ফসলসেতুতে আমার ডেস্ক', 'My FosolSetu desk')}<ArrowRight size={15} /></Link>}</div>
    </div>
  );
}
