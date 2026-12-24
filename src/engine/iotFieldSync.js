// Officer-managed real-time IoT telemetry for a specific farmer field or upazila area.
// Reuses the packet parser, unit conversion, integrity checks (S1-S7), and FAO-56 cross-check in engine/sensors.js,
// and prepares clean field-level soil/moisture sync patches for src/store.jsx. Pure JS, no React or network.

import {
  DEFAULT_VWC_CAL,
  QUANTITIES,
  parseMessage,
  toValues,
  checkHistory,
  nodeSnapshot,
  simulateNode,
  compareWithModel,
} from './sensors.js';

const MAX_HISTORY = 72;

/** Convert target VWC (%) back into a raw 12-bit ESP32 ADC integer under calibration. */
export function rawFromVwc(vwcPct, cal = DEFAULT_VWC_CAL) {
  const ratio = (vwcPct - cal.dryVwc) / (cal.wetVwc - cal.dryVwc);
  return Math.round(cal.dryRaw + ratio * (cal.wetRaw - cal.dryRaw));
}

/** Deterministic ESP32/LoRa gateway device ID for a field or parcel. */
export function defaultDeviceId(upazilaId = 'godagari', fieldId = 'F1') {
  const u = String(upazilaId).replace(/[^a-z0-9]/gi, '').slice(0, 3).toUpperCase() || 'AGR';
  const f = String(fieldId).replace(/[^a-z0-9]/gi, '').slice(-4).toUpperCase() || '0001';
  return `AGR-${u}-${f}`;
}

/**
 * Create an IoT gateway node pinned to a specific farmer's field or area.
 * Seeded with checked 12-hour baseline messages when `seedBaseline` is true (labelled stream/demo until `/api/sensors` posts live).
 */
export function createFieldIotNode({
  fieldId,
  farmerId,
  farmerName = '',
  upazilaId = 'godagari',
  union = '',
  lat = 24.46,
  lon = 88.33,
  deviceId = null,
  sourceMode = 'stream', // 'api' | 'manual' | 'stream'
  mountCm = 30,
  paddy = false,
  coastal = false,
  now = Date.now(),
  seedBaseline = true,
} = {}) {
  const id = String(deviceId || defaultDeviceId(upazilaId, fieldId || farmerId)).slice(0, 32);
  let seed = 7;
  for (let i = 0; i < id.length; i++) seed = (seed * 31 + id.charCodeAt(i)) >>> 0;

  const baseMessages = seedBaseline
    ? simulateNode({ id, seed, hours: 6, intervalS: 1800, now, paddy, coastal })
    : [];

  const device = { id, name: id, demo: sourceMode === 'stream', lat, lon, mountCm, vwcCal: DEFAULT_VWC_CAL };
  const rawHistory = baseMessages
    .map((m) => parseMessage(m))
    .filter((p) => p.ok)
    .map((p) => ({ n: p.msg.n, t: p.msg.t, r: p.msg.r, values: toValues(p.msg, device) }));

  const checked = checkHistory(rawHistory, { now });
  const snap = nodeSnapshot(device, checked, { now });

  return {
    deviceId: id,
    fieldId: fieldId || farmerId,
    farmerId,
    farmerName,
    upazilaId,
    union,
    lat,
    lon,
    sourceMode, // 'api' = live /api/sensors, 'manual' = officer probe packet, 'stream' = real-time demo stream
    mountCm,
    paddy: !!paddy,
    coastal: !!coastal,
    active: true,
    calibrated: false,
    cal: DEFAULT_VWC_CAL,
    installedAt: now,
    lastSyncAt: now,
    nextCounter: rawHistory.length ? rawHistory[rawHistory.length - 1].n + 1 : 1,
    ph: coastal ? 7.6 : upazilaId === 'godagari' ? 5.9 : 6.4,
    n_pct: 0.14,
    rawHistory: rawHistory.slice(-MAX_HISTORY),
    snap,
  };
}

/**
 * Ingest an incoming telemetry packet (from live `/api/sensors` readback OR officer field probe push)
 * into an existing field IoT node, running parseMessage -> toValues -> checkHistory -> nodeSnapshot.
 */
