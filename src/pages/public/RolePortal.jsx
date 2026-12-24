// One page for each account that moves a harvest after the field: /coldstore (হিমাগার), /driver (ট্রাক চালক) and
// /bank (ব্যাংক). Signed out, the page explains the role, signs in that role only, opens an account, lists the papers the
// office checks and opens a sample (DEMO). Signed in as that role, it is the role's own desk (StoreDesk, DriverDesk,
// BankDesk). Every figure on the banner is added up from the supply records and wears DEMO while samples are in them.
import { useEffect, useMemo } from 'react';
import { Link, Navigate, useLocation, useOutletContext, useParams } from 'react-router-dom';
import { Snowflake, Truck, Landmark, UserPlus, ClipboardCheck, ShieldCheck, Scale, ReceiptText, Navigation, Handshake, KeyRound, Wallet, HandCoins, LineChart, ArrowLeft, LogOut } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Button, Tags, Note, CountUp } from '../../components/ui';
import { useAccounts } from '../../accounts/AccountsProvider';
import { useSupply } from '../../supply/SupplyProvider';
import { ROLES, STATUS } from '../../engine/accounts';
import { useFmt } from '../../supply/useFmt';
import { areaSummary } from '../../engine/himagar';
import { ledgerSummary } from '../../engine/bankLedger';
import ConnectPanel from '../../components/accounts/ConnectPanel';
import PasswordSignIn from '../../components/accounts/PasswordSignIn';
import SupplyRolePanel from '../../components/supply/SupplyRolePanel';
import { PaperForm } from '../../components/supply/Papers';
import { docsFor } from '../../engine/verification';
import { SOURCES, CHECKED } from '../../data/support/verification_docs';
import { UPAZILAS } from '../../data/upazilas';
import StoreDesk from '../../components/supply/StoreDesk';
import DriverDesk from '../../components/supply/DriverDesk';
import BankDesk from '../../components/supply/BankDesk';
import SupplySamples from '../../components/supply/SupplySamples';

const ROLE_PAGE = {
  coldstore: {
    icon: Snowflake, desk: StoreDesk, grad: 'from-primary-950 via-primary-800 to-primary-700', glow: 'bg-paddy-300/25', accent: 'text-sky-700', ring: 'ring-sky-200',
    title: { bn: 'হিমাগার মালিকের পাতা', en: 'Cold storage owners' },
    tag: { bn: 'প্রতিদিনের মজুত, কৃষকভিত্তিক হিসাব, হ্যাশ-সিল রসিদ — উপজেলা কৃষি অফিস একই হিসাব দেখে।', en: 'Daily stock, every farmer’s share, hash-sealed receipts — the upazila agriculture office sees the same records.' },
    steps: [
      { icon: UserPlus, bn: 'অ্যাকাউন্ট খুলুন ও হিমাগার নিবন্ধন করুন', en: 'Open an account and register the store' },
      { icon: ClipboardCheck, bn: 'DAM লাইসেন্স, ট্রেড লাইসেন্স, এনআইডি দিন', en: 'Give the DAM licence, trade licence and NID' },
      { icon: Scale, bn: 'ফসল এলে গেটে ওজন, রসিদ দিন', en: 'Weigh crop at the gate, issue a receipt' },
      { icon: ReceiptText, bn: 'প্রতিদিন মজুত নিশ্চিত করুন', en: 'Confirm the stock every day' },
    ],
  },
  driver: {
    icon: Truck, desk: DriverDesk, grad: 'from-primary-950 via-primary-800 to-primary-700', glow: 'bg-paddy-300/25', accent: 'text-amber-700', ring: 'ring-amber-200',
    title: { bn: 'ট্রাক চালকের পাতা', en: 'Truck drivers' },
    tag: { bn: 'কাছের কৃষক ও ক্রেতার ট্রিপ, ন্যায্য ভাড়ার সীমা, দর-কষাকষি, এসক্রোতে নিশ্চিত টাকা।', en: 'Trips from nearby farmers and buyers, a fair fare range, haggling, money made sure in escrow.' },
    steps: [
      { icon: ShieldCheck, bn: 'এনআইডি, BRTA লাইসেন্স, ফিটনেস, ট্যাক্স টোকেন দিন', en: 'Give NID, BRTA licence, fitness, tax token' },
      { icon: Navigation, bn: 'অফিস যাচাই করলে অনলাইনে যান', en: 'Go online once the office has checked' },
      { icon: Handshake, bn: 'ট্রিপ নিন বা নিজের দাম বলুন', en: 'Take a trip or name your price' },
      { icon: KeyRound, bn: 'গ্রহীতার কোডে ডেলিভারি, টাকা পান', en: 'Deliver on the receiver’s code, get paid' },
    ],
  },
  bank: {
    icon: Landmark, desk: BankDesk, grad: 'from-primary-950 via-primary-800 to-primary-700', glow: 'bg-paddy-300/25', accent: 'text-emerald-700', ring: 'ring-emerald-200',
    title: { bn: 'অংশীদার ব্যাংকের পাতা', en: 'Partner banks' },
    tag: { bn: 'উপজেলায় ফসল ঘিরে কত টাকা কোন পথে, আর হিমাগার রসিদের বিপরীতে নিরাপদ ঋণ।', en: 'How much money moves around the harvest in each upazila, and safer loans against cold store receipts.' },
    steps: [
      { icon: UserPlus, bn: 'শাখার অ্যাকাউন্ট খুলুন; অফিস যাচাই করে', en: 'Open the branch account; the office checks it' },
      { icon: Wallet, bn: 'ট্রাক ভাড়ার এসক্রো দেখুন', en: 'See truck fares held in escrow' },
      { icon: HandCoins, bn: 'রসিদের হ্যাশ মিলিয়ে ঋণ দিন', en: 'Lend after the receipt’s hash matches' },
      { icon: LineChart, bn: 'উপজেলার লেনদেনের হিসাব', en: 'The upazila’s money flow' },
    ],
  },
};

