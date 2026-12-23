// Offline colour metrics only. This is an RGB-threshold heuristic, not a trained model,
// crop identifier, or disease detector. Camera, lighting, cultivar, age, and background all affect it.
import {
  assessPreWilting,
  computeLeafRollingIndex,
  computeVpdKpa,
  LRI_ELEVATED_PCT,
  VPD_PREWILT_KPA,
  DAYTIME_HEAT_C,
} from './preWilt.js';

export {
  assessPreWilting,
  computeLeafRollingIndex,
  computeVpdKpa,
  LRI_ELEVATED_PCT,
  VPD_PREWILT_KPA,
  DAYTIME_HEAT_C,
};

// Extract agronomic spectral and spatial features from raw RGBA pixel data
export function extractLeafMetrics({ data, width, height }) {
  const pixelCount = width * height;
  if (!pixelCount || !data || data.length < pixelCount * 4) {
    return { isCrop: false, gli: 0, chlorosis: 0, necroticPct: 0, edgeComplexity: 0 };
  }

  let totalGli = 0;
  let totalChlorosis = 0;
  let greenPixels = 0;
  let necroticPixels = 0;
  let totalLuminance = 0;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];

    // Green Leaf Index (GLI): (2G - R - B) / (2G + R + B + 1e-4)
    const denom = 2 * g + r + b + 0.0001;
    const gli = (2 * g - r - b) / denom;
    totalGli += gli;

    // Optical Chlorosis Metric: Red-to-Green ratio (carotenoid yellow reflection: R/G approaches 1.0)
    const rgRatio = r / (g + 0.0001);
    totalChlorosis += rgRatio;

    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    totalLuminance += lum;

    // Foliage pixel check: healthy green or chlorotic yellow plant tissue
    if (g > b && (g > r * 0.85 || (r > b && rgRatio > 0.8))) {
      greenPixels++;
    }

    // Necrotic lesion check: dark brown/black necrotic fungal patches
    // (r > 40, g < r, b < g, and lower overall luminance)
    if (lum < 130 && r > 40 && r > g * 1.15 && r > b * 1.3) {
      necroticPixels++;
    }
  }

  const avgGli = Math.round((totalGli / pixelCount) * 100) / 100;
  const yellowing = Math.round((totalChlorosis / pixelCount) * 100) / 100;
  const greenRatio = greenPixels / pixelCount;
  const necroticPct = Math.round((necroticPixels / pixelCount) * 1000) / 10; // e.g. 14.5%

  // A weak green-colour signal; green backgrounds can also satisfy this threshold.
  const isCrop = greenRatio >= 0.25 || avgGli > 0.08;

  return {
    isCrop,
    gli: avgGli,
    chlorosis: yellowing,
    necroticPct,
    greenRatio: Math.round(greenRatio * 100) / 100,
  };
}

// Report colour measurements and lesion/chlorosis urgency. RGB thresholds cannot identify a crop or distinguish diseases,
// but high necrotic/yellowing shares give honest triage urgency and crop-aware non-chemical steps while escalating to SAAO.
const CROP_LABEL = {
  boro: { bn: 'বোরো ধান', en: 'Boro rice' },
  aman: { bn: 'আমন ধান', en: 'Aman rice' },
  aus: { bn: 'আউশ ধান', en: 'Aus rice' },
  tomato: { bn: 'টমেটো', en: 'Tomato' },
  wheat: { bn: 'গম', en: 'Wheat' },
  mustard: { bn: 'সরিষা', en: 'Mustard' },
  lentil: { bn: 'মসুর ডাল', en: 'Lentil' },
};

