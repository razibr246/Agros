// Live Sentinel-2 readings for one field, straight from the browser. The same steps and rules as
// scripts/build/build_field_watch.py (which makes the saved copy in field_watch.json): Microsoft Planetary Computer's
// public STAC and data APIs (no key; they allow browser requests), one statistics call per pass over the field's
// square, clear share at least 90%, hazy passes dropped. Used to add passes newer than the saved copy, and to read
// a field the farmer has just marked or moved. Every function here only fetches; nothing is sent about the farmer.
import { plotSquare } from './world.js';
import { measuredBoundaryOf, satelliteAreaOf, cleanGeometry, measure } from './landgeom.js';

const STAC = 'https://planetarycomputer.microsoft.com/api/stac/v1/search';
const DATA = 'https://planetarycomputer.microsoft.com/api/data/v1/item';
export const WATCH_START = '2025-06-01';
export const BOA_ADD_OFFSET = -1000; // Sentinel-2 Processing Baseline >= 04.00 (since 2022-01-25) adds +1000 DN offset
export const S2_PB04_DATE = '2022-01-25';

const toIsoDate = (d) => {
  if (!d) return null;
  if (typeof d === 'string') return d.slice(0, 10);
  if (d instanceof Date) return d.toISOString().slice(0, 10);
  if (typeof d === 'number' && Number.isFinite(d)) return new Date(d).toISOString().slice(0, 10);
  return null;
};

/**
 * Harmonizes a Sentinel-2 L2A band DN value across Processing Baseline 04.00+ (>= 2022-01-25),
 * applying BOA_ADD_OFFSET (-1000) when baseline >= 4 or date >= '2022-01-25', clamped >= 0.
 */
export function harmonizeS2Band(val, { baseline = null, date = null } = {}) {
  if (val == null || !Number.isFinite(val)) return null;
  const isoDate = toIsoDate(date);
  const needsOffset = (baseline != null && Number(baseline) >= 4) || (isoDate != null && isoDate >= S2_PB04_DATE);
  const adjusted = needsOffset ? val + BOA_ADD_OFFSET : val;
  return Math.max(0, adjusted);
}

/**
 * Companion diagnostic helper returning full BOA_ADD_OFFSET harmonization metadata alongside the clamped value.
 */
export function harmonizeS2BandDetailed(val, { baseline = null, date = null } = {}) {
  const isoDate = toIsoDate(date);
  const baseNum = baseline != null ? Number(baseline) : null;
  const byBaseline = baseNum != null && Number.isFinite(baseNum) && baseNum >= 4;
  const byDate = isoDate != null && isoDate >= S2_PB04_DATE;
  const offsetApplied = byBaseline || byDate;
  const reason = byBaseline && byDate
    ? 'PB >= 04.00 & date >= 2022-01-25'
    : byBaseline
      ? 'Processing Baseline >= 04.00'
      : byDate
        ? 'Acquisition date >= 2022-01-25 (PB04+)'
        : 'Pre-PB04 (< 2022-01-25): no offset';
  if (val == null || !Number.isFinite(val)) {
    return { value: null, offsetApplied, offset: offsetApplied ? BOA_ADD_OFFSET : 0, reason, baseline: baseline ?? null, date: isoDate };
  }
  const value = Math.max(0, offsetApplied ? val + BOA_ADD_OFFSET : val);
  return { value, offsetApplied, offset: offsetApplied ? BOA_ADD_OFFSET : 0, reason, baseline: baseline ?? null, date: isoDate };
}

/**
 * Normalized Difference Salinity Index: (SWIR1 - SWIR2) / (SWIR1 + SWIR2).
 */
export function ndsi({ swir1, swir2 } = {}) {
  if (swir1 == null || swir2 == null || !Number.isFinite(swir1) || !Number.isFinite(swir2)) return null;
  const denom = swir1 + swir2;
  if (denom === 0) return null;
  return (swir1 - swir2) / denom;
}

