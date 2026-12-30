// Pure rules and catalogue for Agros's field-device designs (docs/FIELD_DEVICES.md).
// No React, no network. Every device is a DESIGN / SIMULATION unless hardware testing is recorded elsewhere.

import { riceEmc } from './grainDrying.js';
import { SAFE_MC, TEMPS_F, SOURCE as EMC_SOURCE } from '../data/harvest/rice_emc.js';

export const MAX_VALVE_MINUTES = 120; // RULE: hard upper bound on one signed valve-open order
export const DEFAULT_LINK_TIMEOUT_S = 180; // RULE: close automatically if link goes quiet for 3 minutes

/**
 * Decide whether the paddy water valve (`firmware/agros-valve`) should be open or closed.
 * Fail-closed: returns `{ open: false, reason }` whenever any safety condition fails.
 */
export function decideValve({
  order = null,
  now = Date.now(),
  waterCm = null,
  targetCm = 5,
  lastLinkAt = null,
  linkTimeoutS = DEFAULT_LINK_TIMEOUT_S,
  manualOverride = null, // 'open' | 'closed' | null
  batteryLow = false,
  openBlocked = false, // the gate was stuck while opening: stays true until a person resets it
} = {}) {
  // Shut while there is still power to turn the motor: a motor gate stays where the power left it.
  if (batteryLow) return { open: false, reason: 'VALVE_BATTERY_LOW' };
  if (openBlocked) return { open: false, reason: 'VALVE_GATE_STUCK' };
  // Physical manual handle always takes precedence over software orders.
  if (manualOverride === 'closed') return { open: false, reason: 'VALVE_MANUAL_CLOSED' };
  if (manualOverride === 'open') return { open: true, reason: 'VALVE_MANUAL_OPEN' };

  if (!order) return { open: false, reason: 'VALVE_NO_ORDER' };
  if (order.verified !== true) return { open: false, reason: 'VALVE_BAD_SIG' };
  if (!Number.isFinite(order.issuedAt) || !Number.isFinite(order.expiresAt) || order.expiresAt <= order.issuedAt) {
    return { open: false, reason: 'VALVE_BAD_WINDOW' };
  }
  const hardCap = order.issuedAt + MAX_VALVE_MINUTES * 60 * 1000;
  const effectiveEnd = Math.min(order.expiresAt, hardCap);
  if (now >= effectiveEnd) {
    return { open: false, reason: effectiveEnd === hardCap && order.expiresAt > hardCap ? 'VALVE_MAX_LIMIT' : 'VALVE_EXPIRED' };
  }
  if (now < order.issuedAt) return { open: false, reason: 'VALVE_NOT_STARTED' };

  // Close by itself if the wireless link went quiet.
  if (!Number.isFinite(lastLinkAt) || (now - lastLinkAt) / 1000 > linkTimeoutS) {
    return { open: false, reason: 'VALVE_LINK_LOST' };
  }

  // Never fill blind: without a water reading and a target depth nobody would know when to stop.
  if (!Number.isFinite(waterCm) || !Number.isFinite(targetCm)) return { open: false, reason: 'VALVE_NO_WATER_READING' };
  // Close by itself when standing water reaches the target depth.
  if (waterCm >= targetCm) return { open: false, reason: 'VALVE_FULL' };

  return {
    open: true,
    reason: 'VALVE_OK',
    remainingS: Math.max(0, Math.round((effectiveEnd - now) / 1000)),
  };
}

export const GATE_TRIES = 3; // RULE: tries against something in the way before the gate gives up and calls for a person
export const GATE_LEAVE_MS = 4000; // RULE: by now the gate must have left the switch it started from

/**
 * One step of the motor gate (`firmware/agros-valve`): which way to turn, or why to stop.
 * The end switches are normally closed, so a cut wire reads as "pressed" and shows up as a fault.
 * `limitMa` has no default on purpose: it must be measured on the built gate.
 */