function Banner({ role }) {
  const { T, L } = useStore();
  const sup = useSupply();
  const f = useFmt();
  const r = ROLE_PAGE[role];
  const Icon = r.icon;
  const stats = useMemo(() => {
    const now = new Date().toISOString();
    if (role === 'coldstore') {
      const a = areaSummary(sup.stores, {}, now);
      return [[a.stores, T('হিমাগার', 'stores')], [Math.round(a.capacityKg / 1000), T('টন ধারণক্ষমতা', 'tonnes capacity')], [a.farmers, T('কৃষকের ফসল ভেতরে', 'farmers with crop in')]];
    }
    if (role === 'driver') {
      const done = sup.bookings.filter((b) => b.state === 'delivered');
      return [[sup.drivers.length, T('নিবন্ধিত চালক', 'drivers')], [sup.drivers.filter((d) => d.online && sup.driverOk(d)).length, T('এখন অনলাইনে', 'online now')], [done.length, T('ট্রিপ শেষ', 'trips done')]];
    }
    const s = ledgerSummary(sup.events);
    return [[sup.branches.length, T('অংশীদার শাখা', 'partner branches')], [Math.round(s.totalBdt / 1000), T('হাজার টাকা লেনদেন', 'thousand Tk moved')], [sup.loans.length, T('রসিদে ঋণ', 'receipt loans')]];
  }, [role, sup, T]);
  return (
    <div className={`relative overflow-hidden rounded-[28px] bg-gradient-to-br ${r.grad} p-6 text-white shadow-lg sm:p-8`}>
      <div aria-hidden className={`pointer-events-none absolute -right-16 -top-20 h-72 w-72 rounded-full ${r.glow} blur-3xl motion-safe:animate-pulse`} />
      <div aria-hidden className="pointer-events-none absolute -bottom-24 -left-10 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
      <Icon aria-hidden size={180} strokeWidth={1} className="pointer-events-none absolute -bottom-8 right-4 text-white/10" />
      <div className="relative">
        <p className="text-[12.5px] font-bold uppercase tracking-[0.16em] text-white/75">{T('ফসলসেতু · ফসল মাঠ থেকে বাজারে', 'FosolSetu · from the field to the market')}</p>
        <h1 className="mt-1 flex items-center gap-3 text-[30px] font-bold leading-tight sm:text-[38px]"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/25 backdrop-blur"><Icon size={26} /></span>{L(r.title)}</h1>
        <p className="mt-2 max-w-2xl text-[15.5px] leading-7 text-white/90">{L(r.tag)}</p>
        <div className="mt-6 grid max-w-2xl grid-cols-3 gap-3">
          {stats.map(([v, label]) => (
            <div key={label} className="rounded-2xl bg-white/12 p-3 ring-1 ring-white/20 backdrop-blur-sm">
              <p className="font-display text-[26px] font-bold leading-none tabular">{v >= 1000 ? f.n(v) : <CountUp value={v} />}</p>
              <p className="mt-1 text-[12.5px] leading-4 text-white/80">{label}</p>
            </div>
          ))}
        </div>
        <div className="mt-3"><span className="rounded-full bg-white/90 px-1 py-0.5"><Tags list={['DEMO']} /></span><span className="ml-2 text-[12px] text-white/75">{T('নমুনা রেকর্ড সহ', 'includes sample records')}</span></div>
      </div>
    </div>
  );
}

