// The farmer's own account: who they are, where their land is, how they farm, their agriculture office and what they
// have sent so far. The personal part is editable and saved with the rest of the demo state (this browser only);
// address and field details come from "My field", so they are changed there, not here.
import { useState } from 'react';
import { UserRound, MapPin, Sprout, Building2, LifeBuoy, Save, CheckCircle2, Pencil, Phone, ShieldCheck, FileEdit, Trash2, Lock, AlertTriangle, Share2, ShoppingBag, RefreshCw } from 'lucide-react';
import { useStore, demo } from '../../store';
import { usePostHarvest } from '../../context/PostHarvestContext';
import { buildLiveShareText } from '../../engine/farmerMarket';
import { PageHeader, Card, Button, Badge, Note, Tags } from '../../components/ui';
import { IRRIGATION, cropName } from '../../engine/crops';
import { num, bnDigits } from '../../engine/dates';
import { PDPA_LAW_REF, PDPA_PURPOSES, PDPA_PURPOSE_META, RECTIFICATION_SLA_DAYS, checkRectificationSla } from '../../engine/compliance';
import FarmerAvatar from '../../components/brand/FarmerAvatar';

const OWNERSHIP = {
  own: { bn: 'নিজের জমি', en: 'Own land' },
  sharecrop: { bn: 'বর্গা', en: 'Sharecropped' },
  lease: { bn: 'লিজ বা ইজারা', en: 'Leased' },
  mixed: { bn: 'নিজের ও বর্গা দুই-ই', en: 'Own and sharecropped' },
};
const CONTACT = {
  app: { bn: 'অ্যাপে', en: 'In the app' },
  sms: { bn: 'এসএমএসে', en: 'By SMS' },
  call: { bn: 'ফোন করে', en: 'By phone call' },
};

// Bangladeshi mobile number: Bangla or English digits, spaces, dashes and a +880 / 880 prefix are all accepted.
export function cleanMobile(v) {
  const d = String(v ?? '').replace(/[০-৯]/g, (c) => '০১২৩৪৫৬৭৮৯'.indexOf(c)).replace(/[\s-]/g, '').replace(/^\+?880/, '0');
  return { value: d, ok: d === '' || /^01[3-9]\d{8}$/.test(d) };
}

const INPUT = 'mt-1.5 h-11 w-full rounded-xl border border-border bg-white px-3 text-[15px] outline-none focus:border-primary-400 focus:ring-4 focus:ring-primary-50';

function Field({ id, label, hint, children }) {
  return (
    <label htmlFor={id} className="block">
      <span className="text-[14px] font-semibold text-ink">{label}</span>
      {hint && <span className="ml-1 text-[13px] text-muted">{hint}</span>}
      {children}
    </label>
  );
}

function Rows({ rows }) {
  return (
    <dl className="mt-3 divide-y divide-border text-[15px]">
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-3 py-2.5"><dt className="text-muted">{k}</dt><dd className="text-right font-semibold">{v}</dd></div>
      ))}
    </dl>
  );
}

// Keyed by farmer, so switching account starts the form from that farmer's saved details.
export default function ProfilePage() {
  const { farmer } = useStore();
  return <Profile key={farmer.id} />;
}

