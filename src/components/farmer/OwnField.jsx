// A signed-in farmer's own field: the line that says a sample field is on the pages until they mark theirs, and the
// form on My field. Saving is in map/LandPicker.jsx (mode "own"); the rules are in engine/ownField.js.
import { lazy, Suspense, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { MapPinned, Trash2 } from 'lucide-react';
import { useStore } from '../../store';
import { Button, Card, Tags } from '../ui';
import { useAccounts } from '../../accounts/AccountsProvider';
import LandPicker from '../map/LandPicker';
import { useSignedInFarmer } from '../../accounts/useSignedInFarmer';
import { fieldUpazila } from '../../engine/ownField';
import { upazilaName } from '../../engine/upazilaIds';

const HereForecast = lazy(() => import('./HereForecast'));

export function OwnFieldPrompt() {
  const { T, upazila } = useStore();
  const { mine } = useSignedInFarmer();
  const { pathname } = useLocation();
  const can = fieldUpazila(mine?.upazila);
  if (!mine || (can && pathname === '/farmer/farm')) return null;
  return (<>
    <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-[14px] leading-6 text-amber-950" role="status">
      <span className="min-w-0 flex-1 basis-64">{can
        ? T('এই পাতাগুলোয় এখন একটি নমুনা জমি। নিজের জমি চিহ্নিত করলে পরামর্শ আপনার জমি ধরে হবে।', 'These pages show a sample field. Mark your own and the advice will be for your field.')
        : T(`${upazilaName(mine.upazila, 'bn')} উপজেলার আবহাওয়ার রেকর্ড এখনো অ্যাপে নেই, তাই মাঠের পাতাগুলোয় ${upazila.name.bn} উপজেলার একটি নমুনা জমি দেখছেন। এই পরামর্শ নিজের জমিতে লাগাবেন না।`, `There is no climate record for ${upazilaName(mine.upazila, 'en')} upazila in the app yet, so the field pages show a sample field in ${upazila.name.en}. Do not use this advice on your own field.`)}</span>
      {can && <Link to="/farmer/farm" className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg bg-primary-800 px-3.5 font-semibold text-white hover:bg-primary-900"><MapPinned size={16} />{T('নিজের জমি দিন', 'Mark my field')}</Link>}
    </div>
    {!can && ['/farmer', '/farmer/today'].includes(pathname) && <Suspense fallback={null}><HereForecast upazila={mine.upazila} /></Suspense>}
  </>);
}

// Taking an own field out of the account. The main one goes last: plans and records hang on it.
export function RemoveOwnField({ parcel, count }) {
  const { T, toast } = useStore();
  const { sendField } = useAccounts();
  const [ask, setAsk] = useState(false), [busy, setBusy] = useState(false);
  if (parcel.main && count > 1) return <p className="text-[13.5px] text-muted">{T('এটা আপনার প্রধান জমি। মুছতে চাইলে আগে অন্য জমিগুলো মুছুন।', 'This is your main field. To remove it, remove the others first.')}</p>;
  const go = async () => {
    setBusy(true);
    const r = await sendField({ id: parcel.id, remove: true });
    setBusy(false); setAsk(false);
    if (r.ok) toast('জমিটি অ্যাকাউন্ট থেকে মোছা হয়েছে', 'Field removed from your account');
    else toast('মোছা যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।', 'Not removed. Check your connection and try again.');
  };
  return ask ? (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[14px] text-red-900" role="alert">
      <span className="min-w-0 flex-1 basis-60">{T(`"${parcel.name.bn}" আর তার সীমানা মুছে যাবে, আর ফেরানো যাবে না।`, `"${parcel.name.en}" and its boundary will be deleted and cannot be brought back.`)}</span>
      <Button variant="secondary" onClick={() => setAsk(false)} disabled={busy}>{T('না, থাক', 'Keep it')}</Button>
      <Button onClick={go} disabled={busy} className="!bg-red-700 hover:!bg-red-800">{T('মুছুন', 'Delete')}</Button>
    </div>
  ) : <Button variant="ghost" onClick={() => setAsk(true)}><Trash2 size={16} />{T('এই জমি মুছুন', 'Delete this field')}</Button>;
}

export function OwnFieldForm() {
  const { T, upazila } = useStore();
  const { mine } = useSignedInFarmer();
  // The map and villages are the store's upazila, so wait until the layout has moved it to the account's.
  if (!mine || mine.field || fieldUpazila(mine.upazila) !== upazila.id) return null;
  return (
    <Card className="p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-[20px] font-bold">{T('নিজের জমি চিহ্নিত করুন', 'Mark your own field')}</h2>
          <p className="mt-1 max-w-2xl text-[14px] leading-6 text-muted">{T('গ্রামের নাম খুঁজুন, ছবিতে নিজের জমির ওপর পিন বসান, তারপর মাপ, গত ফসল আর সেচের উৎস দিন। নিচে এখনো যা দেখছেন, তা একটি নমুনা জমি।', 'Search your village, put the pin on your field, then give its size, last crop and water source. What you see below is still a sample field.')}</p>
        </div>
        <Tags list={['OWN']} />
      </div>
      <LandPicker key={mine.id} height={420} mode="own" />
    </Card>
  );
}
