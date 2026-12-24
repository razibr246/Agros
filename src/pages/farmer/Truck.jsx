// ট্রাক ডাকুন: the farmer books a truck for a harvest, ride-app style (components/truck/BookTruck.jsx). The farmer is the
// app's sample farmer (DEMO); the fare is the cited truck rate (RULE); payment is the escrow demo, no money moves.
import { Truck } from 'lucide-react';
import { useStore } from '../../store';
import { PageHeader } from '../../components/ui';
import BookTruck from '../../components/truck/BookTruck';
import RealDrivers from '../../components/truck/RealDrivers';

export default function FarmerTruck() {
  const { T, L, farmer, upazila } = useStore();
  return (
    <div className="space-y-5">
      <PageHeader eyebrow={T('ফসল বাজারে', 'Crop to market')} title={<span className="inline-flex items-center gap-2"><Truck className="text-amber-600" />{T('ট্রাক ডাকুন', 'Book a truck')}</span>}
        subtitle={T('কোথা থেকে কোথায়, কত কেজি — ভাড়ার হিসাব, কাছের যাচাই করা চালক, দর-কষাকষি, এসক্রোতে টাকা, কোডে ডেলিভারি।', 'From where to where, how many kg — the fare, checked drivers nearby, haggle, money in escrow, delivery on a code.')}
        tags={['RULE', 'DEMO']} />
      <RealDrivers role="farmer" show="mine" />
      <BookTruck customer={{ id: farmer.id, role: 'farmer', name: L(farmer.name) }} start={{ upazila: upazila.id, union: farmer.union }} />
      <RealDrivers role="farmer" show="invite" />
    </div>
  );
}
