// Sample cold stores, truck drivers and bank branches for the seven demo upazilas, so the officer's himagar and money
// pages, the truck booking and the desks have something to show before real ones register. INVENTED: every name ends
// in "(নমুনা)" / "(sample)", carries `sample: true`, and every screen marks it DEMO. The farmers holding crop in them are
// the app's own sample farmers (data/demo.js). Real stores, drivers and branches sign up and are checked by the office.
//
// Built from the demo's unions and farmers at run time (no fixed dates), deterministically: the same seed gives the
// same stores, so a page reload shows the same picture.
import { walkIn } from '../../engine/himagar.js';
import { createBooking, driverAccept, payBooking, driverAdvance, deliver, bookingCode, rateTrip } from '../../engine/truckBooking.js';
import { requestLoan, moveLoan } from '../../engine/bankLedger.js';
import { DOCS } from './verification_docs.js';

const STORE_NAMES = [
  { bn: 'মা হিমাগার', en: 'Ma Cold Storage' }, { bn: 'নিউ বেঙ্গল হিমাগার', en: 'New Bengal Cold Storage' },
  { bn: 'কৃষক বন্ধু হিমাগার', en: 'Krishok Bondhu Cold Storage' }, { bn: 'সোনালী হিমাগার', en: 'Sonali Cold Storage' },
  { bn: 'আল-আমিন হিমাগার', en: 'Al-Amin Cold Storage' }, { bn: 'বরেন্দ্র হিমাগার', en: 'Barendra Cold Storage' },
  { bn: 'পদ্মা হিমাগার', en: 'Padma Cold Storage' }, { bn: 'মধুমতি হিমাগার', en: 'Modhumoti Cold Storage' },
];
const OWNERS = [
  { bn: 'আব্দুল হালিম', en: 'Abdul Halim' }, { bn: 'শামীম আহসান', en: 'Shamim Ahsan' }, { bn: 'নাসরিন সুলতানা', en: 'Nasrin Sultana' },
  { bn: 'মোস্তফা কামাল', en: 'Mostafa Kamal' }, { bn: 'রেহানা পারভীন', en: 'Rehana Parveen' }, { bn: 'জাহিদুল ইসলাম', en: 'Zahidul Islam' },
];
const DRIVERS = [
  { bn: 'কাদের মোল্লা', en: 'Kader Mollah' }, { bn: 'সাইফুল ইসলাম', en: 'Saiful Islam' }, { bn: 'বাবলু মিয়া', en: 'Bablu Mia' },
  { bn: 'আনোয়ার হোসেন', en: 'Anwar Hossain' }, { bn: 'মিজানুর রহমান', en: 'Mizanur Rahman' }, { bn: 'হারুন অর রশিদ', en: 'Harun-or-Rashid' },
];
const TRADERS = [
  { bn: 'আলু ব্যবসায়ী মোস্তফা ট্রেডার্স (নমুনা)', en: 'Mostafa Traders, potato (sample)' }, { bn: 'নিউ মার্কেট আড়ত (নমুনা)', en: 'New Market arot (sample)' },
  { bn: 'বরেন্দ্র আলু সাপ্লাই (নমুনা)', en: 'Barendra Potato Supply (sample)' }, { bn: 'হক এন্টারপ্রাইজ (নমুনা)', en: 'Haque Enterprise (sample)' },
];
const CROP_MIX = ['potato', 'potato', 'seed_potato', 'paddy', 'maize', 'wheat', 'onion', 'potato'];
const SAMPLE = (x) => ({ bn: `${x.bn} (নমুনা)`, en: `${x.en} (sample)` });

// small deterministic random numbers
function rng(seed) { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32); }
const iso = (ms) => new Date(ms).toISOString();
const day = (ms, d) => new Date(ms + d * 864e5).toISOString().slice(0, 10);

