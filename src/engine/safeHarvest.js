// Safe-harvest passport (idea from AgriPulse AI's "AgroTrace Safe", rebuilt; no AgriPulse code). The farmer writes each
// pesticide spray: product, date, and the pre-harvest interval (PHI) in days as printed on that product's label. The
// app never supplies a PHI: it does not know every label, and a wrong waiting period would put residue on someone's
// plate. The safe day is the latest spray date plus its PHI; the record is sealed with SHA-256 so a buyer can see it
// was not changed after it was shown. Everything in it is farmer-reported (OWN), never a lab residue test.
const DAY = 86400000;
const parse = (d) => (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) ? Date.parse(`${d}T00:00:00Z`) : NaN);
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);

export const MAX_PHI = 120; // a label PHI above this is almost certainly a typing slip

// sprays: [{ product, date: 'YYYY-MM-DD', phi: days }]. Returns { ok, errors[], sprays[] (with safeFrom), safeFrom }.
export function safeHarvestDay(sprays) {
  const errors = [];
  const out = [];
  (sprays || []).forEach((s, i) => {
    const product = String(s?.product ?? '').trim().slice(0, 80);
    const t = parse(s?.date);
    const phi = Number(s?.phi);
    if (!product) errors.push({ i, k: 'product' });
    if (!Number.isFinite(t)) errors.push({ i, k: 'date' });
    if (!Number.isInteger(phi) || phi < 0 || phi > MAX_PHI) errors.push({ i, k: 'phi' });
    if (product && Number.isFinite(t) && Number.isInteger(phi) && phi >= 0 && phi <= MAX_PHI) {
      out.push({ product, date: s.date, phi, safeFrom: iso(t + phi * DAY) });
    }
  });
  if (!out.length && !errors.length) errors.push({ i: -1, k: 'none' });
  const safeFrom = out.length ? out.map((x) => x.safeFrom).sort().at(-1) : null;
  return { ok: errors.length === 0 && out.length > 0, errors, sprays: out, safeFrom };
}

// On `today`, may the crop be picked? { status: 'safe'|'wait', daysLeft }.
export function harvestStatus(safeFrom, today) {
  const a = parse(safeFrom), b = parse(today);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  const daysLeft = Math.max(0, Math.round((a - b) / DAY));
  return { status: daysLeft === 0 ? 'safe' : 'wait', daysLeft };
}

// A stable text form of the passport (keys sorted, sprays in date order) and its SHA-256 seal.
export function passportText({ crop, field, sprays, safeFrom }) {
  const rows = [...sprays].sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : x.product.localeCompare(y.product)));
  return JSON.stringify({ v: 1, crop: String(crop || ''), field: String(field || ''), safeFrom, sprays: rows.map((s) => ({ date: s.date, phi: s.phi, product: s.product })) });
}

export async function sealPassport(p) {
  const text = passportText(p);
  const buf = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  const hex = [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return { text, seal: hex, short: hex.slice(0, 10).toUpperCase() };
}

export async function verifyPassport(text, seal) {
  const buf = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text)));
  const hex = [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return hex === String(seal).toLowerCase();
}
