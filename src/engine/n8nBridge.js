// Self-hosted n8n workflow bridge & offline-first audit log across Agros modules.
// Enforces human approval (`approvedByHuman === true`), strips oversized image blobs,
// and forwards approved payloads to `/api/n8n` (with localStorage queue fallback).

const LOG_KEY = 'agros_n8n_log';
const MAX_LOG = 40;

export const N8N_EVENTS = {
  flood_alert_dispatch: { bn: 'বন্যা সতর্কতা → n8n ডিসপ্যাচ', en: 'Flood Alert → n8n Dispatch' },
  pest_cluster_escalation: { bn: 'পোকা/রোগ ক্লাস্টার → n8n এস্কেলেশন', en: 'Pest Cluster → n8n Escalation' },
  crop_doctor_escalation: { bn: 'ক্রপ ডক্টর → n8n SAAO অ্যালার্ট', en: 'Crop Doctor → n8n SAAO Alert' },
  exchange_transfer_match: { bn: 'জাতীয় এক্সচেঞ্জ → n8n ট্রান্সফার', en: 'National Exchange → n8n Transfer' },
  chakra_advisory: { bn: 'চক্র এজেন্ট → n8n পরামর্শ', en: 'Chakra Agent → n8n Advisory' },
  buyer_order_escrow: { bn: 'ক্রেতা বাজার → n8n এস্ক্রো সিঙ্ক', en: 'Buyer Market → n8n Escrow Sync' },
  cold_storage_alert: { bn: 'হিমাগার → n8n বিভ্রাট/স্লট অ্যালার্ট', en: 'Cold Storage → n8n Outage/Slot Alert' },
  farmer_request: { bn: 'কৃষকের অনুরোধ → n8n অফিস', en: 'Farmer Request → n8n Office' },
  officer_advisory: { bn: 'অফিসারের বার্তার খসড়া → n8n অফিস', en: 'Officer Message Draft → n8n Office' },
  truck_booking: { bn: 'ট্রাক বুকিং → n8n অফিস', en: 'Truck Booking → n8n Office' },
  truck_trip: { bn: 'ট্রাকের যাত্রা → n8n অফিস', en: 'Truck Trip → n8n Office' },
  paper_review: { bn: 'কাগজ যাচাই → n8n অফিস', en: 'Paper Review → n8n Office' },
  bank_loan: { bn: 'গুদাম রসিদের ঋণ → n8n অফিস', en: 'Store-receipt Loan → n8n Office' },
  account_review: { bn: 'অ্যাকাউন্ট অনুমোদন → n8n অফিস', en: 'Account Review → n8n Office' },
};

const ROLE_BN = { farmer: 'কৃষক', officer: 'অফিসার', coldstore: 'হিমাগার', driver: 'ট্রাক চালক', buyer: 'ক্রেতা', bank: 'ব্যাংক' };
const sample = (r) => (r?.sample || r?.driver?.sample || r?.demo ? ' (নমুনা/ডেমো)' : '');
/** What each tap tells the office. Kind, crop, weight, money and place only: never a name, phone, paper number or code. */
export const NOTICES = {
  request: (r) => ({ event: 'farmer_request', upazila: r.upazila, summary: `ধরন: ${r.type ?? r.symptom ?? 'সাহায্য'}${r.crop ? `, ফসল: ${r.crop}` : ''}` }),
  advisory: (a) => ({ event: 'officer_advisory', summary: `${a.to?.length ?? 0} জন কৃষকের জন্য খসড়া রাখা হয়েছে। এখনো কাউকে পাঠানো হয়নি।` }),
  booking: (b) => ({ event: 'truck_booking', upazila: b.from?.upazila, summary: `নতুন বুকিং ${b.id}${sample(b)}: ${b.crop}, ${b.kg} কেজি, ${b.km} কিমি, প্রস্তাব ৳${b.fareBdt}` }),
  trip: (b) => ({ event: 'truck_trip', upazila: b.from?.upazila, summary: `বুকিং ${b.id}${sample(b)}: এখন “${b.state}”` }),
  store: (s) => ({ event: 'cold_storage_alert', upazila: s.upazila, summary: 'একটি হিমাগার নিবন্ধনের তথ্য দিয়েছে। কাগজ যাচাই বাকি।' }),
  paper: (p) => ({ event: 'paper_review', summary: p.decision ? `${ROLE_BN[p.role] ?? p.role}: একটি কাগজের সিদ্ধান্ত “${p.decision}”` : `${ROLE_BN[p.role] ?? p.role}: নতুন কাগজ জমা, যাচাই বাকি` }),
  loan: (l) => ({ event: 'bank_loan', upazila: l.upazila, summary: `ঋণ ${l.id}${sample(l)}: ${l.crop}, ${l.kg} কেজি, ৳${l.amountBdt}, এখন “${l.state}”` }),
  account: (a) => ({ event: 'account_review', upazila: a.upazila, summary: a.decision ? `অ্যাকাউন্টের সিদ্ধান্ত: “${a.decision}”` : `নতুন ${ROLE_BN[a.role] ?? a.role} অ্যাকাউন্ট, অফিসের অনুমোদন বাকি` }),
};

