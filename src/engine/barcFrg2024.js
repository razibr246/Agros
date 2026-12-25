// Deterministic BARC Fertilizer Recommendation Guide (FRG-2024) NPK & Land-Unit Calculator.
// Zero LLM math: all unit conversions, nutrient-to-fertilizer ratios, DAP 18% N credit against Urea,
// and split nitrogen schedules are purely arithmetic [RULE + RECORD].

import FERT_PRICES from '../data/market/fert_prices.json' with { type: 'json' };

export const DECIMALS_PER_BIGHA = 33;
export const DECIMALS_PER_ACRE = 100;
export const DECIMALS_PER_HECTARE = 247.105381; // 10,000 m² / 40.468564224 m² per decimal

export const LAND_UNITS = {
  decimal: { id: 'decimal', decimals: 1, bn: 'শতাংশ', en: 'Decimal' },
  bigha: { id: 'bigha', decimals: DECIMALS_PER_BIGHA, bn: 'বিঘা (৩৩ শতাংশ)', en: 'Bigha (33 dec)' },
  acre: { id: 'acre', decimals: DECIMALS_PER_ACRE, bn: 'একর (১০০ শতাংশ)', en: 'Acre (100 dec)' },
  hectare: { id: 'hectare', decimals: DECIMALS_PER_HECTARE, bn: 'হেক্টর', en: 'Hectare' },
};

// What a farmer pays, Tk/kg: the four the government fixes are read from the official pages every day
// (data/market/fert_prices.json, npm run fetch:fert-prices); the other three are estimates.
export const BARC_FERT_PRICE = { ...FERT_PRICES.prices, gypsum: 12, znso4: 180, boric: 240 };

// Elemental nutrient fractions per BARC FRG-2024
export const FERTILIZER_GRADES = {
  urea: { N: 0.46, bn: 'ইউরিয়া (৪৬% N)', en: 'Urea (46% N)' },
  dap: { N: 0.18, P: 0.20, bn: 'ডিএপি (১৮% N, ২০% P)', en: 'DAP (18% N, 20% P)' },
  tsp: { P: 0.20, bn: 'টিএসপি (২০% P)', en: 'TSP (20% P)' },
  mop: { K: 0.50, bn: 'এমওপি (৫০% K)', en: 'MoP (50% K)' },
  gypsum: { S: 0.18, bn: 'জিপসাম (১৮% S)', en: 'Gypsum (18% S)' },
  znso4_mono: { Zn: 0.36, bn: 'জিংক সালফেট মনো (৩৬% Zn)', en: 'Zinc sulphate mono (36% Zn)' },
  boric_acid: { B: 0.17, bn: 'বরিক এসিড (১৭% B)', en: 'Boric acid (17% B)' },
};

// BARC FRG-2024 baseline medium-fertility elemental nutrient doses (kg/ha) for HYV Bangladesh crops
export const BARC_FRG_2024_NORMS = {
  boro:     { N: 140, P: 20, K: 60, S: 18, Zn: 2.0, B: 0,   bn: 'বোরো ধান (উফশী)', en: 'Boro rice (HYV)' },
  aman:     { N: 90,  P: 12, K: 40, S: 12, Zn: 1.5, B: 0,   bn: 'রোপা আমন (উফশী)', en: 'T. Aman rice (HYV)' },
  aus:      { N: 75,  P: 10, K: 35, S: 10, Zn: 1.0, B: 0,   bn: 'আউশ ধান (উফশী)', en: 'Aus rice (HYV)' },
  wheat:    { N: 110, P: 24, K: 50, S: 15, Zn: 2.0, B: 1.0, bn: 'গম', en: 'Wheat' },
  tomato:   { N: 120, P: 30, K: 80, S: 18, Zn: 2.0, B: 1.5, bn: 'টমেটো', en: 'Tomato' },
  mustard:  { N: 90,  P: 24, K: 40, S: 24, Zn: 1.5, B: 1.0, bn: 'সরিষা', en: 'Mustard' },
  lentil:   { N: 18,  P: 18, K: 20, S: 12, Zn: 1.0, B: 0.5, bn: 'মসুর ডাল', en: 'Lentil' },
  mungbean: { N: 20,  P: 18, K: 20, S: 10, Zn: 1.0, B: 0.5, bn: 'মুগ ডাল', en: 'Mung bean' },
  sesame:   { N: 60,  P: 20, K: 25, S: 18, Zn: 1.0, B: 0.5, bn: 'তিল', en: 'Sesame' },
  jute:     { N: 90,  P: 10, K: 45, S: 15, Zn: 1.5, B: 0,   bn: 'পাট', en: 'Jute' },
};

