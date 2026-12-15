// Farmer Hat-Bazar daily price updates, 7-day weekly officer report, DAM comparison, and market complaints.
// Pure (no React/browser globals), tested in farmerHatBazar.test.js.
import { daysBetween, parseISO } from './dates.js';

export const COMMON_FARM_ITEMS = [
  { id: 'mango', bn: 'আম', en: 'Mango', unitBn: 'কেজি', unitEn: 'kg', match: ['আম', 'Mango'] },
  { id: 'onion', bn: 'পিঁয়াজ', en: 'Onion', unitBn: 'কেজি', unitEn: 'kg', match: ['পিঁয়াজ', 'পেঁয়াজ', 'Onion'] },
  { id: 'potato', bn: 'আলু', en: 'Potato', unitBn: 'কেজি', unitEn: 'kg', match: ['আলু', 'Potato'] },
  { id: 'tomato', bn: 'টমেটো', en: 'Tomato', unitBn: 'কেজি', unitEn: 'kg', match: ['টমেটো', 'Tomato'] },
  { id: 'boro', bn: 'বোরো ধান', en: 'Boro paddy', unitBn: 'মণ', unitEn: 'maund', match: ['ধান', 'চাল', 'Rice', 'Paddy'] },
  { id: 'mustard', bn: 'সরিষা', en: 'Mustard', unitBn: 'কেজি', unitEn: 'kg', match: ['সরিষা', 'Mustard'] },
  { id: 'maize', bn: 'ভুট্টা', en: 'Maize', unitBn: 'কেজি', unitEn: 'kg', match: ['ভুট্টা', 'Maize'] },
  { id: 'garlic', bn: 'রসুন', en: 'Garlic', unitBn: 'কেজি', unitEn: 'kg', match: ['রসুন', 'Garlic'] },
  { id: 'chili', bn: 'কাঁচা মরিচ', en: 'Green chili', unitBn: 'কেজি', unitEn: 'kg', match: ['মরিচ', 'Chili'] },
  { id: 'eggplant', bn: 'বেগুন', en: 'Eggplant', unitBn: 'কেজি', unitEn: 'kg', match: ['বেগুন', 'Brinjal', 'Eggplant'] },
];

export const COMPLAINT_TYPES = [
  { id: 'toll', bn: 'অতিরিক্ত খাজনা / হাসিল', en: 'Excess market toll (khajna)' },
  { id: 'weight', bn: 'ওজনে কম / কারচুপি', en: 'Weight tampering' },
  { id: 'syndicate', bn: 'সিন্ডিকেট / ন্যায্য দাম না পাওয়া', en: 'Syndicate / unfair low price' },
  { id: 'dues', bn: 'আড়তদার / ক্রেতার বকেয়া', en: 'Unpaid / delayed buyer dues' },
  { id: 'facility', bn: 'শেড, পানি বা সংরক্ষণ সমস্যা', en: 'Poor shed, water or storage' },
];