export function gateDrive({ wantOpen = false, atClosed = false, atOpen = false, currentMa = 0, limitMa = 0, movingMs = 0, maxTravelMs = 75000, tries = 0, fault = null } = {}) {
  const stop = (reason) => ({ motor: 'stop', reason });
  if (fault) return stop(fault);
  if (!(limitMa > 0)) return stop('GATE_NO_LIMIT_SET');
  if (atClosed && atOpen) return stop('GATE_SWITCH_FAULT');
  if (wantOpen ? atOpen : atClosed) return stop('GATE_THERE');
  if (movingMs > GATE_LEAVE_MS && (wantOpen ? atClosed : atOpen)) return stop('GATE_SWITCH_FAULT');
  if (movingMs > maxTravelMs) return stop('GATE_TOO_SLOW');
  if (currentMa > limitMa) return stop(tries + 1 >= GATE_TRIES ? 'GATE_JAMMED' : 'GATE_BLOCKED');
  return { motor: wantOpen ? 'open' : 'close', reason: 'GATE_MOVING' };
}

/** The table's last row, 100 °F. It is where the table ends, not a published limit for heating grain. */
export const TABLE_MAX_C = ((TEMPS_F.at(-1) - 32) * 5) / 9;

/**
 * Assess stored rough rice air temperature (°C) and relative humidity (%) against the ONLY opened
 * source committed in the repo: University of Arkansas Extension FSA-1074 Table D & Table 1 (rice_emc.js).
 * Note: FSA-1074 is for US long-grain rough rice; Bangladeshi varieties have not been measured against it.
 */
export function assessGrainStore({ tempC, rh, horizon = 'longTerm' } = {}) {
  if (!Number.isFinite(tempC) || !Number.isFinite(rh)) {
    return { status: 'unknown', reason: 'GRAIN_NO_READING', emc: null, limit: null, source: EMC_SOURCE };
  }
  const limit = SAFE_MC[horizon] ?? SAFE_MC.longTerm;
  // Hotter than the table goes: no moisture can be read from it, and stored grain this warm needs a look anyway.
  if (tempC > TABLE_MAX_C) return { status: 'alert', reason: 'GRAIN_HOTTER_THAN_TABLE', emc: null, limit, source: EMC_SOURCE };
  const res = riceEmc(tempC, rh);
  if (res.humid) {
    return {
      status: 'alert',
      reason: 'GRAIN_ABOVE_90_RH',
      emc: null,
      floor: res.floor ?? null,
      limit,
      source: EMC_SOURCE,
    };
  }
  if (res.emc == null) {
    return { status: 'unknown', reason: 'GRAIN_NO_EMC', emc: null, limit, source: EMC_SOURCE };
  }
  const emc = Math.round(res.emc * 10) / 10;
  if (emc > limit) {
    return { status: 'alert', reason: 'GRAIN_EMC_HIGH', emc, limit, source: EMC_SOURCE };
  }
  return { status: 'within_table', reason: 'GRAIN_EMC_OK', emc, limit, source: EMC_SOURCE };
}

/**
 * The grain guard's light from its three depths (`firmware/agros-grain-guard/guard_rules.h` holds the same rules in C++).
 * probes: [{ tempC, rh, ageS }] low, mid, top. Green only when all three are fresh and believable and look dry; hot grain
 * shows even if another probe is dead. `hotC` is the officer's own limit; without one, the end of the table counts as hot.
 */
export function guardLight(probes = [], { hotC = null, maxAgeS = 1800 } = {}) {
  const ok = (p) => Number.isFinite(p?.tempC) && Number.isFinite(p?.rh) && p.tempC > -10 && p.tempC < 85 && p.rh > 1 && p.rh <= 100 && (p.ageS ?? 0) <= maxAgeS;
  const good = probes.filter(ok);
  const hot = Math.min(hotC > 0 ? hotC : TABLE_MAX_C, TABLE_MAX_C);
  if (good.some((p) => p.tempC > hot)) return 'hot';
  if (probes.length !== 3 || good.length !== 3) return 'fault';
  const mc = good.map((p) => { const r = riceEmc(p.tempC, p.rh); return r.humid ? 99 : r.emc; });
  const worst = Math.max(...mc);
  return worst > SAFE_MC.shortCool ? 'wet' : worst > SAFE_MC.longTerm ? 'damp' : 'dry';
}