export const SOIL_FERTILITY_FACTORS = {
  very_low: 1.5,
  low: 1.25,
  medium: 1.0,
  optimum: 0.75,
  high: 0.5,
  very_high: 0.0,
};

const round2 = (x) => Math.round(x * 100) / 100;

/**
 * Convert an area amount deterministically to decimals (`শতাংশ`).
 */
export function areaToDecimals(amount, unit = 'decimal') {
  const u = LAND_UNITS[String(unit).toLowerCase()];
  if (!u || !Number.isFinite(Number(amount)) || Number(amount) < 0) return null;
  return Number(amount) * u.decimals;
}

/**
 * Convert an area amount deterministically to hectares.
 */
export function areaToHectares(amount, unit = 'decimal') {
  const dec = areaToDecimals(amount, unit);
  if (dec == null) return null;
  return dec / DECIMALS_PER_HECTARE;
}

/**
 * Convert an area amount between `decimal`, `bigha` (33 decimal), `acre` (100 decimal), and `hectare`.
 */
export function convertArea(amount, fromUnit = 'bigha', toUnit = 'decimal') {
  const dec = areaToDecimals(amount, fromUnit);
  const target = LAND_UNITS[String(toUnit).toLowerCase()];
  if (dec == null || !target) return null;
  return dec / target.decimals;
}

/**
 * Compute deterministic split-nitrogen schedule per BARC FRG-2024, accounting for basal DAP N when credited.
 */
