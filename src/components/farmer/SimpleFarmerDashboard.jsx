// The simple farmer home: for a farmer who reads slowly or listens. Four questions, each with one answer and a Listen
// button: water today, the weather, this season's crop, fertiliser. Everything longer (ten-year rotations, satellites)
// stays in the full mode. Rules kept here on purpose:
//   - the water light, the season line and the forecast days come from engine/seasonNow.js, shared with the full home;
//   - a fertiliser amount is shown only when SRDI's union guide has one for this crop; with none, the officer is named;
//   - no number is filled in when the engine has none.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Volume2, VolumeX, CheckCircle2, ArrowRight, Sparkles, Mic, CloudSun, CloudRain, Sun, Droplets, Sprout, FlaskConical, Scale, ShieldCheck, ScanLine, SlidersHorizontal, PhoneCall } from 'lucide-react';
import { useStore } from '../../store';
import SeasonWheel from '../nakshi/SeasonWheel';
import { useLook } from '../nakshi/useLook';
import { num, bnDigits, fmtDate, fmtRange, iso } from '../../engine/dates';
import { fertilizerPlan } from '../../engine/soil';
import { seasonNow, waterLight, weakMatch, forecastFrom } from '../../engine/seasonNow';
import { speakNatural, stopSpeaking } from '../../voice/speech';
import { fertName, howText } from '../fields/srdiWords';
import { Tags, climateTag } from '../ui';
import ChakraLogo from '../chakra/ChakraLogo';
import { ChakraOrb } from '../chakra/ChakraAgent';
import RiskLights from './RiskLights';
import ActionCards from './ActionCards';
import SellCropCard from './SellCropCard';
import TriangleLoopCard from '../triangle/TriangleLoopCard';
import CropPicture from '../CropPicture';
import { useSignedInFarmer } from '../../accounts/useSignedInFarmer';

const LIGHT = {
  now: { box: 'border-red-500 bg-red-50 text-red-950', dot: 'bg-red-600', bn: 'আজই সেচ দিন', en: 'Water the field today' },
  check: { box: 'border-amber-500 bg-amber-50 text-amber-950', dot: 'bg-amber-500', bn: 'মাটি হাতে নিয়ে দেখুন', en: 'Feel the soil first' },
  ok: { box: 'border-emerald-500 bg-emerald-50 text-emerald-950', dot: 'bg-emerald-600', bn: 'আজ সেচ লাগবে না', en: 'No water needed today' },
  before: { box: 'border-sky-400 bg-sky-50 text-sky-950', dot: 'bg-sky-600', bn: 'ফসল এখনো লাগানো হয়নি', en: 'The crop is not in yet' },
};

function Head({ icon: Icon, title, onListen, playing, T, tags }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-100 text-primary-900"><Icon size={21} aria-hidden /></span>
        <div className="min-w-0"><h2 className="text-[20px] font-black leading-snug text-ink">{title}</h2>{tags && <Tags list={tags} />}</div>
      </div>
      <button type="button" onClick={onListen} aria-pressed={playing} className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-border bg-white px-3.5 text-[14px] font-bold text-ink hover:bg-primary-50">
        {playing ? <VolumeX size={17} aria-hidden /> : <Volume2 size={17} className="text-primary-700" aria-hidden />}{playing ? T('থামান', 'Stop') : T('শুনুন', 'Listen')}
      </button>
    </div>
  );
}

