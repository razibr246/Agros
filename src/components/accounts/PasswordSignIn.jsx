// Sign in with a mobile number and password (accounts/AccountsProvider). Shown on /login above the sample accounts.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { KeyRound, Eye, EyeOff, UserPlus, LogOut, Clock3 } from 'lucide-react';
import { Input, Select, Button, Note } from '../ui';
import { useStore } from '../../store';
import { useAccounts } from '../../accounts/AccountsProvider';
import { ROLES, STATUS } from '../../engine/accounts';
import { ModeNote } from '../../pages/public/Join';

// Where a signed-in account lands: its own profile (/me) for farmers and buyers, its own desk for the trade roles.
export const HOME_OF = { farmer: '/farmer/sell', buyer: '/bazar', coop: '/desk/coop', coldstore: '/coldstore', driver: '/driver', bank: '/bank', officer: '/officer/accounts', admin: '/officer/accounts' };

// fixedRole: a role page (/coldstore, /driver, /bank) signs in only that role and stays on its page (home).
export default function PasswordSignIn({ fixedRole = null, home = null } = {}) {
  const { T, L } = useStore();
  const { login, logout, me, mode } = useAccounts();
  const navigate = useNavigate();
  const [f, setF] = useState({ role: fixedRole ?? 'farmer', phone: '', password: '' });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const roles = { ...ROLES, ...(mode === 'live' ? { officer: { bn: 'কৃষি কর্মকর্তা', en: 'Agriculture officer' }, admin: { bn: 'প্রশাসক', en: 'Admin' } } : {}) };

  if (me) {
    return (
      <div className="rounded-2xl border border-primary-200 bg-white p-4">
        <p className="text-[15px] font-bold">{T(`${me.name} হিসেবে সাইন ইন`, `Signed in as ${me.name}`)} <span className="font-normal text-muted">· {L(roles[me.role] ?? { bn: me.role, en: me.role })}</span></p>
        {me.status !== 'active' && <Note tone="warn" className="mt-2"><span className="inline-flex items-center gap-1.5"><Clock3 size={15} />{L(STATUS[me.status])}</span></Note>}
        <div className="mt-3 flex flex-wrap gap-2">
          <Button onClick={() => navigate(home ?? HOME_OF[me.role] ?? '/')}>{T('আমার পাতায় যান', 'Go to my page')}</Button>
          <Button variant="secondary" onClick={logout}><LogOut size={16} />{T('সাইন আউট', 'Sign out')}</Button>
        </div>
      </div>
    );
  }

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setErr(null);
    const r = await login(f);
    setBusy(false);
    if (r.ok) navigate(home ?? HOME_OF[r.account.role] ?? '/');
    else setErr(r);
  };

  return (
    <form onSubmit={submit} className="space-y-2.5 rounded-2xl border border-primary-200 bg-white p-4">
      <p className="flex items-center gap-2 text-[16px] font-bold text-primary-900"><KeyRound size={18} />{T('মোবাইল নম্বর ও পাসওয়ার্ড দিয়ে সাইন ইন', 'Sign in with mobile number and password')}</p>
      <div className={`grid gap-2 ${fixedRole ? '' : 'sm:grid-cols-[0.9fr_1.1fr]'}`}>
        {!fixedRole && <Select aria-label={T('আপনি কে', 'Your role')} value={f.role} onChange={(e) => setF((p) => ({ ...p, role: e.target.value }))}>
          {Object.entries(roles).map(([k, r]) => <option key={k} value={k}>{L(r)}</option>)}
        </Select>}
        <Input aria-label={T('মোবাইল নম্বর', 'Mobile number')} value={f.phone} onChange={(e) => setF((p) => ({ ...p, phone: e.target.value }))} inputMode="tel" autoComplete="username" placeholder="01XXXXXXXXX" />
      </div>
      <div className="relative">
        <Input aria-label={T('পাসওয়ার্ড', 'Password')} type={show ? 'text' : 'password'} value={f.password} onChange={(e) => setF((p) => ({ ...p, password: e.target.value }))} autoComplete="current-password" placeholder={T('পাসওয়ার্ড', 'Password')} className="pr-11" />
        <button type="button" onClick={() => setShow(!show)} aria-label={show ? T('পাসওয়ার্ড লুকান', 'Hide password') : T('পাসওয়ার্ড দেখান', 'Show password')} className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted">{show ? <EyeOff size={18} /> : <Eye size={18} />}</button>
      </div>
      {err && <Note tone="warn">{L(err.message ?? { bn: 'সাইন ইন হয়নি', en: 'Could not sign in' })}{err.note ? ` — ${err.note}` : ''}</Note>}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={busy}>{T('সাইন ইন', 'Sign in')}</Button>
        <Link to={fixedRole ? `/join?role=${fixedRole}` : '/join'} className="inline-flex items-center gap-1.5 text-[14px] font-bold text-primary-800 underline"><UserPlus size={16} />{T('নতুন অ্যাকাউন্ট', 'New account')}</Link>
      </div>
      <ModeNote mode={mode} T={T} />
    </form>
  );
}
