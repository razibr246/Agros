// Deterministic Agronomic Reasoning Engine (pure, browser-safe, zero unverified chemical doses).
// Adapted from agro-ai/Onkur's agronomic_reasoning.py for Agros:
// - Fuses crop/pathogen + damage % + live micro-climate (temp, humidity, rain-in-hours, wind).
// - Outputs root cause, cultural/organic steps, spray-safety window, and severity tier.
// - Never invents chemical trade names or g/L doses; always defers chemical choice to label, PHI & SAAO.

export function classifySeverity(damagePct) {
  const d = Number(damagePct);
  if (!Number.isFinite(d) || d <= 0) return { id: 'healthy', label: { bn: 'সুস্থ / দাগ নেই', en: 'Healthy / none' } };
  if (d < 15) return { id: 'mild', label: { bn: 'হালকা (<১৫%)', en: 'Mild (<15%)' } };
  if (d < 30) return { id: 'moderate', label: { bn: 'মাঝারি (১৫–২৯%)', en: 'Moderate (15–29%)' } };
  if (d < 50) return { id: 'severe', label: { bn: 'বেশি (৩০–৪৯%)', en: 'Severe (30–49%)' } };
  return { id: 'critical', label: { bn: 'অতি ঝুঁকিপূর্ণ (≥৫০%)', en: 'Critical (≥50%)' } };
}

/**
 * Generate a bilingual deterministic agronomic reasoning summary from diagnosis + weather.
 */
export function buildAgronomicReasoning({
  cropName = { bn: 'ফসল', en: 'crop' },
  pathogenName = { bn: 'রোগ/সমস্যা', en: 'detected issue' },
  damagePct = 0,
  weather = {},
} = {}) {
  const temp = Number.isFinite(Number(weather.temperature)) ? Number(weather.temperature) : null;
  const humidity = Number.isFinite(Number(weather.humidity)) ? Number(weather.humidity) : null;
  const rainInHours = Number.isFinite(Number(weather.rainInHours)) ? Number(weather.rainInHours) : null;
  const windKmh = Number.isFinite(Number(weather.windKmh)) ? Number(weather.windKmh) : null;

  const severity = classifySeverity(damagePct);
  const rainRisk = rainInHours !== null && rainInHours <= 6;
  const windRisk = windKmh !== null && windKmh > 15;
  const highHumidity = humidity !== null && humidity >= 80;

  const pBn = typeof pathogenName === 'string' ? pathogenName : pathogenName.bn;
  const pEn = typeof pathogenName === 'string' ? pathogenName : pathogenName.en;
  const cBn = typeof cropName === 'string' ? cropName : cropName.bn;
  const cEn = typeof cropName === 'string' ? cropName : cropName.en;

  const rootCause = highHumidity
    ? {
        bn: `বর্তমান উচ্চ আর্দ্রতা (${humidity}%)${temp !== null ? ` ও তাপমাত্রা (${temp}°সে)` : ''} ${pBn}-এর জীবাণু দ্রুত ছড়ানোর জন্য অনুকূল।`,
        en: `High ambient humidity (${humidity}%)${temp !== null ? ` at ${temp}°C` : ''} accelerates ${pEn} spread on wet leaf surfaces.`,
      }
    : {
        bn: `${cBn}-এ ${pBn}-এর প্রাথমিক লক্ষণ বাতাস বা আক্রান্ত অবশিষ্টাংশ থেকে ছড়াতে পারে; শুকনো আবহাওয়ায় নিয়মিত জমি পর্যবেক্ষণ করুন।`,
        en: `${pEn} on ${cEn} can spread via air currents or crop residue; keep scouting leaves during dry conditions.`,
      };

  let sprayStatus = 'safe';
  let spraySafety = {
    bn: 'আবহাওয়া দেখে সকালে বা বিকেলে পাতা শুকনো থাকলে ও বাতাস কম থাকলে কাজ করা যাবে।',
    en: 'Weather looks suitable when leaves are dry and wind is calm (morning or late afternoon).',
  };
  let sprayWindow = {
    bn: 'পাতার শিশির শুকানোর পর (সকাল ৭–১০টা) বা বিকেলে কাজ করুন।',
    en: 'Work after morning dew dries (7–10 AM) or in late afternoon.',
  };

  if (rainRisk) {
    sprayStatus = 'abort';
    spraySafety = {
      bn: `সতর্কতা: আগামী ${rainInHours} ঘণ্টার মধ্যে বৃষ্টির সম্ভাবনা আছে — এখন স্প্রে করলে ধুয়ে নষ্ট হবে।`,
      en: `Hold spray: rain forecast within ${rainInHours} hours risks wash-off and waste.`,
    };
    sprayWindow = {
      bn: 'বৃষ্টি থেমে পাতা পুরোপুরি শুকানোর পর নতুন করে আবহাওয়া দেখে সিদ্ধান্ত নিন।',
      en: 'Wait until rain stops and leaves dry thoroughly before re-checking the spray window.',
    };
  } else if (windRisk) {
    sprayStatus = 'abort';
    spraySafety = {
      bn: `সতর্কতা: বাতাসের গতিবেগ ${windKmh} কিমি/ঘণ্টা (>১৫) — ওষুধ পাশে উড়ে যাওয়ার ঝুঁকি আছে।`,
      en: `Hold spray: wind speed is ${windKmh} km/h (>15 km/h), risking spray drift.`,
    };
    sprayWindow = {
      bn: 'বাতাস শান্ত হলে (≤১৫ কিমি/ঘণ্টা) তখনই স্প্রে করুন।',
      en: 'Wait until wind drops to ≤15 km/h.',
    };
  } else if (highHumidity) {
    sprayStatus = 'caution';
    spraySafety = {
      bn: 'আর্দ্রতা বেশি — ঘন কুয়াশা বা ভেজা পাতায় স্প্রে করবেন না।',
      en: 'High humidity — avoid spraying in thick fog or onto dripping-wet leaves.',
    };
  }

  const culturalControl = [
    { bn: 'আক্রান্ত পুরনো পাতা বা অংশ জমি থেকে সরিয়ে পরিষ্কার রাখুন।', en: 'Remove and dispose of heavily affected older leaves to lower inoculum.' },
    { bn: 'গাছের মাঝে বাতাস চলাচল বাড়ান এবং সম্ভব হলে গোড়ায় সেচ দিন।', en: 'Improve airflow between rows and water at the base when possible.' },
    { bn: 'অতিরিক্ত ইউরিয়া প্রয়োগ এড়িয়ে চলুন এবং মাটির আর্দ্রতা সমান রাখুন।', en: 'Avoid excess urea top-dressing and maintain balanced soil moisture.' },
  ];

  const chemicalPolicy = {
    bn: 'কোনো কীটনাশকের ব্র্যান্ড বা মাত্রা এখানে অনুমান করা হয় না। DAE-নিবন্ধিত প্যাকেটের লেবেল, ফসল কাটার আগে অপেক্ষার দিন (PHI) এবং স্থানীয় SAAO-এর সাথে নিশ্চিত হয়ে নিন।',
    en: 'No chemical brand or g/L dose is guessed here. Confirm DAE-registered product label, Pre-Harvest Interval (PHI), and guidance with your local SAAO.',
  };

  return {
    severity,
    rootCause,
    sprayStatus,
    spraySafety,
    sprayWindow,
    culturalControl,
    chemicalPolicy,
    needsOfficer: severity.id === 'severe' || severity.id === 'critical',
  };
}