let off = false; // the server said it has no n8n: do not ask again until the page is reloaded
/** Tells the office about something a person just did. Never waits, never fails the action itself. */
export function tellOffice(kind, record, { send = dispatchN8nEvent } = {}) {
  if (off || !record || !NOTICES[kind]) return Promise.resolve(null);
  const { event, upazila, summary } = NOTICES[kind](record);
  return send({ event, upazila, payload: { summary }, approvedByHuman: true }).then((r) => { if (r.status === 503 || r.status === 404) off = true; return r; }, () => null);
}

function sanitizePayload(payload) {
  if (!payload || typeof payload !== 'object') return {};
  const clean = { ...payload };
  delete clean.image;
  delete clean.croppedImageB64;
  return clean;
}

export function readN8nLog() {
  try {
    const raw = localStorage.getItem(LOG_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function recordN8nLog(entry) {
  const prev = readN8nLog();
  const next = [entry, ...prev].slice(0, MAX_LOG);
  try {
    localStorage.setItem(LOG_KEY, JSON.stringify(next));
  } catch {
    /* ignore storage errors */
  }
  return next;
}

export async function dispatchN8nEvent({
  event,
  lang = 'bn',
  upazila,
  payload = {},
  approvedByHuman = false,
  baseUrl = './',
  fetchImpl = globalThis.fetch,
}) {
  if (!N8N_EVENTS[event]) {
    return { ok: false, status: 400, mode: 'invalid', error: 'unknown n8n event' };
  }
  if (approvedByHuman !== true) {
    return { ok: false, status: 403, mode: 'blocked', error: 'human approval required' };
  }

  const clean = sanitizePayload(payload);
  const endpoint = `${String(baseUrl || './').replace(/\/?$/, '/')}api/n8n`;
  const baseEntry = {
    id: `N8N-${Date.now().toString(36).toUpperCase()}`,
    event,
    label: N8N_EVENTS[event],
    lang: lang === 'en' ? 'en' : 'bn',
    upazila: typeof upazila === 'string' ? upazila.slice(0, 80) : undefined,
    at: new Date().toISOString(),
    summary: clean.summary || clean.receiptId || clean.orderId || clean.crop || event,
  };

  try {
    const res = await fetchImpl(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ event, approvedByHuman: true, lang: baseEntry.lang, upazila: baseEntry.upazila, payload: clean }),
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(8_000) : undefined,
    });
    if (res.ok) {
      const entry = { ...baseEntry, mode: 'live' };
      recordN8nLog(entry);
      return { ok: true, status: res.status, mode: 'live', entry };
    }
    if (res.status === 503 || res.status === 404) {
      const entry = { ...baseEntry, mode: 'queued-offline' };
      recordN8nLog(entry);
      return { ok: false, status: res.status, mode: 'queued-offline', entry };
    }
    const errJson = await res.json().catch(() => ({}));
    const entry = { ...baseEntry, mode: 'error', error: errJson.error || `HTTP ${res.status}` };
    recordN8nLog(entry);
    return { ok: false, status: res.status, mode: 'error', error: entry.error, entry };
  } catch {
    const entry = { ...baseEntry, mode: 'queued-offline' };
    recordN8nLog(entry);
    return { ok: false, status: 0, mode: 'queued-offline', entry };
  }
}
