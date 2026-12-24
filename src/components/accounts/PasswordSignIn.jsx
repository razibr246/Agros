// Sign in with a mobile number and password (accounts/AccountsProvider), or set a new password with a code sent to the
// phone. `role` comes from the page (the picker on /login, or a role's own page), so the form never asks it again.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, UserPlus, LogOut, Clock3, ChevronLeft } from 'lucide-react';
import { Input, Button, Note } from '../ui';
import { useStore } from '../../store';
import { useAccounts } from '../../accounts/AccountsProvider';
import { ROLES, STATUS, SIGNUP_ROLES, normalisePhone, passwordCheck, PASSWORD_PROBLEM, PASSWORD_MIN } from '../../engine/accounts';
import { ModeNote, HOME_OF, APPOINTED, landingFor } from './roleUi';
import OtpBox from './OtpBox';

export { HOME_OF };

export function PasswordInput({ value, onChange, autoComplete = 'current-password', ...rest }) {
  const { T } = useStore();
  const [show, setShow] = useState(false);
  return (
    <span className="relative block">
      <Input type={show ? 'text' : 'password'} value={value} onChange={onChange} autoComplete={autoComplete} className="!h-12 pr-12" {...rest} />
      <button type="button" onClick={() => setShow(!show)} aria-pressed={show} aria-label={show ? T('পাসওয়ার্ড লুকান', 'Hide password') : T('পাসওয়ার্ড দেখান', 'Show password')} className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-r-xl text-muted hover:text-ink focus-visible:ring-2 focus-visible:ring-primary-600">{show ? <EyeOff size={18} /> : <Eye size={18} />}</button>
    </span>
  );
}

