// "Create account" for farmers: name, email, mobile (optional), upazila, union, consent. With Auth0 configured the
// person first signs up there (verified email, password or OTP handled by Auth0) and this form adds the farm details;
// without it the account is a demo account kept on this device only, and says so.
import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { useStore } from '../../store';
import { useAuth } from '../../auth/AuthProvider';
import { Button, Input, Select, Note } from '../ui';
import { UPAZILAS } from '../../data/upazilas';
import { UNIONS } from '../../data/demo';
import { LEVELS } from '../../data/stories';
import { validateAccount } from '../../engine/landApplication';
import { useLand } from '../../land/landStore';

export default function CreateAccount({ onDone }) {
  const { T, L } = useStore();
  const auth = useAuth();
  const land = useLand();
  const upzList = LEVELS.map((l) => UPAZILAS[l.upz]).filter(Boolean);
  const [f, setF] = useState({ name: auth.user?.name ?? '', email: auth.user?.email ?? '', phone: '', upazila: upzList[0]?.id ?? '', union: '', consent: false });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value, ...(k === 'upazila' ? { union: '' } : {}) });
  const unions = UNIONS.filter((u) => u.upazila === f.upazila);
  const needsAuth0 = land.live && !auth.isAuthenticated;

  const submit = async (e) => {
    e.preventDefault();
    const v = validateAccount({ ...f, role: 'farmer' }, { upazilas: Object.keys(UPAZILAS), unions: UNIONS });
    setErrors(v.errors);
    if (!v.ok) return;
    setBusy(true);
    const acc = await land.createAccount(v.value);
    setBusy(false);
    if (acc) onDone?.(acc);
  };
  const err = (k) => errors[k] && <span className="mt-1 block text-[12.5px] font-semibold text-red-700" role="alert">{L(errors[k])}</span>;
  const lab = 'block text-[13.5px] font-bold text-ink';

  if (needsAuth0) return (
    <div className="space-y-3">
      <p className="text-[14px] text-muted">{T('প্রথমে নিরাপদ সাইন-আপ করুন (ইমেইল যাচাই হবে), তারপর জমির তথ্য দিন।', 'First sign up securely (your email is verified), then add your farm details.')}</p>
      <Button onClick={() => auth.loginWithRedirect?.({ authorizationParams: { screen_hint: 'signup' } })}><UserPlus size={16} />{T('অ্যাকাউন্ট খুলুন', 'Create account')}</Button>
    </div>
  );
  return (
    <form onSubmit={submit} noValidate className="space-y-3">
      <label className={lab}>{T('পুরো নাম', 'Full name')}<Input value={f.name} onChange={set('name')} autoComplete="name" className="mt-1" />{err('name')}</label>
      <label className={lab}>{T('ইমেইল', 'Email')}<Input type="email" value={f.email} onChange={set('email')} autoComplete="email" className="mt-1" />{err('email')}</label>
      <label className={lab}>{T('মোবাইল নম্বর (ঐচ্ছিক)', 'Mobile number (optional)')}<Input type="tel" inputMode="tel" value={f.phone} onChange={set('phone')} placeholder="01XXXXXXXXX" className="mt-1" />{err('phone')}</label>
      <div className="grid grid-cols-2 gap-3">
        <label className={lab}>{T('উপজেলা', 'Upazila')}<Select value={f.upazila} onChange={set('upazila')} className="mt-1">{upzList.map((u) => <option key={u.id} value={u.id}>{L(u.name)}</option>)}</Select>{err('upazila')}</label>
        <label className={lab}>{T('ইউনিয়ন', 'Union')}<Select value={f.union} onChange={set('union')} className="mt-1"><option value="">{T('বেছে নিন', 'Choose')}</option>{unions.map((u) => <option key={u.id} value={u.id}>{L(u)}</option>)}</Select>{err('union')}</label>
      </div>
      <label className="flex items-start gap-2 text-[13.5px] leading-5"><input type="checkbox" checked={f.consent} onChange={set('consent')} className="mt-0.5 h-4 w-4" />
        <span>{T('আমার নাম, যোগাযোগ ও জমির তথ্য উপজেলা কৃষি অফিস দেখতে পারবে, শুধু আবেদন যাচাইয়ের জন্য।', 'The upazila agriculture office may see my name, contact and field details, only to review my applications.')}</span></label>
      {err('consent')}
      {!land.live && <Note>{T('এটি ডেমো অ্যাকাউন্ট: শুধু এই ফোন/ব্রাউজারে থাকে, কোনো অফিসে যায় না।', 'This is a demo account: it stays on this phone or browser and reaches no office.')}</Note>}
      <Button type="submit" loading={busy} className="w-full"><UserPlus size={16} />{T('অ্যাকাউন্ট খুলুন', 'Create account')}</Button>
    </form>
  );
}
