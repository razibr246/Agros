// Statistical Fair-Price Guard (pure, offline-first, zero backend wait).
// Inspired by agro-ai/Onkur's anomaly detector (z-score + outlier flagging), rebuilt in pure JS for Agros:
// - Uses Z-score, IQR lower-fence outlier check, and coefficient of variation (CV) volatility rating.
// - Never fabricates a "live government price": callers can pass live DAM/Hat-Bazar samples;
//   built-in samples are explicitly labelled as reference demo ranges.

export const FAIR_PRICE_CROPS = [
  { id: 'potato', name: { bn: 'আলু', en: 'Potato' }, benchmark: 30, samples: [26, 28, 29, 30, 31, 32, 34] },
  { id: 'onion', name: { bn: 'পেঁয়াজ', en: 'Onion' }, benchmark: 72, samples: [64, 68, 70, 72, 75, 78, 80] },
  { id: 'chilli', name: { bn: 'কাঁচা মরিচ', en: 'Green Chilli' }, benchmark: 110, samples: [90, 98, 105, 110, 118, 125, 132] },
  { id: 'brinjal', name: { bn: 'বেগুন', en: 'Brinjal' }, benchmark: 45, samples: [38, 42, 44, 45, 48, 50, 54] },
  { id: 'tomato', name: { bn: 'টমেটো', en: 'Tomato' }, benchmark: 48, samples: [38, 42, 46, 48, 52, 55, 58] },
  { id: 'rice', name: { bn: 'ধান / চাল', en: 'Paddy / Rice' }, benchmark: 34, samples: [31, 32.5, 33, 34, 35, 36, 37] },
  { id: 'wheat', name: { bn: 'গম', en: 'Wheat' }, benchmark: 38, samples: [35, 36, 37, 38, 39, 40, 41] },
  { id: 'lentil', name: { bn: 'মসুর ডাল', en: 'Lentil' }, benchmark: 108, samples: [100, 104, 106, 108, 112, 115, 118] },
];

function quantile(sorted, q) {
  if (!sorted.length) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

/**
 * Analyze a trader's offered price (Tk/kg) against recent samples.
 * Returns { status, isUndercut, undercutPct, zScore, mean, stdDev, cv, iqrLow, volatility, advice, ... }.
 */
export function analyzeFairPrice({ cropId = 'potato', offeredPrice, samples, benchmark, sourceLabel } = {}) {
  const crop = FAIR_PRICE_CROPS.find((c) => c.id === cropId) || FAIR_PRICE_CROPS[0];
  const offer = Number(offeredPrice);
  if (!Number.isFinite(offer) || offer <= 0) {
    return { valid: false, crop };
  }

  const cleanSamples = (Array.isArray(samples) && samples.length >= 3 ? samples : crop.samples)
    .map(Number)
    .filter((n) => Number.isFinite(n) && n > 0)
    .sort((a, b) => a - b);

  const n = cleanSamples.length;
  const mean = cleanSamples.reduce((s, x) => s + x, 0) / n;
  const variance = cleanSamples.reduce((s, x) => s + (x - mean) ** 2, 0) / n;
  const stdDev = Math.sqrt(variance) || Math.max(mean * 0.05, 1);
  const refBenchmark = Number.isFinite(Number(benchmark)) && Number(benchmark) > 0 ? Number(benchmark) : (samples ? mean : crop.benchmark);

  const zScore = (offer - mean) / stdDev;
  const cv = mean > 0 ? stdDev / mean : 0;

  const q1 = quantile(cleanSamples, 0.25);
  const q3 = quantile(cleanSamples, 0.75);
  const iqr = q3 - q1;
  const lowerFence = q1 - 1.5 * iqr;
  const isOutlierLow = offer < lowerFence || offer < cleanSamples[0];

  const undercutPct = refBenchmark > 0 ? Math.max(0, Math.round(((refBenchmark - offer) / refBenchmark) * 1000) / 10) : 0;

  let status = 'fair';
  if (offer < refBenchmark && (undercutPct >= 20 || zScore <= -1.8 || offer < lowerFence)) {
    status = 'severe_undercut';
  } else if (offer < refBenchmark && (undercutPct >= 8 || zScore <= -0.9 || isOutlierLow)) {
    status = 'undercut';
  } else if (offer < refBenchmark) {
    status = 'watch';
  }

  const volatility = (cv > 0.12 || Math.abs(zScore) > 2.0) ? 'high' : cv > 0.07 ? 'medium' : 'low';

  const advice = status === 'severe_undercut'
    ? {
        bn: 'এই দাম বাজারদরের চেয়ে অনেক কম — এখনই বিক্রি না করে স্থানীয় আড়ত/সরাসরি ক্রেতা বাজার যাচাই করুন এবং ৪–৬ দিন দর পর্যবেক্ষণ করুন।',
        en: 'Offer is sharply below reference rate — hold off if possible, compare direct buyers/local arat, and watch prices for 4–6 days.',
      }
    : status === 'undercut'
      ? {
          bn: 'প্রস্তাবিত দাম গড় বাজারদরের চেয়ে কিছুটা কম — অন্য ২ জন ক্রেতা বা হাটের দর মিলিয়ে ২–৩ দিন অপেক্ষা করে দেখুন।',
          en: 'Offer is below the typical range — check 2 other buyers or nearby hat-bazar rates before selling.',
        }
      : status === 'watch'
        ? {
            bn: 'দাম স্বাভাবিক সীমার নিচের দিকে আছে; পরিবহন ও ওজন খরচ হিসাব করে সিদ্ধান্ত নিন।',
            en: 'Offer is near the lower edge of the normal range; factor in transport and weighing costs.',
          }
        : {
            bn: 'প্রস্তাবিত দাম ন্যায্য — এখনই বা আগামী ৪৮ ঘণ্টার মধ্যে বিক্রির জন্য ভালো সময়।',
            en: 'Offer looks fair relative to the reference range — good window to sell now or within 48 hours.',
          };

  return {
    valid: true,
    crop,
    offeredPrice: Math.round(offer * 100) / 100,
    benchmark: Math.round(refBenchmark * 100) / 100,
    mean: Math.round(mean * 100) / 100,
    stdDev: Math.round(stdDev * 100) / 100,
    cv: Math.round(cv * 1000) / 1000,
    zScore: Math.round(zScore * 100) / 100,
    lowerFence: Math.round(lowerFence * 100) / 100,
    isOutlierLow,
    isUndercut: status === 'undercut' || status === 'severe_undercut',
    undercutPct,
    status,
    volatility,
    advice,
    isReferenceDemo: !Array.isArray(samples) || samples.length < 3,
    sourceLabel: sourceLabel || { bn: 'রেফারেন্স নমুনা দর (যাচাইকৃত লাইভ DAM নয়)', en: 'Reference sample range (verify against live hat/DAM)' },
  };
}
