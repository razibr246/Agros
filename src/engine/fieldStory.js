// "The story of the field": what is on it now and how much, how old it is, how it looks, what may go wrong and what lies
// around it. Pure and tested (fieldStory.test.js). Everything comes from the field's own Sentinel-2 passes (fieldwatch.js),
// the saved surroundings (field_around.json) and the farmer's last crop-doctor answer; a part with no data is left out.
//
// What the ground shows today (green, bare, water) always comes first: a
// pattern that says "empty" is never shown as the crop of a green field, nor a crop as standing on bare ground.
import { matchSeason, previousRabi, stateNow, BARE } from './fieldwatch.js';
import { parseISO, daysBetween, bnDigits, fmtDate } from './dates.js';

export const STORY_CROPS = {
  mustard: { bn: 'সরিষা', en: 'Mustard' }, boro: { bn: 'বোরো ধান', en: 'Boro rice' }, wheat: { bn: 'গম', en: 'Wheat' }, lentil: { bn: 'মসুর ডাল', en: 'Lentil' },
  vegetables: { bn: 'শীতের সবজি', en: 'Winter vegetables' }, maize: { bn: 'ভুট্টা', en: 'Maize' }, aman: { bn: 'আমন ধান', en: 'Aman rice' },
  late_rabi: { bn: 'মুগ, তিল বা তরমুজ', en: 'Mung, sesame or watermelon' },
};
const DAY = 864e5;

const byCrop = (rows, key) => {
  const m = new Map();
  for (const r of rows) if (r[key]) m.set(r[key], (m.get(r[key]) ?? 0) + r.p);
  return [...m].map(([crop, p]) => ({ crop, p })).sort((a, b) => b.p - a.p);
};
const share = (x) => Math.round(x * 100);
const T2 = (bn, en) => ({ bn: bnDigits(bn), en });
const areaText = (dec) => T2(`${Math.round(dec)} শতক (${Math.round((dec / 33) * 10) / 10} বিঘা)`, `${Math.round(dec)} decimal (${Math.round((dec / 33) * 10) / 10} bigha)`);