/**
 * Vegetation Soil Salinity Index (Dehni & Lounis 2012): 2 * Green - 5 * (Red + NIR).
 */
export function vssi({ green, red, nir } = {}) {
  if (green == null || red == null || nir == null || !Number.isFinite(green) || !Number.isFinite(red) || !Number.isFinite(nir)) return null;
  return 2 * green - 5 * (red + nir);
}

/**
 * Empirical soil salinity proxy (EC in dS/m) from Sentinel-2 NDSI and VSSI.
 * Tagged ASSUMPTION/MODEL: a remote-sensing indicator only, never a substitute for an SRDI soil test.
 */
export function estimateSalinityEcDsm(input = {}, vssiDirect = null) {
  let nVal = null;
  let vVal = null;
  if (typeof input === 'number') {
    nVal = Number.isFinite(input) ? input : null;
    vVal = typeof vssiDirect === 'number' && Number.isFinite(vssiDirect) ? vssiDirect : null;
  } else if (input && typeof input === 'object') {
    nVal = input.ndsi != null && Number.isFinite(input.ndsi) ? input.ndsi : ndsi(input);
    vVal = input.vssi != null && Number.isFinite(input.vssi) ? input.vssi : vssi(input);
  }
  if (nVal == null && vVal == null) return null;
  let ec;
  if (nVal != null && vVal != null) {
    ec = 0.5 + Math.max(0, nVal) * 24 + Math.max(0, vVal + 2.2) * 2.5;
  } else if (nVal != null) {
    ec = 0.5 + Math.max(0, nVal) * 28;
  } else {
    ec = 0.5 + Math.max(0, vVal + 2.2) * 5;
  }
  return Math.round(Math.max(0, Math.min(25, ec)) * 100) / 100;
}

export function assessSalinityS2(input = {}) {
  const nVal = input.ndsi != null && Number.isFinite(input.ndsi) ? input.ndsi : ndsi(input);
  const vVal = input.vssi != null && Number.isFinite(input.vssi) ? input.vssi : vssi(input);
  const ecDsm = estimateSalinityEcDsm({ ndsi: nVal, vssi: vVal });
  if (ecDsm == null) return null;
  const severity = ecDsm >= 8 ? 'high' : ecDsm >= 4 ? 'medium' : 'none';
  return { ecDsm, ndsi: nVal, vssi: vVal, severity, tags: ['SAT', 'MODEL', 'ASSUMPTION'] };
}

/**
 * Cloud-proof Sentinel-1 C-band SAR fallback configuration & thresholds for monsoon / cloud-obscured passes.
 */
export const S1_SAR_FALLBACK = {
  sensor: 'Sentinel-1 C-band SAR (IW GRDH, VV/VH)',
  cloudProof: true,
  polarizations: ['VH', 'VV'],
  resolutionM: 10,
  revisitDays: 12,
  cloudBlockPct: 80,
  waterVhDbMax: -18,
  waterVvDbMax: -14,
  saturationVhDbMax: -17,
  ptrFloodDropDb: 3,
  ptrCanopyRiseDb: 4,
  dsrMaxDropDb: 2.5,
  awdDryRiseDb: 2.0,
  tags: ['SAT', 'RULE'],
};

const finiteDb = (x) => typeof x === 'number' && Number.isFinite(x);

/**
 * Evaluates whether optical Sentinel-2 is cloud-obscured and provides a cloud-proof S1 SAR fallback summary.
 */
