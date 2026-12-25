// Agros Voice brain: a pure, role-aware dialogue engine.
//
//   respond(text, snapshot, session) -> { say, rows?, chips, effects, session }
//
// * `snapshot` is plain JSON built by snapshot.js from what the app already computed (NASA POWER climate backtest,
//   soil, crop rules, harvest-glut model, requests, area alerts). The brain invents no agronomy: it can only read
//   the snapshot back in plain spoken Bangla (or English).
// * Anything that changes state (send a problem report, reply to a farmer, advise an area, tell the upazila
//   officer) is returned as an `effect` and only after the person says yes. The UI applies effects through the
//   same reducer actions the on-screen buttons use, so voice and screen can never disagree.
// * No imports except ./bn.js and ./lexicon.js, so this file also runs in Node tests and in services/voice-agent.
import { fold, foldAll, bestHit, hasAny, tokens, makeT, joinList, num, speakable, normalizeDialect, detectDialect } from './bn.js';
import { CROP_WORDS, YES, NO, INTENTS, SYMPTOM_WORDS, URGENT_WORDS, EMERGENCY_WORDS, ORDINALS } from './lexicon.js';
import { fmtDate } from '../engine/dates.js';
import { queryChakraLLM } from '../engine/chakraLLM.js';

const FARMER_INTENTS = ['stop', 'repeat', 'langEn', 'langBn', 'help', 'compare', 'plan', 'when', 'why', 'water', 'weather', 'harvest', 'price', 'next', 'soil', 'problem', 'officer', 'myreq', 'nasa', 'greet'];
const OFFICER_INTENTS = ['stop', 'repeat', 'langEn', 'langBn', 'help', 'briefing', 'requests', 'open_req', 'more_photo', 'resolve', 'alerts', 'send_advice', 'escalate', 'supply', 'slots', 'farmers', 'upazila_advice', 'upazila', 'ack', 'radar', 'nasa', 'greet'];

export const KRISHI_CALL_CENTRE = '১৬১২৩'; // Agriculture Information Service helpline; verify before a public launch
export const IVR_SHORTCODE = '16123';
export const EMERGENCY_NUMBER = '৯৯৯';

export function createSession(opts = {}) {
  const { role = 'farmer', lang, dialect = null } = opts ?? {};
  const hasLang = lang === 'bn' || lang === 'en';
  return { role, lang: hasLang ? lang : 'en', autoLang: !hasLang, dialect, state: null, focusRequest: null, lastSay: '', spoken: {}, turns: 0 };
}

const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const L = (o, lang) => (o ? (typeof o === 'string' ? o : o[lang] ?? o.bn ?? '') : '');
const first = (list) => (list && list.length ? list[0] : null);
const isOfficer = (s) => s.role === 'saao' || s.role === 'uao';

function classify(text, role) {
  const allowed = role === 'farmer' ? FARMER_INTENTS : OFFICER_INTENTS;
  const toks = tokens(text);
  let best = null;
  allowed.forEach((id, order) => {
    if (id === 'greet' && toks.length > 4) return;
    const hit = bestHit(text, INTENTS[id]);
    if (hit < 2) return;
    // longer phrase wins; on a tie the intent listed first wins
    if (!best || hit > best.hit || (hit === best.hit && order < best.order)) best = { id, hit, order };
  });
  return best?.id ?? null;
}

const cropIn = (text) => {
  let best = null;
  for (const [id, words] of Object.entries(CROP_WORDS)) {
    const h = bestHit(text, words);
    if (h && (!best || h > best.h)) best = { id, h };
  }
  return best?.id ?? null;
};

const yesNo = (text) => {
  const t = tokens(text);
  const yes = t.some((w) => YES.includes(w)) || YES.some((k) => k.includes(' ') && text.includes(k));
  const no = t.some((w) => NO.includes(w)) || NO.some((k) => k.includes(' ') && text.includes(k));
  if (yes && !no) return 'yes';
  if (no && !yes) return 'no';
  return null;
};

const NOMBOR = fold('নম্বর');
const NUM_RE = new RegExp(`(?:^| )([1-3]) ?(?:${NOMBOR}|number|no)(?: |$)`);
const ordinalIn = (text) => {
  const m = text.match(NUM_RE);
  if (m) return Number(m[1]) - 1;
  for (const o of ORDINALS) if (hasAny(text, o.words)) return o.n;
  return null;
};
const NEXT_WORDS = foldAll(['পরেরটা', 'পরেরটি', 'next']);
const AREA_WORDS = foldAll(['সতর্ক', 'এলাকা', 'alert', 'area']);

// ───────────────────────────── public API ─────────────────────────────

export function greeting(snap, session) {
  const { lang } = session;
  const T = makeT(lang);
  if (isOfficer(session)) {
    const o = snap.officer;
    const title = session.role === 'uao' ? T('উপজেলা কৃষি অফিসার', 'upazila agriculture officer') : T('উপসহকারী কৃষি কর্মকর্তা', 'sub-assistant agriculture officer');
    return out(session, T(`আসসালামু আলাইকুম, ${L(o.name, lang)}। আমি এগ্রোস ভয়েস সহকারী। আজকের অবস্থা শুনতে "আজকের অবস্থা" বলুন, অথবা অনুরোধ, সতর্কতা, কবে কত ফসল উঠবে, যা জানতে চান বলুন।`, `Assalamu alaikum, ${L(o.name, lang)}, ${title}. I am the Agros voice assistant. Say "today's briefing", or ask about requests, alerts or harvest timing.`), {
      chips: officerChips(session),
    });
  }
  const f = snap.farmer;
  return out(session, T(`আসসালামু আলাইকুম, ${L(f.name, lang)}। আমি আপনার মাঠের সহকারী। এই রবিতে কী লাগাবেন, আজ সেচ লাগবে কি না, ফসল কবে উঠবে, বা মাঠের কোনো সমস্যা — যা জানতে চান বলুন।`, `Assalamu alaikum, ${L(f.name, lang)}. I am your field assistant. Ask what to plant this Rabi, whether to irrigate today, when the harvest is, or tell me about a problem in your field.`), { chips: farmerChips(session) });
}

export function respond(rawText, snap, session) {
  session.turns += 1;
  const dialectInfo = detectDialect(rawText);
  if (dialectInfo.markers.length || !session.dialect) session.dialect = dialectInfo.dialect;
  const normalizedRaw = normalizeDialect(rawText, session.dialect);
  const text = fold(normalizedRaw);
  const early = classify(text, session.role);
  if (session.autoLang && early !== 'langEn' && early !== 'langBn') {
    if (/[\u0980-\u09ff]/.test(String(rawText ?? ''))) {
      session.lang = 'bn';
    } else if (/[a-z]/i.test(String(rawText ?? '')) && session.turns === 1) {
      session.lang = 'en';
    }
  }
  const lang = session.lang;
  if (!text) return out(session, makeT(lang)('দুঃখিত, শুনতে পাইনি। আবার বলবেন?', 'Sorry, I did not catch that. Could you say it again?'));

  // 1. Danger to life is never routed through crop logic.
  if (hasAny(text, EMERGENCY_WORDS)) return emergency(session);

  // 2. Words that work everywhere.
  if (early === 'langEn') { session.lang = 'en'; session.autoLang = false; return out(session, 'Sure, I will speak English now.', { effects: [{ type: 'setLang', lang: 'en' }], chips: isOfficer(session) ? officerChips(session) : farmerChips(session) }); }
  if (early === 'langBn') { session.lang = 'bn'; session.autoLang = false; return out(session, 'ঠিক আছে, এখন থেকে বাংলায় বলব।', { effects: [{ type: 'setLang', lang: 'bn' }], chips: isOfficer(session) ? officerChips(session) : farmerChips(session) }); }
  if (early === 'repeat' && session.lastSay) return out(session, session.lastSay, { keepLast: true });
  if (early === 'stop') { session.state = null; return out(session, makeT(lang)('ঠিক আছে। দরকার হলে আবার ডাকবেন। আল্লাহ হাফেজ।', 'Okay. Call me whenever you need me. Goodbye.'), { effects: [{ type: 'stop' }] }); }

  // 3. Mid-conversation states (confirm / dictate).
  const st = session.state;
  if (st) {
    const r = continueState(text, rawText, snap, session, early);
    if (r) return r;
  }

  // 4. Fresh question.
  return isOfficer(session) ? officerTurn(text, rawText, snap, session, early) : farmerTurn(text, rawText, snap, session, early);
}

// ───────────────────────────── output helper ─────────────────────────────
function out(session, say, extra = {}) {
  const s = speakable(say);
  if (!extra.keepLast) session.lastSay = s;
  return { say: s, rows: extra.rows ?? null, chips: extra.chips ?? [], effects: extra.effects ?? [], nav: extra.nav ?? null, session };
}

function emergency(session) {
  const T = makeT(session.lang);
  session.state = null;
  return out(session, T(`এটা জীবনের ঝুঁকির মতো শোনাচ্ছে। এখনই ${EMERGENCY_NUMBER} নম্বরে ফোন করুন এবং কাছের কাউকে ডাকুন। ফসলের কথা পরে হবে।`, 'That sounds like a danger to life. Call 999 right now and call someone nearby. Crops can wait.'));
}

