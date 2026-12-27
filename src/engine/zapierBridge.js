// Unified Zapier Catch Hook bridge & offline-first audit log across Agros workflows.
// Every external dispatch requires explicit human approval (`approvedByHuman === true`)
// and recursively strips oversized inline image blobs before calling `/api/zapier`.

const LOG_KEY = 'agros_zapier_log';
const MAX_LOG = 40;
const BLOB_KEYS = new Set(['image', 'croppedImageB64']);

export const ZAPIER_EVENTS = {
  crop_doctor_escalation: { bn: 'ক্রপ ডক্টর → SAAO এস্কেলেশন', en: 'Crop Doctor → SAAO Escalation' },
  chakra_advisory: { bn: 'চক্র এজেন্ট → অনুমোদিত পরামর্শ', en: 'Chakra Agent → Approved Advisory' },
  chakra_report: { bn: 'চক্র এজেন্ট → মাঠের রিপোর্ট', en: 'Chakra Agent → Field Report' },
  buyer_order_escrow: { bn: 'ক্রেতা বাজার → এস্ক্রো অর্ডার', en: 'Buyer Market → Escrow Order' },
  exchange_transfer_dispatch: { bn: 'জাতীয় এক্সচেঞ্জ → ট্রাক ও হিমাগার স্লট', en: 'National Exchange → Cold-Storage & Dispatch' },
  officer_triage_sms: { bn: 'অফিসার ট্রায়াজ → SMS ও সতর্কতা', en: 'Officer Triage → SMS & Alert' },
  farmer_harvest_listed: { bn: 'কৃষক ফসল → সরাসরি বিক্রয় তালিকা', en: 'Farmer Harvest → Direct Sale Listing' },
};

function sanitizePayload(payload, depth = 0) {
  if (depth > 6 || payload == null || typeof payload !== 'object') return payload;
  if (Array.isArray(payload)) return payload.map((x) => sanitizePayload(x, depth + 1));
  const clean = {};
  for (const [k, v] of Object.entries(payload)) {
    if (BLOB_KEYS.has(k)) continue;
    clean[k] = sanitizePayload(v, depth + 1);
  }
  return clean;
}

export function readZapierLog() {
  try {
    const raw = localStorage.getItem(LOG_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeZapierLog(list) {
  const next = list.slice(0, MAX_LOG);
  try {
    localStorage.setItem(LOG_KEY, JSON.stringify(next));
  } catch {
    /* ignore storage quota errors */
  }
  return next;
}

export function recordZapierLog(entry) {
  return writeZapierLog([entry, ...readZapierLog()]);
}

export function clearZapierLog() {
  try {
    localStorage.removeItem(LOG_KEY);
  } catch {
    /* ignore */
  }
}

/**
 * Dispatch a human-approved Agros workflow event to `/api/zapier` and log it locally.
 */
export async function dispatchZapierEvent({
  event,
  lang = 'bn',
  payload = {},
  approvedByHuman = false,
  baseUrl = './',
  fetchImpl = globalThis.fetch,
}) {
  if (!ZAPIER_EVENTS[event]) {
    return { ok: false, status: 400, mode: 'invalid', error: 'unknown zapier event' };
  }
  if (approvedByHuman !== true) {
    return { ok: false, status: 403, mode: 'blocked', error: 'human approval required' };
  }

  const clean = sanitizePayload(payload && typeof payload === 'object' ? payload : {});
  const endpoint = `${String(baseUrl || './').replace(/\/?$/, '/')}api/zapier`;
  const baseEntry = {
    id: `ZAP-${Date.now().toString(36).toUpperCase()}`,
    event,
    label: ZAPIER_EVENTS[event],
    lang: lang === 'en' ? 'en' : 'bn',
    at: new Date().toISOString(),
    summary: clean.summary || clean.receiptId || clean.orderId || clean.crop || event,
  };

  try {
    const res = await fetchImpl(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ event, approvedByHuman: true, lang: baseEntry.lang, payload: clean }),
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(8_000) : undefined,
    });
    if (res.ok) {
      const entry = { ...baseEntry, mode: 'live' };
      recordZapierLog(entry);
      return { ok: true, status: res.status, mode: 'live', entry };
    }
    if (res.status === 503 || res.status === 404) {
      const entry = { ...baseEntry, mode: 'queued-offline', approvedByHuman: true, payload: clean };
      recordZapierLog(entry);
      return { ok: false, status: res.status, mode: 'queued-offline', entry };
    }
    const errJson = await res.json().catch(() => ({}));
    const entry = { ...baseEntry, mode: 'error', error: errJson.error || `HTTP ${res.status}` };
    recordZapierLog(entry);
    return { ok: false, status: res.status, mode: 'error', error: entry.error, entry };
  } catch {
    const entry = { ...baseEntry, mode: 'queued-offline', approvedByHuman: true, payload: clean };
    recordZapierLog(entry);
    return { ok: false, status: 0, mode: 'queued-offline', entry };
  }
}

/**
 * Replay human-approved entries saved with `mode: 'queued-offline'` once `/api/zapier` is reachable.
 * Never dispatches any entry lacking `approvedByHuman === true`.
 */
export async function replayZapierQueue({ baseUrl = './', fetchImpl = globalThis.fetch } = {}) {
  const all = readZapierLog();
  const endpoint = `${String(baseUrl || './').replace(/\/?$/, '/')}api/zapier`;
  let sent = 0, remaining = 0;
  const updated = [];
  for (const item of all) {
    if (item?.mode !== 'queued-offline' || item.approvedByHuman !== true || !ZAPIER_EVENTS[item.event]) {
      updated.push(item);
      continue;
    }
    try {
      const clean = sanitizePayload(item.payload && typeof item.payload === 'object' ? item.payload : {});
      const res = await fetchImpl(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ event: item.event, approvedByHuman: true, lang: item.lang === 'en' ? 'en' : 'bn', payload: clean }),
        signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(8_000) : undefined,
      });
      if (res.ok) {
        sent++;
        updated.push({ ...item, mode: 'live', replayedAt: new Date().toISOString(), payload: undefined });
      } else {
        remaining++;
        updated.push(item);
      }
    } catch {
      remaining++;
      updated.push(item);
    }
  }
  writeZapierLog(updated);
  return { sent, remaining };
}