export function s1SarFallback({ s2ClearCount = 0, s2CloudCoverPct = 0, s1Series = [] } = {}) {
  const opticalBlocked = s2ClearCount <= 0 || s2CloudCoverPct >= S1_SAR_FALLBACK.cloudBlockPct;
  const valid = (s1Series ?? []).filter((o) => finiteDb(o?.vhDb) || finiteDb(o?.vvDb));
  const latest = valid[valid.length - 1] ?? null;
  const flooded = latest
    ? (finiteDb(latest.vhDb) && latest.vhDb <= S1_SAR_FALLBACK.waterVhDbMax) || (finiteDb(latest.vvDb) && latest.vvDb <= S1_SAR_FALLBACK.waterVvDbMax)
    : false;
  const saturatedCount = valid.filter((o) => finiteDb(o.vhDb) && o.vhDb <= S1_SAR_FALLBACK.saturationVhDbMax).length;
  const sarSaturation = valid.length ? Math.round((saturatedCount / valid.length) * 1000) / 1000 : null;
  return {
    source: 'S1_SAR_FALLBACK',
    active: opticalBlocked && valid.length > 0,
    opticalBlocked,
    cloudProof: true,
    sensor: S1_SAR_FALLBACK.sensor,
    observations: valid.length,
    latest,
    vvDb: latest && finiteDb(latest.vvDb) ? latest.vvDb : null,
    vhDb: latest && finiteDb(latest.vhDb) ? latest.vhDb : null,
    surfaceWaterFlag: flooded,
    flooded,
    sarSaturation,
    tags: S1_SAR_FALLBACK.tags,
  };
}

/**
 * Classifies rice establishment practice from Sentinel-1 SAR backscatter:
 *   PTR (Puddled Transplanted Rice): sharp flooding/puddling VH trough (drop >= 3 dB or min <= -18 dB) followed by canopy rise (>= 4 dB).
 *   DSR (Direct-Seeded Rice): dry/moist seeding without deep puddling trough (drop < 2.5 dB, min > -17.5 dB) and gradual canopy rise.
 */
export function classifySarEstablishment(input) {
  let vhMinDb = null;
  let vhDropDb = null;
  let vhRiseDb = null;
  if (Array.isArray(input)) {
    const vhs = input.map((o) => (typeof o === 'number' ? o : o?.vhDb)).filter(finiteDb);
    if (vhs.length < 3) {
      return { practice: 'unknown', confidence: 0, metrics: { vhMinDb: null, vhDropDb: null, vhRiseDb: null }, tags: ['SAT', 'RULE'] };
    }
    let minIdx = 0;
    for (let i = 1; i < vhs.length; i++) if (vhs[i] < vhs[minIdx]) minIdx = i;
    vhMinDb = vhs[minIdx];
    const preMax = minIdx > 0 ? Math.max(...vhs.slice(0, minIdx)) : vhs[0];
    const postMax = minIdx < vhs.length - 1 ? Math.max(...vhs.slice(minIdx + 1)) : vhs[vhs.length - 1];
    vhDropDb = Math.round((preMax - vhMinDb) * 100) / 100;
    vhRiseDb = Math.round((postMax - vhMinDb) * 100) / 100;
  } else if (input && typeof input === 'object') {
    vhMinDb = finiteDb(input.vhMinDb) ? input.vhMinDb : null;
    vhDropDb = finiteDb(input.vhDropDb) ? input.vhDropDb : null;
    vhRiseDb = finiteDb(input.vhRiseDb) ? input.vhRiseDb : null;
  }
  if (vhMinDb == null && vhDropDb == null) {
    return { practice: 'unknown', confidence: 0, metrics: { vhMinDb, vhDropDb, vhRiseDb }, tags: ['SAT', 'RULE'] };
  }
  const hasPtrTrough = (vhDropDb != null && vhDropDb >= S1_SAR_FALLBACK.ptrFloodDropDb) || (vhMinDb != null && vhMinDb <= S1_SAR_FALLBACK.waterVhDbMax);
  const hasCanopyRise = vhRiseDb == null || vhRiseDb >= S1_SAR_FALLBACK.ptrCanopyRiseDb;
  const isPtr = hasPtrTrough && hasCanopyRise;
  const isDsr = !hasPtrTrough && (vhDropDb == null || vhDropDb < S1_SAR_FALLBACK.dsrMaxDropDb) && (vhMinDb == null || vhMinDb > -17.5);
  const practice = isPtr ? 'PTR' : isDsr ? 'DSR' : 'unknown';
  const confidence = practice === 'PTR' ? (vhDropDb >= 3 && vhMinDb <= -18 ? 0.9 : 0.78) : practice === 'DSR' ? 0.76 : 0.4;
  return {
    practice,
    confidence,
    metrics: { vhMinDb, vhDropDb, vhRiseDb },
    reason: practice === 'PTR'
      ? { bn: 'রাডারে কাদা-পানির গভীর প্রতিফলন (≥ ৩ ডেসিবেল পতন) ও পরে চারা বাড়ার চিহ্ন: রোপা ধান (PTR)', en: 'Sharp puddling/flooding SAR dip (>= 3 dB drop or <= -18 dB) followed by canopy growth: Puddled Transplanted Rice (PTR)' }
      : practice === 'DSR'
        ? { bn: 'জলাবদ্ধ কাদা-পানির গভীর পতন ছাড়াই ধারাবাহিক অঙ্কুরোদগম: সরাসরি বপন (DSR)', en: 'Gradual canopy rise without a deep puddling specular dip: Direct-Seeded Rice (DSR)' }
        : { bn: 'রোপণ পদ্ধতি নিশ্চিত করতে পর্যাপ্ত রাডার সংকেত নেই', en: 'Insufficient SAR contrast to separate PTR vs DSR' },
    tags: ['SAT', 'RULE'],
  };
}