export default function SimpleFarmerDashboard() {
  const [look, setLook] = useLook();
  const { s, dispatch, T, L, toast, farmer, decision, chosen, water, weather, plan, today, upazila, srdiUnion, confirmedPlan, confirmPlan } = useStore();
  const [playingKey, setPlayingKey] = useState(null);
  const reading = playingKey === 'all';
  const lang = s.lang;

  const season = seasonNow(chosen, today);
  const weak = weakMatch(chosen, decision.options);
  const light = waterLight(water, season.state);
  const days = forecastFrom(weather, 3);
  const fp = fertilizerPlan(srdiUnion, chosen.crop.id, { areaDec: farmer.area_dec });
  const fert = (fp?.items ?? []).filter((i) => (i.kg ?? 0) > 0);
  const money = chosen.money;
  const bigha = farmer.area_dec / 33;
  const irrigated = s.irrigated[farmer.id] === iso(today);
  const nextWater = light === 'ok' && plan?.first ? plan.first.d : null;

  const playSpeech = (text, key) => {
    stopSpeaking();
    if (playingKey === key) { setPlayingKey(null); return; }
    setPlayingKey(key);
    const end = () => setPlayingKey((k) => (k === key ? null : k));
    Promise.resolve(speakNatural(text, lang, { onEnd: end, onError: end })).catch(end);
  };

  const { name: farmerDisplayName } = useSignedInFarmer();
  const villageName = T(farmer.villageBn, farmer.village);
  const kg = (i, l) => `${num(i.kg, l, { dp: 1 })} ${l === 'bn' ? 'কেজি' : 'kg'}`;
  const say = {
    water: `${T(LIGHT[light].bn, LIGHT[light].en)}${T('।', '.')} ${water.reasons?.[0] ? `${L(water.reasons[0])}${T('।', '.')}` : ''}${nextWater ? T(` পরের সেচ ${fmtDate(Date.parse(nextWater), 'bn')}।`, ` Next watering ${fmtDate(Date.parse(nextWater), 'en')}.`) : ''}`,
    weather: days.map((d, i) => T(`${['আজ', 'আগামীকাল', 'পরশু'][i]} সর্বোচ্চ ${num(Math.round(d.tmax), 'bn')} ডিগ্রি, ${(d.rain ?? 0) >= 1 ? `বৃষ্টি ${num(d.rain, 'bn')} মিলিমিটার` : 'বৃষ্টি নেই'}।`, `${['Today', 'Tomorrow', 'The day after'][i]}: up to ${Math.round(d.tmax)} degrees, ${(d.rain ?? 0) >= 1 ? `${num(d.rain, 'en')} millimetres of rain` : 'no rain'}.`)).join(' '),
    crop: `${season.kicker ? `${L(season.kicker)}${T('। ', '. ')}` : ''}${L(season.line)}${T('।', '.')}${weak ? ` ${L(weak)}` : ''}${money ? T(` হিসাবে বিঘায় ${money.net < 0 ? 'লোকসান' : 'লাভ'} প্রায় ${num(Math.abs(money.net), 'bn')} টাকা, দেশের গড় ফলন ধরে।`, ` On national average yields, about ${num(Math.abs(money.net), 'en')} taka ${money.net < 0 ? 'loss' : 'profit'} a bigha.`) : ''}`,
    fert: fert.length ? T(`আপনার ${bnDigits(farmer.area_dec)} শতক জমিতে: ${fert.map((i) => `${fertName(i.fertilizer, 'bn')} ${kg(i, 'bn')}`).join(', ')}। এটা এলাকার নির্দেশিকা, আপনার মাটি পরীক্ষা নয়।`, `For your ${farmer.area_dec} decimal: ${fert.map((i) => `${fertName(i.fertilizer, 'en')} ${kg(i, 'en')}`).join(', ')}. This is the area guide, not a test of your soil.`)
      : T('এই ফসলের সারের মাত্রা আপনার ইউনিয়নের নির্দেশিকায় নেই। উপসহকারী কৃষি কর্মকর্তাকে জিজ্ঞেস করুন।', 'Your union’s guide has no fertiliser amounts for this crop. Ask the Sub-Assistant Agriculture Officer.'),
  };
  const fullSpokenText = `${T(`আসসালামু আলাইকুম, ${farmerDisplayName}।`, `Assalamu alaikum, ${farmerDisplayName}.`)} ${say.water} ${say.weather} ${say.crop}`;

  const logWater = () => {
    dispatch({ type: 'set', patch: { irrigated: { ...s.irrigated, [farmer.id]: iso(today) }, fieldCheck: null } });
    toast('আজকের সেচ লেখা হলো', 'Today’s watering is noted');
  };
  const confirm = async () => {
    const ok = await confirmPlan({ plot_id: farmer.id, crop: chosen.crop.id, date: chosen.t0, area_dec: farmer.area_dec, union: farmer.union });
    toast(ok ? 'পরিকল্পনা পাকা হয়েছে' : 'পরিকল্পনা এই ফোনে পাকা হয়েছে', ok ? 'Plan confirmed' : 'Plan confirmed on this phone');
  };
  const same = confirmedPlan && confirmedPlan.crop === chosen.crop.id && confirmedPlan.date === chosen.t0;

  return (
    <div className="simple-farmer-dashboard space-y-6 pb-12">
      {/* Low-Literacy Hero Greeting & Full Spoken Briefing */}
      <div className="relative overflow-hidden rounded-3xl border-2 border-emerald-500/40 bg-gradient-to-br from-emerald-600 via-emerald-700 to-primary-950 p-6 text-white shadow-xl sm:p-8">
        <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/20 px-3.5 py-1 text-[13px] font-bold text-amber-200 backdrop-blur-xs">
              <Sparkles size={15} className="animate-pulse" />
              <span>{T('সহজ কৃষক মোড', 'Simple farmer mode')}</span>
            </div>
            <h1 className="font-display text-[26px] font-black sm:text-[34px] leading-tight">
              {T(`${farmerDisplayName}, আজকের সারসংক্ষেপ`, `${farmerDisplayName}, Today’s Farm Brief`)}
            </h1>
            <p className="text-[15px] font-medium text-emerald-100">
              {T(
                `গ্রাম: ${villageName}, ${L(upazila.name)} | জমি: ${num(farmer.area_dec / 33, 'bn', { dp: 1 })} বিঘা (${bnDigits(farmer.area_dec)} শতক)`,
                `Village: ${villageName}, ${L(upazila.name)} | Land: ${num(farmer.area_dec / 33, 'en', { dp: 1 })} bigha (${num(farmer.area_dec, 'en')} decimal)`
              )}
            </p>
          </div>

          {/* Large Audio Readout Button */}
          <button
            type="button"
            onClick={() => playSpeech(fullSpokenText, 'all')}
            className={`inline-flex items-center justify-center gap-3 rounded-2xl px-6 py-4 text-[16px] font-black shadow-lg transition-all duration-200 cursor-pointer active:scale-95 shrink-0 ${
              reading
                ? 'bg-amber-400 text-primary-950 ring-4 ring-amber-300/50 scale-105'
                : 'bg-white text-emerald-950 hover:bg-emerald-50'
            }`}
            aria-label={T('পুরোটা পড়ে শোনান', 'Read aloud the full farm brief')}
          >
            {reading ? <VolumeX size={24} /> : <Volume2 size={24} />}
            <span>{reading ? T('পড়া থামান', 'Stop Reading') : T('পুরোটা শুনুন', 'Read it to me')}</span>
          </button>
        </div>

        {/* Ambient background glow */}
        <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-emerald-400/20 blur-3xl" />
      </div>

      {/* 1. Water today */}
      <section className="space-y-3" data-tour="simple-water">
        <Head icon={Droplets} title={T('আজ জমিতে সেচ লাগবে?', 'Does the field need water today?')} onListen={() => playSpeech(say.water, 'water')} playing={playingKey === 'water'} T={T} tags={['MODEL', 'RULE']} />
        <div className={`rounded-3xl border-[3px] p-5 sm:p-7 ${LIGHT[light].box}`}>
          <div className="flex items-start gap-4">
            <span className={`mt-1 h-12 w-12 shrink-0 rounded-full ring-4 ring-white ${LIGHT[light].dot}`} aria-hidden />
            <div className="min-w-0">
              <p className="font-display text-[27px] font-black leading-tight sm:text-[32px]">{T(LIGHT[light].bn, LIGHT[light].en)}</p>
              {water.reasons?.[0] && <p className="mt-1.5 text-[16px] leading-7">{L(water.reasons[0])}</p>}
              {nextWater && <p className="mt-1 text-[16px] font-bold">{T(`পরের সেচ: ${fmtDate(Date.parse(nextWater), 'bn')}`, `Next watering: ${fmtDate(Date.parse(nextWater), 'en')}`)}</p>}
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2.5">
            {light !== 'before' && (
              <button type="button" onClick={logWater} disabled={irrigated} className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-primary-950 px-5 text-[15px] font-bold text-white disabled:bg-emerald-700"><CheckCircle2 size={18} aria-hidden />{irrigated ? T('আজ সেচ দেওয়া হয়েছে', 'Watered today') : T('আজ সেচ দিয়েছি', 'I watered today')}</button>
            )}
            <Link to="/farmer/today" className="inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl border border-black/15 bg-white px-4 text-[15px] font-bold text-ink">{T('আরও দেখুন', 'See more')}<ArrowRight size={16} aria-hidden /></Link>
          </div>
        </div>
      </section>

      {/* 2. The next three days */}
      <section className="space-y-3">
        <Head icon={CloudSun} title={T('তিন দিনের আবহাওয়া', 'The next three days')} onListen={() => playSpeech(say.weather || T('আবহাওয়া আনা যায়নি।', 'The weather could not be fetched.'), 'weather')} playing={playingKey === 'weather'} T={T} tags={['MODEL']} />
        {days.length ? (
          <div className="grid grid-cols-3 gap-2.5">
            {days.map((d, i) => {
              const wet = (d.rain ?? 0) >= 1, Icon = wet ? CloudRain : (d.tmax ?? 0) >= 32 ? Sun : CloudSun;
              return (
                <div key={d.d} className="rounded-2xl border border-border bg-white p-3 text-center">
                  <div className="text-[14px] font-bold text-muted">{[T('আজ', 'Today'), T('কাল', 'Tomorrow'), T('পরশু', 'Day after')][i]}</div>
                  <Icon size={30} className={`mx-auto my-2 ${wet ? 'text-sky-600' : 'text-amber-500'}`} aria-hidden />
                  <div className="font-display text-[22px] font-black tabular text-ink">{num(d.tmax == null ? null : Math.round(d.tmax), lang)}°</div>
                  <div className="text-[13px] font-semibold text-sky-800">{wet ? `${num(d.rain, lang)} ${T('মিমি বৃষ্টি', 'mm rain')}` : T('বৃষ্টি নেই', 'No rain')}</div>
                </div>
              );
            })}
          </div>
        ) : <p className="rounded-2xl bg-white p-4 text-[15px] text-muted">{s.live === null ? T('আবহাওয়া আসছে…', 'Fetching the weather…') : T('আবহাওয়া আনা যায়নি। নেট এলে আবার দেখুন।', 'Could not fetch the weather. Look again when you are online.')}</p>}
      </section>

      <RiskLights />
      <ActionCards n={1} />

      {/* 3. This season's crop */}
      <section className="space-y-3">
        <Head icon={Sprout} title={T('এ মৌসুমের ফসল', 'This season’s crop')} onListen={() => playSpeech(say.crop, 'crop')} playing={playingKey === 'crop'} T={T} tags={[climateTag(), 'RULE']} />
        <div className="rounded-3xl border border-border bg-white p-5 shadow-sm sm:p-7">
          <div className="flex items-start gap-4">
            <CropPicture crop={chosen.crop.id} alt={L(chosen.crop.name)} credit={false} sizes="80px" className="h-20 w-20 shrink-0 rounded-2xl" />
            <div className="min-w-0">
              {season.kicker && <p className={`text-[14px] font-bold ${season.state === 'late' ? 'text-amber-800' : 'text-primary-800'}`}>{L(season.kicker)}</p>}
              <h3 className="font-display text-[24px] font-black leading-tight text-ink sm:text-[28px]">{L(season.line)}</h3>
              <p className="mt-1 text-[15px] text-muted">{season.state === 'late'
                ? T('নতুন করে লাগানোর আগে কৃষি কর্মকর্তার সঙ্গে কথা বলুন।', 'Talk to the agriculture officer before planting anything new.')
                : T(`তোলার সময়: ${fmtRange(chosen.hw.start, chosen.hw.end, 'bn')}`, `Harvest: ${fmtRange(chosen.hw.start, chosen.hw.end, 'en')}`)}</p>
            </div>
          </div>
          {weak && <p className="mt-4 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-[15px] leading-7 text-amber-950">{L(weak)}</p>}
          {money && season.state !== 'late' && (
            <dl className="mt-4 grid grid-cols-2 gap-2.5">
              <div className="rounded-2xl bg-canvas p-3.5"><dt className="text-[13.5px] text-muted">{money.net < 0 ? T('বিঘায় লোকসান, প্রায়', 'Loss a bigha, about') : T('বিঘায় লাভ, প্রায়', 'Profit a bigha, about')}</dt><dd className="font-display text-[22px] font-black tabular text-ink">৳{num(Math.abs(money.net), lang)}</dd></div>
              <div className="rounded-2xl bg-canvas p-3.5"><dt className="text-[13.5px] text-muted">{T('আপনার জমিতে ফলন, প্রায়', 'Yield on your field, about')}</dt><dd className="font-display text-[22px] font-black tabular text-ink">{num((money.kg * bigha) / 40, lang)} {T('মণ', 'maund')}</dd></div>
              <p className="col-span-2 text-[13px] leading-5 text-muted">{T('দেশের গড় ফলন (FAOSTAT) আর প্রকাশিত দাম-খরচ থেকে; আপনার জমিতে কম-বেশি হবে।', 'From the national average yield (FAOSTAT) and published prices and costs; your field will differ.')}</p>
            </dl>
          )}
          <div className="mt-4 flex flex-wrap gap-2.5">
            {season.state === 'open' && (
              <button type="button" onClick={confirm} disabled={!!same} className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-primary-950 px-5 text-[15px] font-bold text-white disabled:bg-emerald-700"><CheckCircle2 size={18} aria-hidden />{same ? T('পাকা করা হয়েছে', 'Confirmed') : T('এটাই করব', 'I will do this')}</button>
            )}
            {season.state === 'late' && <Link to="/farmer/help" className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-primary-950 px-5 text-[15px] font-bold text-white"><PhoneCall size={18} aria-hidden />{T('কর্মকর্তাকে জিজ্ঞেস করুন', 'Ask the officer')}</Link>}
            <Link to="/farmer/plan" className="inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl border border-border bg-white px-4 text-[15px] font-bold text-ink">{T('অন্য ফসল দেখুন', 'Other crops')}<ArrowRight size={16} aria-hidden /></Link>
          </div>
        </div>
      </section>

      {/* 4. Fertiliser: SRDI's union guide, or the officer when it has no row for this crop */}
      <section className="space-y-3">
        <Head icon={FlaskConical} title={T('কত সার লাগবে?', 'How much fertiliser?')} onListen={() => playSpeech(say.fert, 'fert')} playing={playingKey === 'fert'} T={T} tags={fert.length ? ['RECORD'] : null} />
        <div className="rounded-3xl border border-border bg-white p-5 shadow-sm">
          {fert.length ? (
            <>
              <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {fert.map((i) => (
                  <li key={i.fertilizer} className="rounded-2xl bg-canvas p-3.5">
                    <div className="text-[14px] font-bold text-ink">{fertName(i.fertilizer, lang)}</div>
                    <div className="font-display text-[24px] font-black tabular text-ink">{kg(i, lang)}</div>
                    {i.how && <div className="mt-1 text-[12.5px] leading-5 text-muted">{howText(i.how, lang)}</div>}
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-[13.5px] leading-6 text-muted">{T(`আপনার ${bnDigits(farmer.area_dec)} শতক জমির জন্য, SRDI-এর ইউনিয়ন নির্দেশিকা থেকে। এটা আপনার মাটি পরীক্ষা নয়; কর্মকর্তাকে দেখিয়ে নিন।`, `For your ${farmer.area_dec} decimal, from SRDI’s union guide. It is not a test of your soil; check it with the officer.`)}</p>
            </>
          ) : <p className="text-[15.5px] leading-7 text-ink">{say.fert}</p>}
        </div>
      </section>

      <SellCropCard simple />
      <TriangleLoopCard role="farmer" />

      {/* Three big problems, one tap each: loans without collateral, middlemen, sick crops */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Link to="/farmer/credit" className="rounded-2xl border-2 border-emerald-200 bg-white p-4 shadow-sm hover:border-emerald-400">
          <div className="flex items-center gap-2 text-[16px] font-black text-emerald-900"><ShieldCheck size={20} />{T('জামানত ছাড়া ঋণ', 'A loan without collateral')}</div>
          <p className="mt-1 text-[13.5px] text-muted">{T('আপনার খাতা আর বিক্রির রেকর্ড দিয়ে ঋণ পাসপোর্ট।', 'A credit passport from your own records and sales.')}</p>
        </Link>
        <Link to="/farmer/sell" className="rounded-2xl border-2 border-amber-200 bg-white p-4 shadow-sm hover:border-amber-400">
          <div className="flex items-center gap-2 text-[16px] font-black text-amber-900"><Scale size={20} />{T('ফড়িয়ার দাম যাচাই', 'Check the middleman’s price')}</div>
          <p className="mt-1 text-[13.5px] text-muted">{T('বাড়িতে বেচবেন, না হাটে নিয়ে যাবেন?', 'Sell at the gate, or carry it to the hat?')}</p>
        </Link>
        <Link to="/farmer/doctor" className="rounded-2xl border-2 border-sky-200 bg-white p-4 shadow-sm hover:border-sky-400">
          <div className="flex items-center gap-2 text-[16px] font-black text-sky-900"><ScanLine size={20} />{T('পাতার ছবি তুলুন', 'Photograph a sick leaf')}</div>
          <p className="mt-1 text-[13.5px] text-muted">{T('ফসলের ডাক্তার: ছবি দেখে রোগ, কম ওষুধে।', 'Crop doctor: from a photo, with less spray.')}</p>
        </Link>
      </div>

      {/* Nakshi Field look (optional, off by default): the season wheel. Turned on from /design or here. */}
      {look === 'nakshi' ? (
        <div className="nk nk-cloth rounded-3xl p-4 sm:p-6" style={{ border: '2px dashed var(--nk-green)' }}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="nk-bn-display text-[26px]" style={{ color: 'var(--nk-green)' }}>{T('ঋতুচক্র', 'Season wheel')}</h2>
            <button type="button" onClick={() => setLook('classic')} className="text-[13px] underline" style={{ color: 'var(--nk-muted)' }}>{T('সাধারণ চেহারায় ফিরুন', 'Back to the usual look')}</button>
          </div>
          <SeasonWheel size={340} />
        </div>
      ) : (
        <div className="flex justify-end">
          <button type="button" onClick={() => setLook('nakshi')} className="text-[13px] text-muted underline">{T('নকশি মাঠ চেহারা চালু করুন (ঋতুচক্র সহ)', 'Try the Nakshi Field look (with the season wheel)')}</button>
        </div>
      )}

      {/* Voice-First Chakra Assistant: Low-Literacy Voice Assistant */}
      <section className="rounded-3xl border-2 border-primary-800 bg-gradient-to-br from-primary-950 via-primary-900 to-primary-950 p-6 sm:p-8 text-white shadow-xl">
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-4">
            <div className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-primary-950 text-white ring-2 ring-emerald-400/50 shadow-inner">
              <ChakraLogo size={38} />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-emerald-300">
                <Sparkles size={14} />
                <span>{T('মুখের কথায় প্রশ্ন করুন', 'Ask with your voice')}</span>
              </div>
              <h3 className="font-display text-[22px] sm:text-[26px] font-black">
                {T('চক্র এআই ভয়েস সহকারী', 'Chakra Voice Assistant')}
              </h3>
              <p className="text-[14px] text-emerald-100/80 font-medium">
                {T('লিখতে না জানলেও সমস্যা নেই, মুখে বললেই উত্তর দেবে।', 'No need to type; just speak and listen.')}
              </p>
            </div>
          </div>

          <Link
            to="/farmer/voice"
            className="flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-6 py-3.5 text-[15px] font-black text-primary-950 shadow-lg hover:bg-emerald-400 active:scale-95 shrink-0"
          >
            <Mic size={20} />
            <span>{T('কথা বলা শুরু করুন', 'Start Talking')}</span>
          </Link>
        </div>

        {/* Quick Voice Chips */}
        <div className="mt-5 border-t border-white/10 pt-4">
          <span className="text-[12px] font-bold text-white/70 block mb-2">
            {T('সরাসরি জিজ্ঞাসা করতে পারেন:', 'Common questions you can ask:')}
          </span>
          <div className="flex flex-wrap gap-2">
            {[
              T('আজ জমিতে পানি দেওন লাগবো?', 'Do I need to water today?'),
              T('এবার জমিতে কোন ফসল লাগামু?', 'Which crop to plant?'),
              T('ইউরিয়া সার কয় কেজি দিমু?', 'How many kg urea?'),
              T('উপসহকারী স্যারের নম্বর দেন', 'Officer contact number'),
            ].map((chip) => (
              <Link
                key={chip}
                to="/farmer/voice"
                className="rounded-xl bg-white/10 px-3.5 py-1.5 text-[13px] font-semibold text-white hover:bg-white/20 transition-all"
              >
                "{chip}"
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Switch to Advance Mode banner at footer, with Chakra Orb integrated */}
      <div className="rounded-3xl border border-emerald-500/30 bg-gradient-to-br from-emerald-50/70 via-canvas to-primary-50/60 p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 text-left">
            <ChakraOrb
              size={54}
              onClick={() => {
                window.dispatchEvent(new CustomEvent('open-chakra'));
              }}
              label={T('চক্র এজেন্টের সাথে কথা বলুন', 'Talk to Chakra Agent')}
            />
            <div>
              <div className="text-[12px] font-extrabold uppercase tracking-wider text-emerald-800">
                {T('চক্র সহকারী ও বিস্তারিত মোড', 'Chakra and the full mode')}
              </div>
              <p className="text-[13.5px] font-medium text-ink/80 mt-0.5">
                {T(
                  'আপনি এখন সহজ মোডে আছেন। উপগ্রহ চিত্র, ১০ বছরের মাটির কার্বন মডেল ও বিশদ চার্ট দেখতে চান?',
                  'You are currently in Simple Mode. Want the satellite pictures, the ten-year rotations and the charts?'
                )}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => dispatch({ type: 'set', patch: { farmerMode: 'advanced' } })}
              className="inline-flex items-center gap-2 rounded-xl bg-primary-950 px-4 py-2.5 text-[13px] font-bold text-white shadow-2xs hover:bg-primary-900 active:scale-95 cursor-pointer"
            >
              <SlidersHorizontal size={15} className="text-paddy-300" />
              <span>{T('বিস্তারিত মোড খুলুন', 'Open the full mode')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
