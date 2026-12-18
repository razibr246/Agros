// Seasonal Bangladesh Crop Calendar (Rabi / Kharif-1 / Kharif-2 filter pills).
// Inspired by Harvestia's Crop Calendar; pairs directly with My Farm Reminders on /farmer/today.
import { useState } from 'react';
import { CalendarDays, Droplets, ShieldAlert } from 'lucide-react';
import { useStore } from '../../store';

const SEASONS = [
  { id: 'all', bn: 'সব মৌসুম', en: 'All seasons' },
  { id: 'rabi', bn: 'রবি (শীত)', en: 'Rabi (Winter)' },
  { id: 'kharif1', bn: 'খরিফ-১', en: 'Kharif-1' },
  { id: 'kharif2', bn: 'খরিফ-২ (আমন)', en: 'Kharif-2 (Aman)' },
];

const CROPS = [
  { id: 'boro', season: 'rabi', name: { bn: 'বোরো ধান', en: 'Boro Rice' }, window: { bn: 'রোপণ: ডিসে–জানু · কাটা: এপ্রি–মে', en: 'Plant: Dec–Jan · Harvest: Apr–May' }, tip: { bn: 'পানি ও মিথেন কমাতে AWD পদ্ধতি অনুসরণ করুন।', en: 'Use AWD irrigation to save water and cut methane.' }, watch: { bn: 'ব্লাস্ট সতর্কতা', en: 'Blast watch' } },
  { id: 'potato', season: 'rabi', name: { bn: 'আলু', en: 'Potato' }, window: { bn: 'বপন: নভে–ডিসে · তোলা: ফেব্রু–মার্চ', en: 'Plant: Nov–Dec · Harvest: Feb–Mar' }, tip: { bn: 'কুয়াশা ও ≥৯০% আর্দ্রতায় (হাটন ক্রাইটেরিয়া) পাতা প্রতিদিন দেখুন।', en: 'Scout daily during fog & ≥90% RH (Hutton Criteria).' }, watch: { bn: 'নাবি ধসা', en: 'Late blight' } },
  { id: 'wheat', season: 'rabi', name: { bn: 'গম', en: 'Wheat' }, window: { bn: 'বপন: নভে · কাটা: মার্চ', en: 'Plant: Nov · Harvest: Mar' }, tip: { bn: 'CRI, কাইচথোড় ও ফুল আসার সময় সেচ নিশ্চিত করুন।', en: 'Irrigate at crown-root, booting, and flowering.' }, watch: null },
  { id: 'mustard', season: 'rabi', name: { bn: 'সরিষা', en: 'Mustard' }, window: { bn: 'বপন: অক্টো–নভে · কাটা: জানু–ফেব্রু', en: 'Plant: Oct–Nov · Harvest: Jan–Feb' }, tip: { bn: 'গরম ও শুষ্ক আবহাওয়ায় জাব পোকার দিকে নজর রাখুন।', en: 'Watch for aphids in warm, dry spells.' }, watch: { bn: 'জাব পোকা', en: 'Aphids' } },
  { id: 'jute', season: 'kharif1', name: { bn: 'পাট', en: 'Jute' }, window: { bn: 'বপন: মার্চ–এপ্রি · কাটা: জুলাই–আগস্ট', en: 'Plant: Mar–Apr · Harvest: Jul–Aug' }, tip: { bn: 'আগাছা দমন ও বৃষ্টির পর জলাবদ্ধতা এড়ান।', en: 'Weed early and avoid prolonged waterlogging.' }, watch: null },
  { id: 'aus', season: 'kharif1', name: { bn: 'আউশ ধান', en: 'Aus Rice' }, window: { bn: 'বপন/রোপণ: মার্চ–এপ্রি · কাটা: জুলাই–আগস্ট', en: 'Plant: Mar–Apr · Harvest: Jul–Aug' }, tip: { bn: 'স্বল্পমেয়াদি জাত ও সুষম সার ব্যবহার করুন।', en: 'Use short-duration varieties and balanced fertilizer.' }, watch: null },
  { id: 'aman', season: 'kharif2', name: { bn: 'আমন ধান', en: 'Aman Rice' }, window: { bn: 'রোপণ: জুলাই–আগস্ট · কাটা: নভে–ডিসে', en: 'Plant: Jul–Aug · Harvest: Nov–Dec' }, tip: { bn: 'বর্ষা শুরুর রাডার তারিখ মেনে বীজতলা ও রোপণ করুন।', en: 'Align nursery and transplanting with the rain-onset radar.' }, watch: { bn: 'ব্লাস্ট/বন্যা', en: 'Blast / flood' } },
];

export default function SeasonalCropCalendar() {
  const { T, L } = useStore();
  const [season, setSeason] = useState('rabi');
  const shown = season === 'all' ? CROPS : CROPS.filter((c) => c.season === season);

  return (
    <div className="rounded-2xl border border-primary-900/10 bg-white/88 p-4 shadow-[0_8px_24px_-16px_rgba(11,31,20,0.2)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="inline-flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-wide text-primary-800">
          <CalendarDays size={14} /> {T('মৌসুমি ফসল ক্যালেন্ডার (বাংলাদেশ)', 'Seasonal Crop Calendar (Bangladesh)')}
        </p>
        <div className="flex flex-wrap gap-1">
          {SEASONS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSeason(s.id)}
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold transition ${season === s.id ? 'bg-primary-800 text-white' : 'bg-soft text-ink hover:bg-primary-100'}`}
            >
              {L(s)}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {shown.map((c) => (
          <div key={c.id} className="rounded-xl border border-line bg-white/95 p-3">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <h3 className="text-[14px] font-bold text-ink">{L(c.name)}</h3>
              {c.watch && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10.5px] font-bold text-amber-900">
                  <ShieldAlert size={10} /> {L(c.watch)}
                </span>
              )}
            </div>
            <p className="mt-0.5 font-mono text-[11.5px] text-primary-800">{L(c.window)}</p>
            <p className="mt-1 inline-flex items-start gap-1 text-[12px] text-muted">
              <Droplets size={12} className="mt-0.5 shrink-0 text-sky-600" /> {L(c.tip)}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