/**
 * Classifies Boro/rice irrigation water regime from Sentinel-1 SAR backscatter:
 *   AWD (Alternate Wetting and Drying): cyclic dry-downs raising VV/VH (>= 2.0 dB amplitude) between flooded lows.
 *   CF  (Continuous Flooding): persistently low backscatter (floodedShare >= 0.75, minimal dry-down cycling).
 */
export function classifySarIrrigation(series = []) {
  const pts = (Array.isArray(series) ? series : [])
    .map((o) => ({ vv: finiteDb(o?.vvDb) ? o.vvDb : null, vh: finiteDb(o?.vhDb) ? o.vhDb : null }))
    .filter((o) => o.vv != null || o.vh != null);
  if (pts.length < 3) {
    return { regime: 'unknown', cycles: 0, floodedShare: null, metrics: { vvMeanDb: null, vvRangeDb: null, vhMeanDb: null }, tags: ['SAT', 'RULE'] };
  }
  const useVv = pts.every((p) => p.vv != null);
  const vals = pts.map((p) => (useVv ? p.vv : p.vh));
  const floodThr = useVv ? S1_SAR_FALLBACK.waterVvDbMax : S1_SAR_FALLBACK.waterVhDbMax;
  const dryThr = useVv ? -12.5 : -16.5;

  const states = vals.map((v) => (v <= floodThr ? 'wet' : v >= dryThr ? 'dry' : 'mid'));
  const floodedCount = vals.filter((v) => v <= floodThr).length;
  const floodedShare = Math.round((floodedCount / vals.length) * 1000) / 1000;
  const minDb = Math.min(...vals);
  const maxDb = Math.max(...vals);
  const rangeDb = Math.round((maxDb - minDb) * 100) / 100;

  let cycles = 0;
  let lastExtreme = null;
  for (const st of states) {
    if (st === 'wet') {
      if (lastExtreme === 'dry') cycles++;
      lastExtreme = 'wet';
    } else if (st === 'dry') {
      if (lastExtreme === 'wet') cycles++;
      lastExtreme = 'dry';
    }
  }
  const wetDryCycles = Math.floor(cycles / 2) + (cycles >= 2 && cycles % 2 === 1 ? 1 : 0);

  let regime = 'unknown';
  if (wetDryCycles >= 1 && rangeDb >= S1_SAR_FALLBACK.awdDryRiseDb && floodedShare > 0 && floodedShare < 0.85) {
    regime = 'AWD';
  } else if (floodedShare >= 0.75 && rangeDb < 3.0) {
    regime = 'CF';
  } else if (floodedShare <= 0.25 && rangeDb >= S1_SAR_FALLBACK.awdDryRiseDb) {
    regime = 'AWD';
  }

  const vvs = pts.map((p) => p.vv).filter(finiteDb);
  const vhs = pts.map((p) => p.vh).filter(finiteDb);
  const mean = (a) => (a.length ? Math.round((a.reduce((s, x) => s + x, 0) / a.length) * 100) / 100 : null);

  return {
    regime,
    cycles: wetDryCycles,
    floodedShare,
    metrics: { vvMeanDb: mean(vvs), vvRangeDb: vvs.length ? Math.round((Math.max(...vvs) - Math.min(...vvs)) * 100) / 100 : null, vhMeanDb: mean(vhs), rangeDb },
    reason: regime === 'AWD'
      ? { bn: 'রাডারে পর্যায়ক্রমে শুকানো ও ভেজানোর (AWD) চক্র দেখা গেছে', en: 'Cyclic wet-dry SAR backscatter rises detected: Alternate Wetting and Drying (AWD)' }
      : regime === 'CF'
        ? { bn: 'রাডারে একটানা পানিতে ডোবা অবস্থা (Continuous Flooding) দেখা গেছে', en: 'Persistently low specular SAR backscatter: Continuous Flooding (CF)' }
        : { bn: 'সেচ পদ্ধতি আলাদা করতে পর্যাপ্ত রাডার পর্যবেক্ষণ নেই', en: 'Insufficient SAR contrast to separate AWD vs Continuous Flooding' },
    tags: ['SAT', 'RULE'],
  };
}