/** Catalogue of all 8 Agros field devices (docs/FIELD_DEVICES.md). Every item is a design, NOT a tested product. */
export const FIELD_DEVICES = [
  {
    id: 'field-station',
    name: { bn: 'ফিল্ড স্টেশন', en: 'Field station' },
    audience: { bn: 'কৃষক, কর্মকর্তা', en: 'Farmer, officer' },
    status: 'sim',
    statusLabel: { bn: 'ডিজাইন ও Wokwi সিমুলেশন', en: 'Design & Wokwi simulation' },
    firmware: 'firmware/agros-field-station',
    designUrl: 'https://claude.ai/artifact/VWjbBB1e4dnyd6vki8KtD6',
    desc: { bn: '১০ ও ৩০ সেমি মাটি, জমে থাকা পানি, বৃষ্টি, বাতাস, আলো ও পাতার ভেজা ভাব — প্রতি ১৫ মিনিটে স্বাক্ষরিত বার্তা।', en: 'Soil at 10 & 30 cm, standing water, rain, wind, light & leaf wetness — signed every 15 min.' },
    warning: { bn: 'খোলা ব্যাটারি সেল বসাবেন না: উল্টো বসলে আগুন লাগতে পারে। কারখানায় তৈরি সুরক্ষিত প্যাক লাগবে।', en: 'Do not fit loose battery cells: one put in backwards can cause a fire. Use a factory-made protected pack.' },
    note: { bn: 'রেডিও বিল্ড কম্পাইল হয়েছে; রেডিও ও ডিপ স্লিপ যন্ত্রে পরীক্ষা হয়নি। NPK প্রোব নেই।', en: 'Radio build compiles; radio & deep sleep not hardware-tested. No NPK probe.' },
  },
  {
    id: 'office-gateway',
    name: { bn: 'অফিস গেটওয়ে', en: 'Office gateway' },
    audience: { bn: 'কর্মকর্তা', en: 'Officer' },
    status: 'firmware',
    statusLabel: { bn: 'ডিজাইন ও ফার্মওয়্যার (অপরীক্ষিত)', en: 'Design & firmware (untested)' },
    firmware: 'firmware/agros-gateway',
    designUrl: 'https://claude.ai/artifact/MdWpzV3jj7rEY4mbA3hDvW',
    warning: { bn: 'সতর্কতা: খোলা লিথিয়াম ব্যাকআপ সেল যুক্ত করবেন না (২৬ ডিসেম্বর রিভিউয়ে অগ্নিঝুঁকি ধরা পড়েছে)। সার্টিফায়েড ৫V মিনি-UPS ব্যবহার করুন (`HAS_BATTERY 0`)।', en: 'Warning: do not install a loose lithium backup cell (fire risk in 26 Dec review). Use a certified 5 V mini-UPS (`HAS_BATTERY 0`).' },
    desc: { bn: 'স্টেশনের স্বাক্ষরিত LoRa বার্তা অপরিবর্তিত অবস্থায় `/api/sensors`-এ পাঠায় এবং রসিদ ফেরত পাঠায়। গেটওয়েতে স্টেশনের কী থাকে না।', en: 'Forwards signed LoRa messages unchanged to `/api/sensors` and relays receipts. Holds no station key.' },
    note: { bn: 'বাইরে ৪৩৩ MHz ব্যবহারের আগে BTRC অনুমতি যাচাই করুন।', en: 'Verify BTRC licensing before transmitting on 433 MHz outdoors.' },
  },
  {
    id: 'handheld-tester',
    name: { bn: 'হ্যান্ডহেল্ড সয়েল টেস্টার', en: 'Handheld soil tester' },
    audience: { bn: 'কর্মকর্তা', en: 'Officer' },
    status: 'firmware',
    statusLabel: { bn: 'ডিজাইন ও ফার্মওয়্যার (অপরীক্ষিত)', en: 'Design & firmware (untested)' },
    firmware: 'firmware/agros-handheld',
    designUrl: 'https://claude.ai/artifact/BVSngP9kjtHoscVfbzSZcW',
    desc: { bn: 'হেঁটে ঘুরে জমির RS485 মাটি রিডিং ও GPS অবস্থান নিয়ে Wi-Fi-তে স্বাক্ষরিত বার্তা পাঠায়; ই-পেপার স্ক্রিন ও মাপ/পাঠান বাটন।', en: 'Walk-around RS485 soil readings with GPS position, e-paper display, measure/send buttons over Wi-Fi.' },
    note: { bn: 'কম্পাইল হয়েছে, যন্ত্রে পরীক্ষা হয়নি। ECe নয়, বাল্ক EC ও আনুমানিক pH।', en: 'Compiles; not hardware-tested. Bulk EC (not ECe) and rough pH.' },
  },
  {
    id: 'paddy-valve',
    name: { bn: 'ধানক্ষেত পানির ভালভ', en: 'Paddy water valve' },
    audience: { bn: 'কৃষক', en: 'Farmer' },
    status: 'firmware',
    statusLabel: { bn: 'ডিজাইন ও ফার্মওয়্যার (অপরীক্ষিত)', en: 'Design & firmware (untested)' },
    firmware: 'firmware/agros-valve',
    designUrl: 'https://claude.ai/artifact/GRrhHuc6T2N78zdiiXqF4S',
    desc: { bn: 'শুধু সময়সীমাযুক্ত স্বাক্ষরিত নির্দেশে খোলে; সময় শেষ, পানি পূর্ণ বা সংযোগ বিচ্ছিন্ন হলে নিজেই বন্ধ হয়। সবসময় ম্যানুয়াল হ্যান্ডেল থাকে।', en: 'Opens only on a signed, time-limited order; self-closes on timeout, full water, or lost link. Always has a manual handle.' },
    warning: { bn: 'মোটরের জোরের সীমা আসল গেটে মেপে বসাতে হবে; তার আগে মোটর ঘুরবে না। আটকে থাকা গেট বন্ধ না-ও হতে পারে, নিয়মিত দেখুন।', en: 'The motor\'s force limit must be measured on a real gate; until then the motor will not turn. A jammed gate may not shut: check it regularly.' },
    note: { bn: 'মডেল সিমুলেটরে কম ব্যাটারি, আটকানো গেট, পূর্ণ পানি ও কাটা সুইচ তারে বন্ধ হয়েছে; হার্ডওয়্যারে অপরীক্ষিত।', en: 'Rules unit-tested in `src/engine/fieldDevices.js` and tried in the simulator (low battery, blocked opening, full field, cut switch wire); hardware untested.' },
  },
  {
    id: 'grain-guard',
    name: { bn: 'শস্য গুদাম গার্ড', en: 'Grain store guard' },
    audience: { bn: 'কৃষক', en: 'Farmer' },
    status: 'firmware',
    statusLabel: { bn: 'ডিজাইন ও ফার্মওয়্যার (অপরীক্ষিত)', en: 'Design & firmware (untested)' },
    firmware: 'firmware/agros-grain-guard',
    designUrl: 'https://claude.ai/artifact/FoTggjqG5K8K7GpAgioCZU',
    desc: { bn: 'সংরক্ষিত ধানের তাপমাত্রা ও আর্দ্রতা পড়ে `FSA-1074` (US long-grain) EMC টেবিলের সাথে মিলিয়ে সতর্কবার্তা দেয়।', en: 'Reads stored grain temp & RH and checks against the opened FSA-1074 rice EMC table.' },
    warning: { bn: 'সতর্কতা: বর্শা প্রোব ঢোকানোর সময় ধানের ভেতর ডুবে যাওয়ার ঝুঁকি আছে — কখনো খোলা ধানের ওপর দাঁড়াবেন না বা ঝুঁকবেন না।', en: 'Warning: pushing the spear in can tip a person into the grain — never stand on or lean over loose grain.' },
    note: { bn: '৭টি সিমুলেটর কেসে নীরব সেন্সর, ভাঙা রিডিং ও গরম ধানে আলো কখনো সবুজ হয় না (`guardLight`)। FSA-1074 মার্কিন ধানের জন্য; হার্ডওয়্যার অপরীক্ষিত।', en: '7 simulator cases verified silent/bad/hot probes never show green (`guardLight`). FSA-1074 is for US long-grain rough rice; hardware untested.' },
  },
  {
    id: 'insect-trap',
    name: { bn: 'পোকার ক্যামেরা ট্র্যাপ', en: 'Insect camera trap' },
    audience: { bn: 'কর্মকর্তা', en: 'Officer' },
    status: 'design',
    statusLabel: { bn: 'শুধু ৩ডি ডিজাইন', en: '3D design only' },
    firmware: null,
    designUrl: 'https://claude.ai/artifact/LyGz3UGWhjFUV772VJpBY9',
    desc: { bn: 'ফাঁদে ধরা পোকার ছবি তোলার যান্ত্রিক নকশা।', en: 'Mechanical concept to photograph insects on a trap.' },
    note: { bn: 'এখনো কোনো ফার্মওয়্যার বা হার্ডওয়্যার প্রোটোটাইপ নেই।', en: 'No firmware or hardware prototype yet.' },
  },
  {
    id: 'field-robot',
    name: { bn: 'মাঠের রোবট', en: 'Field robot' },
    audience: { bn: 'কর্মকর্তা', en: 'Officer' },
    status: 'design',
    statusLabel: { bn: 'শুধু ৩ডি ডিজাইন', en: '3D design only' },
    firmware: null,
    designUrl: 'https://claude.ai/artifact/7Lz6gmHknRi2p9FE9VCqXU',
    desc: { bn: 'জমির ভেতর মাটি প্রোব ও ক্যামেরা বহনের যান্ত্রিক নকশা।', en: 'Mechanical concept carrying a soil probe and camera across a field.' },
    warning: { bn: '২৭ ডিসেম্বর রিভিউয়ে প্রোবে স্প্রিং স্লিভ ও ফ্রেম/হ্যান্ডেল/ব্যাটারি আটকানো হয়েছে। তবু ফার্মওয়্যার নেই, এবং সিগন্যাল হারালে থামা শুধু লিখিত নিয়ম।', en: '27 Dec model added a spring sleeve and fixed frame, handle & battery down. Still no firmware; stopping on signal loss is only a written rule.' },
    note: { bn: 'এখনো কোনো ফার্মওয়্যার বা হার্ডওয়্যার প্রোটোটাইপ নেই।', en: 'No firmware or hardware prototype yet.' },
  },
  {
    id: 'voice-box',
    name: { bn: 'গ্রামের ভয়েস বক্স', en: 'Village voice box' },
    audience: { bn: 'কৃষক', en: 'Farmer' },
    status: 'design',
    statusLabel: { bn: 'শুধু ৩ডি ডিজাইন', en: '3D design only' },
    firmware: null,
    designUrl: 'https://claude.ai/artifact/Qw8o73j5NLu9izBgYrkGf1',
    desc: { bn: 'অ্যাগ্রোসের বার্তা গ্রামের মানুষের জন্য জোরে পড়ে শোনানোর নকশা।', en: 'Mechanical concept to read Agros messages aloud in a village.' },
    warning: { bn: 'এই নকশায় খুঁটি বসাবেন না: দ্বিতীয় রিভিউয়ে ভারী খুঁটি তোলা, খোলা গর্ত, হর্নের তীব্র শব্দ, বৃষ্টিতে স্পিকার ও দুর্বল সোলার রেইলের ঝুঁকি ধরা পড়েছে।', en: 'Do not erect as drawn: second review flagged heavy pole lifting, open pit, horn loudness, rain at the speaker & weak solar rails (being reduced).' },
    note: { bn: 'এখনো কোনো ফার্মওয়্যার বা হার্ডওয়্যার প্রোটোটাইপ নেই।', en: 'No firmware or hardware prototype yet.' },
  },
];

