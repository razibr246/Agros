// Hyper-Local Field Digital Twin & Union Outbreak Cluster engine.
// Pure, deterministic, no React, no network.
//
// Compares a satellite/model grid-cell baseline (e.g. NASA POWER / Open-Meteo) against a point-level
// field-sensor reading (signed `/api/sensors` packet when live, or explicitly labelled SIMULATED input).
// Also clusters recent Crop Doctor / field reports by (upazilaId, crop, hazard) for officer review.
// Every cluster advisory sets `needsOfficerApproval: true`: nothing is ever sent automatically.

export const TWIN_SOURCE = {
  sensor: { bn: 'লাইভ সেন্সর (স্বাক্ষরিত)', en: 'Live sensor (signed)' },
  simulated: { bn: 'সিমুলেটেড (ডেমো)', en: 'Simulated (demo)' },
  satellite: { bn: 'স্যাটেলাইট/মডেল (সেন্সর নেই)', en: 'Satellite/model only (no sensor)' },
};

export const TWIN_STATUS_LABEL = {
  aligned: { bn: 'স্যাটেলাইটের সাথে সামঞ্জস্যপূর্ণ', en: 'Aligned with satellite' },
  watch: { bn: 'মাঠের আবহাওয়ায় ভিন্নতা — নজরদারি', en: 'Micro-climate drift — watch' },
  alert: { bn: 'রোগ বা তাপের বাড়তি ঝুঁকি (মাঠের সেন্সর অনুযায়ী)', en: 'Elevated micro-climate risk (point reading)' },
  satellite_only: { bn: 'সেন্সর রিডিং নেই — শুধু স্যাটেলাইট ভিত্তি', en: 'No sensor reading — satellite baseline only' },
};

const round1 = (n) => Math.round(n * 10) / 10;
const fin = (v) => (v != null && Number.isFinite(Number(v)) ? Number(v) : null);

/**
 * Compute hyper-local deltas between a satellite/model grid cell and a field-sensor reading.
 * Returns `{ source, status, sensorMissing, deltas, flags, fungalWatch, heatWatch, message }`.
 */
export function computeFieldTwin({
  satellite = {},
  sensor = null,
  source = 'simulated',
  maxSensorAgeS = 3600,
} = {}) {
  const satAir = fin(satellite.airT);
  const satRh = fin(satellite.rh);
  const satVwc = fin(satellite.vwc);
  const satWater = fin(satellite.waterCm);

  const ageS = fin(sensor?.ageS) ?? 0;
  const sAir = sensor ? fin(sensor.airT) : null;
  const sRh = sensor ? fin(sensor.rh) : null;
  const sVwc = sensor ? fin(sensor.vwc) : null;
  const sWater = sensor ? fin(sensor.waterCm) : null;
  const sLeaf = sensor ? fin(sensor.leafPct) : null;

  const hasReading = sAir != null || sRh != null || sVwc != null || sWater != null || sLeaf != null;
  const stale = ageS > maxSensorAgeS;

  if (!hasReading || stale) {
    return {
      source: 'satellite',
      status: 'satellite_only',
      sensorMissing: true,
      stale,
      deltas: { airT: null, rh: null, vwc: null, waterCm: null },
      flags: stale ? ['TWIN_SENSOR_STALE'] : ['TWIN_SENSOR_MISSING'],
      fungalWatch: false,
      heatWatch: false,
      message: stale
        ? { bn: 'সেন্সরের সর্বশেষ তথ্য পুরোনো — এখন শুধু স্যাটেলাইট/পূর্বাভাস দেখাচ্ছে।', en: 'Sensor reading is stale — falling back to satellite/forecast baseline.' }
        : { bn: 'কোনো সেন্সর রিডিং নেই — এখন শুধু স্যাটেলাইট/পূর্বাভাস দেখাচ্ছে।', en: 'No sensor reading — using satellite/forecast baseline only.' },
    };
  }

  const deltas = {
    airT: satAir != null && sAir != null ? round1(sAir - satAir) : null,
    rh: satRh != null && sRh != null ? round1(sRh - satRh) : null,
    vwc: satVwc != null && sVwc != null ? round1(sVwc - satVwc) : null,
    waterCm: satWater != null && sWater != null ? round1(sWater - satWater) : null,
  };

  const flags = [];
  if (deltas.airT != null && deltas.airT >= 2.0) flags.push('MICRO_WARMER');
  if (deltas.airT != null && deltas.airT <= -2.0) flags.push('MICRO_COOLER');
  if (deltas.rh != null && deltas.rh >= 10) flags.push('MICRO_MORE_HUMID');
  if (deltas.vwc != null && deltas.vwc <= -8) flags.push('MICRO_DRIER_SOIL');
  if (deltas.waterCm != null && deltas.waterCm >= 3) flags.push('MICRO_DEEPER_WATER');

  // Simple rule-based micro-climate watch flags (never a diagnosis, never a pesticide dose).
  const fungalWatch = (sRh != null && sRh >= 88 && (sAir == null || (sAir >= 12 && sAir <= 30)))
    || (sLeaf != null && sLeaf >= 70);
  const heatWatch = sAir != null && sAir >= 35;

  if (fungalWatch) flags.push('TWIN_FUNGAL_WATCH');
  if (heatWatch) flags.push('TWIN_HEAT_WATCH');

  let status = 'aligned';
  if (fungalWatch || heatWatch) status = 'alert';
  else if (flags.length > 0) status = 'watch';

  const safeSource = source === 'sensor' ? 'sensor' : 'simulated';
  let message = {
    bn: 'জমির পাঠ ও স্যাটেলাইট ভিত্তি কাছাকাছি রয়েছে।',
    en: 'Field reading and satellite baseline are closely aligned.',
  };
  if (fungalWatch) {
    message = {
      bn: 'জমিতে আর্দ্রতা/পাতার ভেজা ভাব বেশি — ব্লাস্ট বা ব্লাইটের লক্ষণ দেখতে মাঠ পরিদর্শন করুন (স্প্রে নয়)।',
      en: 'High local humidity or leaf wetness — scout for blight/blast symptoms (not a diagnosis or spray order).',
    };
  } else if (heatWatch) {
    message = {
      bn: 'জমির তাপমাত্রা ৩৫ °C বা তার বেশি — ফুল আসার সময় তাপঝুঁকি যাচাই করুন ও পানির স্তর দেখুন।',
      en: 'Local air temperature is 35 °C or above — check flowering heat risk and standing water.',
    };
  } else if (flags.includes('MICRO_DRIER_SOIL')) {
    message = {
      bn: 'স্যাটেলাইটের তুলনায় জমির মাটি শুষ্ক — সেচের দরকার কি না হাতে পরীক্ষা করুন।',
      en: 'Soil is drier than the satellite grid cell — check field moisture before irrigating.',
    };
  } else if (flags.length > 0) {
    message = {
      bn: 'স্যাটেলাইট গ্রিডের চেয়ে জমির স্থানীয় আবহাওয়ায় পার্থক্য ধরা পড়েছে।',
      en: 'Local micro-climate differs noticeably from the satellite grid cell.',
    };
  }

  return {
    source: safeSource,
    status,
    sensorMissing: false,
    stale: false,
    deltas,
    flags,
    fungalWatch,
    heatWatch,
    message,
  };
}