export function classifySarBackscatter({ establishmentSeries = null, irrigationSeries = null } = {}) {
  return {
    sensor: S1_SAR_FALLBACK.sensor,
    cloudProof: true,
    establishment: establishmentSeries ? classifySarEstablishment(establishmentSeries) : null,
    irrigation: irrigationSeries ? classifySarIrrigation(irrigationSeries) : null,
    tags: ['SAT', 'RULE'],
  };
}
const KEYS = ['clear', 'water', 'ndvi', 'ndmi', 'ndwi', 'blue', 'red'];
const exprFor = (baseline, date = null) => {
  const e = ['where((SCL==4)|(SCL==5)|(SCL==6),1,0)', 'where(SCL==6,1,0)', '(B08-B04)/(B08+B04-2000)', '(B08-B11)/(B08+B11-2000)', '(B03-B08)/(B03+B08-2000)', '(B02-1000)/10000', '(B04-1000)/10000'].join(';');
  const isoDate = toIsoDate(date);
  const pb04 = (baseline != null && Number(baseline) >= 4) || (isoDate != null && isoDate >= S2_PB04_DATE);
  return pb04 ? e : e.replaceAll('-2000)', ')').replace('(B02-1000)', 'B02').replace('(B04-1000)', 'B04');
};

async function post(url, body, signal) {
  for (let i = 0; ; i++) {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal });
    if (r.ok) return r.json();
    if ((r.status === 429 || r.status >= 500) && i < 3) { await new Promise((ok) => setTimeout(ok, 1500 * (i + 1))); continue; }
    throw new Error(`Sentinel-2 ${r.status}`);
  }
}