export function normalizeFarmerPrice(input, upazilaId, farmer, todayIso) {
  const crop = String(input?.crop || '').trim();
  if (!crop) return { ok: false, why: 'crop' };
  const priceTk = Number(input?.priceTk);
  if (!Number.isFinite(priceTk) || priceTk <= 0 || priceTk > 500000) return { ok: false, why: 'price' };
  const marketName = String(input?.marketName || '').trim();
  if (!marketName) return { ok: false, why: 'market' };
  const unit = input?.unit === 'maund' ? 'maund' : 'kg';
  const date = String(input?.date || todayIso || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const id = `fp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  return {
    ok: true,
    entry: {
      id,
      upazilaId,
      marketId: input?.marketId || null,
      marketName,
      unionId: input?.unionId || farmer?.union || null,
      crop,
      unit,
      priceTk: Math.round(priceTk),
      price: `${Math.round(priceTk)}/${unit === 'maund' ? 'মণ' : 'কেজি'}`,
      farmerId: farmer?.id || 'farmer-local',
      farmerName: farmer?.name?.bn || farmer?.name?.en || 'কৃষক',
      source: 'FARMER',
      date,
      at: new Date().toISOString(),
    },
  };
}

export function weeklyPriceReport(prices = [], todayIso) {
  const ref = String(todayIso || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const farmerEntries = (Array.isArray(prices) ? prices : []).filter((p) => {
    if (!p || p.source !== 'FARMER' || !Number.isFinite(Number(p.priceTk))) return false;
    if (!p.date) return true;
    const diff = daysBetween(parseISO(p.date), parseISO(ref));
    return Number.isFinite(diff) && diff >= -1 && diff <= 6;
  });

  const byCrop = new Map();
  for (const p of farmerEntries) {
    const key = `${p.crop}__${p.unit || 'kg'}`;
    const cur = byCrop.get(key) || {
      crop: p.crop,
      unit: p.unit || 'kg',
      count: 0,
      minTk: Infinity,
      maxTk: -Infinity,
      sumTk: 0,
      latestTk: p.priceTk,
      lastDate: p.date || ref,
      lastAt: p.at || '',
      markets: new Set(),
    };
    const tk = Number(p.priceTk);
    cur.count += 1;
    cur.sumTk += tk;
    if (tk < cur.minTk) cur.minTk = tk;
    if (tk > cur.maxTk) cur.maxTk = tk;
    if ((p.at || p.date || '') >= (cur.lastAt || cur.lastDate || '')) {
      cur.latestTk = tk;
      cur.lastDate = p.date || ref;
      cur.lastAt = p.at || '';
    }
    if (p.marketName) cur.markets.add(p.marketName);
    byCrop.set(key, cur);
  }

  return [...byCrop.values()]
    .map((g) => ({
      crop: g.crop,
      unit: g.unit,
      count: g.count,
      minTk: g.minTk,
      maxTk: g.maxTk,
      avgTk: Math.round(g.sumTk / g.count),
      latestTk: g.latestTk,
      lastDate: g.lastDate,
      markets: [...g.markets],
    }))
    .sort((a, b) => b.count - a.count || a.crop.localeCompare(b.crop));
}

export function normalizeMarketComplaint(input, upazilaId, farmer, todayIso) {
  const marketName = String(input?.marketName || '').trim();
  const detail = String(input?.detail || '').trim();
  const type = COMPLAINT_TYPES.find((t) => t.id === input?.typeId) || COMPLAINT_TYPES[0];
  if (!marketName) return { ok: false, why: 'market' };
  if (detail.length < 5) return { ok: false, why: 'detail' };
  const date = String(todayIso || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const id = `mc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const farmerBn = farmer?.name?.bn || 'কৃষক';
  const farmerEn = farmer?.name?.en || 'Farmer';
  const unionId = input?.unionId || farmer?.union || '';

  return {
    ok: true,
    complaint: {
      id,
      upazilaId,
      unionId,
      marketName,
      typeId: type.id,
      typeBn: type.bn,
      typeEn: type.en,
      detail,
      farmerId: farmer?.id || 'farmer-local',
      farmerName: farmerBn,
      status: 'open',
      date,
      at: new Date().toISOString(),
    },
    request: {
      id: `req-${id}`,
      farmerId: farmer?.id || 'farmer-local',
      farmerName: { bn: farmerBn, en: farmerEn },
      union: unionId,
      village: farmer?.village || '',
      villageBn: farmer?.villageBn || '',
      crop: `${marketName} · ${type.bn}`,
      type: 'market_complaint',
      date,
      created: Date.now(),
      status: 'open',
      priority: type.id === 'syndicate' || type.id === 'toll' ? 'High' : 'Medium',
      text: {
        bn: `[হাট-বাজার অভিযোগ · ${marketName}] ${type.bn}: ${detail}`,
        en: `[Market Complaint · ${marketName}] ${type.en}: ${detail}`,
      },
      note: `[হাট-বাজার অভিযোগ · ${marketName}] ${type.bn}: ${detail}`,
      reply: null,
    },
  };
}

export function compareWithDam(priceTk, damPrices, cropName) {
  const tk = Number(priceTk);
  const allItems = damPrices?.groups?.flatMap((g) => g.items || []) || damPrices?.items || [];
  if (!Number.isFinite(tk) || tk <= 0 || !allItems.length || !cropName) return null;
  const q = String(cropName).toLowerCase();
  const item = allItems.find((it) => {
    const n = `${it.name || ''} ${it.group || ''}`.toLowerCase();
    return n.includes(q) || q.includes(n.split(' ')[0]);
  });
  if (!item) return null;
  const lo = Number(item.low ?? item.retailMin ?? 0);
  const hi = Number(item.high ?? item.retailMax ?? lo);
  const damMid = Number(item.mid ?? (lo && hi ? (lo + hi) / 2 : (hi || lo)));
  if (!Number.isFinite(damMid) || damMid <= 0) return null;
  const diffTk = Math.round(tk - damMid);
  const diffPct = Math.round((diffTk / damMid) * 100);
  const verdict = diffPct <= -15 ? 'below' : diffPct >= 15 ? 'above' : 'fair';
  return { damItem: item, damMid: Math.round(damMid), diffTk, diffPct, verdict };
}
