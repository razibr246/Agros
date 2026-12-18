// Multi-crop weather-based fungal disease early warning engine (pure, browser-safe, zero API keys).
// Inspired by agro-ai/Onkur's Hutton Criteria alerts, rebuilt for Agros with strict safety rules:
// - Evaluates Potato Late Blight (UK AHDB Hutton Criteria), Rice Blast, and Early Blight from hourly weather.
// - Never invents a pesticide brand or g/L dose; directs farmers to scouting, Crop Doctor, label & SAAO.
// - Links each pathogen to its public GBIF taxonomy page for verification.

export const PATHOGEN_LINKS = {
  'potato-late-blight': {
    scientific: 'Phytophthora infestans',
    gbifUrl: 'https://www.gbif.org/species/3203689',
  },
  'rice-blast': {
    scientific: 'Magnaporthe oryzae',
    gbifUrl: 'https://www.gbif.org/species/2569581',
  },
  'early-blight': {
    scientific: 'Alternaria solani',
    gbifUrl: 'https://www.gbif.org/species/2616114',
  },
};

const LATE_BLIGHT_MONTHS = new Set([11, 12, 1, 2]);
const BLAST_MONTHS = new Set([1, 2, 3, 4, 8, 9, 10, 11, 12]);
const EARLY_BLIGHT_MONTHS = new Set([10, 11, 12, 1, 2, 3, 4]);

const RISK_ORDER = { high: 3, medium: 2, low: 1 };

/**
 * Group Open-Meteo hourly arrays into per-day temperature & high-humidity-hour summaries.
 * Days with fewer than 20 valid hourly observations are skipped so partial tails don't skew alerts.
 */
export function dailyWetSummary(hourly = {}) {
  const times = Array.isArray(hourly.time) ? hourly.time : [];
  const temps = Array.isArray(hourly.temperature_2m) ? hourly.temperature_2m : [];
  const rhs = Array.isArray(hourly.relative_humidity_2m) ? hourly.relative_humidity_2m : [];
  const days = new Map();

  const len = Math.min(times.length, temps.length, rhs.length);
  for (let i = 0; i < len; i += 1) {
    const t = times[i];
    const temp = temps[i];
    const rh = rhs[i];
    if (typeof t !== 'string' || t.length < 10 || temp == null || rh == null || !Number.isFinite(+temp) || !Number.isFinite(+rh)) {
      continue;
    }
    const key = t.slice(0, 10);
    let d = days.get(key);
    if (!d) {
      d = { date: key, minTemp: +temp, maxTemp: +temp, tempSum: 0, hours: 0, rh90Hours: 0, rh85Hours: 0, rh80Hours: 0 };
      days.set(key, d);
    }
    const tv = +temp;
    const rv = +rh;
    if (tv < d.minTemp) d.minTemp = tv;
    if (tv > d.maxTemp) d.maxTemp = tv;
    d.tempSum += tv;
    d.hours += 1;
    if (rv >= 90) d.rh90Hours += 1;
    if (rv >= 85) d.rh85Hours += 1;
    if (rv >= 80) d.rh80Hours += 1;
  }

  return [...days.values()]
    .filter((d) => d.hours >= 20)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => ({
      date: d.date,
      minTemp: Math.round(d.minTemp * 10) / 10,
      maxTemp: Math.round(d.maxTemp * 10) / 10,
      avgTemp: Math.round((d.tempSum / d.hours) * 10) / 10,
      hours: d.hours,
      rh90Hours: d.rh90Hours,
      rh85Hours: d.rh85Hours,
      rh80Hours: d.rh80Hours,
    }));
}

function twoDayRule(days) {
  for (let i = 0; i < days.length - 1; i += 1) {
    if (days[i].favourable && days[i + 1].favourable) {
      return { level: 'high', firstDay: days[i].date };
    }
  }
  const first = days.find((d) => d.favourable);
  if (first) return { level: 'medium', firstDay: first.date };
  return { level: 'low', firstDay: null };
}

function monthOfIso(isoDate) {
  if (typeof isoDate !== 'string' || isoDate.length < 7) return null;
  const m = Number(isoDate.slice(5, 7));
  return Number.isInteger(m) && m >= 1 && m <= 12 ? m : null;
}

/**
 * Evaluate all three fungal threats for the upcoming days.
 * Returns { alerts, highest, daysChecked } sorted highest-risk first.
 */