// Passes over a point between two ISO dates (inclusive), newest first, one per day.
export async function searchPasses(lat, lon, from, to, signal) {
  let body = {
    collections: ['sentinel-2-l2a'], intersects: { type: 'Point', coordinates: [lon, lat] }, datetime: `${from}T00:00:00Z/${to}T23:59:59Z`,
    limit: 200, query: { 'eo:cloud_cover': { lt: 80 } }, sortby: [{ field: 'datetime', direction: 'desc' }],
  };
  const out = [], seen = new Set();
  while (body) {
    const j = await post(STAC, body, signal);
    for (const f of j.features) {
      const d = f.properties.datetime.slice(0, 10);
      if (seen.has(d)) continue;
      seen.add(d);
      out.push({ id: f.id, date: d, baseline: f.properties['s2:processing_baseline'] ?? '05.00' });
    }
    const next = j.links?.find((l) => l.rel === 'next' && l.method === 'POST');
    body = next?.body ?? null;
  }
  return out;
}

// The area read from each pass: the field's own outline when it has one; otherwise a window of the field's
// recorded size around its pin (a sampling window for the satellite, never shown as the field's shape).
const areaOf = (field) => {
  const b = satelliteAreaOf(field);
  if (b) return cleanGeometry(b);
  const sq = plotSquare(field.lat, field.lon, field.area_dec).map(([la, lo]) => [lo, la]);
  return { type: 'Polygon', coordinates: [[...sq, sq[0]]] };
};

// One pass over the field -> an observation, or null when it is cloudy or hazy there.
export async function passReading(item, field, signal) {
  const q = new URLSearchParams({ collection: 'sentinel-2-l2a', item: item.id, expression: exprFor(item.baseline, item.date), asset_as_band: 'true' });
  const j = await post(`${DATA}/statistics?${q}`, { type: 'Feature', properties: {}, geometry: areaOf(field) }, signal);
  const st = Object.fromEntries(Object.values(j.properties.statistics).map((v, i) => [KEYS[i], v]));
  if (st.clear.count < 4 || st.clear.mean < 0.9) return null;
  if (st.blue.mean >= 0.1 && st.blue.mean >= 1.1 * st.red.mean) return null; // haze the scene classification missed
  const r = (x, n = 3) => Math.round(x * 10 ** n) / 10 ** n;
  return { d: item.date, ndvi: r(st.ndvi.mean), sd: r(st.ndvi.std), ndmi: r(st.ndmi.mean), ndwi: r(st.ndwi.mean), water: r(st.water.mean, 2), px: st.clear.count, item: item.id, baseline: item.baseline };
}

// Every clear pass for a field between `from` and `to`, a few requests at a time. onProgress(done, total).
export async function readPasses(field, { from = WATCH_START, to, signal, onProgress } = {}) {
  const items = await searchPasses(field.lat, field.lon, from, to, signal);
  const out = [];
  let done = 0;
  onProgress?.(0, items.length);
  const queue = [...items];
  const worker = async () => {
    while (queue.length) {
      const it = queue.shift();
      try { const o = await passReading(it, field, signal); if (o) out.push(o); } catch (e) { if (e.name === 'AbortError') throw e; }
      onProgress?.(++done, items.length);
    }
  };
  await Promise.all(Array.from({ length: 5 }, worker));
  return out.sort((a, b) => a.d.localeCompare(b.d));
}

// The square the field pictures cover (same as picture_box() in the build script): at least 480 m across.
// A field with a real boundary is framed on that boundary (centred on it, wide enough for all of it).
export function pictureBox(field) {
  const m = measuredBoundaryOf(field) && measure(measuredBoundaryOf(field));
  const lat = m ? (m.bbox[0][0] + m.bbox[1][0]) / 2 : field.lat, lon = m ? (m.bbox[0][1] + m.bbox[1][1]) / 2 : field.lon;
  const extent = m ? Math.max((m.bbox[1][0] - m.bbox[0][0]) * 111320, (m.bbox[1][1] - m.bbox[0][1]) * 111320 * Math.cos((lat * Math.PI) / 180)) : 0;
  const side = Math.max(480, 6 * Math.sqrt((m ? m.area.decimal : field.area_dec) * 40.4686), 2.5 * extent);
  const dLat = side / 2 / 111320, dLon = side / 2 / (111320 * Math.cos((lat * Math.PI) / 180));
  return [[lat - dLat, lon - dLon], [lat + dLat, lon + dLon]];
}