export default function RolePortal({ role }) {
  const { T, L } = useStore();
  const { me, mode, logout } = useAccounts();
  const { pathname } = useLocation();
  const ctx = useOutletContext() ?? {};
  const r = ROLE_PAGE[role];
  const Desk = r.desk;
  const mine = me && me.role === role;
  if (!mine && ctx.sampleId) return <Desk sampleId={ctx.sampleId} section="overview" />;
  return (
    <div className="space-y-6">
      <Banner role={role} />

      {mine ? (
        <>
          <Note tone={me.status === 'active' ? 'ok' : 'gold'}>
            <span className="flex flex-wrap items-center justify-between gap-2">
              <span>{T(`${me.name} · ${ROLES[role]?.bn ?? role} · ${STATUS[me.status]?.bn ?? ''}`, `${me.name} · ${ROLES[role]?.en ?? role} · ${STATUS[me.status]?.en ?? ''}`)}{me.status !== 'active' && T(' — অফিস অ্যাকাউন্ট যাচাই করলে আপনি তালিকায় উঠবেন।', ' — you appear on the office’s list once it has checked your account.')}</span>
              <Button variant="ghost" className="!h-8 text-[13px]" onClick={logout}><LogOut size={14} />{T('সাইন আউট', 'Sign out')}</Button>
            </span>
          </Note>
          {me.status === 'active' ? <ConnectPanel me={me} /> : <Button to="/me">{T('আবেদনের অবস্থা দেখুন', 'See my application')}</Button>}
          <Desk me={me} section="overview" />
        </>
      ) : (
        <>
          <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {r.steps.map((s, i) => (
              <li key={s.en} className={`surface-card group relative rounded-2xl p-4 ring-1 ${r.ring} transition-transform duration-300 hover:-translate-y-1 motion-reduce:transition-none motion-reduce:hover:translate-y-0`} style={{ animation: `fadeUp .22s ${i * 0.04}s both` }}>
                <span className="absolute right-3 top-3 font-display text-[28px] font-bold text-primary-900/20">{i + 1}</span>
                <s.icon size={22} className={r.accent} />
                <p className="mt-2 text-[14.5px] font-semibold leading-snug">{L(s)}</p>
              </li>
            ))}
          </ol>
          {me && <Note tone="gold">{T(`আপনি ${ROLES[me.role]?.bn ?? me.role} হিসেবে সাইন ইন করেছেন। এই পাতা ${ROLES[role]?.bn} অ্যাকাউন্টের জন্য।`, `You are signed in as ${ROLES[me.role]?.en ?? me.role}. This page is for ${ROLES[role]?.en} accounts.`)}</Note>}
          <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-2">
            <Card className="min-w-0 p-5">
              <h2 className="text-[18px] font-bold">{T(`${ROLES[role]?.bn} হিসেবে সাইন ইন`, `Sign in as ${ROLES[role]?.en?.toLowerCase()}`)}</h2>
              <p className="mt-1 text-[13.5px] text-muted">{mode === 'live' ? T('অ্যাকাউন্ট সার্ভারে থাকে।', 'Accounts are kept on the server.') : T('এই সার্ভারে ডেটাবেস নেই: অ্যাকাউন্ট এই ব্রাউজারে থাকে।', 'This server has no database: accounts stay in this browser.')}</p>
              <div className="mt-4">{me ? <Button variant="secondary" onClick={logout}><LogOut size={16} />{T('আগে সাইন আউট করুন', 'Sign out first')}</Button> : <PasswordSignIn fixedRole={role} home={pathname} />}</div>
            </Card>
            <div className="min-w-0"><SupplyRolePanel role={role} /></div>
          </div>
        </>
      )}
    </div>
  );
}