const farmerChips = (s) => makeT(s.lang)(['কী লাগাব?', 'বিকল্পগুলোর তুলনা', 'আজ সেচ লাগবে?', 'ফসল কবে উঠবে?', 'পরের ফসল কী?', 'সমস্যা জানাতে চাই', 'অফিসারের সঙ্গে কথা'], ['What to plant?', 'Compare the options', 'Water today?', 'Harvest date?', 'Next crop?', 'Report a problem', 'Talk to my officer']);
const officerChips = (s) => (s.role === 'uao'
  ? makeT(s.lang)(['আজকের অবস্থা', 'ইউনিয়ন র‍্যাংকিং', 'মাঠকর্মীরা কী জানিয়েছে?', 'কবে কত ফসল উঠবে?', 'রোপণ রাডার', 'পুরো উপজেলায় পরামর্শ'], ['Today’s briefing', 'Union ranking', 'What was sent up?', 'Harvest timing', 'Ropon Radar', 'Advise the whole upazila'])
  : makeT(s.lang)(['আজকের অবস্থা', 'জরুরি অনুরোধ', 'এলাকার সতর্কতা', 'কবে কত ফসল উঠবে?', 'লাগানোর পালা', 'রোপণ রাডার'], ['Today’s briefing', 'Urgent requests', 'Area alerts', 'Harvest timing', 'Planting slots', 'Ropon Radar']));

// A one-time note about where the numbers come from; honest about placeholder data.
function provenance(snap, session, key) {
  if (session.spoken[key]) return '';
  session.spoken[key] = true;
  const T = makeT(session.lang);
  return snap.prov.climate === 'REAL'
    ? T(' হিসাবটা নাসা পাওয়ারের ২৫ বছরের আবহাওয়ার তথ্য থেকে করা।', ' This is worked out from 25 years of NASA POWER weather data.')
    : T(' মনে রাখবেন, এখন আবহাওয়ার তথ্য নমুনা, আসল নাসা তথ্য বসালে হিসাব বদলাবে।', ' Note: the weather data is a placeholder for now; the numbers will change once real NASA data is loaded.');
}

// ───────────────────────────── farmer ─────────────────────────────