export function ingestIotPacket({
  node,
  packet = {},
  sourceMode = null,
  now = Date.now(),
} = {}) {
  if (!node) return null;
  const device = {
    id: node.deviceId,
    name: node.deviceId,
    demo: (sourceMode || node.sourceMode) === 'stream',
    lat: node.lat,
    lon: node.lon,
    mountCm: node.mountCm ?? 30,
    vwcCal: node.cal ?? DEFAULT_VWC_CAL,
  };

  let msgObj;
  if (packet.d && packet.r && packet.t != null && packet.n != null) {
    msgObj = packet;
  } else {
    const vwcPct = Number.isFinite(Number(packet.vwcPct)) ? Number(packet.vwcPct) : null;
    const vwcRaw = packet.vwc_raw != null
      ? Number(packet.vwc_raw)
      : vwcPct != null
        ? rawFromVwc(Math.max(5, Math.min(48, vwcPct)), device.vwcCal)
        : rawFromVwc(node.snap?.values?.vwc?.v ?? 28, device.vwcCal);

    const waterCm = packet.waterCm != null ? Number(packet.waterCm) : null;
    const distCm = packet.dist_cm != null
      ? Number(packet.dist_cm)
      : waterCm != null
        ? Math.max(0, Math.round((device.mountCm - waterCm) * 10) / 10)
        : undefined;

    msgObj = {
      d: node.deviceId,
      n: Number.isInteger(packet.n) ? packet.n : node.nextCounter ?? 1,
      t: Number.isInteger(packet.t) ? packet.t : Math.floor(now / 1000),
      r: {
        vwc_raw: vwcRaw,
        soil_t: Number.isFinite(Number(packet.soil_t)) ? Number(packet.soil_t) : (node.snap?.values?.soil_t?.v ?? 26.5),
        air_t: Number.isFinite(Number(packet.air_t)) ? Number(packet.air_t) : (node.snap?.values?.air_t?.v ?? 29.0),
        rh: Number.isFinite(Number(packet.rh)) ? Number(packet.rh) : (node.snap?.values?.rh?.v ?? 76),
        ...(Number.isFinite(Number(packet.ec)) ? { ec: Number(packet.ec) } : node.snap?.values?.ec ? { ec: node.snap.values.ec.v } : {}),
        ...(distCm != null && Number.isFinite(distCm) ? { dist_cm: distCm } : {}),
        ...(Number.isFinite(Number(packet.tips)) ? { tips: Number(packet.tips) } : {}),
        bat: Number.isFinite(Number(packet.bat)) ? Number(packet.bat) : (node.snap?.values?.bat?.v ?? 4.02),
      },
    };
  }

  const parsed = parseMessage(msgObj);
  if (!parsed.ok) return { ...node, lastError: parsed.error };

  const entry = {
    n: parsed.msg.n,
    t: parsed.msg.t,
    r: parsed.msg.r,
    values: toValues(parsed.msg, device),
  };

  const nextMode = sourceMode || node.sourceMode;
  // Never mix simulated demo-stream history with real /api/sensors or officer-probe measurements.
  const baseHist = node.sourceMode === 'stream' && nextMode !== 'stream' ? [] : (node.rawHistory ?? []);
  const merged = [...baseHist, entry].slice(-MAX_HISTORY);
  const checked = checkHistory(merged, { now });
  const snap = nodeSnapshot(device, checked, { now });

  const nextPh = Number.isFinite(Number(packet.ph)) ? Math.max(3.5, Math.min(9.5, Number(packet.ph))) : node.ph;
  const nextN = Number.isFinite(Number(packet.n_pct)) ? Math.max(0, Math.min(1, Number(packet.n_pct))) : node.n_pct;

  return {
    ...node,
    sourceMode: sourceMode || node.sourceMode,
    lastSyncAt: now,
    lastError: null,
    nextCounter: Math.max((node.nextCounter ?? 1) + 1, parsed.msg.n + 1),
    ph: nextPh,
    n_pct: nextN,
    rawHistory: merged,
    snap,
  };
}

/**
 * Advance a live streaming IoT field node by one realistic physical tick (5s - 900s interval),
 * gently evolving moisture, temperature, salinity, and standing water. Tagged as `'stream'` (DEMO).
 */
export function stepLiveTelemetry({
  node,
  rainMm = 0,
  tmax = 32,
  tmin = 24,
  now = Date.now(),
} = {}) {
  if (!node) return null;
  const v = node.snap?.values ?? {};
  const prevVwc = v.vwc?.v ?? 28;
  const prevSoilT = v.soil_t?.v ?? 26;
  const prevAirT = v.air_t?.v ?? 29;
  const prevRh = v.rh?.v ?? 75;
  const prevWater = v.water_cm?.v ?? (node.paddy ? 4.5 : 0);
  const prevEc = v.ec?.v ?? (node.coastal ? 2.6 : 0.45);
  const prevBat = v.bat?.v ?? 4.05;

  const hourBd = ((now / 3600000 + 6) % 24 + 24) % 24;
  const diurnal = Math.sin(((hourBd - 9) / 24) * 2 * Math.PI);
  const jitter = (((node.nextCounter ?? 1) * 1103515245 + 12345) & 0xff) / 255 - 0.5;

  const targetAir = (tmax + tmin) / 2 + ((tmax - tmin) / 2) * diurnal + jitter * 0.4;
  const nextAir = Math.round((prevAirT * 0.7 + targetAir * 0.3) * 10) / 10;
  const nextSoil = Math.round((prevSoilT * 0.8 + (targetAir - 2.2) * 0.2) * 10) / 10;
  const nextRh = Math.round(Math.max(35, Math.min(98, prevRh * 0.8 + (78 - 12 * diurnal + (rainMm > 0 ? 12 : 0)) * 0.2)));
  const rainBoost = rainMm > 0 ? Math.min(2.5, rainMm * 0.15) : 0;
  const evapLoss = 0.04 + Math.max(0, diurnal) * 0.05;
  const nextVwc = Math.round(Math.max(8, Math.min(44, prevVwc - evapLoss + rainBoost + jitter * 0.25)) * 10) / 10;
  const nextWater = node.paddy
    ? Math.round(Math.max(0, Math.min(25, prevWater - 0.02 + rainBoost * 0.2)) * 10) / 10
    : undefined;
  const nextEc = Math.round(Math.max(0.1, Math.min(18, prevEc + jitter * 0.08 - rainBoost * 0.04)) * 100) / 100;
  const nextBat = Math.round(Math.max(3.3, prevBat - 0.001) * 100) / 100;

  return ingestIotPacket({
    node,
    sourceMode: 'stream',
    now,
    packet: {
      vwcPct: nextVwc,
      soil_t: nextSoil,
      air_t: nextAir,
      rh: nextRh,
      ec: nextEc,
      ...(nextWater != null ? { waterCm: nextWater } : {}),
      bat: nextBat,
    },
  });
}

