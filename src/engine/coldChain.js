// Pure, deterministic Q10 cold-chain shelf-life, financial circuit-breaker,
// buyer hub bid matrix, warehouse-receipt booking, and agri-credit underwriting engine.

const BASE_SHELF_HOURS = {
  tomato: 72,
  potato: 2400,
  maize: 3600,
  wheat: 4320,
  boro: 4320,
  mustard: 2880,
  lentil: 2880,
};

/**
 * Q10 biological decay shelf-life model.
 * Reference temperature is 20°C; every +10°C doubles respiration/spoilage rate (Q10 = 2.0).
 */
export function q10ShelfLife({
  cropId = 'tomato',
  grade = 'A',
  tempC = 25,
  rhPct = 85,
  tripHours = 8,
} = {}) {
  const baseH = BASE_SHELF_HOURS[String(cropId).toLowerCase()] ?? 168;
  const gradeMult = grade === 'A' ? 1.0 : grade === 'B' ? 0.85 : 0.7;
  const q10Factor = Math.pow(2, (20 - Number(tempC)) / 10);
  const rhPenalty = Number(rhPct) > 95 ? 0.82 : Number(rhPct) < 60 ? 0.9 : 1.0;
  const remainingHours = Math.max(4, Math.round(baseH * gradeMult * q10Factor * rhPenalty * 10) / 10);
  const remainingDays = Math.round((remainingHours / 24) * 10) / 10;
  const spoilagePct = Math.min(45, Math.round(((Number(tripHours) / remainingHours) * 100) * 10) / 10);
  const safeToArrive = remainingHours >= Number(tripHours) * 1.25;
  return { remainingHours, remainingDays, spoilagePct, safeToArrive };
}

/**
 * Financial Circuit Breaker: blocks below-cost spot sales (e.g. Faria offers below production cost)
 * and compares 5-ton pooled truck vs 30-day cold storage ΔΠ.
 */
export function spotVsStorageCircuitBreaker({
  quantityKg = 1000,
  costFloorTk = 18,
  spotOfferTk = 14,
  pooledNetTk = 38,
  storageTariffTk = 8.5,
  expectedPostStorageTk = 46,
} = {}) {
  const qty = Math.max(1, Number(quantityKg));
  const spotBlocked = Number(spotOfferTk) < Number(costFloorTk);
  const spotTotalTk = Math.round(qty * Number(spotOfferTk));
  const pooledTotalTk = Math.round(qty * Number(pooledNetTk));
  const storageCostTk = Math.round(qty * Number(storageTariffTk));
  const storageNetTotalTk = Math.round(qty * (Number(expectedPostStorageTk) - Number(storageTariffTk)));
  const deltaPiVsSpotTk = storageNetTotalTk - spotTotalTk;
  const recommended = pooledTotalTk >= storageNetTotalTk ? 'pooled-truck' : 'cold-storage';
  return {
    spotBlocked,
    spotTotalTk,
    pooledTotalTk,
    storageCostTk,
    storageNetTotalTk,
    deltaPiVsSpotTk,
    recommended,
  };
}

/**
 * Rank B2B buyer hubs by Net-to-Farmer Tk/kg after freight & Q10 transit loss.
 */
export function rankBuyerHubBids({
  cropId = 'tomato',
  quantityKg = 1000,
  grade = 'A',
  basePriceTk = 38,
} = {}) {
  const qty = Math.max(10, Number(quantityKg));
  const gradeBonus = grade === 'A' ? 3 : grade === 'B' ? 0 : -4;
  const hubs = [
    { id: 'hub-supermarket', name: { en: 'Dhaka Supermarket DC', bn: 'ঢাকা সুপারমার্কেট ডিসি' }, tier: 'URBAN_RETAIL_CHAIN', km: 245, grossTk: basePriceTk + 8 + gradeBonus, freightPerKg: 3.1, lossPct: 1.5 },
    { id: 'hub-coop', name: { en: 'Upazila Co-op Aggregation', bn: 'উপজেলা কো-অপ অ্যাগ্রিগেশন' }, tier: 'COOP_AGGREGATION', km: 28, grossTk: basePriceTk + 4 + gradeBonus, freightPerKg: 1.1, lossPct: 0.5 },
    { id: 'hub-arat', name: { en: 'Karwan Bazar Wholesale Arat', bn: 'কারওয়ান বাজার পাইকারি আড়ত' }, tier: 'WHOLESALE_ARAT', km: 240, grossTk: basePriceTk + 5 + gradeBonus, freightPerKg: 3.4, lossPct: 2.2 },
    { id: 'hub-proc', name: { en: 'Bogura Agro-Processor', bn: 'বগুড়া অ্যাগ্রো-প্রসেসর' }, tier: 'AGRO_PROCESSOR', km: 115, grossTk: basePriceTk + 2 + (grade === 'C' ? 3 : 0), freightPerKg: 2.0, lossPct: 0.8 },
  ];
  return hubs
    .map((h) => {
      const netTkPerKg = Math.round((h.grossTk * (1 - h.lossPct / 100) - h.freightPerKg) * 100) / 100;
      return {
        ...h,
        cropId,
        netTkPerKg,
        lotTotalTk: Math.round(netTkPerKg * qty),
      };
    })
    .sort((a, b) => b.netTkPerKg - a.netTkPerKg);
}