function farmerTurn(text, raw, snap, session, intent) {
  const lang = session.lang;
  const T = makeT(lang);
  const f = snap.farmer;
  const p = snap.plan;
  const crop = cropIn(text);

  // Someone describing symptoms without saying "problem" ("টমেটোর পাতায় দাগ") is reporting a problem.
  const symptom = detectSymptom(text);
  if (!intent && symptom) intent = 'problem';
  if (!intent && crop) intent = crop === 'aman' || crop === 'aus' || crop === 'mungbean' || crop === 'sesame' || crop === 'jute' ? 'next' : 'plan';

  switch (intent) {
    case 'greet': return greeting(snap, session);
    case 'help': return out(session, T('আমি এসব বলতে পারি: এই রবিতে কী লাগাবেন, কবে লাগাবেন, আজ সেচ লাগবে কি না, আবহাওয়া, ফসল কবে উঠবে, একই সময়ে সবার ফসল উঠে দাম পড়ার ঝুঁকি, পরের ফসল কী, আর মাঠের সমস্যা কৃষি অফিসারকে জানানো।', 'I can tell you what to plant this Rabi and when, whether to irrigate today, the weather, when your harvest comes, the price-drop risk, what comes next, and I can send a field problem to your agriculture officer.'), { chips: farmerChips(session) });

    case 'plan': {
      if (crop && crop !== p.crop.id && snap.alts?.[crop]) return out(session, altCrop(snap.alts[crop], lang), { chips: farmerChips(session) });
      return out(session, planSay(snap, session) + provenance(snap, session, 'plan'), { chips: T(['কেন?', 'বিকল্পগুলোর তুলনা', 'কবে লাগাব?', 'পরের ফসল কী?'], ['Why?', 'Compare the options', 'When to plant?', 'Next crop?']), rows: planRows(snap, lang) });
    }
    case 'compare': return out(session, compareSay(snap, session), { chips: T(['কেন?', 'অফিসারের সঙ্গে কথা', 'কবে লাগাব?'], ['Why?', 'Talk to my officer', 'When to plant?']), rows: (snap.compare?.cols ?? []).map((c) => `${L(c.crop, lang)}: ${num(c.score, lang)}`) });
    case 'when': {
      const g = p.glut.level === 'High' || p.glut.level === 'Medium'
        ? T(` তবে আপনার ইউনিয়নে অনেকেই কাছাকাছি সময়ে লাগাচ্ছেন, তাই দাম পড়ার ঝুঁকি ${riskWord(p.glut.level, lang)}। কয়েক দিন আগে বা পরে লাগালে ভালো।`, ` But many farmers in your union plant around then, so the price-drop risk is ${riskWord(p.glut.level, lang)}. Planting a few days earlier or later helps.`)
        : '';
      return out(session, T(`${L(p.crop, lang)} ${L(p.plantDate, lang)} তারিখে ${L(p.act, lang)}।${g}`, `Plant ${L(p.crop, lang)} on ${L(p.plantDate, lang)}: ${L(p.act, lang)}.${g}`), { chips: T(['কেন?', 'ফসল কবে উঠবে?'], ['Why?', 'Harvest date?']) });
    }
    case 'why': {
      const r = p.reasons.slice(0, 3).map((x) => L(x, lang));
      return out(session, T(`এভাবে হিসাব করেছি। ${r.join('। ')}।`, `Here is why. ${r.join('. ')}.`) + provenance(snap, session, 'why'), { rows: r });
    }
    case 'water': {
      const w = snap.today;
      const reasons = w.water.reasons.slice(0, 2).map((x) => L(x, lang)).join('। ');
      const head = { GREEN: T('আজ সেচ লাগবে না।', 'No need to irrigate today.'), YELLOW: T('জমিতে গিয়ে মাটি দেখে নিন, তারপর ঠিক করুন।', 'Go and check the soil first, then decide.'), ORANGE: T('আজ সেচ দিন।', 'Irrigate today.'), RED: T('জমি খুব শুকনো, এখনই সেচ দিন।', 'The field is very dry. Irrigate now.') }[w.water.color];
      const live = w.weather.live ? '' : T(' আবহাওয়া এখনো আনা যায়নি, তাই জমির মাটি হাতে নিয়ে দেখুন।', ' The weather could not be fetched yet, so feel the soil.');
      return out(session, `${head} ${reasons}${lang === 'bn' ? '।' : '.'}${live}`, { chips: T(['আবহাওয়া কেমন?', 'ফসল কবে উঠবে?'], ['How is the weather?', 'Harvest date?']) });
    }
    case 'weather': {
      const w = snap.today.weather;
      if (!w.live) return out(session, T('এই মুহূর্তে আপনার জমির আবহাওয়া আনা যায়নি। ইন্টারনেট দেখে আবার জিজ্ঞেস করুন।', 'I could not fetch the weather at your field just now. Check the internet and ask again.'));
      const alerts = snap.today.alerts.map((a) => L(a, lang));
      return out(session, T(`গত সাত দিনে বৃষ্টি হয়েছে ${num(w.rain7, lang)} মিলিমিটার, আগামী তিন দিনে ${num(w.rainNext3, lang)} মিলিমিটার হতে পারে, আজ সর্বোচ্চ তাপমাত্রা ${num(w.tmax, lang)} ডিগ্রি।${alerts.length ? ` ${alerts.join(' ')}` : ''}`, `Rain in the last 7 days was ${num(w.rain7, lang)} mm, ${num(w.rainNext3, lang)} mm may fall in the next 3 days, and today’s high is ${num(w.tmax, lang)} degrees.${alerts.length ? ` ${alerts.join(' ')}` : ''}${w.live ? '' : ' This is sample weather.'}`));
    }
    case 'harvest': {
      const y = p.yield;
      const sameMaund = y && num(y.maundLow, lang) === num(y.maundHigh, lang);
      const yl = y
        ? sameMaund
          ? T(` ${num(f.areaBigha, lang, 1)} বিঘায় আনুমানিক প্রায় ${num(y.maundLow, lang)} মণ ফলন হতে পারে।`, ` On ${num(f.areaBigha, lang, 1)} bigha you can expect roughly ${num(y.maundLow, lang)} maund.`)
          : T(` ${num(f.areaBigha, lang, 1)} বিঘায় আনুমানিক ${num(y.maundLow, lang)} থেকে ${num(y.maundHigh, lang)} মণ ফলন হতে পারে।`, ` On ${num(f.areaBigha, lang, 1)} bigha you can expect roughly ${num(y.maundLow, lang)} to ${num(y.maundHigh, lang)} maund.`)
        : '';
      return out(session, T(`${L(p.crop, lang)} ${L(p.harvest.start, lang)} থেকে ${L(p.harvest.end, lang)} এর মধ্যে তোলার সময় হবে।${yl} এটা পরিকল্পনার আনুমানিক হিসাব।`, `${L(p.crop, lang)} should be ready between ${L(p.harvest.start, lang)} and ${L(p.harvest.end, lang)}.${yl} This is a planning estimate.`) + provenance(snap, session, 'harvest'), { chips: T(['দামের ঝুঁকি কেমন?', 'পরের ফসল কী?'], ['Price-drop risk?', 'Next crop?']) });
    }
    case 'price': {
      const lvl = p.glut.level;
      const base = T(`আমি দামের পূর্বাভাস দিই না। তবে একই সপ্তাহে সবার ফসল উঠলে দাম পড়ে। আপনার ${L(p.crop, lang)}র জন্য এই ঝুঁকি ${riskWord(lvl, lang)}।`, `I do not forecast prices. But when everyone harvests in the same week, prices fall. For your ${L(p.crop, lang)} that risk is ${riskWord(lvl, lang)}.`);
      const adv = lvl === 'Low' ? '' : T(' লাগানোর তারিখ কয়েক দিন সরালে ঝুঁকি কমে; উপজেলা কৃষি অফিসে কথা বলে নিন।', ' Moving your planting date by a few days lowers the risk; talk to the upazila agriculture office.');
      return out(session, base + adv, { chips: T(['কবে লাগাব?', 'অফিসারের সঙ্গে কথা'], ['When to plant?', 'Talk to my officer']) });
    }
    case 'next': {
      const rt = snap.rotation;
      if (!rt || (!rt.best && !rt.directAman)) return out(session, T('পরের ফসলের হিসাব এখনো করা যায়নি। আগে মৌসুমের পরিকল্পনা পাকা করুন।', 'I cannot work out the next crop yet. Confirm your season plan first.'));
      if (rt.directAman) return out(session, T(`এই রবির ফসল উঠতে দেরি হবে, তাই মাঝখানের ফসলের সময় থাকবে না। সোজা আমন ধানের কথা ভাবুন। ${L(rt.caution, lang)}`, `This crop finishes late, so there is no time for a short crop in between. Think about Aman rice directly. ${L(rt.caution, lang)}`));
      const alt = rt.alternatives.map((a) => L(a.crop, lang));
      return out(session, T(`${L(p.crop, lang)} ওঠার পর ${L(rt.sowDate, lang)} নাগাদ ${L(rt.best.crop, lang)} বোনা ভালো। ${L(first(rt.best.why), lang)}।${alt.length ? ` বিকল্প: ${joinList(alt, lang)}।` : ''} ${L(rt.caution, lang)}`, `After ${L(p.crop, lang)}, sow ${L(rt.best.crop, lang)} around ${L(rt.sowDate, lang)}. ${L(first(rt.best.why), lang)}.${alt.length ? ` Alternatives: ${joinList(alt, lang)}.` : ''} ${L(rt.caution, lang)}`), { chips: T(['কেন?', 'আজ সেচ লাগবে?'], ['Why?', 'Water today?']) });
    }
    case 'soil': {
      const llm = queryChakraLLM(raw || text, { role: 'farmer', lang, farmer: snap.farmer, chosen: snap.plan });
      if (llm && (llm.intent === 'fertilizer_dose' || llm.intent === 'soil_chemistry')) {
        return out(session, llm.reply, { nav: llm.nav, tags: llm.tags });
      }
      const s = snap.soil;
      return out(session, T(`আন্তর্জাতিক মাটির মানচিত্রের আনুমানিক হিসাবে (মাটি পরীক্ষা নয়) আপনার জমির মাটির পিএইচ ${num(s.ph, lang, 1)}, জৈব পদার্থ ${num(s.om, lang, 1)} শতাংশ। ${s.notes.slice(0, 2).map((x) => L(x, lang)).join('। ')}।${s.sample ? ' এটা নমুনা মাটির তথ্য, এসআরডিআই-এর আসল তথ্য বসলে বদলাতে পারে।' : ''} সারের নির্দিষ্ট মাত্রা উপজেলা কৃষি অফিস থেকে জেনে নিন।`, `By a global soil map’s estimate (not a soil test), your field’s soil pH is ${num(s.ph, lang, 1)} with ${num(s.om, lang, 1)} percent organic matter. ${s.notes.slice(0, 2).map((x) => L(x, lang)).join('. ')}.${s.sample ? ' This is sample soil data until real SRDI values are loaded.' : ''} Ask the upazila agriculture office for exact fertiliser amounts.`));
    }
    case 'officer': {
      return out(session, T(`আপনার কৃষি কর্মকর্তা ${L(f.upazila, lang)} উপজেলা কৃষি অফিসার ${L(f.uao, lang)}। আমাকে সমস্যাটা বললে আমি সরাসরি তাঁর কাছে পাঠিয়ে দিতে পারি। জরুরি হলে কৃষি কল সেন্টারে ${KRISHI_CALL_CENTRE} নম্বরে ফোন করুন।`, `Your agriculture officer is ${L(f.uao, lang)}, the ${L(f.upazila, lang)} upazila agriculture officer. Tell me the problem and I will send it straight to them. For urgent help call the Krishi Call Centre on 16123.`), { chips: T(['সমস্যা জানাতে চাই', 'আমার অনুরোধের অবস্থা'], ['Report a problem', 'My requests']) });
    }
    case 'myreq': {
      const reqs = snap.requests.slice(0, 3);
      const adv = snap.advisories.slice(0, 1);
      if (!reqs.length && !adv.length) return out(session, T('আপনি এখনো কোনো অনুরোধ পাঠাননি, আর কোনো বার্তাও আসেনি। সমস্যা হলে আমাকে বলুন।', 'You have not sent any request and there are no messages. Tell me if something is wrong.'), { chips: T(['সমস্যা জানাতে চাই'], ['Report a problem']) });
      const st = (r) => ({ open: T('উত্তরের অপেক্ষায়', 'waiting'), need_info: T('আরও ছবি চেয়েছেন', 'asked for more photos'), answered: T('উত্তর এসেছে', 'answered'), resolved: T('মিটে গেছে', 'resolved') }[r.status]);
      const rl = reqs.map((r) => `${L(r.symptom, lang)}, ${st(r)}`);
      const al = adv.length ? T(` সর্বশেষ বার্তা: ${clip(L(adv[0].text, lang), 220)}`, ` Latest message: ${clip(L(adv[0].text, lang), 220)}`) : '';
      return out(session, T(`আপনার ${num(snap.requests.length, lang)}টি অনুরোধ আছে। ${rl.join('; ')}।${al}`, `You have ${num(snap.requests.length, lang)} request(s). ${rl.join('; ')}.${al}`), { rows: rl });
    }
    case 'nasa': {
      const real = snap.prov.climate === 'REAL';
      return out(session, real
        ? T('আবহাওয়ার হিসাব নাসা পাওয়ারের গত ২৫ বছরের দৈনিক তাপমাত্রা ও বৃষ্টি থেকে, যা উপগ্রহ আর মডেল মিলিয়ে তৈরি, উপজেলার প্রায় ৫০ কিলোমিটারের ঘরের; তাপমাত্রা আবহাওয়া অধিদপ্তরের স্টেশনের সঙ্গে মেলানো। প্রতিটি ফসল আর তারিখ আমি সেই ২৫টি মৌসুমে আবার চালিয়ে দেখি কতবার আবহাওয়া ঠিক ছিল। মাটি একটা আন্তর্জাতিক মানচিত্রের আনুমানিক হিসাব, মাটি পরীক্ষা নয়; দাম আর খরচ সরকারি প্রকাশিত তথ্য; ফলন দেশের গড়। পাশের কৃষকদের পরিকল্পনা নমুনা। তাই চূড়ান্ত সিদ্ধান্তের আগে মাটি পরীক্ষা করান আর কৃষি অফিসে কথা বলুন।', 'The weather numbers come from 25 years of daily NASA POWER temperature and rain, built from satellites and a model, for a cell of about 50 km round the upazila; temperatures are matched to the Meteorological Department’s station. For each crop and date I replay those 25 seasons to see how often the weather was fine. The soil is an estimate from a global map, not a soil test; prices and costs are published government figures; yields are national averages. The neighbours’ plans are samples. So test your soil and talk to the agriculture office before you commit.')
        : T('আবহাওয়ার পদ্ধতি নাসা পাওয়ারের গত ২৫ বছরের তথ্যের জন্য তৈরি, কিন্তু এখন তার জায়গায় নমুনা তথ্য বসানো আছে। আসল তথ্য বসালে সব সংখ্যা নিজে থেকে বদলে যাবে। মাটি, দাম আর খরচও নমুনা।', 'The method is built for 25 years of NASA POWER data, but sample data is loaded right now. Every number will change by itself once the real data is loaded. Soil, prices and costs are samples too.'));
    }
    case 'problem': return startProblem(text, raw, snap, session, symptom, crop);
    default: {
      const llm = queryChakraLLM(raw || text, {
        role: 'farmer',
        lang,
        farmer: snap.farmer,
        chosen: snap.plan,
        water: snap.today?.water,
        weather: snap.today?.weather,
      });
      if (llm && llm.reply) {
        return out(session, llm.reply, { nav: llm.nav, tags: llm.tags });
      }
      return fallback(session, farmerChips(session));
    }
  }
}

function riskWord(level, lang) {
  return { Low: makeT(lang)('কম', 'low'), Medium: makeT(lang)('মাঝারি', 'medium'), High: makeT(lang)('বেশি', 'high') }[level];
}

