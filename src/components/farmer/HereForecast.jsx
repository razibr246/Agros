// For a signed-in farmer whose upazila has no climate record in the app: what can still be told truthfully for their own
// place. The live forecast at the upazila's headquarters, when to spray, and the upazila agriculture office.
import { useEffect, useState } from 'react';
import { CloudRain } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Tags } from '../ui';
import SprayCheck from '../fields/SprayCheck';
import { OfficeLine } from '../accounts/AccountSections';
import { fetchLiveWeather } from '../../engine/water';
import { upazilaPlace } from '../../engine/upazilaIds';
import { num, fmtDate, parseISO } from '../../engine/dates';

export default function HereForecast({ upazila }) {
  const { s, T, L } = useStore();
  const place = upazilaPlace(upazila);
  const [lat, lon] = Array.isArray(place?.center) ? place.center : [place?.center?.lat, place?.center?.lon];
  const [wx, setWx] = useState(undefined);
  useEffect(() => {
    let off = false;
    if (Number.isFinite(lat)) fetchLiveWeather(lat, lon).then((w) => { if (!off) setWx(w); });
    return () => { off = true; };
  }, [lat, lon]);
  if (!Number.isFinite(lat)) return null;
  const days = wx ? wx.days.slice(wx.today, wx.today + 7) : [];
  const n = (v) => (v == null ? '–' : num(Math.round(v), s.lang));
  return (
    <Card className="mb-4 space-y-4 p-4 sm:p-5">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-[19px] font-bold"><CloudRain size={19} className="text-sky-700" />{T(`${place.name.bn} উপজেলার ৭ দিন`, `The next 7 days in ${place.name.en}`)}</h2>
          <Tags list={['MODEL']} />
        </div>
        <p className="mt-1 text-[13.5px] leading-6 text-muted">{T('এটা আপনার উপজেলা সদরের পূর্বাভাস (Open-Meteo), নমুনা জমির নয়।', 'This is the forecast for your own upazila headquarters (Open-Meteo), not for the sample field.')}</p>
        {wx === undefined && <p className="mt-2 text-[14px] text-muted">{T('পূর্বাভাস আনা হচ্ছে…', 'Fetching the forecast…')}</p>}
        {wx === null && <p className="mt-2 text-[14px] text-muted">{T('পূর্বাভাস আনা যায়নি। একটু পরে আবার দেখুন।', 'Could not fetch the forecast. Try again in a while.')}</p>}
        {days.length > 0 && (
          <ul className="mt-3 divide-y divide-border">
            {days.map((d, i) => (
              <li key={d.d} className="flex items-baseline justify-between gap-3 py-2 text-[14.5px]">
                <span className="font-semibold">{i === 0 ? T('আজ', 'Today') : fmtDate(parseISO(d.d), s.lang)}</span>
                <span className="tabular text-right">{n(d.tmin)}–{n(d.tmax)}°C <span className={`ml-3 inline-block min-w-24 ${d.rain >= 1 ? 'font-semibold text-sky-800' : 'text-muted'}`}>{d.rain >= 1 ? T(`বৃষ্টি ${n(d.rain)} মিমি`, `rain ${n(d.rain)} mm`) : T('প্রায় শুকনো', 'mostly dry')}</span></span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <SprayCheck lat={lat} lon={lon} compact />
      <div>
        <h3 className="text-[16px] font-bold">{T('নিজের জমির পরামর্শের জন্য', 'For advice on your own field')}</h3>
        <OfficeLine upazila={upazila} />
      </div>
    </Card>
  );
}