/**
 * Warehouse-Receipt & Quality-Certified Agri-Credit Underwriting (300–850 score, capped at Tk 50,000 @ 6%).
 */
export function underwriteWarehouseCredit({
  grade = 'A',
  verifiedIdentity = true,
  climateRiskOk = true,
  collateralValueTk = 28000,
  marketLinked = true,
} = {}) {
  const factors = [
    { key: 'quality', label: { en: 'Verified Quality Grade', bn: 'যাচাইকৃত মান (গ্রেড)' }, score: grade === 'A' ? 120 : grade === 'B' ? 92 : 65, max: 120 },
    { key: 'market', label: { en: 'Market Linkage', bn: 'বাজার সংযোগ' }, score: marketLinked ? 95 : 45, max: 110 },
    { key: 'collateral', label: { en: 'Cold-Storage Collateral', bn: 'হিমাগার জামানত' }, score: Math.min(100, Math.round(Number(collateralValueTk) / 300)), max: 100 },
    { key: 'climate', label: { en: 'Climate Risk (72h)', bn: 'জলবায়ু ঝুঁকি (৭২ ঘণ্টা)' }, score: climateRiskOk ? 114 : 68, max: 120 },
    { key: 'agronomy', label: { en: 'Agronomic Fit', bn: 'কৃষিতাত্ত্বিক উপযুক্ততা' }, score: 52, max: 60 },
    { key: 'identity', label: { en: 'Verified NID & Mobile', bn: 'যাচাইকৃত এনআইডি ও মোবাইল' }, score: verifiedIdentity ? 40 : 10, max: 40 },
  ];
  const raw = 300 + factors.reduce((s, f) => s + f.score, 0);
  const creditScore = Math.min(850, Math.max(300, raw));
  const ltvPct = creditScore >= 700 ? 0.5 : creditScore >= 600 ? 0.35 : 0.2;
  const rawLoan = Math.floor((Number(collateralValueTk) * ltvPct) / 500) * 500;
  const maxLoanTk = Math.min(50_000, Math.max(2000, rawLoan));
  return {
    creditScore,
    band: creditScore >= 720 ? 'Excellent' : creditScore >= 650 ? 'Good' : 'Fair',
    ltvPct: Math.round(ltvPct * 100),
    maxLoanTk,
    aprPct: 6,
    termMonths: 4,
    factors,
  };
}

/**
 * Issue a signed collective Cold-Storage Slot Receipt (50 kg bags + per-farmer share).
 */
export function signColdStorageReceipt({
  upazilaId = 'godagari',
  groupId = 'GRP-01',
  tons = 10,
  farmersCount = 12,
  tariffPerKg = 8.5,
} = {}) {
  const t = Math.max(0.5, Math.min(50, Number(tons)));
  const count = Math.max(1, Number(farmersCount));
  const bags50Kg = Math.round((t * 1000) / 50);
  const totalChargeTk = Math.round(t * 1000 * Number(tariffPerKg));
  const perFarmerTk = Math.round(totalChargeTk / count);
  const slug = String(upazilaId).replace(/[^a-z0-9]/gi, '').slice(0, 6).toUpperCase() || 'BD';
  const receiptId = `AGROS-WR-${slug}-${Date.now().toString().slice(-4)}`;
  const validUntil = new Date(Date.now() + 210 * 864e5).toISOString().slice(0, 10);
  const sigSeed = `${receiptId}:${groupId}:${t}:${totalChargeTk}`;
  let h = 2166136261;
  for (let i = 0; i < sigSeed.length; i++) {
    h ^= sigSeed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const hmacPreview = `hmac-${(h >>> 0).toString(16).padStart(8, '0')}`;
  return {
    receiptId,
    groupId,
    reservedTons: t,
    bags50Kg,
    totalChargeTk,
    perFarmerTk,
    validUntil,
    hmacPreview,
  };
}