// fixedRole + home: a role page (/coldstore, /driver, /bank, /seller) signs in only that role and stays on its page.
export default function PasswordSignIn({ role: picked = 'farmer', fixedRole = null, home = null } = {}) {
  const { T, L } = useStore();
  const { login, logout, me, mode } = useAccounts();
  const navigate = useNavigate();
  const role = fixedRole ?? picked;
  const [f, setF] = useState({ phone: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [forgot, setForgot] = useState(false);
  const name = (k) => L(ROLES[k] ?? APPOINTED[k] ?? { bn: k, en: k });
  const canJoin = SIGNUP_ROLES.includes(role);

  if (me) {
    return (
      <div className="rounded-2xl border border-primary-200 bg-white p-5">
        <p className="text-[17px] font-bold">{T(`${me.name}, আপনি সাইন ইন আছেন`, `${me.name}, you are signed in`)}</p>
        <p className="text-[14px] text-muted">{name(me.role)}</p>
        {me.status !== 'active' && <Note tone="gold" className="mt-3"><span className="inline-flex items-center gap-1.5"><Clock3 size={15} />{L(STATUS[me.status])}</span></Note>}
        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={() => navigate(me.status === 'active' && home ? home : landingFor(me))}>{me.status === 'active' ? T('আমার কাজের পাতায় যান', 'Go to my work page') : T('আবেদনের অবস্থা দেখুন', 'See my application')}</Button>
          <Button variant="secondary" onClick={logout}><LogOut size={16} />{T('সাইন আউট', 'Sign out')}</Button>
        </div>
      </div>
    );
  }
  if (forgot) return <Reset role={role} phone={f.phone} onBack={(phone) => { setForgot(false); if (phone) setF({ phone, password: '' }); }} />;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setErr(null);
    const r = await login({ ...f, role });
    setBusy(false);
    if (r.ok) navigate(r.account.status === 'active' && home ? home : landingFor(r.account));
    else setErr(r);
  };

  return (
    <form onSubmit={submit} className="space-y-3.5 rounded-2xl border border-primary-200 bg-white p-5" aria-label={T('সাইন ইন', 'Sign in')}>
      <label className="block">
        <span className="mb-1 block text-[14.5px] font-semibold">{T('মোবাইল নম্বর', 'Mobile number')}</span>
        <Input value={f.phone} onChange={(e) => setF((p) => ({ ...p, phone: e.target.value }))} inputMode="tel" autoComplete="username" placeholder="01XXXXXXXXX" className="!h-12 text-[17px]" required />
      </label>
      <div>
        <div className="mb-1 flex items-end justify-between gap-3">
          <label htmlFor="signin-pw" className="text-[14.5px] font-semibold">{T('পাসওয়ার্ড', 'Password')}</label>
          {mode === 'live' && <button type="button" onClick={() => setForgot(true)} className="min-h-8 text-[13.5px] font-semibold text-primary-800 underline">{T('পাসওয়ার্ড ভুলে গেছি', 'Forgot password')}</button>}
        </div>
        <PasswordInput id="signin-pw" value={f.password} onChange={(e) => setF((p) => ({ ...p, password: e.target.value }))} required />
      </div>
      {err && (
        <Note tone="warn">
          {L(err.message ?? { bn: 'সাইন ইন হয়নি', en: 'Could not sign in' })}
          {err.note && <span className="mt-1 block font-semibold">“{err.note}”</span>}
          {err.status === 403 && canJoin && <Link to={`/join?role=${role}&again=1`} className="mt-1 block font-bold underline">{T('ঠিক করে আবার পাঠান', 'Fix it and send it again')}</Link>}
        </Note>
      )}
      <Button type="submit" loading={busy} className="!h-12 w-full text-[16px]">{T('সাইন ইন', 'Sign in')}</Button>
      {canJoin ? (
        <Link to={`/join?role=${role}`} className="flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 border-dashed border-primary-300 px-3 text-center text-[15px] font-bold text-primary-800 transition hover:bg-primary-50"><UserPlus size={18} />{T(`নতুন ${ROLES[role].bn} অ্যাকাউন্ট খুলুন`, `Open a new ${ROLES[role].en.toLowerCase()} account`)}</Link>
      ) : (
        <p className="rounded-xl bg-paper px-3.5 py-2.5 text-[13.5px] leading-6 text-ink/80 ring-1 ring-border">{T('কর্মকর্তা ও প্রশাসকের অ্যাকাউন্ট নিয়োগের পর তৈরি হয়, এখানে খোলা যায় না। প্রথমবার "পাসওয়ার্ড ভুলে গেছি" চেপে নিজের মোবাইলে কোড নিয়ে পাসওয়ার্ড দিন।', 'Officer and admin accounts are made on appointment and cannot be opened here. The first time, tap "Forgot password" and set one with a code sent to your own phone.')}</p>
      )}
      <ModeNote mode={mode} T={T} />
    </form>
  );
}

function Reset({ role, phone: first, onBack }) {
  const { T, L } = useStore();
  const { resetPassword } = useAccounts();
  const [phone, setPhone] = useState(first);
  const [proof, setProof] = useState(null);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [ok, setOk] = useState(false);
  const p = normalisePhone(phone);
  const pw = passwordCheck(password, { phone });
  const proven = proof?.for === p;
  const save = async (e) => {
    e.preventDefault();
    if (!pw.ok) { setErr(L(PASSWORD_PROBLEM[pw.problems[0]])); return; }
    setBusy(true); setErr(null);
    const r = await resetPassword({ role, proof: proof.proof, password });
    setBusy(false);
    if (r.ok) setOk(true); else setErr(r.errors?.password ? L(PASSWORD_PROBLEM[r.errors.password] ?? PASSWORD_PROBLEM.short) : L(r.message));
  };
  return (
    <form onSubmit={save} className="space-y-4 rounded-2xl border border-primary-200 bg-white p-5">
      <button type="button" onClick={() => onBack()} className="inline-flex min-h-8 items-center gap-1 text-[14px] font-semibold text-primary-800"><ChevronLeft size={16} />{T('সাইন ইনে ফিরুন', 'Back to sign in')}</button>
      <h2 className="text-[20px] font-bold">{T('নতুন পাসওয়ার্ড দিন', 'Set a new password')}</h2>
      {ok ? (
        <>
          <Note tone="ok">{T('পাসওয়ার্ড বদলেছে। অন্য সব ফোন থেকে অ্যাকাউন্টটি সাইন আউট হয়ে গেছে।', 'Password changed. The account is now signed out on every other device.')}</Note>
          <Button className="w-full" onClick={() => onBack(phone)}>{T('নতুন পাসওয়ার্ডে সাইন ইন', 'Sign in with the new password')}</Button>
        </>
      ) : (
        <>
          <label className="block"><span className="mb-1 block text-[14.5px] font-semibold">{T('অ্যাকাউন্টের মোবাইল নম্বর', 'The account’s mobile number')}</span><Input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="tel" placeholder="01XXXXXXXXX" className="!h-12 text-[17px]" /></label>
          <OtpBox value={p ?? ''} valid={!!p} purpose="reset" proof={proof} onProof={setProof} />
          {proven && (
            <label className="block"><span className="mb-1 block text-[14.5px] font-semibold">{T(`নতুন পাসওয়ার্ড (কমপক্ষে ${PASSWORD_MIN} অক্ষর)`, `New password (${PASSWORD_MIN} characters or more)`)}</span><PasswordInput value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" /></label>
          )}
          {err && <Note tone="warn">{err}</Note>}
          {proven && <Button type="submit" loading={busy} className="w-full">{T('পাসওয়ার্ড বদলান', 'Change password')}</Button>}
        </>
      )}
    </form>
  );
}