function planSay(snap, session) {
  const lang = session.lang;
  const T = makeT(lang);
  const p = snap.plan;
  const f = snap.farmer;
  const crop = L(p.crop, lang);
  const date = L(p.plantDate, lang);
  const act = L(p.act, lang);
  let head;
  if (p.label === 'KEEP') head = T(`${crop} রাখাই ভালো।`, `Keep ${crop}.`);
  else if (p.label === 'ADJUST') head = T(`${crop} রাখুন, তবে লাগানোর সময় ${num(Math.abs(p.shiftDays), lang)} দিন ${p.shiftDays < 0 ? 'এগিয়ে' : 'পিছিয়ে'} আনুন।`, `Keep ${crop}, but plant ${num(Math.abs(p.shiftDays), lang)} days ${p.shiftDays < 0 ? 'earlier' : 'later'}.`);
  else head = T(`${L(f.lastCrop, lang)} থেকে ${crop} চাষে বদলানোর কথা ভাবুন।`, `Think about shifting from ${L(f.lastCrop, lang)} to ${crop}.`);
  const caution = p.caution ? T(' তবে এই ফসলের জন্য আপনার জমির অবস্থা খুব ভালো নয়, তাই সাবধানে এগোন।', ' This crop is only a modest fit for your field, so go carefully.') : '';
  const glut = p.glut.level !== 'Low' ? T(` কাছাকাছি সবাই একই সময়ে লাগালে দাম পড়ার ঝুঁকি ${riskWord(p.glut.level, lang)}।`, ` Price-drop risk is ${riskWord(p.glut.level, lang)} if everyone nearby plants then.`) : '';
  return T(`${L(f.name, lang)}, এই রবিতে আপনার জমির জন্য আমার হিসাব: ${head} ${date} তারিখে ${act}।${caution}${glut}`, `${L(f.name, lang)}, for your field this Rabi: ${head} ${act} on ${date}.${caution}${glut}`);
}

// The options side by side, then how sure that order is, then how to reach a person.
function compareSay(snap, session) {
  const lang = session.lang;
  const T = makeT(lang);
  const c = snap.compare;
  if (!c || !c.cols.length) return T('এখনো তুলনা করার মতো হিসাব নেই। আগে মৌসুমের পরিকল্পনা দেখুন।', 'There is nothing to compare yet. Open the season plan first.');
  const role = (r) => ({ now: T('এখন যা করেন', 'what you grow now'), rec: T('পরামর্শ', 'recommended'), alt: T('বিকল্প', 'alternative') }[r]);
  const line = (x) => T(`${L(x.crop, lang)} (${role(x.role)}): নম্বর ${num(x.score, lang)}, ${num(x.n, lang)}টির মধ্যে ${num(x.safe, lang)} মৌসুম ঠিকঠাক${x.waterMm != null ? `, পানি ${num(x.waterMm, lang)} মিলিমিটার` : ''}${x.profit != null ? `, বিঘায় লাভ ${num(x.profit, lang)} টাকা` : ''}`,
    `${L(x.crop, lang)} (${role(x.role)}): score ${num(x.score, lang)}, ${num(x.safe, lang)} of ${num(x.n, lang)} seasons fine${x.waterMm != null ? `, ${num(x.waterMm, lang)} mm of water` : ''}${x.profit != null ? `, profit ${num(x.profit, lang)} taka a bigha` : ''}`);
  const sure = c.close
    ? T(`প্রথম দুটির ব্যবধান মাত্র ${num(c.gap, lang)} নম্বর, তাই কার্যত সমান: নিজের অভিজ্ঞতা আর বাজার দেখে বাছুন।`, `The first two are only ${num(c.gap, lang)} points apart, so practically a tie: choose by your own experience and the market.`)
    : T(`প্রথমটি ${num(c.gap, lang)} নম্বর এগিয়ে। তবু হিসাবটা উপজেলার আবহাওয়া, মাটির আনুমানিক মানচিত্র আর দেশের গড় ফলনে, নিশ্চয়তা নয়।`, `The first leads by ${num(c.gap, lang)} points. Still, it rests on the upazila’s weather, an estimated soil map and national yields: not a certainty.`);
  const human = T(` মানুষের সঙ্গে কথা বলতে "অফিসার" বলুন, বা কৃষি কল সেন্টারে ${KRISHI_CALL_CENTRE} নম্বরে ফোন করুন।`, ` To talk to a person, say "officer", or call the Krishi Call Centre on 16123.`);
  return `${T('পাশাপাশি: ', 'Side by side: ')}${c.cols.map(line).join(T('। ', '. '))}${T('। ', '. ')}${sure}${human}`;
}

function planRows(snap, lang) {
  const p = snap.plan;
  const T = makeT(lang);
  return [
    `${T('ফসল', 'Crop')}: ${L(p.crop, lang)}`,
    `${T('তারিখ', 'Date')}: ${L(p.plantDate, lang)}`,
    `${T('তোলা', 'Harvest')}: ${L(p.harvest.start, lang)} – ${L(p.harvest.end, lang)}`,
    `${T('দাম পড়ার ঝুঁকি', 'Price-drop risk')}: ${riskWord(p.glut.level, lang)}`,
  ];
}

function altCrop(a, lang) {
  const T = makeT(lang);
  return T(`${L(a.crop, lang)} নিয়ে আমার হিসাব: আপনার জমির জন্য স্কোর ১০০-র মধ্যে ${num(a.score, lang)}, ${L(a.plantDate, lang)} তারিখে ${L(a.act, lang)}। ${a.better ? 'আমার সুপারিশের চেয়ে এটা এগিয়ে।' : 'আমার সুপারিশ করা ফসল এর চেয়ে ভালো।'}`, `For ${L(a.crop, lang)}: it scores ${num(a.score, lang)} out of 100 on your field, ${L(a.act, lang)} on ${L(a.plantDate, lang)}. ${a.better ? 'It beats my recommendation.' : 'My recommended crop scores higher.'}`);
}

function fallback(session, chips) {
  const T = makeT(session.lang);
  return out(session, T('ঠিক বুঝতে পারিনি। এভাবে বলতে পারেন: "কী লাগাব?", "আজ সেচ লাগবে?", "ফসল কবে উঠবে?" বা "সমস্যা জানাতে চাই"।', 'I did not quite get that. Try: "What should I plant?", "Do I need to water today?", "When is my harvest?" or "I want to report a problem".'), { chips });
}

// ── problem report (farmer → SAAO) ──
function detectSymptom(text) {
  let best = null;
  for (const [id, words] of Object.entries(SYMPTOM_WORDS)) {
    const h = bestHit(text, words);
    if (h && (!best || h > best.h)) best = { id, h };
  }
  return best?.id ?? null;
}
const PRIORITY_OF = { water: 'High', wilt: 'High', leaf_spot: 'Medium', aphid: 'Medium', question: 'Low' };

function startProblem(text, raw, snap, session, symptom, crop) {
  const T = makeT(session.lang);
  const hasDetail = !!symptom && text.length > 12;
  if (!hasDetail) {
    session.state = { kind: 'dictate_problem' };
    return out(session, T('বলুন, মাঠে কী সমস্যা দেখছেন? কোন ফসল আর কী লক্ষণ, তা বললে আমি উপজেলা কৃষি অফিসে পাঠিয়ে দেব।', 'Tell me what you see in the field: which crop and what the symptoms are, and I will send it to the upazila agriculture office.'));
  }
  return draftProblem(raw, text, snap, session, symptom, crop);
}

function draftProblem(raw, text, snap, session, symptomIn, cropIn_) {
  const T = makeT(session.lang);
  const lang = session.lang;
  const symptom = symptomIn ?? detectSymptom(text) ?? 'question';
  const crop = cropIn_ && snap.crops[cropIn_] ? cropIn_ : snap.plan.crop.id;
  let priority = PRIORITY_OF[symptom];
  if (hasAny(text, URGENT_WORDS) && priority !== 'High') priority = 'High';
  session.state = { kind: 'confirm_problem', symptom, crop, priority, body: raw.trim() };
  const symName = snap.symptoms[symptom];
  return out(session, T(`আমি এভাবে পাঠাব: ${L(snap.crops[crop], lang)}, ${L(symName, lang)}। আপনার কথা: ${clip(raw.trim(), 160)}। ${priority === 'High' ? 'এটাকে জরুরি ধরছি। ' : ''}পাঠাব? "হ্যাঁ" বা "না" বলুন।`, `I will send this: ${L(snap.crops[crop], lang)}, ${L(symName, lang)}. You said: ${clip(raw.trim(), 160)}. ${priority === 'High' ? 'I am marking it urgent. ' : ''}Shall I send it? Say yes or no.`), { chips: T(['হ্যাঁ, পাঠান', 'না'], ['Yes, send', 'No']) });
}

// ───────────────────────────── states ─────────────────────────────

