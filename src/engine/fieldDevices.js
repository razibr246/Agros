// Pure rules and catalogue for Agros's field-device designs (docs/FIELD_DEVICES.md).
// No React, no network. Every device is a DESIGN / SIMULATION unless hardware testing is recorded elsewhere.

import { riceEmc } from './grainDrying.js';
import { SAFE_MC, SOURCE as EMC_SOURCE } from '../data/harvest/rice_emc.js';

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
} = {}) {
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

  // Close by itself when standing water reaches the target depth (or reading is missing on an active fill).
  if (waterCm != null && Number.isFinite(waterCm) && Number.isFinite(targetCm) && waterCm >= targetCm) {
    return { open: false, reason: 'VALVE_FULL' };
  }

  return {
    open: true,
    reason: 'VALVE_OK',
    remainingS: Math.max(0, Math.round((effectiveEnd - now) / 1000)),
  };
}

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
    note: { bn: 'রেডিও বিল্ড ও ডিপ স্লিপ এখনো কম্পাইল/হার্ডওয়্যার টেস্ট হয়নি। NPK প্রোব নেই।', en: 'Radio build & deep sleep not yet compiled or hardware-tested. No NPK probe.' },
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
    note: { bn: 'এখনো কম্পাইল বা হার্ডওয়্যারে টেস্ট হয়নি। ECe নয়, বাল্ক EC ও আনুমানিক pH।', en: 'Not compiled or hardware-tested. Bulk EC (not ECe) and rough pH.' },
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
    note: { bn: 'রুলগুলো `src/engine/fieldDevices.js`-এ টেস্ট করা, কিন্তু হার্ডওয়্যারে অপরীক্ষিত।', en: 'Rules unit-tested in `src/engine/fieldDevices.js`; hardware untested.' },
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
    note: { bn: 'FSA-1074 মার্কিন ধানের জন্য; বাংলাদেশি জাতে এখনো যাচাই করা হয়নি। হার্ডওয়্যার অপরীক্ষিত।', en: 'FSA-1074 is for US long-grain rough rice; not calibrated on BD varieties. Hardware untested.' },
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
    note: { bn: 'এখনো কোনো ফার্মওয়্যার বা হার্ডওয়্যার প্রোটোটাইপ নেই।', en: 'No firmware or hardware prototype yet.' },
  },
];
