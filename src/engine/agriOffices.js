// The nearest upazila agriculture office (উপজেলা কৃষি অফিস), for every upazila: where it is, its phone, and its head
// officer exactly as the government's DAE upazila page publishes them. Idea from KrishiLoop (Apache-2.0), rebuilt:
// no KrishiLoop code. Data: scripts/fetch/dae-offices.mjs -> src/data/region/agri_offices.json.
// Rules: nothing is invented (a field the page does not give is null); only the head officer is kept, never other
// staff or photos; an email only when it is a .gov.bd address; the office point is the upazila headquarters, so it is
// approximate and the page says so. The national Krishi Call Centre 16123 is always offered beside it.
import OFFICES from '../data/region/agri_offices.json' with { type: 'json' };

export const CALL_CENTRE = { phone: '16123', name: { bn: 'কৃষি কল সেন্টার', en: 'Krishi Call Centre' } };

const BN = '০১২৩৪৫৬৭৮৯';
const ascii = (s) => String(s ?? '').replace(/[০-৯]/g, (d) => BN.indexOf(d));
const ENT = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const clean = (s) => String(s ?? '').replace(/<wbr\s*\/?>/gi, '').replace(/<[^>]+>/g, ' ')
  .replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : (ENT[e] ?? m)))
  .replace(/\s+/g, ' ').trim();

// A Bangladesh phone as dialled: a mobile is 01XXXXXXXXX; a land line starts 0 and has 9–11 digits.
export function phoneOf(raw) {
  const d = ascii(raw).replace(/[^0-9+]/g, '').replace(/^\+?880/, '0');
  if (/^01[3-9]\d{8}$/.test(d)) return { kind: 'mobile', number: d };
  if (/^0[2-9]\d{7,10}$/.test(d)) return { kind: 'land', number: d };
  return null;
}

const HEAD = /উপজেলা কৃষি (অফিসার|কর্মকর্তা)/u;
// The head officer's card from a DAE upazila "officers" page (dae.<upazila>.<district>.gov.bd/pages/officers).
// Returns { head, staff } or null when the page has no officer cards. head is null when no card is the Upazila
// Agriculture Officer (the post may be vacant or listed under another title).
export function parseDaeOfficers(html) {
  const cards = String(html).split(/class="widget employee-content-widget"/).slice(1);
  if (!cards.length) return null;
  let head = null;
  for (const c of cards) {
    const row = {};
    for (const m of c.matchAll(/<tr>\s*<td>([^<]*)<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<\/tr>/g)) row[clean(m[1])] = clean(m[2]);
    const title = row['পদবি'] ?? '';
    if (!HEAD.test(title) || /অতিরিক্ত|উপসহকারী|উপ-সহকারী|সহকারী/u.test(title)) continue;
    const email = (row['ইমেইল'] ?? '').replace(/\s/g, '');
    const mobile = phoneOf(row['মোবাইল']);
    head = {
      name: row['নাম'] || null,
      title: title || null,
      office: row['অফিস'] || null,
      officePhone: phoneOf(row['ফোন (অফিস)'])?.number ?? null,
      mobile: mobile?.kind === 'mobile' ? mobile.number : null,
      email: /^[\w.+-]+@([\w-]+\.)*gov\.bd$/i.test(email) ? email.toLowerCase() : null,
    };
    break;
  }
  return { head, staff: cards.length };
}

// Great-circle distance in km (haversine, mean Earth radius).
export function km(a, b) {
  const R = 6371.0088; const r = Math.PI / 180;
  const dLat = (b[0] - a[0]) * r; const dLon = (b[1] - a[1]) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export const officesData = () => OFFICES;

// The n offices nearest a point [lat, lon], with distance. Road distance is longer; the page says "straight line".
export function nearestOffices(point, n = 3, data = officesData()) {
  return data.offices.map((o) => ({ ...o, km: km(point, o.at) })).sort((a, b) => a.km - b.km).slice(0, n);
}
export const officeOf = (upazilaId, data = officesData()) => data.offices.find((o) => o.id === upazilaId) ?? null;

// Search by upazila or district, Bangla or English.
export function findOffices(q, data = officesData(), limit = 12) {
  const s = String(q ?? '').trim().toLowerCase();
  if (s.length < 2) return [];
  const hit = (o) => [o.name.en, o.name.bn, o.district.en, o.district.bn].some((x) => String(x).toLowerCase().includes(s));
  return data.offices.filter(hit).sort((a, b) => Number(!a.name.en.toLowerCase().startsWith(s) && !a.name.bn.startsWith(s))
    - Number(!b.name.en.toLowerCase().startsWith(s) && !b.name.bn.startsWith(s))).slice(0, limit);
}

// Directions in the phone's map app (Google Maps' public directions link; no key, nothing sent by us).
export const directionsUrl = (to, from) => `https://www.google.com/maps/dir/?api=1${from ? `&origin=${from[0]},${from[1]}` : ''}&destination=${to[0]},${to[1]}`;
