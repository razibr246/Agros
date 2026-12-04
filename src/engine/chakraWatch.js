// চক্র নজর (Chakra watches): standing tasks the agent keeps after the chat ends, the way agents such as OpenClaw keep
// working on a goal: "tell me when it is safe to spray", "warn me before heavy rain", "tell me if it gets this hot",
// "chase my request if the office has not answered". Each watch is checked whenever the app has a fresh forecast or the
// request list changes; when its condition is met it raises one alert, with the numbers that met it, and is done.
// Pure (no React, no network); state lives in the caller.
//
// Rules this keeps:
//   - a watch only *tells*. A request chase becomes a `follow_up` proposal, which goes through engine/chakra.js
//     gateFor/authorize like every other action; nothing is sent from here;
//   - weather watches read the live Open-Meteo forecast (engine/forecast.js shape). A saved copy older than
//     STALE_HOURS never fires a watch on its own (as in farmerUpdate.js), and an alert from a saved copy says so;
//   - spray windows come from engine/spray.js sprayPlan, so the agent and the spray card never disagree;
//   - every alert carries its tag: MODEL for forecast numbers, RECORD for the app's own request log;
//   - at most MAX_WATCHES at a time, each for at most MAX_DAYS, and one alert per watch.
import { sprayPlan } from './spray.js';

export const MAX_WATCHES = 8;
export const MAX_DAYS = 14;
export const DEFAULT_DAYS = 7;
export const STALE_HOURS = 12;
const DAY = 86_400_000;

export const WATCH_KINDS = {
  spray: { bn: 'স্প্রে করার নিরাপদ সময়', en: 'Safe time to spray', tag: 'MODEL' },
  rain: { bn: 'ভারী বৃষ্টি', en: 'Heavy rain', tag: 'MODEL', defaults: { mm: 20 } },
  heat: { bn: 'বেশি গরম', en: 'Heat', tag: 'MODEL', defaults: { c: 35 } },
  cold: { bn: 'বেশি ঠান্ডা', en: 'Cold', tag: 'MODEL', defaults: { c: 12 } },
  reply: { bn: 'অফিসের উত্তর', en: 'Office reply', tag: 'RECORD', defaults: { days: 3 } },
};

const BN = '০১২৩৪৫৬৭৮৯';
const latin = (s) => String(s ?? '').replace(/[০-৯]/g, (d) => BN.indexOf(d));
const num = (s) => { const m = latin(s).match(/(\d+(?:\.\d+)?)/); return m ? Number(m[1]) : null; };

// Words that mean "keep an eye on it and tell me later", so a plain question ("will it rain?") is not a watch.
const WATCH_WORDS = /(জানা(ও|বে|বেন|ইও|য়ো)|বল(ে দিও|বে|বেন)|সতর্ক কর|নজর রাখ|খেয়াল রাখ|মনে করিয়ে|tell me when|let me know|notify|alert me|warn me|watch (for|the)|remind me|keep an eye)/i;
const PATTERNS = [
  ['spray', /(স্প্রে|ছিটা|ওষুধ দে|spray)/i],
  ['rain', /(বৃষ্টি|বর্ষণ|rain|storm|ঝড়)/i],
  ['heat', /(গরম|তাপ|heat|hot)/i],
  ['cold', /(ঠান্ডা|শীত|কুয়াশা|cold|frost|chill)/i],
  ['reply', /(উত্তর|জবাব|অফিস|অফিসার|reply|answer|office|officer)/i],
];

/** A watch the person asked for in their own words, or null. "জানাবেন যখন স্প্রে করা নিরাপদ" → { kind: 'spray' }. */
export function parseWatch(text) {
  const t = String(text ?? '');
  if (!WATCH_WORDS.test(t)) return null;
  const hit = PATTERNS.find(([, re]) => re.test(t));
  if (!hit) return null;
  const kind = hit[0];
  const n = num(t);
  const params = { ...(WATCH_KINDS[kind].defaults ?? {}) };
  if (n != null) {
    if (kind === 'rain' && n >= 1 && n <= 300) params.mm = n;
    if ((kind === 'heat' || kind === 'cold') && n >= -5 && n <= 50) params.c = n;
    if (kind === 'reply' && n >= 1 && n <= MAX_DAYS) params.days = n;
  }
  return { kind, params };
}

let seq = 0;
/** A new watch. `days` is clamped to 1..MAX_DAYS. */
export function makeWatch({ kind, params = {}, days = DEFAULT_DAYS, target = null, now = Date.now(), id = null }) {
  if (!WATCH_KINDS[kind]) throw new Error(`unknown watch kind ${kind}`);
  const d = Math.min(MAX_DAYS, Math.max(1, Math.round(days) || DEFAULT_DAYS));
  return {
    id: id ?? `w${now.toString(36)}${(++seq).toString(36)}`, kind,
    params: { ...(WATCH_KINDS[kind].defaults ?? {}), ...params }, target,
    created: now, expires: now + d * DAY, status: 'active', firedAt: null, alert: null,
  };
}

/** Add a watch, refusing a duplicate (same kind and target still active) or a ninth. → { watches, added, refused } */
export function addWatch(watches, watch) {
  const live = (watches ?? []).filter((w) => w.status === 'active');
  if (live.some((w) => w.kind === watch.kind && (w.target ?? null) === (watch.target ?? null)))
    return { watches, added: null, refused: 'duplicate' };
  if (live.length >= MAX_WATCHES) return { watches, added: null, refused: 'full' };
  return { watches: [...(watches ?? []), watch], added: watch, refused: null };
}

const ageHours = (fc, now) => (fc?.fetchedAt ? (now - fc.fetchedAt) / 3_600_000 : 0);
const fmt = (d) => d; // dates stay ISO (yyyy-mm-dd); the UI formats them

