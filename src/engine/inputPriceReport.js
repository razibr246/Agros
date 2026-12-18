// Crowdsourced Agri-Input / Medicine Price Report Engine (pure, browser-safe, Bangla/English digits).
// Adapted from agro-ai/Onkur's MedicinePriceReport.jsx for Agros:
// - Accepts Bangla (০-৯) or English (0-9) numerals cleanly.
// - Keeps 30-day rolling reports and computes a median only when >= 3 reports exist.
// - Clearly tags every price as farmer-reported with its latest date.

const BN_DIGIT_MAP = { '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4', '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9' };

export function parseLocalizedNumber(input) {
  if (typeof input === 'number') return Number.isFinite(input) ? input : NaN;
  const cleaned = String(input ?? '')
    .replace(/[০-৯]/g, (d) => BN_DIGIT_MAP[d] ?? d)
    .replace(/[^\d.]/g, '');
  if (!cleaned) return NaN;
  const val = Number(cleaned);
  return Number.isFinite(val) ? val : NaN;
}

export function normalizeInputPriceReport({ itemName, packSize = '', priceInput, upazila = '', nowIso } = {}) {
  const name = String(itemName || '').trim();
  const price = parseLocalizedNumber(priceInput);
  if (!name || !Number.isFinite(price) || price <= 0 || price > 100000) {
    return { valid: false };
  }
  return {
    valid: true,
    record: {
      id: `ipr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      itemName: name,
      packSize: String(packSize || '').trim(),
      price: Math.round(price * 100) / 100,
      upazila: String(upazila || '').trim(),
      source: 'farmer-reported',
      reportedAt: nowIso || new Date().toISOString(),
    },
  };
}

/**
 * Compute 30-day median farmer-reported price for an item.
 * Returns { count, median, isReliable (count >= 3), latestAt }.
 */
export function summarizeInputPrices(reports = [], itemName, { nowMs = Date.now(), windowDays = 30 } = {}) {
  const target = String(itemName || '').trim().toLowerCase();
  const cutoff = nowMs - windowDays * 24 * 60 * 60 * 1000;

  const recent = (Array.isArray(reports) ? reports : [])
    .filter((r) => r && String(r.itemName || '').trim().toLowerCase() === target)
    .filter((r) => {
      const ts = Date.parse(r.reportedAt);
      return Number.isFinite(ts) ? ts >= cutoff : true;
    })
    .filter((r) => Number.isFinite(Number(r.price)) && Number(r.price) > 0)
    .sort((a, b) => Number(a.price) - Number(b.price));

  if (!recent.length) {
    return { count: 0, median: null, isReliable: false, latestAt: null, source: 'none' };
  }

  const mid = Math.floor(recent.length / 2);
  const median = recent.length % 2 === 1
    ? Number(recent[mid].price)
    : (Number(recent[mid - 1].price) + Number(recent[mid].price)) / 2;

  const latestAt = recent.reduce((acc, r) => (!acc || r.reportedAt > acc ? r.reportedAt : acc), null);
  return {
    count: recent.length,
    median: Math.round(median * 100) / 100,
    isReliable: recent.length >= 3,
    latestAt,
    source: 'farmer-reported',
  };
}