export const VALVE_REASON_LABEL = {
  VALVE_OK: { bn: 'স্বাক্ষরিত নির্দেশ বৈধ — ভালভ খোলা যাবে', en: 'Valid signed order — valve may open' },
  VALVE_BATTERY_LOW: { bn: 'ব্যাটারি কম — শক্তি ফুরানোর আগেই গেট বন্ধ', en: 'Low battery — closes before power runs out' },
  VALVE_GATE_STUCK: { bn: 'গেট আটকে গিয়েছিল — মানুষ রিসেট না করা পর্যন্ত বন্ধ', en: 'Gate stuck opening — locked closed until reset' },
  VALVE_MANUAL_CLOSED: { bn: 'ম্যানুয়াল হ্যান্ডেলে বন্ধ করা আছে', en: 'Manual handle set to closed' },
  VALVE_MANUAL_OPEN: { bn: 'ম্যানুয়াল হ্যান্ডেলে খোলা (সফটওয়্যার ওভাররাইড)', en: 'Manual handle set to open (overrides software)' },
  VALVE_NO_ORDER: { bn: 'কোনো নির্দেশ নেই — বন্ধ', en: 'No order — stays closed' },
  VALVE_BAD_SIG: { bn: 'স্বাক্ষর যাচাই হয়নি — বন্ধ', en: 'Unverified signature — stays closed' },
  VALVE_BAD_WINDOW: { bn: 'সময়ের সীমা সঠিক নয় — বন্ধ', en: 'Invalid time window — stays closed' },
  VALVE_EXPIRED: { bn: 'নির্দেশের মেয়াদ শেষ — বন্ধ', en: 'Order expired — closed' },
  VALVE_MAX_LIMIT: { bn: 'সর্বোচ্চ ১২০ মিনিট সীমা পূর্ণ — বন্ধ', en: '120 min hard cap reached — closed' },
  VALVE_NOT_STARTED: { bn: 'নির্দেশের সময় এখনো শুরু হয়নি', en: 'Order has not started yet' },
  VALVE_LINK_LOST: { bn: 'সংযোগ ১৮০ সেকেন্ড নীরব — নিজেই বন্ধ', en: 'Link quiet >180 s — auto-closed' },
  VALVE_NO_WATER_READING: { bn: 'পানির রিডিং নেই — অন্ধভাবে ভরবে না', en: 'Missing water reading — never fills blind' },
  VALVE_FULL: { bn: 'লক্ষ্যমাত্রার পানি পূর্ণ — নিজেই বন্ধ', en: 'Target water reached — auto-closed' },
};