export function splitNitrogenSchedule({
  cropId = 'boro',
  totalN_kg = 0,
  ureaKg = 0,
  dapNitrogenKg = 0,
  creditDapN = true,
} = {}) {
  const totalUrea = round2(Math.max(0, ureaKg));
  const creditedBasalN = creditDapN ? dapNitrogenKg : 0;

  if (cropId === 'lentil' || cropId === 'mungbean') {
    return [
      {
        id: 'basal',
        share: 1,
        window: { bn: 'শেষ চাষে / বীজ বোনার সময়', en: 'Basal at final land preparation' },
        nKg: round2(totalN_kg),
        ureaKg: totalUrea,
        dapNitrogenIncludedKg: round2(creditedBasalN),
      },
    ];
  }

  if (cropId === 'boro' || cropId === 'aman' || cropId === 'aus') {
    // When DAP supplies basal N at final ploughing, all remaining Urea is split across 3 active-growth top-dresses.
    // Without DAP credit, 20% Urea goes at basal/10 DAT and 80% across tillering/panicle initiation.
    if (creditedBasalN > 0) {
      const s1 = round2(totalUrea / 3);
      const s2 = round2(totalUrea / 3);
      const s3 = round2(Math.max(0, totalUrea - s1 - s2));
      return [
        {
          id: 'basal',
          share: 0,
          window: { bn: 'ধাপ ১ · শেষ চাষে (ডিএপি থেকে ১৮% N)', en: 'Basal · Final ploughing (N supplied by DAP 18%)' },
          nKg: round2(creditedBasalN),
          ureaKg: 0,
          dapNitrogenIncludedKg: round2(creditedBasalN),
        },
        {
          id: 'early_tillering',
          share: 1 / 3,
          window: { bn: 'ধাপ ২ · প্রথম উপরি (১৫–২০ দিন)', en: 'Top-dress 1 · Early tillering (15–20 DAT)' },
          nKg: round2(s1 * FERTILIZER_GRADES.urea.N),
          ureaKg: s1,
          dapNitrogenIncludedKg: 0,
        },
        {
          id: 'active_tillering',
          share: 1 / 3,
          window: { bn: 'ধাপ ৩ · দ্বিতীয় উপরি (৩০–৩৫ দিন)', en: 'Top-dress 2 · Active tillering (30–35 DAT)' },
          nKg: round2(s2 * FERTILIZER_GRADES.urea.N),
          ureaKg: s2,
          dapNitrogenIncludedKg: 0,
        },
        {
          id: 'panicle_initiation',
          share: 1 / 3,
          window: { bn: 'ধাপ ৪ · শেষ উপরি (থোড়ের আগে, ৫০–৫৫ দিন)', en: 'Top-dress 3 · Panicle initiation (50–55 DAT)' },
          nKg: round2(s3 * FERTILIZER_GRADES.urea.N),
          ureaKg: s3,
          dapNitrogenIncludedKg: 0,
        },
      ];
    }

    const s0 = round2(totalUrea * 0.2);
    const s1 = round2(totalUrea * 0.3);
    const s2 = round2(totalUrea * 0.25);
    const s3 = round2(Math.max(0, totalUrea - s0 - s1 - s2));
    return [
      { id: 'basal', share: 0.2, window: { bn: 'ধাপ ১ · শেষ চাষে (২০% ইউরিয়া)', en: 'Basal · Final ploughing (20% Urea)' }, nKg: round2(s0 * 0.46), ureaKg: s0, dapNitrogenIncludedKg: 0 },
      { id: 'early_tillering', share: 0.3, window: { bn: 'ধাপ ২ · প্রথম উপরি (১৫–২০ দিন)', en: 'Top-dress 1 · Early tillering (15–20 DAT)' }, nKg: round2(s1 * 0.46), ureaKg: s1, dapNitrogenIncludedKg: 0 },
      { id: 'active_tillering', share: 0.25, window: { bn: 'ধাপ ৩ · দ্বিতীয় উপরি (৩০–৩৫ দিন)', en: 'Top-dress 2 · Active tillering (30–35 DAT)' }, nKg: round2(s2 * 0.46), ureaKg: s2, dapNitrogenIncludedKg: 0 },
      { id: 'panicle_initiation', share: 0.25, window: { bn: 'ধাপ ৪ · শেষ উপরি (৫০–৫৫ দিন)', en: 'Top-dress 3 · Panicle initiation (50–55 DAT)' }, nKg: round2(s3 * 0.46), ureaKg: s3, dapNitrogenIncludedKg: 0 },
    ];
  }

  // Wheat, mustard, tomato, sesame, jute: 50% N basal (minus DAP N credit), 50% top-dress
  const targetBasalN = totalN_kg * 0.5;
  const basalUreaN = Math.max(0, targetBasalN - creditedBasalN);
  const basalUreaKg = Math.min(totalUrea, round2(basalUreaN / FERTILIZER_GRADES.urea.N));
  const topdressUreaKg = round2(Math.max(0, totalUrea - basalUreaKg));
  return [
    {
      id: 'basal',
      share: 0.5,
      window: { bn: 'ধাপ ১ · শেষ চাষে (ডিএপি + মূল ইউরিয়া)', en: 'Basal · Final ploughing (DAP + basal Urea)' },
      nKg: round2(creditedBasalN + basalUreaKg * FERTILIZER_GRADES.urea.N),
      ureaKg: basalUreaKg,
      dapNitrogenIncludedKg: round2(creditedBasalN),
    },
    {
      id: 'topdress',
      share: 0.5,
      window: { bn: 'ধাপ ২ · উপরি প্রয়োগ (২১–৩০ দিন / ফুলের আগে)', en: 'Top-dress · Crown root / pre-flowering (21–30 DAS)' },
      nKg: round2(topdressUreaKg * FERTILIZER_GRADES.urea.N),
      ureaKg: topdressUreaKg,
      dapNitrogenIncludedKg: 0,
    },
  ];
}

/**
 * Deterministic BARC FRG-2024 NPK & fertilizer calculator (zero LLM math).
 * Converts any area unit (`decimal`, `bigha`, `acre`, `hectare`), optionally credits DAP 18% N against Urea,
 * and returns exact kg doses, MoA costs (Tk), and split-N schedule.
 */