export function classifyLeafPixels({ metrics, crop = '', lang = 'en' }) {
  const hasGreenSignal = !!metrics?.isCrop;
  const necroticPct = Number(metrics?.necroticPct || 0);
  const chlorosis = Number(metrics?.chlorosis || 0);
  const isRice = crop === 'boro' || crop === 'aman' || crop === 'aus';
  const cropName = CROP_LABEL[crop] ? (lang === 'bn' ? CROP_LABEL[crop].bn : CROP_LABEL[crop].en) : (lang === 'bn' ? 'ফসল' : 'crop');

  const urgency = necroticPct >= 10
    ? 'high'
    : (necroticPct >= 4 || (hasGreenSignal && chlorosis >= 0.98))
      ? 'medium'
      : 'low';

  const summary = lang === 'bn'
    ? necroticPct >= 8
      ? `${cropName}-এর ছবিতে উল্লেখযোগ্য গাঢ় বাদামি/কালো দাগ (${necroticPct}%) ও হলদেটে ভাব (${chlorosis}) দেখা গেছে। এটি রোগ শনাক্ত করে না, রং দেখে ফসলও চেনা যায় না; নিশ্চিত হতে দ্রুত কৃষি কর্মকর্তাকে (SAAO) পাঠান।`
      : hasGreenSignal
        ? chlorosis >= 0.98
          ? `${cropName}-এর পাতায় হলদেটে ভাব (${chlorosis}) বেশি। এটি রোগ শনাক্ত করে না; পুষ্টির ঘাটতি বা পানির চাপ হতে পারে — কৃষি কর্মকর্তার পরামর্শ নিন।`
          : 'ছবির কিছু পিক্সেলে সবুজ বা হলুদাভ রঙের ইঙ্গিত আছে। এই সহজ রঙ-পরীক্ষা ফসল বা রোগ শনাক্ত করে না; কর্মকর্তার পরামর্শ নিন।'
        : 'ছবিতে যথেষ্ট সবুজ রঙের ইঙ্গিত পাওয়া যায়নি। পরিষ্কার আলোতে শুধু পাতা ও দাগের অংশের কাছ থেকে ছবি তুলে দেখুন।'
    : necroticPct >= 8
      ? `Noticeable dark-brown necrotic lesions (${necroticPct}%) and yellowing ratio (${chlorosis}) detected on this ${cropName} photo. Colour alone cannot name the crop or the disease; escalate the cropped lesion to your SAAO to confirm.`
      : hasGreenSignal
        ? chlorosis >= 0.98
          ? `Elevated yellowing/chlorosis ratio (${chlorosis}) detected on this ${cropName} photo. This colour check cannot identify a crop or disease; ask an agriculture officer.`
          : 'Green foliage cues detected with low necrotic area. This simple colour check cannot identify a crop or disease; ask an agriculture officer.'
        : 'The image did not have a strong green foliage signal. Try a clearer close-up of the affected leaf against a plain background.';

  const actions_now = lang === 'bn'
    ? (necroticPct >= 8
      ? [
        isRice ? 'জমিতে জমে থাকা অতিরিক্ত পানি থাকলে নিষ্কাশন করুন এবং এখনই বাড়তি ইউরিয়া উপরি প্রয়োগ বন্ধ রাখুন।' : 'আক্রান্ত পাতা সাবধানে তুলে জমি থেকে দূরে মাটিতে পুঁতে ফেলুন।',
        'উপরের "SAAO-তে পাঠান" বাটনে ক্লিক করে কাটা দাগের ছবিটি কৃষি কর্মকর্তার কাছে পাঠান।',
        'কর্মকর্তার নিশ্চিত পরামর্শ ছাড়া কোনো ছত্রাকনাশক বা কীটনাশক স্প্রে করবেন না।',
      ]
      : ['পাতার পরিষ্কার ছবি তুলুন, যাতে পাতা ও পেছনের অংশ আলাদা বোঝা যায়।', 'লক্ষণ থাকলে ছবিসহ কৃষি কর্মকর্তার পরামর্শ নিন।', 'শুধু এই রঙ-পরীক্ষার ভিত্তিতে কীটনাশক ব্যবহার করবেন না।'])
    : (necroticPct >= 8
      ? [
        isRice ? 'Drain excess standing water if present and pause extra urea top-dressing until verified.' : 'Carefully remove heavily spotted leaves and bury them away from the plot.',
        'Tap "Escalate to SAAO" above to send the cropped lesion image for officer verification.',
        'Do not spray fungicide or pesticide until an agriculture officer confirms the cause.',
      ]
      : ['Take a clear photo that separates the leaf from its background.', 'If the plant shows symptoms, ask an agriculture officer and share the photo.', 'Do not apply pesticide based on this colour check alone.']);

  return {
    is_crop_photo: hasGreenSignal || necroticPct >= 5,
    crop_seen: '',
    crop_confidence: 0, // colours cannot tell one crop from another, so the crop is never "verified" here
    image_analyzed: true,
    on_device_pixel_check: true,
    method: 'rgb-thresholds',
    vision_metrics: metrics,
    findings: [],
    urgency,
    summary,
    actions_now,
    call_officer_if: lang === 'bn'
      ? (necroticPct >= 8 ? 'দাগ দ্রুত ছড়ালে আজই উপজেলা কৃষি কর্মকর্তা বা SAAO-কে ছবিটি পাঠান।' : 'গাছের লক্ষণ থাকলে কৃষি কর্মকর্তাকে ছবিটি দেখান।')
      : (necroticPct >= 8 ? 'Send this cropped lesion to your SAAO today if spots are spreading across the plot.' : 'Show the photo to an agriculture officer if the plant has symptoms.'),
    offline: true,
  };
}