const SEVERITY_RANK = { low: 1, medium: 2, high: 3 };

/**
 * Group recent field & Crop Doctor reports into union-level outbreak cluster alerts.
 * Pure, fail-safe, and strictly human-approved: `needsOfficerApproval` is always `true`.
 */
export function clusterOutbreakAlerts(
  reports = [],
  { minClusterCount = 2, maxAgeHours = 72, now = Date.now() } = {},
) {
  if (!Array.isArray(reports) || reports.length === 0) return [];
  const cutoffMs = now - maxAgeHours * 3600 * 1000;
  const groups = new Map();

  for (const rep of reports) {
    if (!rep || typeof rep !== 'object') continue;
    const at = Number(rep.at);
    if (!Number.isFinite(at) || at < cutoffMs || at > now + 5 * 60 * 1000) continue;
    const upazilaId = String(rep.upazilaId ?? '').trim();
    const crop = String(rep.crop ?? '').trim().toLowerCase();
    const hazard = String(rep.hazard ?? '').trim().toLowerCase();
    if (!upazilaId || !crop || !hazard) continue;

    const key = `${upazilaId}::${crop}::${hazard}`;
    let g = groups.get(key);
    if (!g) {
      g = {
        key,
        upazilaId,
        crop,
        hazard,
        count: 0,
        maxSeverity: 'low',
        sources: new Set(),
        latestAt: 0,
        sampleOnly: true,
      };
      groups.set(key, g);
    }
    g.count += 1;
    const sev = String(rep.severity ?? 'low').toLowerCase();
    if ((SEVERITY_RANK[sev] ?? 1) > (SEVERITY_RANK[g.maxSeverity] ?? 1)) {
      g.maxSeverity = sev;
    }
    g.sources.add(rep.source === 'sensor' ? 'sensor' : rep.source === 'doctor' ? 'doctor' : 'sample');
    if (rep.source && rep.source !== 'sample') g.sampleOnly = false;
    if (at > g.latestAt) g.latestAt = at;
  }

  return [...groups.values()]
    .filter((g) => g.count >= minClusterCount)
    .map((g) => {
      const level = g.count >= minClusterCount + 1 || g.maxSeverity === 'high' ? 'high' : 'watch';
      return {
        key: g.key,
        upazilaId: g.upazilaId,
        crop: g.crop,
        hazard: g.hazard,
        count: g.count,
        level,
        maxSeverity: g.maxSeverity,
        sources: [...g.sources].sort(),
        latestAt: g.latestAt,
        sampleOnly: g.sampleOnly,
        needsOfficerApproval: true,
      };
    })
    .sort((a, b) => (a.level === b.level ? b.count - a.count : a.level === 'high' ? -1 : 1));
}