// /<role>/papers: the papers the office checks, why each is asked for, and (signed in) the form to give them.
export function RolePapers({ role }) {
  const { T, L } = useStore();
  const { me } = useAccounts();
  const sup = useSupply();
  const f = useFmt();
  const mine = me && me.role === role;
  const list = docsFor(role);
  if (mine && list.length) return <PaperForm accountId={me.id} role={role} papers={sup.st.papers[me.id]?.papers ?? {}} />;
  return (
    <div className="space-y-4">
      <Card className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h1 className="text-[22px] font-bold">{T('যাচাইয়ের কাগজপত্র', 'Papers the office checks')}</h1>
            <p className="mt-1 text-[14px] text-muted">{list.length ? T(`উপজেলা অফিস এগুলো দেখে হ্যাঁ বলে বা কারণসহ ফেরত দেয়। তালিকা যাচাই: ${f.date(CHECKED)}`, `The upazila office looks at each and says yes, or sends it back with a reason. List checked: ${f.date(CHECKED)}`) : T('ব্যাংক শাখার অ্যাকাউন্ট উপজেলা অফিস যাচাই করে; আলাদা কাগজের তালিকা এখনো নেই।', 'The upazila office checks a bank branch’s account; there is no separate paper list yet.')}</p>
          </div>
          <Tags list={['RULE']} />
        </div>
        {list.length > 0 && (
          <ol className="mt-4 grid gap-3 sm:grid-cols-2">
            {list.map((d, i) => {
              const src = SOURCES[d.source];
              return (
                <li key={d.id} className="rounded-2xl bg-white p-4 ring-1 ring-border transition hover:shadow-md" style={{ animation: `fadeUp .45s ${i * 0.05}s both` }}>
                  <p className="flex items-start justify-between gap-2 text-[15px] font-bold"><span>{L(d)}</span>{d.basis === 'law' ? <span className="shrink-0 rounded bg-primary-50 px-1.5 py-0.5 text-[11px] font-bold text-primary-800">{T('আইনে', 'by law')}</span> : <span className="shrink-0 rounded bg-black/[.04] px-1.5 py-0.5 text-[11px] font-bold text-muted">{T('অ্যাগ্রোসের নিয়ম', 'Agros rule')}</span>}</p>
                  {d.help && <p className="mt-1 text-[13px] text-muted">{L(d.help)}</p>}
                  <p className="mt-1.5 text-[12px] text-muted">{[d.expires && T('মেয়াদ আছে', 'has an end date'), d.photo && T('ছবি (শুধু হ্যাশ যায়)', 'photo (only its hash goes)'), d.nid && T('এনআইডি নম্বর', 'NID number')].filter(Boolean).join(' · ')}</p>
                  {src && <a href={src.url} target="_blank" rel="noreferrer" className="mt-1.5 block text-[12px] font-semibold text-primary-800 underline-offset-2 hover:underline">{L(src.title)}</a>}
                </li>
              );
            })}
          </ol>
        )}
        <p className="mt-4 text-[12.5px] text-muted">{T('অফিসের "যাচাই" মানে অফিস দেখানো কাগজ দেখেছে; DAM, BRTA বা এনআইডি অনুবিভাগ নিশ্চিত করেছে এমন নয়।', 'The office’s “checked” means it saw the paper shown; it does not mean DAM, BRTA or the NID wing confirmed it.')}</p>
      </Card>
      <Note>{T('কাগজ দিতে নিজের অ্যাকাউন্টে সাইন ইন করুন।', 'Sign in to your own account to give your papers.')} <Link className="font-bold underline" to={`/${role}`}>{T('সাইন ইন', 'Sign in')}</Link> · <Link className="font-bold underline" to={`/join?role=${role}`}>{T('অ্যাকাউন্ট খুলুন', 'Create an account')}</Link></Note>
    </div>
  );
}

