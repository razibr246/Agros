import upazilasBd from '../data/region/upazilas_bd.json' with { type: 'json' };

const ALL_UNITS = Array.isArray(upazilasBd?.upazilas) ? upazilasBd.upazilas : [];

/** All 8 Bangladesh divisions from OCHA COD-AB / BBS records. */
export function getDivisions() {
  const seen = new Map();
  for (const u of ALL_UNITS) {
    const en = u?.division?.en;
    if (en && !seen.has(en)) {
      seen.set(en, { en, bn: u.division.bn || en, code: u.division.code || en });
    }
  }
  return [...seen.values()].sort((a, b) => a.en.localeCompare(b.en));
}

/** Districts in a division (or all 64 districts if divisionEn is omitted). */
export function getDistricts(divisionEn = '') {
  const seen = new Map();
  for (const u of ALL_UNITS) {
    if (divisionEn && u?.division?.en !== divisionEn) continue;
    const en = u?.district?.en;
    if (en && !seen.has(en)) {
      seen.set(en, {
        en,
        bn: u.district.bn || en,
        code: u.district.code || en,
        divisionEn: u.division?.en || '',
        divisionBn: u.division?.bn || '',
      });
    }
  }
  return [...seen.values()].sort((a, b) => a.en.localeCompare(b.en));
}

/** Upazilas / City Corporations filtered by district and/or division. */
export function getUpazilas(districtEn = '', divisionEn = '') {
  return ALL_UNITS
    .filter((u) => {
      if (divisionEn && u?.division?.en !== divisionEn) return false;
      if (districtEn && u?.district?.en !== districtEn) return false;
      return true;
    })
    .map((u) => ({
      id: u.id,
      en: u.en,
      bn: u.bn || u.en,
      districtEn: u.district?.en || '',
      districtBn: u.district?.bn || '',
      divisionEn: u.division?.en || '',
      divisionBn: u.division?.bn || '',
      hq: u.hq,
    }))
    .sort((a, b) => a.en.localeCompare(b.en));
}

/** Match an upazila by English/Bangla name or id. */
export function findUpazilaMatch(query) {
  const q = String(query ?? '').trim().toLowerCase();
  if (!q) return null;
  return (
    ALL_UNITS.find(
      (u) =>
        u.id.toLowerCase() === q ||
        u.en.toLowerCase() === q ||
        (u.bn && u.bn.toLowerCase() === q),
    ) || null
  );
}
