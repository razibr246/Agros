// Where this field stands today, in words both farmer homes share (pages/farmer/Dashboard.jsx and
// components/farmer/SimpleFarmerDashboard.jsx). Pure and tested, so the two pages cannot say different things.
//
//   seasonNow(chosen, today)        → { state, days, kicker, line }
//       'open'  the sowing or transplanting day is still ahead (days = days to it)
//       'field' the farmer confirmed this plan and its day has passed: the crop is growing (days = days since)
//       'late'  every good sowing day of this crop has gone and nothing was confirmed: say so, never "sow on" a past date
//   waterLight(water, state)        → 'now' | 'check' | 'ok' | 'before', from the engine's own colour (fieldwater.js)
//   weakMatch(chosen, options)      → null, or the sentence that says this crop fits the field badly (under 60 of 100, the
//                                     engine's own `caution` line) and which better crops can no longer be sown on time
//   forecastFrom(weather, n)        → the next n days starting today. weather.days begins 92 days back, so an index
//                                     from the start of the list is last season's weather, not today's
import { daysBetween, bnDigits, fmtDate, fmtBangla } from './dates.js';

export function seasonNow(chosen, today) {
  if (!chosen?.crop || today == null) return null;
  const { crop, t0 } = chosen;
  const n = daysBetween(today, t0);
  const act = crop.action;
  if (chosen.planted) {
    return { state: 'field', days: -n,
      kicker: { bn: 'আপনার ফসল মাঠে', en: 'Your crop is in the field' },
      line: { bn: `${crop.name.bn}, আজ ${bnDigits(-n)} দিন`, en: `${crop.name.en}, day ${-n}` } };
  }
  if (n < 0) {
    return { state: 'late', days: -n,
      kicker: { bn: 'এ মৌসুমে লাগানোর ভালো সময় পার হয়েছে', en: 'This season’s good sowing days have passed' },
      line: { bn: `${crop.name.bn}: শেষ ভালো দিন ছিল ${fmtDate(t0, 'bn')}`, en: `${crop.name.en}: the last good day was ${fmtDate(t0, 'en')}` } };
  }
  return { state: 'open', days: n, kicker: null,
    line: { bn: `${crop.name.bn}, ${act.bn} ${fmtBangla(t0, 'bn')}`, en: `${crop.name.en}, ${act.en.toLowerCase()} ${fmtDate(t0, 'en')}` } };
}

export function waterLight(water, state = 'field') {
  if (state !== 'field' && water?.fw?.mode === 'before') return 'before';
  switch (water?.color) {
    case 'RED': case 'ORANGE': return 'now';
    case 'GREEN': return 'ok';
    default: return 'check'; // YELLOW, or no forecast: go and look, never "no water needed"
  }
}

export function weakMatch(chosen, options = []) {
  if (!chosen?.crop || chosen.planted || !(chosen.score < 60)) return null;
  const gone = options.filter((o) => o.late && o.crop.id !== chosen.crop.id && o.score > chosen.score).slice(0, 2);
  const why = gone.length
    ? { bn: ` যেগুলো বেশি মানায় (${gone.map((o) => o.crop.name.bn).join(', ')}), সেগুলো লাগানোর দিন পার হয়ে গেছে।`, en: ` Those that fit better (${gone.map((o) => o.crop.name.en.toLowerCase()).join(', ')}) can no longer be sown on time.` }
    : { bn: '', en: '' };
  return {
    bn: `সাবধান: এই জমিতে ফসলটা খুব ভালো মানায় না।${why.bn} পাকা করার আগে কৃষি কর্মকর্তার সঙ্গে কথা বলুন।`,
    en: `Careful: this crop is only a modest fit for this field.${why.en} Talk to your agriculture officer before you confirm.`,
  };
}

export function forecastFrom(weather, n = 3) {
  const { days, today } = weather ?? {};
  if (!Array.isArray(days) || !Number.isInteger(today)) return [];
  return days.slice(today, today + n);
}