// Transform an RGBA pixel buffer into an agro-spectral false-colour representation.
// Maps healthy chlorophyll to emerald, chlorotic stress to amber, necrotic spots to crimson, and background to monochrome.
export function generateFalseColorSpectralMap({ data, width, height }) {
  const pixelCount = width * height;
  if (!pixelCount || !data || data.length < pixelCount * 4) {
    return { falseColorData: null, stats: { greenPct: 0, chlorosisPct: 0, necroticPct: 0, otherPct: 100 } };
  }

  const out = new Uint8ClampedArray(data.length);
  let greenCount = 0;
  let chlorosisCount = 0;
  let necroticCount = 0;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];

    const denom = 2 * g + r + b + 0.0001;
    const gli = (2 * g - r - b) / denom;
    const rgRatio = r / (g + 0.0001);
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;

    // Check necrotic
    if (lum < 130 && r > 40 && r > g * 1.15 && r > b * 1.3) {
      necroticCount++;
      out[i] = 239;
      out[i + 1] = 68;
      out[i + 2] = 68;
      out[i + 3] = a;
    } else if (r > b && rgRatio > 0.85 && rgRatio < 1.35 && g > 70) {
      chlorosisCount++;
      out[i] = 245;
      out[i + 1] = 158;
      out[i + 2] = 11;
      out[i + 3] = a;
    } else if (g > b && (g > r * 0.85 || gli > 0.05)) {
      greenCount++;
      out[i] = 16;
      out[i + 1] = 185;
      out[i + 2] = 129;
      out[i + 3] = a;
    } else {
      const gray = Math.round(lum * 0.45 + 50);
      out[i] = gray;
      out[i + 1] = gray;
      out[i + 2] = gray;
      out[i + 3] = Math.round(a * 0.8);
    }
  }

  const greenPct = Math.round((greenCount / pixelCount) * 1000) / 10;
  const chlorosisPct = Math.round((chlorosisCount / pixelCount) * 1000) / 10;
  const necroticPct = Math.round((necroticCount / pixelCount) * 1000) / 10;
  const otherPct = Math.max(0, Math.round((100 - greenPct - chlorosisPct - necroticPct) * 10) / 10);

  return {
    falseColorData: out,
    stats: { greenPct, chlorosisPct, necroticPct, otherPct },
  };
}

/**
 * Combined offline Chokh check: computes RGB foliage metrics when an image buffer is supplied
 * and runs deterministic LRI + VPD pre-wilting evaluation without diagnosing diseases.
 */
export function assessOfflineLeafPreWilt({
  data = null,
  width = 0,
  height = 0,
  lwMm,
  lnMm,
  vpdKpa = null,
  tempC = null,
  rhPct = null,
  daytimeTempC = null,
  isDay = true,
  lang = 'bn',
} = {}) {
  const visionMetrics = data && width > 0 && height > 0 ? extractLeafMetrics({ data, width, height }) : null;
  const preWilt = assessPreWilting({ lwMm, lnMm, vpdKpa, tempC, rhPct, daytimeTempC, isDay });
  return {
    offline: true,
    method: visionMetrics ? 'rgb-thresholds+lri-vpd' : 'lri-vpd',
    visionMetrics,
    preWilt,
    alert: preWilt.alert,
    earlyReversible: preWilt.earlyReversible,
    summary: preWilt.summary?.[lang === 'en' ? 'en' : 'bn'] ?? preWilt.summary.en,
    tags: preWilt.tags,
  };
}