export const GATE_REASON_LABEL = {
  GATE_MOVING: { bn: 'মোটর চলছে', en: 'Motor running' },
  GATE_NO_LIMIT_SET: { bn: 'মোটরের জোরের সীমা (mA) এখনো সেট করা হয়নি — ঘুরবে না', en: 'Current limit (mA) unset — motor will not turn' },
  GATE_SWITCH_FAULT: { bn: 'সুইচ তারে ত্রুটি — থামানো হয়েছে', en: 'End-switch wire fault — stopped' },
  GATE_THERE: { bn: 'গেট গন্তব্যে পৌঁছেছে', en: 'Gate at target limit switch' },
  GATE_TOO_SLOW: { bn: 'নির্ধারিত সময়ে পৌঁছায়নি — থামানো হয়েছে', en: 'Travel timeout — stopped' },
  GATE_BLOCKED: { bn: 'বাধা পাওয়া গেছে — থামানো হয়েছে', en: 'Obstruction detected — stopped' },
  GATE_JAMMED: { bn: '৩ বার বাধার পর লক — মানুষ দেখুন', en: 'Jammed after 3 tries — needs person' },
};

export const GUARD_LIGHT_LABEL = {
  dry: { bn: 'সবুজ — শুষ্ক (FSA-1074 টেবিলের ভেতরে)', en: 'Green — Dry (within FSA-1074 table)' },
  damp: { bn: 'হলুদ — স্যাঁতসেঁতে (নজর রাখুন)', en: 'Amber — Damp (watch closely)' },
  wet: { bn: 'লাল — ভেজা (দ্রুত শুকাতে হবে)', en: 'Red — Wet (needs drying)' },
  hot: { bn: 'লাল — অতিরিক্ত গরম ধান (দ্রুত পরীক্ষা)', en: 'Red — Hot grain (inspect now)' },
  fault: { bn: 'কমলা — সেন্সর ত্রুটি বা পুরোনো রিডিং (কখনো সবুজ নয়)', en: 'Orange — Sensor fault or stale reading (never green)' },
};
