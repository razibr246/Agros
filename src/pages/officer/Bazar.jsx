// Bazar desk for the upazila office (/officer/bazar): the area's hats and bazars, union by union, with the district's
// farm-product prices, and the office's view of the FosolSetu trade. Lives inside the officer layout only.
import { lazy, Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useStore } from '../../store';
import { PageHeader, Segmented } from '../../components/ui';
import { Office } from '../public/Bazar';

const HatBazarPanel = lazy(() => import('../../components/officer/HatBazarPanel'));

export default function OfficerBazar() {
  const { T } = useStore();
  const [params, setParams] = useSearchParams();
  const tabs = [
    { value: 'hats', label: T('হাট-বাজার ও দর', 'Hats, bazars & prices') },
    { value: 'trade', label: T('উপজেলার লেনদেন', 'Upazila trade') },
  ];
  const tab = params.get('tab') === 'trade' ? 'trade' : 'hats';
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={T('অফিসার হাট-বাজার ডেস্ক', 'Officer Bazar Desk')}
        title={T('হাট-বাজার, দাম ও উপজেলার লেনদেন', 'Hats, bazars & upazila trade')}
      />
      <Segmented value={tab} onChange={(v) => setParams(v === 'hats' ? {} : { tab: v }, { replace: true })} options={tabs} />
      {tab === 'hats' ? (
        <Suspense fallback={<p className="py-10 text-center text-muted" role="status">{T('হাট-বাজারের তালিকা আসছে…', 'Loading the market list…')}</p>}>
          <HatBazarPanel />
        </Suspense>
      ) : <Office />}
    </div>
  );
}