function continueState(text, raw, snap, session, intent) {
  const st = session.state;
  const lang = session.lang;
  const T = makeT(lang);
  const yn = yesNo(text);

  if (st.kind === 'dictate_problem') {
    if (yn === 'no') { session.state = null; return out(session, T('ঠিক আছে, পাঠাচ্ছি না।', 'Okay, not sending anything.'), { chips: farmerChips(session) }); }
    return draftProblem(raw, text, snap, session, detectSymptom(text), cropIn(text));
  }

  if (st.kind === 'confirm_problem') {
    if (yn === 'yes') {
      const f = snap.farmer;
      const body = st.body;
      const req = {
        id: `V-${f.id}-${Date.now().toString(36)}`, farmerId: f.id, union: f.union.id, village: f.geo.village, villageBn: f.geo.villageBn, lat: f.geo.lat, lon: f.geo.lon,
        crop: st.crop, symptom: st.symptom, type: 'help', text: { bn: body, en: body }, ai: null, image: null, created: snap.todayMs, status: 'open', priority: st.priority, mine: true, via: 'voice',
      };
      session.state = null;
      return out(session, T(`পাঠিয়ে দিয়েছি। উপজেলা কৃষি অফিসার ${L(f.uao, lang)} দেখে উত্তর দেবেন, উত্তর এলে আপনার সাহায্য পাতায় আর ঘণ্টার চিহ্নে দেখতে পাবেন। ছবি থাকলে "ফসলের ডাক্তার" পাতা থেকে ছবিও পাঠাতে পারেন।`, `Sent. The upazila agriculture officer, ${L(f.uao, lang)}, will look at it and reply; you will see the reply on your Help page and the bell. You can also add a photo from the Crop doctor page.`), { effects: [{ type: 'addRequest', req }], chips: T(['আমার অনুরোধের অবস্থা', 'আজ সেচ লাগবে?'], ['My requests', 'Water today?']) });
    }
    if (yn === 'no') { session.state = null; return out(session, T('ঠিক আছে, পাঠাইনি। আবার বলতে চাইলে সমস্যাটা বলুন।', 'Okay, I did not send it. Tell me again if you want to change it.'), { chips: farmerChips(session) }); }
    // A new description replaces the draft.
    if (detectSymptom(text) || text.length > 14) return draftProblem(raw, text, snap, session, detectSymptom(text), cropIn(text));
    return out(session, T('পাঠাব কি? "হ্যাঁ" বা "না" বলুন।', 'Shall I send it? Say yes or no.'), { chips: T(['হ্যাঁ, পাঠান', 'না'], ['Yes, send', 'No']) });
  }

  // ── officer states ──
  if (st.kind === 'confirm_reply') {
    if (yn === 'yes') {
      const r = snap.area.open.find((x) => x.id === st.id);
      if (!r) { session.state = null; return out(session, T('অনুরোধটি আর পাওয়া যাচ্ছে না।', 'That request is no longer there.')); }
      session.state = null;
      const adv = { id: `A-${r.id}-${Date.now().toString(36)}`, text: st.text, to: [r.farmerId], at: snap.todayMs, request: r.id };
      return out(session, T(`${L(r.farmer, lang)}-কে উত্তর পাঠিয়ে দিয়েছি।${nextHint(snap, session, r.id)}`, `Reply sent to ${L(r.farmer, lang)}.${nextHint(snap, session, r.id)}`), { effects: [{ type: 'addAdvisory', adv }, { type: 'updateRequest', ids: [r.id], patch: { status: 'answered' } }], chips: T(['পরের অনুরোধ', 'আজকের অবস্থা'], ['Next request', 'Briefing']) });
    }
    if (yn === 'no') { session.state = { kind: 'dictate_reply', id: st.id }; return out(session, T('ঠিক আছে, আপনার উত্তরটা বলুন।', 'Okay, say the reply you want to send.')); }
    if (text.length > 6 && !intent) { session.state = { ...st, text: raw.trim() }; return out(session, T(`নতুন উত্তর: ${clip(raw.trim(), 200)}। পাঠাব?`, `New reply: ${clip(raw.trim(), 200)}. Send it?`), { chips: T(['হ্যাঁ, পাঠান', 'না'], ['Yes, send', 'No']) }); }
    return null;
  }
  if (st.kind === 'dictate_reply') {
    if (yn === 'no') { session.state = null; return out(session, T('ঠিক আছে, বাদ দিলাম।', 'Okay, dropped.')); }
    session.state = { kind: 'confirm_reply', id: st.id, text: raw.trim() };
    return out(session, T(`আপনার উত্তর: ${clip(raw.trim(), 200)}। পাঠাব?`, `Your reply: ${clip(raw.trim(), 200)}. Send it?`), { chips: T(['হ্যাঁ, পাঠান', 'না'], ['Yes, send', 'No']) });
  }
  if (st.kind === 'confirm_photo') {
    if (yn === 'yes') {
      const r = snap.area.open.find((x) => x.id === st.id);
      session.state = null;
      if (!r) return out(session, T('অনুরোধটি পাওয়া যায়নি।', 'Request not found.'));
      const adv = { id: `I-${r.id}-${Date.now().toString(36)}`, text: T('পাতার ওপর আর নিচ দুই দিকের আরও পরিষ্কার ছবি পাঠান, দিনের আলোয় তুলবেন।', 'Please send clearer photos of both sides of the leaf, taken in daylight.'), to: [r.farmerId], at: snap.todayMs, request: r.id };
      return out(session, T('আরও ছবি চেয়ে জানিয়ে দিয়েছি।', 'Asked the farmer for more photos.'), { effects: [{ type: 'addAdvisory', adv }, { type: 'updateRequest', ids: [r.id], patch: { status: 'need_info' } }] });
    }
    if (yn === 'no') { session.state = null; return out(session, T('ঠিক আছে।', 'Okay.')); }
    return null;
  }
  if (st.kind === 'confirm_resolve') {
    if (yn === 'yes') { session.state = null; return out(session, T('অনুরোধটি মিটে গেছে বলে চিহ্নিত করলাম।', 'Marked as resolved.'), { effects: [{ type: 'updateRequest', ids: [st.id], patch: { status: 'resolved' } }] }); }
    if (yn === 'no') { session.state = null; return out(session, T('ঠিক আছে।', 'Okay.')); }
    return null;
  }
  if (st.kind === 'confirm_cluster') {
    const h = snap.area.hotspots.find((x) => x.id === st.id);
    if (yn === 'yes' && h) {
      session.state = null;
      const adv = { id: `ADV-${h.id}`, cluster: h.id, text: L(h.draft, lang), to: h.recipients, at: snap.todayMs };
      return out(session, T(`${num(h.recipients.length, lang)} জন কৃষকের কাছে পরামর্শ পাঠিয়ে দিয়েছি। চাইলে উপজেলা অফিসারকেও জানাতে পারি।`, `Advice sent to ${num(h.recipients.length, lang)} farmers. I can also tell the upazila officer.`), { effects: [{ type: 'addAdvisory', adv }, { type: 'updateRequest', ids: h.memberIds, patch: { status: 'answered' } }], chips: T(['উপজেলা অফিসারকে জানান', 'আজকের অবস্থা'], ['Tell the upazila officer', 'Briefing']) });
    }
    if (yn === 'no') { session.state = null; return out(session, T('ঠিক আছে, পাঠাইনি।', 'Okay, not sent.')); }
    return null;
  }
  if (st.kind === 'confirm_escalate') {
    if (yn === 'yes') {
      session.state = null;
      return out(session, T('উপজেলা কৃষি অফিসারকে জানিয়ে দিয়েছি।', 'The upazila agriculture officer has been told.'), { effects: [{ type: 'escalate', esc: st.esc }] });
    }
    if (yn === 'no') { session.state = null; return out(session, T('ঠিক আছে, জানাইনি।', 'Okay, I did not send it up.')); }
    return null;
  }
  if (st.kind === 'confirm_upazila_advice') {
    if (yn === 'yes') {
      session.state = null;
      const u = snap.upazila;
      const adv = { id: `UPZ-${u.id}`, upazila: u.id, text: L(u.advice.draft, lang), to: u.allFarmerIds, at: snap.todayMs };
      return out(session, T(`পুরো উপজেলার ${num(u.allFarmerIds.length, lang)} জন কৃষকের কাছে পরামর্শ পাঠিয়ে দিয়েছি।`, `Advice sent to all ${num(u.allFarmerIds.length, lang)} farmers in the upazila.`), { effects: [{ type: 'addAdvisory', adv }, ...snap.area.escalations.map((e) => ({ type: 'escalate', esc: { ...e, ack: true } }))] });
    }
    if (yn === 'no') { session.state = null; return out(session, T('ঠিক আছে, পাঠাইনি।', 'Okay, not sent.')); }
    return null;
  }
  if (st.kind === 'confirm_ack') {
    if (yn === 'yes') { session.state = null; return out(session, T('সবগুলো দেখেছেন বলে জানিয়ে দিলাম।', 'Marked everything as seen.'), { effects: snap.area.escalations.filter((e) => !e.ack).map((e) => ({ type: 'escalate', esc: { ...e, ack: true } })) }); }
    if (yn === 'no') { session.state = null; return out(session, T('ঠিক আছে।', 'Okay.')); }
    return null;
  }
  session.state = null;
  return null;
}

// ───────────────────────────── officer ─────────────────────────────

const nextHint = (snap, session, exceptId) => {
  const n = snap.area.open.find((r) => r.id !== exceptId);
  return n ? makeT(session.lang)(` পরের জরুরি অনুরোধ ${L(n.farmer, session.lang)}-এর, শুনবেন?`, ` The next one is from ${L(n.farmer, session.lang)}. Want to hear it?`) : '';
};

