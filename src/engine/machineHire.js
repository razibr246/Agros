// Harvest machine hire: what each harvesting system cost in a BRRI field trial, scaled to this field, and the farmer's
// own booking requests (idea from AgriPulse AI's machine booking, rebuilt; no AgriPulse code). Agros has no register of
// machine owners, so a booking is the farmer's own record of whom they asked, at what rate, for which days; the rate is
// the one the owner quoted (OWN), checked against the 2017 survey range. Pure; no React, no storage.
import { SYSTEMS, RENT_2017, BIGHA_DEC, MACHINES } from '../data/support/machine_hire.js';
import { DECIMAL_HA } from './crops.js';

const round = (x, to = 10) => Math.round(x / to) * to;

// For a field of areaDec decimal: each system's study cost and labour scaled to this area, cheapest first by cost.
export function harvestCompare(areaDec) {
  const ha = Math.max(0, Number(areaDec) || 0) * DECIMAL_HA;
  const rows = SYSTEMS.map((s) => ({ ...s, tk: round(s.tkHa * ha), hours: Math.round(s.manH * ha * 10) / 10 }));
  const manual = rows.find((r) => r.id === 'manual');
  return rows.map((r) => ({ ...r, saveTk: manual.tk - r.tk, savePct: manual.tk ? Math.round(((manual.tk - r.tk) / manual.tk) * 100) : 0 }));
}

// Is an owner's per-bigha quote inside, below or above what farmers paid in the 2017 survey? (No combine figure there.)
export function quoteCheck(machine, tkPerBigha) {
  const r = RENT_2017[machine];
  const q = Number(tkPerBigha);
  if (!r || !Number.isFinite(q) || q <= 0) return null;
  return { lo: r.lo, hi: r.hi, where: q < r.lo ? 'below' : q > r.hi ? 'above' : 'within' };
}

export const STATUSES = ['asked', 'agreed', 'done', 'cancelled'];
const NEXT = { asked: ['agreed', 'cancelled'], agreed: ['done', 'cancelled'], done: [], cancelled: [] };

const isDate = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d));
const phoneOk = (p) => /^(?:\+?880|0)1[3-9]\d{8}$/.test(String(p).replace(/[\s-]/g, ''));

// b: { machine, areaDec, from, to, owner, phone, rate (Tk per bigha), today }. Returns { ok, errors[], booking }.
export function makeBooking(b) {
  const errors = [];
  if (!MACHINES.some((m) => m.id === b.machine)) errors.push('machine');
  const area = Number(b.areaDec);
  if (!Number.isFinite(area) || area <= 0 || area > 10000) errors.push('area');
  if (!isDate(b.from) || (b.today && b.from < b.today)) errors.push('from');
  if (!isDate(b.to) || (isDate(b.from) && b.to < b.from)) errors.push('to');
  const owner = String(b.owner ?? '').trim().slice(0, 60);
  if (!owner) errors.push('owner');
  if (b.phone && !phoneOk(b.phone)) errors.push('phone');
  const rate = b.rate === '' || b.rate == null ? null : Number(b.rate);
  if (rate != null && (!Number.isFinite(rate) || rate <= 0 || rate > 20000)) errors.push('rate');
  if (errors.length) return { ok: false, errors };
  const bighas = area / BIGHA_DEC;
  return {
    ok: true, errors,
    booking: {
      machine: b.machine, areaDec: area, from: b.from, to: b.to, owner, phone: b.phone ? String(b.phone).replace(/[\s-]/g, '') : '',
      rate, total: rate != null ? round(rate * bighas) : null, status: 'asked',
    },
  };
}

export function moveBooking(booking, status) {
  if (!NEXT[booking.status]?.includes(status)) return null;
  return { ...booking, status };
}