/** Check one watch. → { status: 'active' | 'fired' | 'expired' | 'waiting', alert? } (pure; does not change the watch) */
export function checkWatch(w, { forecast = null, requests = [], now = Date.now() } = {}) {
  if (w.status !== 'active') return { status: w.status };
  if (now > w.expires) return { status: 'expired' };
  const kind = WATCH_KINDS[w.kind];
  const base = { watchId: w.id, kind: w.kind, tag: kind.tag, at: now };

  if (w.kind === 'reply') {
    const r = requests.find((x) => x.id === w.target);
    if (!r) return { status: 'waiting' };
    if (r.reply || r.status === 'answered' || r.status === 'closed') return { status: 'expired', why: 'answered' };
    const sent = r.at ?? r.created ?? r.time;
    const waited = sent ? (now - new Date(sent).getTime()) / DAY : null;
    if (waited == null || waited < w.params.days) return { status: 'active' };
    const d = Math.floor(waited);
    return {
      status: 'fired',
      alert: { ...base, evidence: { requestId: r.id, daysWaiting: d },
        say: { bn: `আপনার অনুরোধ ${d} দিন ধরে উত্তর পায়নি। অফিসে আবার মনে করিয়ে দেওয়ার প্রস্তাব তৈরি আছে।`, en: `Your request has had no answer for ${d} days. A reminder to the office is ready for you to send.` },
        proposal: { action: 'follow_up', target: r.id } },
    };
  }

  const hours = forecast?.hours ?? [], days = forecast?.days ?? [];
  if (!hours.length && !days.length) return { status: 'waiting' };
  const stale = ageHours(forecast, now) > STALE_HOURS;
  if (stale) return { status: 'waiting', why: 'stale' };
  const saved = !!forecast.saved;
  const until = new Date(w.expires).toISOString().slice(0, 10);
  const inRange = (date) => date <= until;

  if (w.kind === 'spray') {
    const plan = sprayPlan(hours, { fromTime: forecast.now ?? hours[0]?.time, days: 2 });
    const win = plan.windows.find((x) => inRange(x.date));
    if (!win) return { status: 'active' };
    return {
      status: 'fired',
      alert: { ...base, saved, evidence: { date: fmt(win.date), from: win.from, to: win.to, hours: win.hours },
        say: { bn: `স্প্রে করার মতো আবহাওয়া: ${win.date}, ${win.from}টা থেকে ${win.to}টা (বাতাস, বৃষ্টি আর শুষ্কতা ঠিক আছে)। লেবেল পড়ে, মাস্ক-গ্লাভস পরে দিন।`,
          en: `Weather allows spraying on ${win.date}, ${win.from}:00 to ${win.to}:00 (wind, rain and drying are within limits). Read the label and wear mask and gloves.` } },
    };
  }
  if (w.kind === 'rain') {
    const d = days.find((x) => inRange(x.date) && x.rain != null && x.rain >= w.params.mm);
    if (!d) return { status: 'active' };
    return {
      status: 'fired',
      alert: { ...base, saved, evidence: { date: d.date, mm: Math.round(d.rain), chance: d.pop },
        say: { bn: `${d.date} তারিখে প্রায় ${Math.round(d.rain)} মিমি বৃষ্টির পূর্বাভাস (সম্ভাবনা ${d.pop}%)। সেচ, সার আর স্প্রে পিছিয়ে দিন, নালা খোলা রাখুন।`,
          en: `About ${Math.round(d.rain)} mm of rain forecast on ${d.date} (${d.pop}% chance). Hold off watering, fertiliser and spraying; keep drains open.` } },
    };
  }
  if (w.kind === 'heat' || w.kind === 'cold') {
    const hot = w.kind === 'heat';
    const d = days.find((x) => inRange(x.date) && (hot ? x.max != null && x.max >= w.params.c : x.min != null && x.min <= w.params.c));
    if (!d) return { status: 'active' };
    const t = Math.round(hot ? d.max : d.min);
    return {
      status: 'fired',
      alert: { ...base, saved, evidence: { date: d.date, c: t, limit: w.params.c },
        say: hot
          ? { bn: `${d.date} তারিখে সর্বোচ্চ ${t}° সে. পর্যন্ত গরম হতে পারে। সকালে বা বিকেলে সেচ দিন, দুপুরে মাঠের কাজ কম করুন।`, en: `Up to ${t} °C forecast on ${d.date}. Water early or late and avoid field work at midday.` }
          : { bn: `${d.date} তারিখে সর্বনিম্ন ${t}° সে. পর্যন্ত ঠান্ডা হতে পারে। বীজতলা ঢেকে রাখুন, সকালে পানি বদলান।`, en: `Down to ${t} °C forecast on ${d.date}. Cover seedbeds and change the water in the morning.` } },
    };
  }
  return { status: 'active' };
}

/** Check every watch. → { watches (updated), alerts (new, in order) }. Fired and expired watches stay for the record. */
export function runWatches(watches, ctx = {}) {
  const now = ctx.now ?? Date.now();
  const alerts = [];
  const next = (watches ?? []).map((w) => {
    if (w.status !== 'active') return w;
    const r = checkWatch(w, { ...ctx, now });
    if (r.status === 'fired') { alerts.push(r.alert); return { ...w, status: 'fired', firedAt: now, alert: r.alert }; }
    if (r.status === 'expired') return { ...w, status: 'expired' };
    return w;
  });
  return { watches: next, alerts };
}

/** Drop finished watches older than `keepDays`, so the list on the phone stays short. */
export function pruneWatches(watches, now = Date.now(), keepDays = 30) {
  return (watches ?? []).filter((w) => w.status === 'active' || (w.firedAt ?? w.expires) > now - keepDays * DAY);
}