/**
 * Derive clean field & soil update payloads from the node's latest verified snapshot
 * so updating IoT telemetry immediately updates that specific farmer's field in store.jsx.
 */
export function deriveFieldPatchFromIot({
  node,
  existingSoilTest = null,
  todayIso = new Date().toISOString().slice(0, 10),
} = {}) {
  if (!node?.snap) return null;
  const v = node.snap.values ?? {};
  const vwcPct = v.vwc?.v ?? null;
  const soilT = v.soil_t?.v ?? null;
  const airT = v.air_t?.v ?? null;
  const rh = v.rh?.v ?? null;
  const ec = v.ec?.v ?? null;
  const waterCm = v.water_cm?.v ?? null;

  const isDemoStream = node.sourceMode === 'stream';
  const labLabel = isDemoStream
    ? `IoT Node ${node.deviceId} (DEMO STREAM)`
    : node.sourceMode === 'api'
      ? `IoT Node ${node.deviceId} (LIVE /api/sensors)`
      : `Officer IoT Probe ${node.deviceId}`;

  const soilTestPatch = (node.ph != null || ec != null || node.n_pct != null)
    ? {
        date: todayIso,
        lab: labLabel,
        land: existingSoilTest?.land ?? 'medium_high',
        ph: node.ph ?? existingSoilTest?.ph ?? 6.4,
        om: existingSoilTest?.om ?? null,
        n: node.n_pct ?? existingSoilTest?.n ?? null,
        ec: ec != null ? Math.round(ec * 100) / 100 : (existingSoilTest?.ec ?? null),
        fromIot: true,
        sourceMode: node.sourceMode,
      }
    : null;

  return {
    fieldPatch: {
      iotDeviceId: node.deviceId,
      iotSyncedAt: node.lastSyncAt,
      iotSourceMode: node.sourceMode,
      iotVwcPct: vwcPct != null ? Math.round(vwcPct * 10) / 10 : null,
      iotSoilTempC: soilT,
      iotAirTempC: airT,
      iotRhPct: rh,
      iotEcDsm: ec,
      iotWaterCm: waterCm,
      iotProblems: node.snap.problems ?? [],
    },
    soilTestPatch,
  };
}

/**
 * Summarize real-time IoT sensor coverage & field metrics across all deployed nodes in an upazila/area.
 */
export function summarizeAreaIot(iotNodes = {}, upazilaId = null) {
  const list = Object.values(iotNodes || {}).filter(
    (n) => n && n.active !== false && (!upazilaId || n.upazilaId === upazilaId),
  );
  if (!list.length) {
    return { count: 0, flaggedCount: 0, meanVwcPct: null, meanEcDsm: null, meanSoilTempC: null, lastSyncAt: null, nodes: [] };
  }
  const avg = (arr) => (arr.length ? Math.round((arr.reduce((s, x) => s + x, 0) / arr.length) * 10) / 10 : null);
  const vwcs = list.map((n) => n.snap?.values?.vwc?.v).filter((x) => x != null);
  const ecs = list.map((n) => n.snap?.values?.ec?.v).filter((x) => x != null);
  const temps = list.map((n) => n.snap?.values?.soil_t?.v).filter((x) => x != null);
  const flaggedCount = list.filter((n) => (n.snap?.problems?.length ?? 0) > 0).length;
  const lastSyncAt = Math.max(...list.map((n) => n.lastSyncAt || 0));

  return {
    count: list.length,
    flaggedCount,
    meanVwcPct: avg(vwcs),
    meanEcDsm: avg(ecs),
    meanSoilTempC: avg(temps),
    lastSyncAt,
    nodes: list,
  };
}

/** Compare latest IoT node reading against FAO-56 water balance via sensors.compareWithModel. */
export function iotWaterAgreement(node, waterStatus) {
  if (!node?.snap?.values) return null;
  const modelDry = waterStatus ? (waterStatus.color === 'RED' || waterStatus.color === 'ORANGE') : null;
  return compareWithModel(node.snap.values, { modelDry }, node.cal ?? DEFAULT_VWC_CAL);
}

export { QUANTITIES };