function officerTurn(text, raw, snap, session, intent) {
  const lang = session.lang;
  const T = makeT(lang);
  const a = snap.area;
  const uao = session.role === 'uao';
  if (!intent && (hasAny(text, INTENTS.open_req) || ordinalIn(text) !== null)) intent = 'open_req';

  switch (intent) {
    case 'greet': return greeting(snap, session);
    case 'help': return out(session, T('আমি এসব বলতে পারি: আজকের অবস্থা, কৃষকের অনুরোধ আর কোনটা আগে দেখবেন, অনুরোধ পড়ে উত্তর পাঠানো, এলাকার সতর্কতা, সবাইকে একসঙ্গে পরামর্শ, উপজেলা অফিসারকে জানানো, কবে কত ফসল উঠবে, টমেটো লাগানোর পালা, আর বৃষ্টি ও আমন রোপণের হিসাব। কিছু পাঠানোর আগে আমি সব সময় আপনার অনুমতি নিই।', 'I can give today’s briefing, list requests by urgency, read one and send a reply, show area alerts, advise everyone in an area, tell the upazila officer, give harvest timing and planting slots, and check rain and Aman planting. I always ask before sending anything.'), { chips: officerChips(session) });

    case 'briefing': {
      const c = a.counts;
      const bits = [];
      bits.push(T(`${snap.officer.union.full.bnIn} ${num(a.farmers, lang)} জন কৃষক। খোলা অনুরোধ ${num(c.open, lang)}টি, তার মধ্যে জরুরি ${num(c.urgent, lang)}টি।`, `${snap.officer.union.full.en} has ${num(a.farmers, lang)} farmers. ${num(c.open, lang)} open requests, ${num(c.urgent, lang)} urgent.`));
      if (a.hotspots.length) bits.push(T(`একই সমস্যা কাছাকাছি কয়েক জমিতে দেখা যাচ্ছে: ${a.hotspots.map((h) => `${L(h.crop, lang)} ${L(h.symptom, lang)}, ${num(h.size, lang)}টি খবর, ${L(h.villages, lang)}`).join('; ')}।`, `The same problem is showing in several nearby fields: ${a.hotspots.map((h) => `${L(h.crop, lang)} ${L(h.symptom, lang)}, ${num(h.size, lang)} reports, ${L(h.villages, lang)}`).join('; ')}.`));
      const g = a.glut.find((x) => x.level !== 'Low');
      if (g) bits.push(T(`${L(g.crop, lang)}য় দাম পড়ার ঝুঁকি ${riskWord(g.level, lang)}, সবচেয়ে ব্যস্ত সপ্তাহে স্বাভাবিকের ${num(g.peak, lang, 1)} গুণ ফসল উঠবে।`, `${L(g.crop, lang)} price-drop risk is ${riskWord(g.level, lang)}; the busiest week brings ${num(g.peak, lang, 1)} times the normal amount.`));
      if (a.dry.length) bits.push(T(`${num(a.dry.length, lang)}টি জমি খুব শুকনো বলে জানিয়েছে।`, `${num(a.dry.length, lang)} field(s) reported badly dry.`));
      if (uao) { const n = a.escalations.filter((e) => !e.ack).length; if (n) bits.push(T(`মাঠকর্মীদের পাঠানো ${num(n, lang)}টি বিষয় আপনি এখনো দেখেননি।`, `${num(n, lang)} item(s) sent up by field officers are still unseen.`)); }
      if (!a.hotspots.length && !c.open) bits.push(T('এখন জরুরি কিছু নেই।', 'Nothing urgent right now.'));
      bits.push(provenance(snap, session, 'briefing').trim());
      return out(session, bits.filter(Boolean).join(' '), { chips: uao ? officerChips(session) : T(['জরুরি অনুরোধ', 'এলাকার সতর্কতা', 'কবে কত ফসল উঠবে?'], ['Urgent requests', 'Area alerts', 'Harvest timing']), rows: bits });
    }

    case 'requests': {
      const list = a.open.slice(0, 3);
      if (!list.length) return out(session, T('এখন কোনো খোলা অনুরোধ নেই।', 'No open requests right now.'));
      const lines = list.map((r, i) => T(`${['প্রথম', 'দ্বিতীয়', 'তৃতীয়'][i]}: ${L(r.farmer, lang)}, ${L(r.village, lang)}, ${L(r.crop, lang)}, ${L(r.symptom, lang)}, ${r.priority === 'High' ? 'জরুরি' : r.priority === 'Medium' ? 'মাঝারি' : 'সাধারণ'}`, `${['First', 'Second', 'Third'][i]}: ${L(r.farmer, lang)}, ${L(r.village, lang)}, ${L(r.crop, lang)}, ${L(r.symptom, lang)}, ${r.priority.toLowerCase()}`));
      session.focusRequest = list[0].id;
      return out(session, T(`খোলা অনুরোধ ${num(a.counts.open, lang)}টি। জরুরিগুলো আগে। ${lines.join('। ')}। কোনটা শুনতে চান?`, `${num(a.counts.open, lang)} open requests, urgent first. ${lines.join('. ')}. Which one shall I read?`), { rows: lines, chips: T(['প্রথমটা পড়ুন', 'দ্বিতীয়টা', 'এলাকার সতর্কতা'], ['Read the first', 'The second', 'Area alerts']) });
    }

    case 'open_req': {
      const n = ordinalIn(text);
      const wantsNext = hasAny(text, NEXT_WORDS);
      let r;
      if (n !== null) r = a.open[n];
      else if (wantsNext) { const i = a.open.findIndex((x) => x.id === session.focusRequest); r = a.open[i + 1] ?? a.open[0]; }
      else r = a.open.find((x) => x.id === session.focusRequest) ?? a.open[0];
      const idMatch = text.match(/r\s?(\d{2,4})/i);
      if (idMatch) r = a.open.find((x) => x.id.toLowerCase() === `r${idMatch[1]}`) ?? r;
      if (!r) return out(session, T('এখন কোনো খোলা অনুরোধ নেই।', 'No open request to read.'));
      session.focusRequest = r.id;
      const ai = !r.aiGuess ? '' : r.aiGuess.sample
        ? T(` এটা নমুনা অনুরোধ; এতে ছবির একটা নমুনা অনুমান আছে (${L(r.aiGuess, lang)}), আসল এআই-এর ফল নয়।`, ` This is a sample request; it carries a sample photo guess (${L(r.aiGuess, lang)}), not a real AI result.`)
        : T(` ছবি দেখে এআই বলছে: ${L(r.aiGuess, lang)}, নিশ্চয়তা ${num(r.aiGuess.pct, lang)} শতাংশ। এটা শুধু ইঙ্গিত, আপনার সিদ্ধান্তই চূড়ান্ত।`, ` The photo model suggests: ${L(r.aiGuess, lang)}, ${num(r.aiGuess.pct, lang)} percent sure. It is only a hint; your call is final.`);
      const draft = L(r.draft, lang);
      session.state = { kind: 'confirm_reply', id: r.id, text: draft };
      return out(session, T(`${L(r.farmer, lang)}, ${L(r.village, lang)}, ${L(r.crop, lang)}। ${L(r.symptom, lang)}। কৃষক বলছেন: ${clip(L(r.text, lang), 180)}।${ai} আমার খসড়া উত্তর: ${clip(draft, 230)} এটা পাঠাব? নিজের কথায় উত্তর দিতে চাইলে সেটাই বলুন।`, `${L(r.farmer, lang)}, ${L(r.village, lang)}, ${L(r.crop, lang)}. ${L(r.symptom, lang)}. The farmer says: ${clip(L(r.text, lang), 180)}.${ai} My draft reply: ${clip(draft, 230)} Shall I send it? Or just say your own reply.`), { chips: T(['হ্যাঁ, পাঠান', 'আরও ছবি চান', 'উপজেলা অফিসারকে জানান'], ['Yes, send', 'Ask for more photos', 'Tell the upazila officer']) });
    }

    case 'more_photo': {
      const r = a.open.find((x) => x.id === session.focusRequest) ?? a.open[0];
      if (!r) return out(session, T('কোন অনুরোধের কথা বলছেন? আগে একটা অনুরোধ খুলুন।', 'Which request? Open one first.'));
      session.focusRequest = r.id;
      session.state = { kind: 'confirm_photo', id: r.id };
      return out(session, T(`${L(r.farmer, lang)}-কে আরও পরিষ্কার ছবি পাঠাতে বলব?`, `Ask ${L(r.farmer, lang)} for clearer photos?`), { chips: T(['হ্যাঁ', 'না'], ['Yes', 'No']) });
    }

    case 'resolve': {
      const r = a.open.find((x) => x.id === session.focusRequest) ?? a.open[0];
      if (!r) return out(session, T('কোন অনুরোধ মেটাবেন? আগে একটা খুলুন।', 'Which request? Open one first.'));
      session.state = { kind: 'confirm_resolve', id: r.id };
      return out(session, T(`${L(r.farmer, lang)}-এর অনুরোধটা মিটে গেছে বলে চিহ্নিত করব?`, `Mark ${L(r.farmer, lang)}'s request as resolved?`), { chips: T(['হ্যাঁ', 'না'], ['Yes', 'No']) });
    }

    case 'alerts': {
      const bits = [];
      a.hotspots.forEach((h) => bits.push(T(`${L(h.crop, lang)} ${L(h.symptom, lang)}: ${num(h.size, lang)}টি জমি, ${L(h.villages, lang)}, সাত দিন আর দেড় কিলোমিটারের মধ্যে${h.sent ? ', পরামর্শ পাঠানো হয়েছে' : ''}`, `${L(h.crop, lang)} ${L(h.symptom, lang)}: ${num(h.size, lang)} fields in ${L(h.villages, lang)} within 7 days and 1.5 km${h.sent ? ', advice already sent' : ''}`)));
      a.glut.filter((g) => g.level !== 'Low').forEach((g) => bits.push(T(`${L(g.crop, lang)}য় দাম পড়ার ঝুঁকি ${riskWord(g.level, lang)}`, `${L(g.crop, lang)} price-drop risk ${riskWord(g.level, lang)}`)));
      if (a.dry.length) bits.push(T(`${num(a.dry.length, lang)}টি শুকনো জমির খবর`, `${num(a.dry.length, lang)} dry-field report(s)`));
      if (!bits.length) return out(session, T('এখন কোনো সতর্কতা নেই।', 'No alerts right now.'));
      const top = a.hotspots.find((h) => !h.sent);
      const ask = top ? T(' সবাইকে পরামর্শ পাঠাতে বলুন "সবাইকে পরামর্শ পাঠান"।', ' Say "advise everyone" to send advice.') : '';
      return out(session, T(`${bits.join('। ')}।${ask}`, `${bits.join('. ')}.${ask}`), { rows: bits, chips: top ? T(['সবাইকে পরামর্শ পাঠান', 'উপজেলা অফিসারকে জানান'], ['Advise everyone', 'Tell the upazila officer']) : officerChips(session) });
    }

    case 'send_advice': {
      const h = a.hotspots.find((x) => !x.sent) ?? a.hotspots[0];
      if (!h) return out(session, T('এখন পরামর্শ পাঠানোর মতো কোনো এলাকার সতর্কতা নেই।', 'There is no area alert to advise on right now.'));
      if (h.sent) return out(session, T('এই সতর্কতায় পরামর্শ আগেই পাঠানো হয়েছে।', 'Advice for this alert has already gone out.'));
      session.state = { kind: 'confirm_cluster', id: h.id };
      return out(session, T(`${L(h.villages, lang)}-এর ${L(h.crop, lang)}র জন্য আমার খসড়া পরামর্শ: ${clip(L(h.draft, lang), 260)} এটা ${num(h.recipients.length, lang)} জন কৃষককে পাঠাব?`, `Draft advice for ${L(h.crop, lang)} in ${L(h.villages, lang)}: ${clip(L(h.draft, lang), 260)} Send this to ${num(h.recipients.length, lang)} farmers?`), { chips: T(['হ্যাঁ, পাঠান', 'না'], ['Yes, send', 'No']) });
    }

    case 'escalate': {
      const r = a.open.find((x) => x.id === session.focusRequest);
      const h = a.hotspots.find((x) => !x.escalated);
      if (h && (!r || hasAny(text, AREA_WORDS) || !session.focusRequest)) {
        session.state = { kind: 'confirm_escalate', esc: h.escalation };
        return out(session, T(`${L(h.crop, lang)} ${L(h.symptom, lang)}, ${num(h.size, lang)}টি খবর — এটা উপজেলা কৃষি অফিসারকে জানাব?`, `Tell the upazila officer about ${L(h.crop, lang)} ${L(h.symptom, lang)}, ${num(h.size, lang)} reports?`), { chips: T(['হ্যাঁ', 'না'], ['Yes', 'No']) });
      }
      if (r) { session.state = { kind: 'confirm_escalate', esc: r.escalation }; return out(session, T(`${L(r.farmer, lang)}-এর অনুরোধটা উপজেলা কৃষি অফিসারকে জানাব?`, `Send ${L(r.farmer, lang)}'s request up to the upazila officer?`), { chips: T(['হ্যাঁ', 'না'], ['Yes', 'No']) }); }
      return out(session, T('উপজেলায় জানানোর মতো কোনো সতর্কতা বা অনুরোধ খোলা নেই।', 'There is no alert or request open to send up.'));
    }

    case 'supply': {
      if (!a.glut.length) return out(session, T('ফসল তোলার হিসাব এখনো নেই।', 'No harvest timing yet.'));
      const lines = a.glut.map((g) => T(`${L(g.crop, lang)}: ব্যস্ততম সপ্তাহ ${L(g.peakWeek, lang)}, স্বাভাবিকের ${num(g.peak, lang, 1)} গুণ, ঝুঁকি ${riskWord(g.level, lang)}`, `${L(g.crop, lang)}: busiest week ${L(g.peakWeek, lang)}, ${num(g.peak, lang, 1)}× normal, risk ${riskWord(g.level, lang)}`));
      return out(session, T(`কবে কত ফসল উঠবে, ${snap.officer.union.full.bnIn}। ${lines.join('। ')}। এগুলো নমুনা কৃষকদের পরিকল্পনা থেকে আনুমানিক হিসাব, কেনাবেচা বা দামের পূর্বাভাস নয়।`, `Harvest timing for ${snap.officer.union.full.en}. ${lines.join('. ')}. These are estimates from sample farmers’ plans, not buying or price forecasts.`) + provenance(snap, session, 'supply'), { rows: lines, chips: T(['লাগানোর পালা', 'এলাকার সতর্কতা'], ['Planting slots', 'Area alerts']) });
    }

    case 'slots': {
      const lines = a.slots.map((s) => T(`${L(s.label, lang)}: ${num(s.load, lang)} শতাংশ, ${s.full ? 'ভরে গেছে' : 'জায়গা আছে'}`, `${L(s.label, lang)}: ${num(s.load, lang)} decimal, ${s.full ? 'full' : 'room left'}`));
      const open = a.slots.filter((s) => !s.full).map((s) => L(s.label, lang));
      return out(session, T(`টমেটো চারা লাগানোর পালা। ${lines.join('। ')}। ${open.length ? `নতুন কৃষককে এই পালাগুলোয় লাগাতে বলুন: ${joinList(open, lang)}।` : 'সব পালা ভরা।'}`, `Tomato planting slots. ${lines.join('. ')}. ${open.length ? `Steer new growers to: ${joinList(open, lang)}.` : 'All slots are full.'}`), { rows: lines });
    }

    case 'farmers': {
      const lines = a.crops.map((c) => T(`${L(c.crop, lang)}: ${num(c.pct, lang)} শতাংশ জমি`, `${L(c.crop, lang)}: ${num(c.pct, lang)}% of land`));
      return out(session, T(`${snap.officer.union.full.bnIn} ${num(a.farmers, lang)} জন কৃষক, মোট জমি প্রায় ${num(a.areaBigha, lang)} বিঘা। ${lines.join('; ')}।`, `${snap.officer.union.full.en}: ${num(a.farmers, lang)} farmers, about ${num(a.areaBigha, lang)} bigha. ${lines.join('; ')}.`), { rows: lines });
    }

    case 'upazila': {
      if (!uao) return out(session, T('ইউনিয়ন র‍্যাংকিং উপজেলা কৃষি অফিসারের পাতায় আছে। আপনার ইউনিয়নের কথা বলতে "আজকের অবস্থা" বলুন।', 'The union ranking is on the upazila officer’s page. Say "today’s briefing" for your own union.'));
      const rk = snap.upazila.ranking.map((x, i) => T(`${num(i + 1, lang)} নম্বরে ${L(x.union, lang)}: দাম পড়ার ঝুঁকি ${riskWord(x.level, lang)}, ${num(x.alerts, lang)}টি সতর্কতা, ${num(x.open, lang)}টি খোলা অনুরোধ`, `#${i + 1} ${L(x.union, lang)}: price-drop risk ${riskWord(x.level, lang)}, ${num(x.alerts, lang)} alerts, ${num(x.open, lang)} open requests`));
      return out(session, T(`ইউনিয়ন অনুযায়ী ঝুঁকির ক্রম। ${rk.join('। ')}।`, `Unions ranked by risk. ${rk.join('. ')}.`), { rows: rk, chips: T(['পুরো উপজেলায় পরামর্শ', 'মাঠকর্মীরা কী জানিয়েছে?'], ['Advise the whole upazila', 'What was sent up?']) });
    }

    case 'upazila_advice': {
      if (!uao) return out(session, T('পুরো উপজেলায় পরামর্শ পাঠানো উপজেলা কৃষি অফিসারের কাজ। আপনি নিজের এলাকার সবাইকে পাঠাতে পারেন।', 'Whole-upazila advice is for the upazila agriculture officer. You can advise your own area.'));
      const u = snap.upazila;
      if (u.advice.sent) return out(session, T('পুরো উপজেলায় পরামর্শ আগেই পাঠানো হয়েছে।', 'Upazila-wide advice has already gone out.'));
      session.state = { kind: 'confirm_upazila_advice' };
      return out(session, T(`খসড়া পরামর্শ: ${clip(L(u.advice.draft, lang), 280)} এটা ${num(u.allFarmerIds.length, lang)} জন কৃষককে পাঠাব?`, `Draft: ${clip(L(u.advice.draft, lang), 280)} Send this to all ${num(u.allFarmerIds.length, lang)} farmers?`), { chips: T(['হ্যাঁ, পাঠান', 'না'], ['Yes, send', 'No']) });
    }

    case 'ack': {
      const es = a.escalations;
      if (!es.length) return out(session, T('মাঠকর্মীরা এখনো কিছু পাঠাননি।', 'Field officers have not sent anything up yet.'));
      const lines = es.map((e) => `${L(e.text, lang)}${e.ack ? T(' (দেখেছেন)', ' (seen)') : ''}`);
      const unseen = es.filter((e) => !e.ack).length;
      if (unseen && uao) session.state = { kind: 'confirm_ack' };
      return out(session, T(`মাঠকর্মীদের পাঠানো ${num(es.length, lang)}টি বিষয়: ${lines.join('; ')}।${unseen && uao ? ' সবগুলো দেখেছেন বলে জানিয়ে দেব?' : ''}`, `${num(es.length, lang)} item(s) sent up: ${lines.join('; ')}.${unseen && uao ? ' Mark all as seen?' : ''}`), { rows: lines, chips: unseen && uao ? T(['হ্যাঁ', 'না'], ['Yes', 'No']) : [] });
    }

    case 'radar': {
      const r = snap.radar;
      if (!r) return out(session, T('রোপণ রাডারের তথ্য এখনো আসেনি। একটু পরে আবার বলুন।', 'The Ropon Radar data has not loaded yet. Try again in a moment.'));
      const day = (doy) => fmtDate(Date.UTC(r.year, 0, doy), lang);
      const yr = num(r.year, lang).replace(/,/g, '');
      const shiftWords = (u) => (u.shift === null ? T('হিসাব নেই', 'no estimate') : u.shift === 0 ? T('স্বাভাবিক দিনে', 'on the usual day') : T(`স্বাভাবিকের চেয়ে ${num(Math.abs(u.shift), lang)} দিন ${u.shift < 0 ? 'আগে' : 'পরে'}`, `${num(Math.abs(u.shift), lang)} days ${u.shift < 0 ? 'earlier' : 'later'} than usual`));
      const late = r.units.filter((u) => u.category === 'late').map((u) => L(u.name, lang));
      const early = r.units.filter((u) => u.category === 'early').map((u) => L(u.name, lang));
      const sig = r.units.filter((u) => u.significant).map((u) => L(u.name, lang));
      const mine = r.units.find((u) => u.name.en === snap.officer?.upazila?.en);
      const own = !mine?.latest ? '' : T(
        `আপনার ${L(mine.name, lang)} উপজেলায় ${yr} সালে রাডারে রোপণ ${!mine.latest.transplantDoy ? 'এখনো ধরা পড়েনি' : !mine.latest.reliable ? 'যথেষ্ট জমিতে ধরা পড়েনি' : `${day(mine.latest.transplantDoy)} নাগাদ, ${shiftWords(mine)}`}; জুন–জুলাইয়ে বৃষ্টি ${mine.latest.rainJJ === null ? 'মাপা যায়নি' : mine.latest.rainProvisional ? `অস্থায়ী হিসাবে ${num(mine.latest.rainJJ, lang)} মিমি, চূড়ান্ত তথ্য পরে আসবে` : `${num(mine.latest.rainJJ, lang)} মিমি, স্বাভাবিক ${num(mine.rainNormal, lang)} মিমি`}। `,
        `In your upazila, ${L(mine.name, lang)}, radar shows ${r.year} transplanting ${!mine.latest.transplantDoy ? 'not yet detected' : !mine.latest.reliable ? 'in too few fields to date' : `around ${day(mine.latest.transplantDoy)}, ${shiftWords(mine)}`}; June–July rain was ${mine.latest.rainJJ === null ? 'not measured' : mine.latest.rainProvisional ? `${num(mine.latest.rainJJ, lang)} mm on the provisional estimate, final data to come` : `${num(mine.latest.rainJJ, lang)} mm against a normal of ${num(mine.rainNormal, lang)} mm`}. `);
      const lines = r.units.map((u) => `${L(u.name, lang)}: ${u.latest?.transplantDoy ? `${day(u.latest.transplantDoy)}, ` : ''}${shiftWords(u)}`);
      // when the rains set in (Godagari and Dhamrai), from the same IMERG rain by our stated rule
      const on = r.onset, od = (y, doy) => fmtDate(Date.UTC(y, 0, doy), lang);
      const onsetLine = !on ? '' : T(
        `বৃষ্টি টানা শুরু হয় সাধারণত ${od(2001, on.usual)} নাগাদ${on.latest ? `; ${num(on.latest.year, lang).replace(/,/g, '')} সালে ${od(on.latest.year, on.latest.doy)}` : ''}। ২৫ বছরে ${on.significant ? `জোরালো ধারা: প্রতি দশকে ${num(Math.abs(on.perDecade), lang)} দিন ${on.perDecade > 0 ? 'দেরিতে' : 'আগে'}` : 'কোনো জোরালো আগে-পরে হওয়ার ধারা নেই'}। এটা আমাদের ধরে নেওয়া নিয়মে হিসাব, যাচাই বাকি। `,
        `The rains usually set in around ${od(2001, on.usual)}${on.latest ? `; in ${on.latest.year} on ${od(on.latest.year, on.latest.doy)}` : ''}. Over 25 years there is ${on.significant ? `a significant trend of ${num(Math.abs(on.perDecade), lang)} days ${on.perDecade > 0 ? 'later' : 'earlier'} per decade` : 'no significant shift earlier or later'}. This uses our stated rule, still to be validated. `);
      return out(session, T(`রোপণ রাডার, ${L(r.district, lang)} জেলা — সেন্টিনেল-১ রাডার আর নাসার আইমার্জ বৃষ্টির আসল উপগ্রহ তথ্য। ${own}${onsetLine}প্রতিটি উপজেলাকে তার নিজের ২০১৭ থেকে ২০২৫-এর স্বাভাবিক সময়ের সঙ্গে মেলানো হয়। ${late.length ? `এবার দেরিতে: ${joinList(late, lang)}।` : ''} ${early.length ? `এবার আগে: ${joinList(early, lang)}।` : ''} ${!late.length && !early.length ? 'এবার সব উপজেলায় রোপণ স্বাভাবিক সময়ে। ' : ''}${sig.length ? `জুন–জুলাইয়ের বৃষ্টিতে জোরালো ধারা আছে: ${joinList(sig, lang)}।` : 'জুন–জুলাইয়ের বৃষ্টিতে কোনো উপজেলায় জোরালো ধারা নেই।'}`,
        `Ropon Radar, ${L(r.district, lang)} district, from real Sentinel-1 radar and NASA IMERG rain. ${own}${onsetLine}Each upazila is compared with its own 2017–2025 usual date. ${late.length ? `Later this year: ${joinList(late, lang)}. ` : ''}${early.length ? `Earlier this year: ${joinList(early, lang)}. ` : ''}${!late.length && !early.length ? 'Every upazila is planting at its usual time this year. ' : ''}${sig.length ? `June–July rain shows a strong trend in: ${joinList(sig, lang)}.` : 'No upazila shows a strong trend in June–July rain.'}`), { rows: lines, nav: '/officer/radar', chips: T(['আমন রোপণের পাতা খুলুন', 'আজকের অবস্থা'], ['Open the Aman planting page', 'Briefing']) });
    }

    case 'nasa': return out(session, T('এই অ্যাপ নাসা পাওয়ারের ২৫ বছরের আবহাওয়ার তথ্য, মাটির তথ্য আর ফসলের শর্ত মিলিয়ে হিসাব করে। বৃষ্টি ও আমন রোপণের হিসাব নাসা আইমার্জের আসল বৃষ্টি আর সেন্টিনেল-১ রাডারের আসল রোপণ-সংকেত মেলায়। কৃষকের কাছে কিছু যাওয়ার আগে আপনিই অনুমোদন দেন।', 'The app combines 25 years of NASA POWER weather, soil data and crop rules. The rain and Aman planting check matches real NASA IMERG rain with real Sentinel-1 radar planting signals. Nothing reaches a farmer until you approve it.'));

    default: {
      const llm = queryChakraLLM(raw || text, {
        role: 'officer',
        lang,
        farmer: snap.farmer,
        upazila: snap.upazila,
      });
      if (llm && llm.reply) {
        return out(session, llm.reply, { nav: llm.nav, tags: llm.tags });
      }
      return fallback(session, officerChips(session));
    }
  }
}