export function calculateBarcFrg2024({
  cropId = 'boro',
  area = 1,
  unit = 'bigha',
  useDap = true,
  creditDapN = true,
  soilFertility = 'medium',
  customNpkHa = null,
} = {}) {
  const norm = BARC_FRG_2024_NORMS[cropId] ?? BARC_FRG_2024_NORMS.boro;
  const areaDec = areaToDecimals(area, unit);
  const areaHa = areaToHectares(area, unit);
  if (areaDec == null || areaHa == null) return null;

  const fertScale = SOIL_FERTILITY_FACTORS[soilFertility] ?? 1.0;
  const rateHa = {
    N: customNpkHa?.N ?? norm.N * fertScale,
    P: customNpkHa?.P ?? norm.P * fertScale,
    K: customNpkHa?.K ?? norm.K * fertScale,
    S: customNpkHa?.S ?? norm.S * fertScale,
    Zn: customNpkHa?.Zn ?? norm.Zn * fertScale,
    B: customNpkHa?.B ?? norm.B * fertScale,
  };

  const nutrientsFieldKg = {
    N: round2(rateHa.N * areaHa),
    P: round2(rateHa.P * areaHa),
    K: round2(rateHa.K * areaHa),
    S: round2(rateHa.S * areaHa),
    Zn: round2(rateHa.Zn * areaHa),
    B: round2(rateHa.B * areaHa),
  };

  const dapKg = useDap ? round2(nutrientsFieldKg.P / FERTILIZER_GRADES.dap.P) : 0;
  const tspKg = useDap ? 0 : round2(nutrientsFieldKg.P / FERTILIZER_GRADES.tsp.P);
  const dapNitrogenKg = useDap ? round2(dapKg * FERTILIZER_GRADES.dap.N) : 0;

  const ureaWithoutCreditKg = round2(nutrientsFieldKg.N / FERTILIZER_GRADES.urea.N);
  const creditedNitrogenKg = useDap && creditDapN ? round2(Math.min(nutrientsFieldKg.N, dapNitrogenKg)) : 0;
  const netUreaNitrogenKg = round2(Math.max(0, nutrientsFieldKg.N - creditedNitrogenKg));
  const ureaKg = round2(netUreaNitrogenKg / FERTILIZER_GRADES.urea.N);
  const ureaSavedKg = round2(Math.max(0, ureaWithoutCreditKg - ureaKg));
  const overAppliedNitrogenKg = useDap && !creditDapN ? dapNitrogenKg : 0;

  const mopKg = round2(nutrientsFieldKg.K / FERTILIZER_GRADES.mop.K);
  const gypsumKg = round2(nutrientsFieldKg.S / FERTILIZER_GRADES.gypsum.S);
  const znso4Kg = round2(nutrientsFieldKg.Zn / FERTILIZER_GRADES.znso4_mono.Zn);
  const boricAcidKg = round2(nutrientsFieldKg.B / FERTILIZER_GRADES.boric_acid.B);

  const costTk = {
    urea: Math.round(ureaKg * BARC_FERT_PRICE.urea),
    dap: Math.round(dapKg * BARC_FERT_PRICE.dap),
    tsp: Math.round(tspKg * BARC_FERT_PRICE.tsp),
    mop: Math.round(mopKg * BARC_FERT_PRICE.mop),
  };
  const totalCoreCostTk = costTk.urea + costTk.dap + costTk.tsp + costTk.mop;
  const ureaSavedTk = Math.round(ureaSavedKg * BARC_FERT_PRICE.urea);

  const nitrogenSplits = splitNitrogenSchedule({
    cropId,
    totalN_kg: nutrientsFieldKg.N,
    ureaKg,
    dapNitrogenKg,
    creditDapN: useDap && creditDapN,
  });

  return {
    standard: 'BARC FRG-2024',
    deterministic: true,
    cropId,
    cropName: { bn: norm.bn, en: norm.en },
    soilFertility,
    area: {
      input: Number(area),
      unit: String(unit).toLowerCase(),
      decimal: round2(areaDec),
      bigha: round2(areaDec / DECIMALS_PER_BIGHA),
      acre: round2(areaDec / DECIMALS_PER_ACRE),
      hectare: Math.round(areaHa * 10000) / 10000,
    },
    useDap: Boolean(useDap),
    creditDapN: Boolean(creditDapN),
    nutrientsKgHa: Object.fromEntries(Object.entries(rateHa).map(([k, v]) => [k, round2(v)])),
    nutrientsFieldKg,
    fertilizersKg: {
      urea: ureaKg,
      ureaWithoutDapCredit: ureaWithoutCreditKg,
      dap: dapKg,
      tsp: tspKg,
      mop: mopKg,
      gypsum: gypsumKg,
      znso4_mono: znso4Kg,
      boric_acid: boricAcidKg,
    },
    dapCredit: {
      dapNitrogenKg,
      creditedNitrogenKg,
      ureaSavedKg,
      ureaSavedTk,
      overAppliedNitrogenKg,
    },
    costTk: { ...costTk, totalCore: totalCoreCostTk },
    nitrogenSplits,
    tags: ['RULE', 'RECORD'],
  };
}
