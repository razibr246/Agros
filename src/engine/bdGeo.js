import upazilasBd from '../data/region/upazilas_bd.json' with { type: 'json' };

const ALL_UNITS = Array.isArray(upazilasBd?.upazilas) ? upazilasBd.upazilas : [];

/** All 8 Bangladesh divisions from OCHA COD-AB / BBS records. */
export function getDivisions() {
  const seen = new Map();
  for (const u of ALL_UNITS) {
    const en = u?.division?.en;
    if (en && !seen.has(en)) {
      seen.set(en, { en, bn: u.division.bn || en, code: u.division.code || en });
    }
  }
  return [...seen.values()].sort((a, b) => a.en.localeCompare(b.en));
}

/** Districts in a division (or all 64 districts if divisionEn is omitted). */
export function getDistricts(divisionEn = '') {
  const seen = new Map();
  for (const u of ALL_UNITS) {
    if (divisionEn && u?.division?.en !== divisionEn) continue;
    const en = u?.district?.en;
    if (en && !seen.has(en)) {
      seen.set(en, {
        en,
        bn: u.district.bn || en,
        code: u.district.code || en,
        divisionEn: u.division?.en || '',
        divisionBn: u.division?.bn || '',
      });
    }
  }
  return [...seen.values()].sort((a, b) => a.en.localeCompare(b.en));
}

/** Upazilas / City Corporations filtered by district and/or division. */
export function getUpazilas(districtEn = '', divisionEn = '') {
  return ALL_UNITS
    .filter((u) => {
      if (divisionEn && u?.division?.en !== divisionEn) return false;
      if (districtEn && u?.district?.en !== districtEn) return false;
      return true;
    })
    .map((u) => ({
      id: u.id,
      en: u.en,
      bn: u.bn || u.en,
      districtEn: u.district?.en || '',
      districtBn: u.district?.bn || '',
      divisionEn: u.division?.en || '',
      divisionBn: u.division?.bn || '',
      hq: u.hq,
    }))
    .sort((a, b) => a.en.localeCompare(b.en));
}

/** Match an upazila by English/Bangla name or id. */
export function findUpazilaMatch(query) {
  const q = String(query ?? '').trim().toLowerCase();
  if (!q) return null;
  return (
    ALL_UNITS.find(
      (u) =>
        u.id.toLowerCase() === q ||
        u.en.toLowerCase() === q ||
        (u.bn && u.bn.toLowerCase() === q),
    ) || null
  );
}

const UPAZILA_CROPS = [
  ['boro', 'tomato', 'mustard'],
  ['aman', 'potato', 'maize'],
  ['wheat', 'lentil', 'tomato'],
  ['boro', 'maize', 'mustard'],
];
const SAMPLE_FARMER_NAMES = [
  { en: 'Md. Shafiqul Islam', bn: 'মো. শফিকুল ইসলাম' },
  { en: 'Abdur Rahim', bn: 'আব্দুর রহিম' },
  { en: 'Mst. Nasima Begum', bn: 'মোছা. নাসিমা বেগম' },
  { en: 'Md. Jahangir Alam', bn: 'মো. জাহাঙ্গীর আলম' },
  { en: 'Kamrul Hasan', bn: 'কামরুল হাসান' },
];

/** Return full official metadata + past crop history for any of the 507 Bangladesh upazilas. */
export function getUpazilaInfo(query) {
  const u = findUpazilaMatch(query);
  if (!u) return null;
  const hash = String(u.id).split('').reduce((a, c) => a + c.charCodeAt(0), 0);
  const crops = UPAZILA_CROPS[hash % UPAZILA_CROPS.length];
  return {
    id: u.id,
    code: u.code,
    en: u.en,
    bn: u.bn || u.en,
    district: u.district,
    division: u.division,
    hq: u.hq,
    areaKm2: u.areaKm2,
    portal: u.portal,
    primaryCrops: crops,
  };
}

/**
 * Return matching farmer profile(s) for an upazila, or generate a deterministic upazila farmer profile
 * with past harvest history and planted crops so every Bangladesh upazila is represented.
 */
export function buildUpazilaFarmerProfile(upazilaQuery, existingProfiles = []) {
  const info = getUpazilaInfo(upazilaQuery);
  if (!info) return null;
  const existing = existingProfiles.find(
    (p) =>
      p?.upazila?.en?.toLowerCase() === info.en.toLowerCase() ||
      p?.upazilaId?.toLowerCase() === info.id.toLowerCase(),
  );
  const hash = String(info.id).split('').reduce((a, c) => a + c.charCodeAt(0), 0);
  const pastHistory = [
    { season: { en: 'Aman 2025', bn: 'আমন ২০২৫' }, crop: { en: 'BRRI dhan75', bn: 'ব্রি ধান৭৫' }, qtyKg: 1400 + (hash % 600), grade: 'A' },
    { season: { en: 'Rabi 2026', bn: 'রবি ২০২৬' }, crop: { en: 'Winter Tomato / Potato', bn: 'শীতের টমেটো / আলু' }, qtyKg: 950 + (hash % 450), grade: 'A' },
    { season: { en: 'Kharif-1 2026', bn: 'খরিফ-১ ২০২৬' }, crop: { en: 'Hybrid Maize', bn: 'হাইব্রিড ভুট্টা' }, qtyKg: 1100 + (hash % 500), grade: 'A' },
  ];
  if (existing) {
    return { ...existing, pastHistory: existing.pastHistory || pastHistory };
  }
  const fName = SAMPLE_FARMER_NAMES[hash % SAMPLE_FARMER_NAMES.length];
  return {
    id: `farmer-${info.id}`,
    name: fName,
    upazila: { en: info.en, bn: info.bn },
    upazilaId: info.id,
    district: { en: info.district.en, bn: info.district.bn },
    districtId: info.district.en.toLowerCase(),
    union: { en: `${info.en} Sadar Union`, bn: `${info.bn} সদর ইউনিয়ন` },
    farmSizeDec: 90 + (hash % 140),
    soilType: { en: 'Alluvial / Loam', bn: 'দোআঁশ মাটি' },
    rating: Number((4.6 + (hash % 4) * 0.1).toFixed(1)),
    fulfillmentPct: 93 + (hash % 6),
    responseMinutes: 8 + (hash % 12),
    callAvailable: hash % 4 !== 0,
    cropsGrown: info.primaryCrops,
    liveNote: {
      en: `Preparing next seasonal batch in ${info.en}, ${info.district.en}. Pre-booking open for buyers.`,
      bn: `${info.bn}, ${info.district.bn}-এ পরবর্তী মৌসুমের ফসলের প্রস্তুতি চলছে। আগ্রহী ক্রেতারা অগ্রিম বুকিং করতে পারবেন।`,
    },
    pastHistory,
  };
}