// Pure SMS segmentation matching GSM-7 (160/153) vs Unicode UCS-2 (70/67) limits for SMS & IVR 16123 bridge parity.
export function splitSmsReply(text = '') {
  const s = String(text ?? '').trim();
  if (!s) return [];
  const gsmOnly = /^[@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&'()*+,\-./0-9:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà^{}\\[~\]|€]*$/.test(s);
  const one = gsmOnly ? 160 : 70;
  const partLimit = gsmOnly ? 153 : 67;
  if (s.length <= one) return [s];
  const out = [];
  let cur = '';
  for (const w of s.split(' ')) {
    const next = cur ? `${cur} ${w}` : w;
    if (next.length > partLimit - 6 && cur) { out.push(cur); cur = w; } else cur = next;
  }
  if (cur) out.push(cur);
  return out;
}

export function respondChannel(rawText, snap, session, { channel = 'voice' } = {}) {
  const res = respond(rawText, snap, session);
  const ch = channel === 'sms' || channel === 'ivr_16123' ? channel : 'voice';
  const smsPartsList = ch === 'sms' ? splitSmsReply(res.say) : null;
  return {
    ...res,
    channel: ch,
    ivrShortcode: IVR_SHORTCODE,
    dialect: session.dialect ?? 'dhaka',
    simulated: ch !== 'voice',
    provenance: ch !== 'voice' ? 'SIMULATED' : 'RULE',
    smsParts: smsPartsList,
  };
}

export { farmerChips, officerChips, classify };