// /<role>/samples: every sample store, driver or branch, to open without an account (DEMO).
export function RoleSamples({ role }) {
  const { T, L } = useStore();
  const sup = useSupply();
  const f = useFmt();
  const r = ROLE_PAGE[role];
  const Icon = r.icon;
  const list = role === 'coldstore' ? sup.stores.filter((x) => x.sample) : role === 'driver' ? sup.drivers.filter((x) => x.sample) : sup.branches;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div><h1 className="text-[22px] font-bold">{T('নমুনা দেখুন', 'See samples')}</h1><p className="text-[14px] text-muted">{T('বানানো নাম ও হিসাব; অ্যাকাউন্ট ছাড়াই খুলে দেখুন। যা বদলাবেন তা শুধু এই ব্রাউজারে।', 'Invented names and figures; open one without an account. What you change stays in this browser.')}</p></div>
        <Tags list={['DEMO']} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((x, i) => (
          <Link key={x.id} to={`/${role}/sample/${x.id}`} className={`surface-card group relative overflow-hidden rounded-2xl p-4 ring-1 ${r.ring} transition duration-300 hover:-translate-y-1 hover:shadow-lg motion-reduce:hover:translate-y-0`} style={{ animation: `fadeUp .4s ${Math.min(i, 12) * 0.04}s both` }}>
            <span className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${r.grad}`} />
            <div className="flex items-start gap-3">
              <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br ${r.grad} text-white shadow-sm transition-transform group-hover:scale-105`}><Icon size={20} /></span>
              <span className="min-w-0">
                <span className="block truncate text-[15px] font-bold">{L(x.name)}</span>
                <span className="block text-[12.5px] text-muted">{L(UPAZILAS[x.upazila]?.name ?? { bn: x.upazila, en: x.upazila })}</span>
              </span>
            </div>
            <p className="mt-3 text-[13px] text-muted">
              {role === 'coldstore' && <>{L(x.owner)} · {f.tonnes(x.capacityKg)}</>}
              {role === 'driver' && <>{L(x.vehicle)} · <span className="font-mono">{x.vehicleReg}</span>{x.online ? <span className="ml-1 font-semibold text-emerald-700">● {T('অনলাইন', 'online')}</span> : <span className="ml-1">○ {T('অফলাইন', 'offline')}</span>}</>}
              {role === 'bank' && <>{T('রাউটিং', 'Routing')} {x.routingNo}</>}
            </p>
          </Link>
        ))}
      </div>
    </div>
  );
}

// /<role>/sample/:id: open a sample; every feature page of the app then shows it until it is closed.
export function RoleSample({ role }) {
  const { id } = useParams();
  const ctx = useOutletContext();
  useEffect(() => { ctx?.view(id); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  return ctx?.sampleId === id ? <Navigate to={`/${role}`} replace /> : null;
}

// /<role>/<feature>: one feature of the app, for the signed-in account's own record or the open sample.
export function RoleFeature({ role, section }) {
  const { T } = useStore();
  const ctx = useOutletContext() ?? {};
  const Desk = ROLE_PAGE[role].desk;
  if (ctx.me) return <Desk me={ctx.me} section={section} />;
  if (ctx.sampleId) return <Desk sampleId={ctx.sampleId} section={section} />;
  return (
    <div className="space-y-4">
      <Card className="p-6 text-center">
        <h1 className="text-[20px] font-bold text-ink">{T('এই পাতা আপনার নিজের অ্যাকাউন্টে চলে', 'This page runs on your own account')}</h1>
        <p className="mt-1 text-[14px] text-muted">{T('সাইন ইন করুন, অথবা নিচের একটি নমুনা খুলে দেখুন।', 'Sign in, or open one of the samples below to look around.')}</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2"><Button to={`/${role}`}>{T('সাইন ইন', 'Sign in')}</Button><Button variant="secondary" to={`/join?role=${role}`}>{T('অ্যাকাউন্ট খুলুন', 'Create an account')}</Button></div>
      </Card>
      <SupplySamples role={role} per={6} />
    </div>
  );
}