function Profile() {
  const { s, dispatch, T, L, toast, farmer, profile, upazila, chosen, confirmedPlan, landConfirmed, myAdvisories, pdpaConsent, rectifications, erasureReceipts } = useStore();
  const lang = s.lang;
  const base = demo.farmers.find((f) => f.id === farmer.id) ?? farmer; // or the signed-in farmer's own record
  const empty = { nameBn: base.name.bn, nameEn: base.name.en, mobile: '', guardian: '', card: '', ownership: 'own', years: '', household: '', contact: 'app' };
  const [form, setForm] = useState({ ...empty, ...profile });
  const [rectField, setRectField] = useState('land_area');
  const [rectValue, setRectValue] = useState('');
  const [rectReason, setRectReason] = useState('');
  const [confirmErase, setConfirmErase] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const mobile = cleanMobile(form.mobile);
  const dirty = Object.keys(empty).some((k) => String(form[k] ?? '') !== String({ ...empty, ...profile }[k] ?? ''));
  const save = (e) => {
    e.preventDefault();
    if (!mobile.ok) return;
    dispatch({ type: 'setProfile', id: farmer.id, profile: { ...form, nameBn: form.nameBn.trim() || base.name.bn, nameEn: form.nameEn.trim() || base.name.en, mobile: mobile.value } });
    toast('প্রোফাইল সংরক্ষণ করা হয়েছে', 'Profile saved');
  };

  const submitRectification = (e) => {
    e.preventDefault();
    if (!rectValue.trim()) return;
    dispatch({
      type: 'pdpaRequestRectification',
      request: {
        field: rectField,
        currentValue: rectField === 'land_area' ? `${farmer.area_dec} dec` : rectField === 'mobile' ? (profile.mobile || 'none') : L(farmer.name),
        requestedValue: rectValue.trim(),
        reason: rectReason.trim() || 'farmer_profile_update',
      },
    });
    setRectValue('');
    setRectReason('');
    toast('৩০ দিনের তথ্য সংশোধনের অনুরোধ জমা হয়েছে', '30-day data rectification request submitted');
  };

  const runErasure = () => {
    dispatch({ type: 'pdpaErase', farmerId: farmer.id, reason: 'self_service_erasure' });
    setConfirmErase(false);
  };

  const u = demo.unions.find((x) => x.id === farmer.union);
  const mine = s.requests.filter((r) => r.farmerId === farmer.id);
  const openReq = mine.filter((r) => r.status === 'open' || r.status === 'need_info').length;
  const bigha = farmer.area_dec / 33;
  const { lots = [], farmerProfiles = [], toggleFarmerCallAvailability, syncOfflineQueue, offlineQueueCount = 0 } = usePostHarvest() || {};
  const marketProfile = farmerProfiles.find((p) => p.upazilaId === upazila.id) || farmerProfiles[0];
  const marketLots = lots.filter((l) => l.upazilaId === upazila.id && l.quantityKg > 0);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const syncProfileAndLots = async () => {
    if (!mobile.ok) return;
    dispatch({ type: 'setProfile', id: farmer.id, profile: { ...form, nameBn: form.nameBn.trim() || base.name.bn, nameEn: form.nameEn.trim() || base.name.en, mobile: mobile.value } });
    await syncOfflineQueue?.();
    setLastSyncedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    toast('প্রোফাইল ও ফসল ক্রেতা বাজারে সিঙ্ক হয়েছে', 'Profile & harvest lots synced to Buyer Market');
  };

  return (
    <div>
      <PageHeader eyebrow={T('আমার অ্যাকাউন্ট', 'My account')} title={T('আমার প্রোফাইল', 'My profile')}
        subtitle={T('আপনার নাম, যোগাযোগ, জমি আর কৃষি অফিসের সব তথ্য এক জায়গায়। নিজের তথ্য বদলে "সংরক্ষণ করুন" চাপুন।', 'Your name, contact, land and agriculture office in one place. Change your details and press "Save".')} />

      <Card data-tour="pf-top" className="mb-6 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
        <FarmerAvatar id={farmer.id} size={64} rounded="rounded-2xl" fallback={<span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-primary-100 text-[28px] font-bold text-primary-800">{L(farmer.name).slice(0, 1)}</span>} />
        <div className="min-w-0 flex-1">
          <h2 className="text-[24px] font-bold leading-tight">{L(farmer.name)}</h2>
          <p className="mt-1 flex items-start gap-1.5 text-[14.5px] text-muted"><MapPin size={15} className="mt-0.5 shrink-0 text-primary-600" />
            {T(`গ্রাম ${farmer.villageBn}, ${u.full.bn}, ${upazila.name.bn} উপজেলা, ${upazila.district.bn} জেলা, ${upazila.division.bn} বিভাগ`, `${farmer.village} village, ${u.full.en}, ${upazila.name.en} upazila, ${upazila.district.en} district, ${upazila.division.en} division`)}</p>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {profile.mobile ? <Badge><Phone size={12} />{lang === 'bn' ? bnDigits(profile.mobile) : profile.mobile}</Badge> : <Badge tone="amber">{T('মোবাইল নম্বর দেওয়া হয়নি', 'No mobile number yet')}</Badge>}
            {landConfirmed ? <Badge><CheckCircle2 size={12} />{T('জমি নিশ্চিত', 'Field confirmed')}</Badge> : <Badge tone="amber">{T('জমি নিশ্চিত হয়নি', 'Field not confirmed')}</Badge>}
            <Badge tone="slate">{T(`কৃষক নম্বর ${farmer.id}`, `Farmer ID ${farmer.id}`)}</Badge>
          </div>
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
        <Card data-tour="pf-form" className="p-5 sm:p-6">
          <h2 className="flex items-center gap-2 text-[20px] font-bold"><UserRound size={19} className="text-primary-600" />{T('ব্যক্তিগত তথ্য', 'Personal details')}</h2>
          <form onSubmit={save} className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field id="pf-bn" label={T('নাম (বাংলায়)', 'Name (Bangla)')}><input id="pf-bn" value={form.nameBn} onChange={set('nameBn')} className={INPUT} autoComplete="name" /></Field>
            <Field id="pf-en" label={T('নাম (ইংরেজিতে)', 'Name (English)')}><input id="pf-en" value={form.nameEn} onChange={set('nameEn')} className={INPUT} lang="en" /></Field>
            <Field id="pf-mobile" label={T('মোবাইল নম্বর', 'Mobile number')}>
              <input id="pf-mobile" type="tel" inputMode="tel" value={form.mobile} onChange={set('mobile')} placeholder={T('০১XXXXXXXXX', '01XXXXXXXXX')} className={`${INPUT} ${mobile.ok ? '' : '!border-red-400'}`} aria-invalid={!mobile.ok} aria-describedby="pf-mobile-msg" autoComplete="tel" />
              {!mobile.ok && <span id="pf-mobile-msg" className="mt-1 block text-[13px] text-red-700">{T('১১ অঙ্কের নম্বর দিন, ০১ দিয়ে শুরু (যেমন ০১৭১২৩৪৫৬৭৮)।', 'Enter 11 digits starting with 01 (for example 01712345678).')}</span>}
            </Field>
            <Field id="pf-guardian" label={T('পিতা বা স্বামীর নাম', 'Father’s or husband’s name')} hint={T('(ইচ্ছা হলে)', '(optional)')}><input id="pf-guardian" value={form.guardian} onChange={set('guardian')} className={INPUT} /></Field>
            <Field id="pf-card" label={T('কৃষি উপকরণ সহায়তা কার্ড নম্বর', 'Agri input card number')} hint={T('(থাকলে)', '(if any)')}><input id="pf-card" value={form.card} onChange={set('card')} className={INPUT} /></Field>
            <Field id="pf-own" label={T('জমির মালিকানা', 'Land tenure')}>
              <select id="pf-own" value={form.ownership} onChange={set('ownership')} className={INPUT}>{Object.entries(OWNERSHIP).map(([k, v]) => <option key={k} value={k}>{L(v)}</option>)}</select>
            </Field>
            <Field id="pf-years" label={T('কত বছর চাষ করছেন', 'Years farming')}><input id="pf-years" type="number" inputMode="numeric" min="0" max="80" value={form.years} onChange={set('years')} className={INPUT} /></Field>
            <Field id="pf-house" label={T('পরিবারের সদস্য', 'People in the household')}><input id="pf-house" type="number" inputMode="numeric" min="1" max="30" value={form.household} onChange={set('household')} className={INPUT} /></Field>
            <Field id="pf-contact" label={T('কর্মকর্তা কীভাবে জানাবেন', 'How the officer should reach you')}>
              <select id="pf-contact" value={form.contact} onChange={set('contact')} className={INPUT}>{Object.entries(CONTACT).map(([k, v]) => <option key={k} value={k}>{L(v)}</option>)}</select>
            </Field>
            <div className="flex flex-wrap items-end gap-3 sm:col-span-2">
              <Button type="submit" disabled={!dirty || !mobile.ok} className="disabled:opacity-50"><Save size={16} />{T('সংরক্ষণ করুন', 'Save')}</Button>
              {profile.savedAt && !dirty && <span className="flex items-center gap-1.5 text-[13.5px] text-primary-700"><CheckCircle2 size={15} />{T('সব তথ্য সংরক্ষিত', 'Everything is saved')}</span>}
            </div>
          </form>
          <Note className="mt-4">{T('এই নমুনায় তথ্য শুধু এই ব্রাউজারে সংরক্ষিত থাকে; কোথাও পাঠানো হয় না। "নমুনা আবার শুরু করুন" চাপলে মুছে যাবে।', 'In this demo the details are kept in this browser only and are not sent anywhere. "Restart the demo" clears them.')}</Note>
        </Card>

        <div className="space-y-6">
          {marketProfile && (
            <Card className="p-5 sm:p-6 border-primary-200 bg-primary-50/40 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-[18px] font-bold text-ink">
                  <ShoppingBag size={18} className="text-primary-700" />
                  {T('লাইভ ফসল শেয়ার ও কল প্রাপ্যতা', 'Live Stock Share & Call Status')}
                </h2>
                <button
                  type="button"
                  onClick={() => toggleFarmerCallAvailability?.(marketProfile.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-bold cursor-pointer ${
                    marketProfile.callAvailable ? 'bg-emerald-700 text-white' : 'bg-white border border-border text-ink'
                  }`}
                >
                  <Phone size={12} />
                  {marketProfile.callAvailable ? T('কল চালু আছে', 'Call Ready: ON') : T('কল বন্ধ আছে', 'Call Ready: OFF')}
                </button>
              </div>
              <p className="text-[13px] text-muted">
                {T(
                  `${upazila.district.bn} জেলা · ${upazila.name.bn} উপজেলায় আপনার ${num(marketLots.length, 'bn')}টি লাইভ লট আছে।`,
                  `You have ${marketLots.length} live lot(s) in ${upazila.name.en}, ${upazila.district.en}.`,
                )}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  onClick={syncProfileAndLots}
                  variant="secondary"
                  className="!py-2 text-[12.5px]"
                >
                  <RefreshCw size={14} />{T(`মার্কেটে সিঙ্ক করুন${offlineQueueCount ? ` (${num(offlineQueueCount, 'bn')})` : ''}`, `Sync to Market${offlineQueueCount ? ` (${offlineQueueCount})` : ''}`)}
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    const text = buildLiveShareText(marketProfile, marketLots, lang);
                    navigator.clipboard?.writeText(text);
                    toast('লাইভ মজুদের তথ্য কপি হয়েছে', 'Live farm stock copied for sharing');
                  }}
                  className="!py-2 text-[12.5px]"
                >
                  <Share2 size={14} />{T('লাইভ মজুদ শেয়ার করুন', 'Share Live Stock')}
                </Button>
                <Button to="/buyer" variant="secondary" className="!py-2 text-[12.5px]">
                  {T('ক্রেতা বাজার দেখুন', 'Open Buyer Market')}
                </Button>
              </div>
              {lastSyncedAt && (
                <p className="text-[12px] font-semibold text-emerald-700">
                  {T(`সর্বশেষ সিঙ্ক: ${lastSyncedAt} · ক্রেতা বাজারে সক্রিয়`, `Last synced at ${lastSyncedAt} · Active on Buyer Market`)}
                </p>
              )}
            </Card>
          )}
          <Card className="p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-[20px] font-bold"><MapPin size={19} className="text-primary-600" />{T('ঠিকানা', 'Address')}</h2>
              <Button to="/farmer/farm" variant="ghost" className="!h-9 !px-2 text-[13.5px]"><Pencil size={14} />{T('জমি থেকে বদলান', 'Change via My field')}</Button>
            </div>
            <Rows rows={[
              [T('গ্রাম', 'Village'), lang === 'bn' ? farmer.villageBn : farmer.village],
              [T('ইউনিয়ন', 'Union'), L(u.full)],
              [T('উপজেলা', 'Upazila'), L(upazila.name)],
              [T('জেলা', 'District'), L(upazila.district)],
              [T('বিভাগ', 'Division'), L(upazila.division)],
            ]} />
          </Card>

          <Card data-tour="pf-land" className="p-5 sm:p-6">
            <h2 className="flex items-center gap-2 text-[20px] font-bold"><Sprout size={19} className="text-primary-600" />{T('জমি ও চাষ', 'Land and farming')}</h2>
            <Rows rows={[
              [T('জমির মাপ', 'Field size'), T(`${num(farmer.area_dec, 'bn')} শতক (${num(bigha, 'bn', { dp: 1 })} বিঘা)`, `${farmer.area_dec} decimal (${num(bigha, 'en', { dp: 1 })} bigha)`)],
              [T('জমির মালিকানা', 'Land tenure'), L(OWNERSHIP[profile.ownership ?? 'own'])],
              [T('গত রবিতে', 'Last Rabi'), cropName(farmer.last_crop, lang)],
              [T('সেচ', 'Irrigation'), L(IRRIGATION[farmer.irrigation])],
              [T('এই মৌসুমের ফসল', 'This season'), `${L(chosen.crop.name)} · ${confirmedPlan ? T('পরিকল্পনা পাকা', 'plan confirmed') : T('পাকা হয়নি', 'not confirmed')}`],
            ]} />
          </Card>

          <Card data-tour="pf-office" className="p-5 sm:p-6">
            <h2 className="flex items-center gap-2 text-[20px] font-bold"><Building2 size={19} className="text-primary-600" />{T('আমার কৃষি অফিস', 'My agriculture office')}</h2>
            <Rows rows={[
              [T('উপজেলা কৃষি অফিসার', 'Upazila agriculture officer'), L(upazila.officer)],
              [T('অফিস', 'Office'), T(`${upazila.name.bn} উপজেলা কৃষি অফিস, ${upazila.district.bn}`, `${upazila.name.en} upazila agriculture office, ${upazila.district.en}`)],
              [T('জানানোর উপায়', 'Contact by'), L(CONTACT[profile.contact ?? 'app'])],
            ]} />
          </Card>

          <Card data-tour="pf-reqs" className="p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-[20px] font-bold"><LifeBuoy size={19} className="text-primary-600" />{T('আমার অনুরোধ ও বার্তা', 'My requests and messages')}</h2>
              <Button to="/farmer/help" variant="ghost" className="!h-9 !px-2 text-[13.5px]">{T('দেখুন', 'Open')}</Button>
            </div>
            <Rows rows={[
              [T('পাঠানো অনুরোধ', 'Requests sent'), num(mine.length, lang)],
              [T('উত্তরের অপেক্ষায়', 'Waiting for a reply'), num(openReq, lang)],
              [T('কর্মকর্তার বার্তা', 'Messages from the officer'), num(myAdvisories.length, lang)],
            ]} />
          </Card>
        </div>
      </div>

      {/* BD Personal Data Protection Act 2026 (Law 63) Governance Console */}
      <Card className="mt-6 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-[20px] font-bold text-ink">
              <ShieldCheck size={20} className="text-primary-700" />
              {T('তথ্য সুরক্ষা ও সম্মতি (BD PDPA 2026 · Law 63)', 'Data Privacy & Consent (BD PDPA 2026 · Law 63)')}
            </h2>
            <p className="mt-0.5 text-[13.5px] text-muted">
              {T('পরামর্শ, বিমা ও কার্বন dMRV-এর জন্য আলাদা সম্মতি দিন বা যেকোনো সময় প্রত্যাহার করুন। ৩০ দিনের মধ্যে তথ্য সংশোধন ও নিজেই সব ব্যক্তিগত তথ্য মুছে ফেলার (Right to Erasure) অধিকার রয়েছে।', 'Manage separate revocable consents for advisory, insurance, and carbon dMRV, submit a 30-day rectification request, or exercise your self-service Right to Erasure.')}
            </p>
          </div>
          <Tags list={['RULE', 'RECORD']} />
        </div>

        <div className="mt-4 grid gap-6 lg:grid-cols-2">
          {/* Unbundled Consent Toggles */}
          <div className="rounded-2xl border border-border bg-canvas/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[14.5px] font-bold text-ink">{T('উদ্দেশ্যভিত্তিক সম্মতি (Unbundled Consent)', 'Purpose-by-Purpose Consent')}</span>
              <Badge tone={pdpaConsent?.erased ? 'red' : pdpaConsent?.onboardingAccepted && !pdpaConsent?.revoked ? 'green' : 'amber'}>
                {pdpaConsent?.erased
                  ? T('তথ্য মুছে ফেলা হয়েছে', 'Erased')
                  : pdpaConsent?.onboardingAccepted && !pdpaConsent?.revoked
                    ? T('অনবোর্ডিং সম্মতি সক্রিয়', 'Onboarding Active')
                    : T('সম্মতি প্রত্যাহার/বন্ধ', 'Revoked / Inactive')}
              </Badge>
            </div>

            <div className="mt-3 space-y-2">
              {PDPA_PURPOSES.map((purpose) => {
                const enabled = Boolean(pdpaConsent?.onboardingAccepted && !pdpaConsent?.revoked && !pdpaConsent?.erased && pdpaConsent?.purposes?.[purpose]);
                const disabled = Boolean(pdpaConsent?.erased || !pdpaConsent?.onboardingAccepted || pdpaConsent?.revoked);
                return (
                  <div key={purpose} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-white p-3">
                    <div className="min-w-0">
                      <div className="text-[14px] font-semibold text-ink">{L(PDPA_PURPOSE_META[purpose])}</div>
                      <div className="text-[11.5px] text-muted">{PDPA_LAW_REF} · {purpose}</div>
                    </div>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => dispatch({ type: 'pdpaTogglePurpose', purpose, enabled: !enabled })}
                      aria-pressed={enabled}
                      className={`min-h-[48px] shrink-0 rounded-xl px-4 py-2 text-[13px] font-bold transition disabled:opacity-45 cursor-pointer ${enabled ? 'bg-emerald-600 text-white hover:bg-emerald-700' : 'border border-border bg-canvas text-ink hover:bg-primary-50'}`}
                    >
                      {enabled ? T('চালু ✓', 'ON ✓') : T('বন্ধ', 'OFF')}
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              {(!pdpaConsent?.onboardingAccepted || pdpaConsent?.revoked) && !pdpaConsent?.erased && (
                <Button onClick={() => dispatch({ type: 'pdpaAcceptOnboarding', purposes: { advisory: true } })} className="min-h-[48px]">
                  <CheckCircle2 size={16} />{T('অনবোর্ডিং সম্মতি পুনরায় দিন', 'Grant Onboarding Consent')}
                </Button>
              )}
              {pdpaConsent?.onboardingAccepted && !pdpaConsent?.revoked && !pdpaConsent?.erased && (
                <Button variant="secondary" onClick={() => dispatch({ type: 'pdpaRevoke', reason: 'farmer_profile_revoke' })} className="min-h-[48px]">
                  <Lock size={16} />{T('সব সম্মতি প্রত্যাহার করুন', 'Revoke All Consent')}
                </Button>
              )}
            </div>
          </div>

          {/* 30-day Rectification Request + Right to Erasure */}
          <div className="space-y-4">
            <form onSubmit={submitRectification} className="rounded-2xl border border-border bg-canvas/70 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[14.5px] font-bold text-ink">
                  <FileEdit size={16} className="text-primary-700" />
                  {T(`তথ্য সংশোধন অনুরোধ (${bnDigits(RECTIFICATION_SLA_DAYS)} দিনের SLA)`, `Rectification Request (${RECTIFICATION_SLA_DAYS}-Day SLA)`)}
                </span>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <select value={rectField} onChange={(e) => setRectField(e.target.value)} className="min-h-[48px] rounded-xl border border-border bg-white px-3 text-[13.5px] font-semibold">
                  <option value="land_area">{T('জমির মাপ (শতাংশ)', 'Field size (decimal)')}</option>
                  <option value="name">{T('কৃষকের নাম', 'Farmer name')}</option>
                  <option value="mobile">{T('মোবাইল নম্বর', 'Mobile number')}</option>
                  <option value="crop_history">{T('আগের ফসল', 'Crop history')}</option>
                </select>
                <input
                  value={rectValue}
                  onChange={(e) => setRectValue(e.target.value)}
                  placeholder={T('সঠিক মান লিখুন', 'Requested corrected value')}
                  className="min-h-[48px] rounded-xl border border-border bg-white px-3 text-[13.5px]"
                />
              </div>
              <input
                value={rectReason}
                onChange={(e) => setRectReason(e.target.value)}
                placeholder={T('সংশোধনের কারণ (ঐচ্ছিক)', 'Reason for correction (optional)')}
                className="min-h-[48px] w-full rounded-xl border border-border bg-white px-3 text-[13.5px]"
              />
              <Button type="submit" disabled={!rectValue.trim()} className="min-h-[48px]">
                {T('সংশোধন অনুরোধ পাঠান', 'Submit 30-Day Rectification')}
              </Button>
              {rectifications.length > 0 && (
                <ul className="mt-2 space-y-1.5 text-[12.5px]">
                  {rectifications.slice(0, 3).map((r) => {
                    const sla = checkRectificationSla(r);
                    return (
                      <li key={r.id} className="rounded-xl border border-border bg-white px-3 py-2">
                        <div className="flex justify-between font-bold">
                          <span>{r.field}: {String(r.requestedValue)}</span>
                          <span className="text-primary-700">{r.status} · {T(`বাকি ${num(sla.daysRemaining ?? 30, 'bn', { dp: 0 })} দিন`, `${sla.daysRemaining ?? 30}d SLA left`)}</span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </form>

            {/* Self-service Right to Erasure */}
            <div className="rounded-2xl border border-red-200 bg-red-50/70 p-4">
              <div className="flex items-center gap-2 font-bold text-red-900">
                <AlertTriangle size={17} />
                {T('ব্যক্তিগত তথ্য মুছে ফেলার অধিকার (Right to Erasure)', 'Right to Erasure (BD PDPA Law 63)')}
              </div>
              <p className="mt-1 text-[13px] leading-5 text-red-900/90">
                {T('চাপলে আপনার নাম, ফোন, প্রোফাইল, জমির অবস্থান ও মাটি পরীক্ষার ব্যক্তিগত তথ্য মুছে যাবে এবং একটি বেনামী রসিদ (Erasure Receipt) তৈরি হবে।', 'Permanently wipes PII (profile, pin/boundary overrides, soil tests, logs) on this browser and issues an anonymized compliance receipt.')}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {!confirmErase ? (
                  <Button variant="danger" onClick={() => setConfirmErase(true)} className="min-h-[48px]">
                    <Trash2 size={16} />{T('সব ব্যক্তিগত তথ্য মুছুন', 'Erase My Personal Data')}
                  </Button>
                ) : (
                  <>
                    <Button variant="danger" onClick={runErasure} className="min-h-[48px]">
                      <Trash2 size={16} />{T('নিশ্চিত করুন: এখনই মুছে ফেলুন', 'Confirm Wipe Now')}
                    </Button>
                    <Button variant="secondary" onClick={() => setConfirmErase(false)} className="min-h-[48px]">
                      {T('বাতিল', 'Cancel')}
                    </Button>
                  </>
                )}
              </div>
              {erasureReceipts.length > 0 && (
                <Note tone="ok" className="mt-3">
                  <div className="font-bold">{T('সর্বশেষ তথ্য মোছার রসিদ (Anonymized Receipt)', 'Latest Erasure Receipt')}</div>
                  <div className="text-[12px] font-mono mt-0.5">
                    {erasureReceipts[0].receiptId} · {erasureReceipts[0].erasedAt} · piiRemaining: {String(erasureReceipts[0].piiRemaining)}
                  </div>
                </Note>
              )}
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
