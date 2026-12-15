// "Sell my crop" on the farmer home (both modes): the planned crop's published price and this month's timing advice
// from engine/sellCrop.js, with one tap into each part of /farmer/sell (?part=<id> scrolls to it).
import { Link } from 'react-router-dom';
import CropPicture from '../CropPicture';
import { Store, Coins, CalendarClock, MapPin, Handshake, Send, ReceiptText, ChevronRight } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Tags } from '../ui';
import Photo from '../Photo';
import { SELL_CROPS, cropMoney, sellTiming } from '../../engine/sellCrop';
import { RABI_CROPS } from '../../engine/crops';
import { num } from '../../engine/dates';

const PARTS = [
  { id: 'worth', icon: Coins, bn: 'কত পাবেন', en: 'What it is worth' },
  { id: 'when', icon: CalendarClock, bn: 'কখন বেচবেন', en: 'When to sell' },
  { id: 'where', icon: MapPin, bn: 'কোথায় বেচবেন', en: 'Where to sell' },
  { id: 'offer', icon: Handshake, bn: 'দর যাচাই', en: 'Check an offer' },
  { id: 'post', icon: Send, bn: 'বিক্রির পোস্ট', en: 'Sale post' },
  { id: 'record', icon: ReceiptText, bn: 'আমার হিসাব', en: 'My record' },
];

export default function SellCropCard({ simple = false }) {
  const { s, T, L, chosen } = useStore();
  const lang = s.lang;
  const planned = chosen?.crop?.id;
  const crop = SELL_CROPS.includes(planned) ? planned : 'boro';
  const money = cropMoney(crop);
  const timing = sellTiming(crop, new Date().getMonth() + 1);
  const cropName = L(RABI_CROPS[crop]?.name ?? { bn: crop, en: crop });
  const advice = {
    hold: T('এখন দাম সাধারণত কম; রেখে দিলে বেশি পেতে পারেন।', 'Prices are usually low now; holding may pay more.'),
    sell_now: T('এ মাসে দাম সাধারণত ভালো।', 'Prices are usually good this month.'),
    sell_fresh: T('পচনশীল; তাজা থাকতে বেচুন।', 'Perishable; sell it fresh.'),
    no_record: T('এ মাসের দামের রেকর্ড নেই।', 'No price record for this month.'),
  }[timing?.advice ?? 'no_record'];

  return (
    <Card className="overflow-hidden p-0" data-tour="dash-sell">
      <div className="grid sm:grid-cols-[220px_1fr]">
        <div className="relative h-36 sm:h-auto"><CropPicture crop={crop} alt={cropName} className="!absolute inset-0" sizes="(min-width: 640px) 220px, 100vw" fallback={<Photo name="seedlings" fill sizes="(min-width: 640px) 220px, 100vw" />} /></div>
        <div className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-[18px] font-bold"><Store size={18} className="text-primary-700" />{T('ফসল বিক্রি', 'Sell my crop')}</h2>
            <Link to="/farmer/sell" className="inline-flex items-center gap-1 rounded-full bg-primary-700 px-3.5 py-1.5 text-[14px] font-bold text-white">{T('খুলুন', 'Open')}<ChevronRight size={15} /></Link>
          </div>
          {money && (
            <p className="mt-2 text-[15px] leading-7">
              {T(`${cropName}: সরকারি দাম ৳${num(money.priceKg, lang, { dp: 1 })}/কেজি, উৎপাদন খরচ ৳${num(money.costKg, lang, { dp: 1 })}/কেজি। `, `${cropName}: published price ৳${num(money.priceKg, lang, { dp: 1 })}/kg, cost of growing ৳${num(money.costKg, lang, { dp: 1 })}/kg. `)}
              <span className="text-muted">{advice}</span> <Tags list={['RECORD', 'RULE']} />
            </p>
          )}
          <div className={`mt-3 grid gap-2 ${simple ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3'}`}>
            {PARTS.map(({ id, icon: Icon, bn, en }) => (
              <Link key={id} to={`/farmer/sell?part=${id}`} className="flex items-center gap-2 rounded-xl bg-primary-50 px-3 py-2 text-[14px] font-semibold text-primary-900 ring-1 ring-primary-100 hover:bg-primary-100">
                <Icon size={16} className="shrink-0 text-primary-700" />{T(bn, en)}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </Card>
  );
}