// Live picture addresses for one pass (true colour and green cover), drawn by the data API.
export function pictureUrls(obs, field) {
  const [[s, w], [n, e]] = pictureBox(field);
  const base = `${DATA}/bbox/${w},${s},${e},${n}/320x320`;
  const common = { collection: 'sentinel-2-l2a', item: obs.item, reproject: 'cubic' }; // smooth, not 10 m squares
  const pb04 = (obs.baseline != null && Number(obs.baseline) >= 4) || (obs.d != null && String(obs.d).slice(0, 10) >= S2_PB04_DATE);
  const off = pb04 ? 2000 : 0;
  return {
    tc: `${base}.jpg?${new URLSearchParams({ ...common, assets: 'visual', color_formula: 'sigmoidal RGB 4 0.35 saturation 1.15' })}`,
    ndvi: `${base}.png?${new URLSearchParams({ ...common, expression: `(B08-B04)/(B08+B04-${off})`, asset_as_band: 'true', rescale: '0,0.9', colormap_name: 'rdylgn' })}`,
  };
}

// The light the field itself sent back in one pass: Sentinel-2's ten land bands at 10 and 20 m, in order of wavelength
// (nm, band centres from ESA). Read inside the same outline as every other reading.
export const LAND_BANDS = [['B02', 490], ['B03', 560], ['B04', 665], ['B05', 705], ['B06', 740], ['B07', 783], ['B08', 842], ['B8A', 865], ['B11', 1610], ['B12', 2190]];

// Mean digital numbers from the data API ({ "B02_b1": { mean, count }, … }) -> [{ band, nm, pct }], pct = share of light sent back.
export function bandShares(statistics, date) {
  const out = LAND_BANDS.map(([band, nm]) => {
    const st = Object.entries(statistics ?? {}).find(([k]) => k === band || k.startsWith(`${band}_`))?.[1];
    const v = harmonizeS2Band(st?.mean, { date });
    return v == null ? null : { band, nm, pct: Math.round(v / 10) / 10 };
  });
  return out.every(Boolean) ? out : null;
}

export async function fieldBands({ scene, date }, field, signal) {
  const q = new URLSearchParams({ collection: 'sentinel-2-l2a', item: scene, asset_as_band: 'true' });
  for (const [b] of LAND_BANDS) q.append('assets', b);
  const j = await post(`${DATA}/statistics?${q}`, { type: 'Feature', properties: {}, geometry: areaOf(field) }, signal);
  return bandShares(j.properties?.statistics, date);
}

// Pictures of the same pass in light the eye cannot see, over the same square as the true-colour one.
export function bandPictures({ scene, date }, field) {
  const [[s, w], [n, e]] = pictureBox(field);
  const off = harmonizeS2Band(1000, { date }) === 0 ? 1000 : 0;
  const url = (o, assets = [], rescale = []) => {
    const q = new URLSearchParams({ collection: 'sentinel-2-l2a', item: scene, reproject: 'cubic', asset_as_band: 'true', ...o });
    assets.forEach((a) => q.append('assets', a));
    rescale.forEach((m) => q.append('rescale', `${off},${off + m}`));
    return `${DATA}/bbox/${w},${s},${e},${n}/320x320.png?${q}`;
  };
  return {
    infrared: url({}, ['B08', 'B04', 'B03'], [5000, 2500, 2500]),
    moisture: url({}, ['B11', 'B08', 'B02'], [4000, 5000, 2000]),
    water: url({ expression: `(B03-B08)/(B03+B08-${2 * off})`, rescale: '-0.8,0.4', colormap_name: 'blues' }),
  };
}