// unions: [{ id, upazila, lat, lon, bn, en }]; farmers: [{ id, union, name: {bn, en} }]; now: ISO time.
export function buildSampleSupply({ unions, farmers, now, upazilas }) {
  const r = rng(2026);
  const t0 = Date.parse(now);
  const stores = [], drivers = [], branches = [], bookings = [], loans = [];
  let si = 0, di = 0;
  for (const upz of upazilas) {
    const us = unions.filter((u) => u.upazila === upz);
    if (!us.length) continue;
    // three stores per upazila (two in the second- and third-largest unions), each with lots from that union's farmers
    const where = [us[0], us[Math.min(2, us.length - 1)], us[Math.min(3, us.length - 1)]];
    where.forEach((u, k) => {
      const name = STORE_NAMES[(si + k) % STORE_NAMES.length];
      const capacityKg = [3000, 5000, 8000][(si + k) % 3] * 1000;
      let s = {
        id: `HS-${upz}-${k + 1}`, sample: true, name: SAMPLE(name), owner: SAMPLE(OWNERS[(si + k) % OWNERS.length]),
        upazila: upz, union: u.id, loc: [u.lat + (r() - 0.5) * 0.02, u.lon + (r() - 0.5) * 0.02], capacityKg, chambers: 2 + Math.floor(r() * 3),
        rentBdtPerKgSeason: [3.5, 4, 4.5][k % 3], licence: { no: `DAM/${upz.slice(0, 3).toUpperCase()}/S-${100 + si + k}`, expiresOn: k === 2 && upz === 'godagari' ? day(t0, 20) : day(t0, 200) },
        bookings: [], updatedAt: null,
      };
      const local = farmers.filter((f) => f.union === u.id);
      const fill = [0.55, 0.78, 0.93][(si + k) % 3]; // one store per upazila is nearly full, so the warning shows
      // Smallholders bring 1-12 t each (20-240 sacks of 50 kg), up to two lots a farmer; traders' bulk lots (50-300 t,
      // as in Bangladesh, where traders hold most of a store's potato) fill the rest. All invented (DEMO).
      let used = 0, n = 0;
      for (const f of local.slice(0, 20)) {
        for (let j = 0; j < 1 + (r() < 0.4 ? 1 : 0); j++) {
          const kg = Math.round((1000 + r() * 11000) / 50) * 50;
          const crop = CROP_MIX[Math.floor(r() * CROP_MIX.length)];
          s = walkIn(s, { id: `${s.id}-L${n + 1}`, by: f.name?.bn ?? f.id, farmerId: f.id, crop, kg, sacks: Math.round(kg / 50), at: iso(t0 - (20 + n) * 864e5) });
          used += kg; n += 1;
        }
      }
      let tr = 0;
      while (used < capacityKg * fill - 50000) {
        const kg = Math.min(Math.round((50000 + r() * 250000) / 1000) * 1000, Math.round((capacityKg * fill - used) / 1000) * 1000);
        if (kg < 1000) break;
        const crop = r() < 0.75 ? 'potato' : 'seed_potato';
        const who = TRADERS[(si + k + tr) % TRADERS.length];
        s = walkIn(s, { id: `${s.id}-T${tr + 1}`, by: who.bn, farmerId: null, crop, kg, sacks: Math.round(kg / 50), at: iso(t0 - (60 + tr * 2) * 864e5) });
        used += kg; n += 1; tr += 1;
      }
      // the last update: most stores today, one in each upazila a few days ago (shows as not updated)
      s = { ...s, updatedAt: iso(t0 - (k === 1 ? 3 * 864e5 : r() * 6 * 3600e3)) };
      stores.push(s);
    });
    si += 3;
    // three drivers per upazila, papers checked; one with a fitness certificate ending soon
    for (let k = 0; k < 3; k++) {
      const u = us[(k * 2) % us.length];
      const name = DRIVERS[(di + k) % DRIVERS.length];
      const papers = {};
      for (const d of DOCS.driver) {
        papers[d.id] = { docId: d.id, number: d.nid ? `19${String(80 + k)}${String(1000000000 + di * 7 + k).slice(-9)}` : `${d.id.slice(0, 2).toUpperCase()}-${upz.slice(0, 3).toUpperCase()}-${2000 + di + k}`, expiresOn: d.expires ? (d.id === 'fitness' && k === 2 ? day(t0, 18) : day(t0, 150 + k * 40)) : null, photoHash: null, state: 'verified', submittedAt: iso(t0 - 40 * 864e5), reviewedAt: iso(t0 - 38 * 864e5), reviewedBy: `UAO-${upz}`, note: null };
      }
      drivers.push({
        id: `DRV-${upz}-${k + 1}`, sample: true, name: SAMPLE(name), upazila: upz, union: u.id,
        loc: [u.lat + (r() - 0.5) * 0.04, u.lon + (r() - 0.5) * 0.04], capacityKg: [5000, 7000, 10000][k], vehicle: { bn: ['মিনি ট্রাক (৫ টন)', 'ট্রাক (৭ টন)', 'ট্রাক (১০ টন)'][k], en: ['Mini truck (5 t)', 'Truck (7 t)', 'Truck (10 t)'][k] },
        vehicleReg: `${['রাজশাহী', 'ঢাকা', 'চট্ট', 'খুলনা', 'বরিশাল', 'রংপুর', 'সিলেট'][upazilas.indexOf(upz) % 7]}-ট ${11 + k}-${String(2000 + di * 13 + k).slice(-4)}`,
        online: k !== 1, papers, rating: [4.8, 4.5, 4.2][k],
        // the first truck in every other upazila says it is going back towards Dhamrai empty (sample return trip)
        ...(k === 0 && upz !== 'dhamrai' && di % 2 === 0 ? { returnTo: 'dhamrai' } : {}),
      });
    }
    // a pickup and an auto-van per upazila, for small loads (sample; capacities are the usual loads, an assumption)
    [['pickup', 1500, { bn: 'পিকআপ (১.৫ টন)', en: 'Pickup (1.5 t)' }, 'ন'], ['auto', 500, { bn: 'অটো-ভ্যান (৫০০ কেজি)', en: 'Auto-van (500 kg)' }, 'থ']].forEach(([cls, cap, vehicle, series], j) => {
      const u = us[(j + 1) % us.length];
      const name = DRIVERS[(di + 3 + j) % DRIVERS.length];
      const papers = {};
      for (const d of DOCS.driver) {
        papers[d.id] = { docId: d.id, number: d.nid ? `19${String(85 + j)}${String(1000000000 + di * 11 + j).slice(-9)}` : `${d.id.slice(0, 2).toUpperCase()}-${upz.slice(0, 3).toUpperCase()}-${3000 + di + j}`, expiresOn: d.expires ? day(t0, 200 + j * 30) : null, photoHash: null, state: 'verified', submittedAt: iso(t0 - 30 * 864e5), reviewedAt: iso(t0 - 28 * 864e5), reviewedBy: `UAO-${upz}`, note: null };
      }
      drivers.push({
        id: `DRV-${upz}-${cls}`, sample: true, name: SAMPLE(name), upazila: upz, union: u.id, vehicleClass: cls,
        loc: [u.lat + (r() - 0.5) * 0.03, u.lon + (r() - 0.5) * 0.03], capacityKg: cap, vehicle,
        vehicleReg: `${['রাজশাহী', 'ঢাকা', 'চট্ট', 'খুলনা', 'বরিশাল', 'রংপুর', 'সিলেট'][upazilas.indexOf(upz) % 7]}-${series} ${21 + j}-${String(3000 + di * 7 + j).slice(-4)}`,
        online: true, papers, rating: [4.7, 4.6][j],
      });
    });
    di += 3;
    branches.push({ id: `BR-${upz}`, sample: true, upazila: upz, name: { bn: 'অংশীদার ব্যাংক শাখা (নমুনা)', en: 'Partner bank branch (sample)' }, routingNo: `0${String(10000000 + upazilas.indexOf(upz) * 1111).slice(-8)}` });
  }
  // a few finished and running trips, so the ledger and driver earnings are not empty
  const pairs = [['godagari', 'dhamrai', 240, 'potato'], ['gangachara', 'dhamrai', 290, 'maize'], ['dacope', 'bakerganj', 120, 'paddy'], ['godagari', 'gangachara', 210, 'wheat']];
  pairs.forEach(([a, b, km, crop], i) => {
    const fa = farmers.find((f) => unions.find((u) => u.id === f.union)?.upazila === a);
    const ua = unions.find((u) => u.id === fa?.union), ub = unions.find((u) => u.upazila === b);
    const d = drivers.find((x) => x.upazila === a);
    if (!fa || !ua || !ub || !d) return;
    const at = (h) => iso(t0 - (10 - i * 2) * 864e5 + h * 3600e3);
    let bk = createBooking({ id: `BK-sample-${i + 1}`, customer: { id: fa.id, role: 'farmer', name: fa.name?.bn ?? fa.id }, from: { upazila: a, union: ua.id, label: ua.bn, loc: [ua.lat, ua.lon] }, to: { upazila: b, union: ub.id, label: ub.bn, loc: [ub.lat, ub.lon] }, crop, kg: 4000 + i * 500, km, at: at(0), codeSeed: `sample-${i}` });
    bk = payBooking(driverAccept(bk, { driver: { id: d.id, name: d.name.bn, vehicleReg: d.vehicleReg }, at: at(0.2) }), { rail: i % 2 ? 'nagad' : 'bkash', at: at(0.3) });
    if (i < 3) {
      for (let s = 0; s < 3; s++) bk = driverAdvance(bk, { driverId: d.id, at: at(1 + s) });
      bk = rateTrip(deliver(bk, { driverId: d.id, code: bookingCode(`sample-${i}`), at: at(3 + km / 19) }), { stars: 5 - (i % 2), at: at(4 + km / 19) });
    }
    bookings.push({ ...bk, sample: true });
  });
  // two loans on store receipts
  stores.filter((s) => s.upazila === 'godagari').slice(0, 2).forEach((s, i) => {
    const k = s.bookings.find((b) => b.state === 'in');
    if (!k) return;
    let l = requestLoan({ id: `LN-sample-${i + 1}`, farmer: { id: k.farmerId, name: k.by }, store: s, bookingId: k.id, amountBdt: Math.round((k.kg * 12) / 1000) * 1000, at: iso(t0 - 5 * 864e5) });
    if (i === 0) l = moveLoan(moveLoan(l, 'approve', { at: iso(t0 - 4 * 864e5), by: 'BR-godagari', valueBdt: k.kg * 25 }), 'disburse', { at: iso(t0 - 3 * 864e5), by: 'BR-godagari', store: s });
    loans.push({ ...l, sample: true });
  });
  return { stores, drivers, branches, bookings, loans };
}
