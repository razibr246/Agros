// What the account pages share about each kind of person: icon, where they land after sign-in, what to have ready.
import { UserRound, ShoppingBag, Users, Snowflake, Truck, Landmark, Store, ShieldCheck, Building2, Info } from 'lucide-react';

export const ROLE_ICON = { farmer: UserRound, buyer: ShoppingBag, seller: Store, coop: Users, coldstore: Snowflake, driver: Truck, bank: Landmark, officer: ShieldCheck, admin: Building2 };
export const APPOINTED = {
  officer: { bn: 'কৃষি কর্মকর্তা', en: 'Agriculture officer' },
  admin: { bn: 'মন্ত্রণালয় / প্রশাসক', en: 'Ministry / admin' },
};
export const HOME_OF = { farmer: '/farmer', buyer: '/buyer', seller: '/seller', coop: '/desk/coop', coldstore: '/coldstore', driver: '/driver', bank: '/bank', officer: '/officer/accounts', admin: '/admin' };
/** An account the office has not opened yet goes to its own page, which says what is waiting and what to bring. */
export const landingFor = (a) => (a?.status === 'active' ? HOME_OF[a.role] ?? '/me' : '/me');

// What to have in hand before starting, so nobody stops halfway.
export const NEEDS = {
  farmer: [{ bn: 'এনআইডি কার্ড', en: 'NID card' }, { bn: 'মোবাইল ফোন', en: 'Mobile phone' }, { bn: 'জমির খতিয়ান (পর্চা), থাকলে। পরেও দেওয়া যায়', en: 'Land khatian (porcha) if you have it. It can be added later' }],
  buyer: [{ bn: 'এনআইডি কার্ড', en: 'NID card' }, { bn: 'মোবাইল ফোন', en: 'Mobile phone' }, { bn: 'ট্রেড লাইসেন্স', en: 'Trade licence' }],
  seller: [{ bn: 'এনআইডি কার্ড', en: 'NID card' }, { bn: 'মোবাইল ফোন', en: 'Mobile phone' }, { bn: 'ট্রেড লাইসেন্স', en: 'Trade licence' }, { bn: 'বীজ, সার বা বালাইনাশক বেচলে তার নিবন্ধন বা লাইসেন্স', en: 'The registration or licence for seed, fertiliser or pesticide, if you sell them' }],
  coldstore: [{ bn: 'এনআইডি কার্ড', en: 'NID card' }, { bn: 'মোবাইল ফোন', en: 'Mobile phone' }, { bn: 'ডিএএম হিমাগার লাইসেন্স, মেয়াদসহ', en: 'DAM cold-store licence with its expiry date' }, { bn: 'ধারণক্ষমতা (টন)', en: 'Capacity in tonnes' }],
  driver: [{ bn: 'এনআইডি কার্ড', en: 'NID card' }, { bn: 'মোবাইল ফোন', en: 'Mobile phone' }, { bn: 'ড্রাইভিং লাইসেন্স, মেয়াদসহ', en: 'Driving licence with its expiry date' }, { bn: 'গাড়ির নিবন্ধন (ব্লু বুক) ও কত টন নেয়', en: 'Vehicle registration (blue book) and load in tonnes' }],
  bank: [{ bn: 'এনআইডি কার্ড', en: 'NID card' }, { bn: 'মোবাইল ফোন', en: 'Mobile phone' }, { bn: 'শাখার ৯ অঙ্কের রাউটিং নম্বর', en: 'The branch’s 9-digit routing number' }, { bn: 'শাখার অনুমোদন পত্র', en: 'The branch’s authority letter' }],
};

export const STATUS_TONE = { pending: 'bg-amber-100 text-amber-900', active: 'bg-emerald-100 text-emerald-800', rejected: 'bg-red-100 text-red-800', suspended: 'bg-slate-200 text-slate-800' };

export function ModeNote({ mode, T }) {
  if (mode === 'live') return <p className="flex items-start gap-1.5 text-[12.5px] leading-5 text-muted"><ShieldCheck size={14} className="mt-0.5 shrink-0" />{T('তথ্য সুরক্ষিত সার্ভারে থাকে। পাসওয়ার্ড কেউ দেখতে পায় না, আমরাও না।', 'Your details stay on the secure server. Nobody can see your password, not even us.')}</p>;
  return (
    <div className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-[12.5px] leading-5 text-amber-950 ring-1 ring-amber-200">
      <Info size={15} className="mt-0.5 shrink-0" />
      <span>{T('এই সার্ভারে এখনো ডেটাবেস নেই: অ্যাকাউন্ট শুধু এই ব্রাউজারে থাকে (পাসওয়ার্ড নয়, শুধু তার হ্যাশ)।', 'This server has no database yet: the account stays in this browser only (never the password, only a hash of it).')}</span>
    </div>
  );
}
export function FieldErr({ children }) { return children ? <span className="mt-1 block text-[13px] font-semibold text-red-700" role="alert">{children}</span> : null; }