export function evaluateDiseaseAlerts(hourly, opts = {}) {
  const { todayIso } = opts;
  const allDays = dailyWetSummary(hourly);
  const days = todayIso ? allDays.filter((d) => d.date >= todayIso) : allDays;
  const refDate = todayIso || days[0]?.date || '';
  const month = monthOfIso(refDate);

  const lateInSeason = month == null ? true : LATE_BLIGHT_MONTHS.has(month);
  const lateDays = days.map((d) => ({
    date: d.date,
    minTemp: d.minTemp,
    maxTemp: d.maxTemp,
    avgTemp: d.avgTemp,
    wetHours: d.rh90Hours,
    thresholdHours: 6,
    favourable: d.minTemp >= 10 && d.rh90Hours >= 6,
  }));
  const lateRaw = twoDayRule(lateDays);
  const lateLevel = lateInSeason ? lateRaw.level : 'low';

  const blastInSeason = month == null ? true : BLAST_MONTHS.has(month);
  const blastDays = days.map((d) => ({
    date: d.date,
    minTemp: d.minTemp,
    maxTemp: d.maxTemp,
    avgTemp: d.avgTemp,
    wetHours: d.rh85Hours,
    thresholdHours: 8,
    favourable: d.avgTemp >= 17.5 && d.avgTemp <= 28.5 && d.rh85Hours >= 8,
  }));
  const blastRaw = twoDayRule(blastDays);
  const blastLevel = blastInSeason ? blastRaw.level : 'low';

  const earlyInSeason = month == null ? true : EARLY_BLIGHT_MONTHS.has(month);
  const earlyDays = days.map((d) => ({
    date: d.date,
    minTemp: d.minTemp,
    maxTemp: d.maxTemp,
    avgTemp: d.avgTemp,
    wetHours: d.rh80Hours,
    thresholdHours: 7,
    favourable: d.maxTemp >= 20 && d.maxTemp <= 33 && d.rh80Hours >= 7,
  }));
  const earlyRaw = twoDayRule(earlyDays);
  const earlyLevel = earlyInSeason ? earlyRaw.level : 'low';

  const alerts = [
    {
      id: 'potato-late-blight',
      crop: 'potato',
      name: { bn: 'আলুর নাবি ধসা', en: 'Potato Late Blight' },
      ruleLabel: {
        bn: 'হাটন ক্রাইটেরিয়া: টানা ২ দিন সর্বনিম্ন তাপ ≥ ১০°সে এবং ৬+ ঘণ্টা আর্দ্রতা ≥ ৯০%',
        en: 'Hutton Criteria: 2 straight days with min temp ≥ 10°C and 6+ hrs at ≥ 90% RH',
      },
      ...PATHOGEN_LINKS['potato-late-blight'],
      inSeason: lateInSeason,
      level: lateLevel,
      firstDay: lateLevel === 'low' ? null : lateRaw.firstDay,
      days: lateDays.slice(0, 4),
      summary: lateLevel === 'high'
        ? {
            bn: 'টানা দুই দিন ঠান্ডা ও খুব আর্দ্র আবহাওয়া থাকবে — ২–৩ দিনের মধ্যে নাবি ধসা ছড়াতে পারে।',
            en: 'Two consecutive cool, very humid days ahead — late blight can break out within 2–3 days.',
          }
        : lateLevel === 'medium'
          ? {
              bn: 'আগামী কয়েক দিনের মধ্যে এক দিন নাবি ধসার অনুকূল আর্দ্রতা আছে; ক্ষেত নজরে রাখুন।',
              en: 'One favourable humid day ahead for late blight; monitor your field closely.',
            }
          : {
              bn: lateInSeason ? 'আগামী কয়েক দিনে নাবি ধসার ঝুঁকি কম।' : 'এখন নাবি ধসার প্রধান মৌসুম নয় (নভেম্বর–ফেব্রুয়ারি)।',
              en: lateInSeason ? 'Low late blight weather risk in the coming days.' : 'Outside the primary late blight season (Nov–Feb).',
            },
      actions: lateLevel === 'low' ? [] : [
        { bn: 'প্রতিদিন সকালে জমিতে ঘুরে পাতার নিচে পানিভেজা কালচে দাগ খুঁজুন।', en: 'Scout the field daily for dark, water-soaked leaf spots.' },
        { bn: 'বৃষ্টি বা ঘন কুয়াশায় স্প্রে করবেন না; পাতা শুকনো থাকলে ও বাতাস কম থাকলে কাজ করুন।', en: 'Avoid spraying in rain or thick fog; act when leaves are dry and wind is calm.' },
        { bn: 'দাগ দেখলে ক্রপ ডক্টরে ছবি দিন এবং যেকোনো ছত্রাকনাশকের আগে লেবেল ও SAAO-এর পরামর্শ নিন।', en: 'Scan any suspect leaf in Crop Doctor and confirm any spray with the label and your SAAO.' },
      ],
    },
    {
      id: 'rice-blast',
      crop: 'rice',
      name: { bn: 'ধানের ব্লাস্ট', en: 'Rice Blast' },
      ruleLabel: {
        bn: 'গড় তাপ ১৭.৫–২৮.৫°সে এবং ৮+ ঘণ্টা আর্দ্রতা ≥ ৮৫%',
        en: 'Mean temp 17.5–28.5°C with 8+ hrs at ≥ 85% RH',
      },
      ...PATHOGEN_LINKS['rice-blast'],
      inSeason: blastInSeason,
      level: blastLevel,
      firstDay: blastLevel === 'low' ? null : blastRaw.firstDay,
      days: blastDays.slice(0, 4),
      summary: blastLevel === 'high'
        ? {
            bn: 'টানা দুই দিন মাঝারি তাপমাত্রা ও দীর্ঘ আর্দ্রতা — বোরো/আমন ধানে ব্লাস্ট ছড়াতে পারে।',
            en: 'Two straight mild, humid days ahead — favourable for rice blast outbreak.',
          }
        : blastLevel === 'medium'
          ? {
              bn: 'রাতে শিশির ও দীর্ঘ আর্দ্রতা থাকছে; পাতায় মাকু-আকৃতির (চোখের মতো) দাগ দেখুন।',
              en: 'Prolonged night humidity ahead; watch leaves for spindle-shaped lesions.',
            }
          : {
              bn: 'আগামী কয়েক দিনে ধানের ব্লাস্টের অনুকূল আবহাওয়া কম।',
              en: 'Low rice blast weather risk in the coming days.',
            },
      actions: blastLevel === 'low' ? [] : [
        { bn: 'অতিরিক্ত ইউরিয়া উপরি-প্রয়োগ আপাতত বিরত রাখুন এবং জমিতে নিয়মিত পানি ধরে রাখুন।', en: 'Hold off excess urea top-dressing and maintain standing water in the paddy.' },
        { bn: 'চোখের মতো দাগ দেখা গেলে ক্রপ ডক্টরে ছবি তুলুন ও SAAO-এর সাথে যোগাযোগ করুন।', en: 'If spindle-shaped spots appear, scan in Crop Doctor and consult your SAAO.' },
      ],
    },
    {
      id: 'early-blight',
      crop: 'tomato',
      name: { bn: 'আগাম ধসা (আলু/টমেটো)', en: 'Early Blight (Potato/Tomato)' },
      ruleLabel: {
        bn: 'সর্বোচ্চ তাপ ২০–৩৩°সে এবং ৭+ ঘণ্টা আর্দ্রতা ≥ ৮০%',
        en: 'Max temp 20–33°C with 7+ hrs at ≥ 80% RH',
      },
      ...PATHOGEN_LINKS['early-blight'],
      inSeason: earlyInSeason,
      level: earlyLevel,
      firstDay: earlyLevel === 'low' ? null : earlyRaw.firstDay,
      days: earlyDays.slice(0, 4),
      summary: earlyLevel === 'high'
        ? {
            bn: 'টানা দুই দিন উষ্ণ ও আর্দ্র পরিবেশ — আলু ও টমেটোর নিচের পাতায় আগাম ধসা দেখা দিতে পারে।',
            en: 'Two straight warm, humid days — early blight may appear on lower potato/tomato leaves.',
          }
        : earlyLevel === 'medium'
          ? {
              bn: 'এক দিন উষ্ণ ও আর্দ্র আবহাওয়া আছে; নিচের পাতায় গোল ছাপ (বলয়াকার দাগ) খুঁজুন।',
              en: 'One warm, humid day ahead; check lower leaves for concentric ring spots.',
            }
          : {
              bn: 'আগামী কয়েক দিনে আগাম ধসার আবহাওয়া-ঝুঁকি কম।',
              en: 'Low early blight weather risk in the coming days.',
            },
      actions: earlyLevel === 'low' ? [] : [
        { bn: 'নিচের পুরনো আক্রান্ত পাতা ছেঁটে জমি থেকে সরিয়ে ফেলুন যাতে বাতাস চলাচল করে।', en: 'Remove heavily spotted lower leaves to improve airflow.' },
        { bn: 'সম্ভব হলে পাতায় পানি না ছিটিয়ে গাছের গোড়ায় সেচ দিন।', en: 'Water at the base rather than wetting leaves whenever possible.' },
        { bn: 'স্প্রের সিদ্ধান্তের আগে লেবেল ও স্থানীয় কৃষি অফিসের (SAAO) পরামর্শ নিন।', en: 'Confirm any spray decision with the product label and your local SAAO.' },
      ],
    },
  ];

  alerts.sort((a, b) => RISK_ORDER[b.level] - RISK_ORDER[a.level]);
  return {
    alerts,
    highest: alerts[0]?.level ?? 'low',
    daysChecked: days.length,
  };
}