// reading: readField(); areaDec: the outline's area; around: one field of field_around.json, only while the pin is where it
// was read; doctor: { name: {bn, en}, date } of the farmer's last crop-doctor answer for this field.
export function fieldStory({ reading, areaDec, around = null, doctor = null }) {
  const last = reading?.last;
  if (!last || !reading.top) return null;
  const t = last.t ?? parseISO(last.d), state = stateNow(reading.series), area = areaText(areaDec);
  const day = (k) => fmtDate(t, k);
  if (reading.top.pattern.notField) return { state: 'notfield', crop: null, sure: 'no', title: T2('এখানে মাঠ দেখা যাচ্ছে না', 'This does not look like a field'), area, day: last.d, candidates: [], level: 'warn', lines: [], problems: reading.findings, risks: [] };

  const rows = reading.guess; // fieldwatch.weighGuesses: this winter, last winter and today's ground
  const nowCrops = byCrop(rows, 'now'), nextCrops = byCrop(rows.filter((r) => !r.now), 'next');
  const green = state === 'standing' || state === 'young';
  const best = green ? nowCrops[0] ?? null : null, next = !green ? nextCrops[0] ?? null : null;
  const p = best?.p ?? 0;
  const sure = !green ? 'seen' : p >= 0.5 ? 'likely' : p >= 0.3 ? 'maybe' : 'unknown';
  const crop = sure === 'likely' || sure === 'maybe' ? best.crop : null;
  const N = crop && STORY_CROPS[crop], X = next && next.p >= 0.3 ? STORY_CROPS[next.crop] : null;

  // neither leads: the two likeliest, when together they carry at least half
  const two = sure === 'unknown' && nowCrops.length > 1 && nowCrops[0].p + nowCrops[1].p >= 0.5 ? nowCrops.slice(0, 2).map((c) => STORY_CROPS[c.crop]) : null;
  const title = state === 'water' ? T2('জমিতে এখন পানি', 'Water on the field now')
    : state === 'cut' ? T2('ফসল কাটা হচ্ছে বা সবে কাটা হয়েছে', 'The crop is being cut or was just cut')
    : state === 'bare' ? T2('জমি এখন ফাঁকা', 'The field is empty now')
      : N ? (sure === 'likely' ? T2(N.bn, N.en) : T2(`সম্ভবত ${N.bn}`, `Probably ${N.en.toLowerCase()}`))
        : two ? T2(`${two[0].bn} অথবা ${two[1].bn}`, `${two[0].en} or ${two[1].en.toLowerCase()}`) : T2('ফসল আছে, কোনটা এখনো নিশ্চিত নয়', 'A crop is standing; which one is not clear yet');
  const lines = [];
  const add = (key, bn, en, tone = null) => lines.push({ key, tone, ...T2(bn, en) });

  // what and how much
  const g = share(last.ndvi);
  if (green) add('crop', `${area.bn} জমিতে ${N ? `${sure === 'maybe' ? 'সম্ভবত ' : ''}${N.bn}` : 'ফসল'} ${state === 'standing' ? 'দাঁড়িয়ে আছে' : 'ছোট অবস্থায় আছে'}। ${day('bn')} তারিখের ছবিতে সবুজ ${g}/১০০।`,
    `${N ? `${sure === 'maybe' ? 'Probably ' : ''}${N.en.toLowerCase()}`.replace(/^./, (c) => c.toUpperCase()) : 'A crop'} ${state === 'standing' ? 'standing' : 'still young'} on ${area.en}. Green cover was ${g}/100 on ${day('en')}.`);
  else add('crop', `${area.bn} জমিতে ${state === 'water' ? 'পানি দেখা যাচ্ছে' : state === 'cut' ? 'সবুজ দ্রুত কমছে, ফসল কাটা হচ্ছে বা সবে কাটা হয়েছে' : 'এখন কোনো ফসল দাঁড়িয়ে নেই'} (${day('bn')}, সবুজ ${g}/১০০)।${X ? ` গত শীতের ধারা মিললে এরপর ${X.bn} আসবে।` : ''}`,
    `${state === 'water' ? 'Water shows' : state === 'cut' ? 'Green is falling fast, so the crop is being cut or was just cut,' : 'No crop is standing'} on ${area.en} (${day('en')}, green cover ${g}/100).${X ? ` If it goes like last winter, ${X.en.toLowerCase()} comes next.` : ''}`);

  // age: since the last pass that saw almost bare ground (a sown field with tiny seedlings looks bare too, so this is not a sowing date)
  if (green) {
    const bare = [...reading.series].reverse().find((o) => o.d < last.d && o.ndvi < BARE);
    const days = bare ? daysBetween(parseISO(bare.d), t) : null;
    if (days != null && days <= 150) add('age', `${fmtDate(parseISO(bare.d), 'bn')} জমি প্রায় ফাঁকা ছিল বা চারা খুব ছোট ছিল; ফসল এতটা বেড়েছে তার পরের ${days} দিনে।`, `On ${fmtDate(parseISO(bare.d), 'en')} the field was almost bare or had only tiny seedlings; the crop has grown this much in the ${days} days since.`);
    const own = N && rows.find((x) => x.now === crop && x.id !== 'late_rabi');
    if (own) {
      const m0 = new Date(reading.season.start).getUTCMonth() + 1;
      const st = own.pattern.stages.filter(([m, d]) => t >= Date.UTC(m < m0 ? reading.season.year + 1 : reading.season.year, m - 1, d) + own.shift * DAY).pop() ?? own.pattern.stages[0];
      add('stage', `সাধারণ ক্যালেন্ডারে এখন: ${st[2]}।`, `By the usual calendar, now: ${st[3].toLowerCase()}.`);
    }
  }

  // condition
  const vig = reading.findings.find((f) => f.kind === 'vigour');
  if (green && N && vig && rows[0].id === reading.top.id) lines.push({ key: 'condition', tone: vig.tone, bn: vig.bn, en: vig.en });
  const uneven = reading.findings.find((f) => f.kind === 'uneven');
  if (green) lines.push({ key: 'even', tone: uneven ? 'watch' : 'ok', ...(uneven ? { bn: uneven.bn, en: uneven.en } : T2('জমির ভেতরে আলাদা করে দুর্বল অংশ চোখে পড়ছে না।', 'No part of the field stands out as weaker.')) });

  // the year before, on the same field
  const rabi = reading.season.key === 'rabi' ? reading.lastRabi : matchSeason(reading.series, previousRabi(t));
  if (rabi?.[0]?.p >= 0.3 && rabi[0].n >= 4) add('before', `গত শীতে এখানে ছিল: ${rabi[0].pattern.name.bn}।`, `Last winter here: ${rabi[0].pattern.name.en.toLowerCase()}.`);

  // around
  if (around) {
    const parts = [['crops', 'ফসলি জমি', 'farmland'], ['trees', 'গাছপালা', 'trees'], ['built', 'গ্রাম ও বসতবাড়ি', 'villages and homes'], ['water', 'পানি', 'water'], ['range', 'খোলা জমি বা ঘাস', 'open or grassy land'], ['bare', 'খালি মাটি বা বালু', 'bare ground or sand']]
      .map(([k, bn, en]) => ({ bn, en, v: share(around.cover?.[k] ?? 0) })).filter((x) => x.v >= 3).sort((a, b) => b.v - a.v).slice(0, 4);
    if (parts.length) add('around', `৩০০ মিটারের মধ্যে (${around.landcover_year} সালের মানচিত্রে): ${parts.map((x) => `${x.bn} ${x.v}%`).join(', ')}।`, `Within 300 m, on the ${around.landcover_year} land map: ${parts.map((x) => `${x.en} ${x.v}%`).join(', ')}.`);
    if (around.now && Math.abs(daysBetween(parseISO(around.pass), t)) <= 10) add('neighbours', `আশপাশের জমির ${share(around.now.green)}% এখন সবুজ, ${share(around.now.bare)}% ফাঁকা মাটি।`, `Of the land around, ${share(around.now.green)}% is green now and ${share(around.now.bare)}% is bare soil.`);
  }

  // disease: a satellite cannot see one; the last leaf photo can
  if (doctor?.name) add('disease', `পাতার ছবিতে শেষ যা পাওয়া গেছে (${fmtDate(doctor.date, 'bn')}): ${doctor.name.bn}।`, `Last leaf photo (${fmtDate(doctor.date, 'en')}): ${doctor.name.en}.`, 'watch');
  else add('disease', green ? 'উপগ্রহ রোগের নাম বলতে পারে না। রোগ আছে কি না জানতে পাতার ছবি তুলুন।' : 'এখন দাঁড়ানো ফসল নেই, তাই রোগ দেখার কিছু নেই।', green ? 'A satellite cannot name a disease. Photograph a leaf to find out.' : 'No crop is standing, so there is no disease to look for now.');

  // problems: only findings about a crop that is really there
  // and, for its green against the crop's usual curve, only when that is the crop named here
  const problems = reading.findings.filter((f) => f.tone !== 'ok' && (green ? f.kind !== 'vigour' || rows[0]?.id === reading.top.id : f.kind === 'flood')
    && f.kind !== 'uneven' && !(f.kind === 'vigour' && lines.some((l) => l.key === 'condition')));
  const riskOk = green && reading.risks.length && rows[0]?.id === reading.top.id;
  return {
    state, crop, sure, title, area, day: last.d, green: g, next: X ? next.crop : null,
    candidates: (green ? nowCrops : nextCrops).slice(0, 3).map((c) => ({ ...c, name: STORY_CROPS[c.crop] })),
    level: [...lines, ...problems].some((x) => x.tone === 'warn') ? 'warn' : [...lines, ...problems].some((x) => x.tone === 'watch' && x.key !== 'disease') ? 'watch' : 'ok',
    lines, problems, risks: riskOk ? reading.risks : [],
  };
}
