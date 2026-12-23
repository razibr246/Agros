// The rules of Agros's own learning loop (agros_learn.mjs), kept apart from the network and the disk so they are tested. Pure.
// What the loop may do by itself: look for openly licensed photos, measure, check search, follow and start training runs.
// It may put a better photo model into the app by itself (owner's request, 23 Dec 2026), but only through mayApply() below.

// disease class -> the organism to look for. `host`: words one of which must be on the photo's page, for an organism that also lives on
// other plants ("rice blast" photos are mostly of a wild grass); no host word is needed where it lives on one crop only.
const H = { rice: /oryza|\brice\b|paddy|稻/i, potato: /tuberosum|potato/i, tomato: /lycopersic|tomato|番茄/i, maize: /zea mays|maize|\bcorn\b/i, wheat: /triticum|wheat/i,
  eggplant: /melongena|eggplant|brinjal|aubergine/i };
export const SEEK = [
  ['rice', 'blast', 'Pyricularia oryzae', H.rice], ['rice', 'brown_spot', 'Bipolaris oryzae', H.rice],
  ['potato', 'late_blight', 'Phytophthora infestans', H.potato], ['potato', 'fungal', 'Alternaria solani', H.potato],
  ['tomato', 'late_blight', 'Phytophthora infestans', H.tomato], ['tomato', 'early_blight', 'Alternaria solani', H.tomato],
  ['tomato', 'septoria_leaf_spot', 'Septoria lycopersici'], ['tomato', 'leaf_mold', 'Fulvia fulva'],
  ['maize', 'common_rust', 'Puccinia sorghi', H.maize], ['maize', 'leaf_blight', 'Exserohilum turcicum', H.maize], ['maize', 'gray_leaf_spot', 'Cercospora zeae-maydis'],
  ['wheat', 'yellow_rust', 'Puccinia striiformis', H.wheat], ['wheat', 'brown_rust', 'Puccinia triticina'], ['wheat', 'black_rust', 'Puccinia graminis', H.wheat],
  ['wheat', 'septoria', 'Zymoseptoria tritici'], ['wheat', 'mildew', 'Blumeria graminis', H.wheat], ['wheat', 'smut', 'Ustilago tritici'],
  ['banana', 'sigatoka', 'Pseudocercospora fijiensis'], ['banana', 'cordana', 'Neocordana musae'], ['mango', 'gall_midge', 'Procontarinia'],
  ['eggplant', 'insect_pest', 'Henosepilachna vigintioctopunctata', H.eggplant], // crops of the shared network (bean, taro ...) cannot be retrained alone
].map(([crop, cls, taxon, host = null]) => ({ crop, cls, taxon, host }));

export const LICENCES = ['cc0', 'cc-by', 'cc-by-sa', 'cc-by-nc', 'cc-by-nc-sa'];
const LAB = /\bPDA\b|conidi|microscop|spore|\bagar\b|µm|in culture/i; // a dish or a slide is not a sick leaf in a field

/** Rows to add from iNaturalist observations: a name several people agreed on (research grade), open licence, right host, not a lab picture, no test photographer, not listed yet. */
export function usable(observations, seek, { banned, known, waiting = [], perUser = 5 }) {
  const rows = [], users = {}; // one person's photos stay few over all turns, so nobody can teach the model alone
  waiting.forEach((r) => { if (r[3] === seek.crop) users[r[2]] = (users[r[2]] ?? 0) + 1; });
  for (const o of observations ?? []) {
    const text = [o.description, ...(o.tags ?? []), ...(o.ofvs ?? []).map((f) => `${f.value ?? ''} ${f.taxon?.name ?? ''}`)].join(' ');
    if (!o.user || o.quality_grade !== 'research' || banned.has(o.user.id) || LAB.test(text) || (seek.host && !seek.host.test(text))) continue;
    for (const p of (o.photos ?? []).slice(0, 2)) {
      const ext = /\.(jpe?g|png)/i.exec(p.url ?? '')?.[1];
      if (!ext || !LICENCES.includes(p.license_code) || known.has(p.id) || (users[o.user.id] ?? 0) >= perUser) continue;
      users[o.user.id] = (users[o.user.id] ?? 0) + 1; known.add(p.id);
      rows.push([p.id, o.id, o.user.id, seek.crop, seek.cls, p.license_code, ext]);
    }
  }
  return rows;
}

export const EVERY_H = { site: 1, photos: 0.5, measure: 3, search: 24, exam: 24 }; // hours between two turns of the same job
/** The one job for this turn: the most overdue by its own clock; heavy ones wait while the computer is busy. */
export function nextJob(last, now, { busy = false } = {}) {
  const due = Object.entries(EVERY_H).map(([job, h]) => ({ job, late: (now - (last[job] ?? 0)) / (h * 3600e3) }))
    .filter((d) => d.late >= 0.95 && !(busy && (d.job === 'measure' || d.job === 'search' || d.job === 'exam'))).sort((a, b) => b.late - a.late);
  return due[0]?.job ?? null;
}

/**
 * May a new photo model go into the app without a person? Only when the promotion gate says so (promote_doctor.mjs), it is right
 * on more of the web test photos than the shipped one in BOTH halves, and it was compared with the model that is live now.
 */
export function mayApply({ gate, old, fresh, sameShipped }) {
  if (!/\| promote \|/.test(gate ?? '')) return { ok: false, why: 'the promotion gate keeps the shipped model' };
  if (!old || !fresh) return { ok: false, why: 'no web test photos for it: a person decides' };
  if (!sameShipped) return { ok: false, why: 'the live model has changed since the comparison' };
  const worse = ['tune', 'held'].filter((h) => !(fresh.halves[h] > old.halves[h]));
  return worse.length ? { ok: false, why: `not better on the ${worse.join(' and ')} half of the web photos` } : { ok: true, why: `web photos ${old.right} -> ${fresh.right} of ${old.n}` };
}

export const TRAIN = { photos: 60, quotaH: 4, restDays: 3 };
/**
 * The crop to train next, or null with the reason. It must have enough photos the shipped model has not seen, no job may be running,
 * GPU hours must be left, and it must not have been trained in the last days; the crop that scores worst goes first.
 */
export function trainNext({ fresh, scores, running, quotaH, trainedAt = {}, now }) {
  if (running) return { crop: null, why: 'a training run is still going' };
  if (quotaH == null || quotaH < TRAIN.quotaH) return { crop: null, why: `not enough free GPU hours this week (${quotaH ?? 'unknown'})` };
  const ready = Object.entries(fresh).filter(([c, n]) => n >= TRAIN.photos && now - (trainedAt[c] ?? 0) > TRAIN.restDays * 86400e3)
    .sort((a, b) => (scores[a[0]] ?? 1) - (scores[b[0]] ?? 1));
  return ready.length ? { crop: ready[0][0], why: `${ready[0][1]} new photos` } : { crop: null, why: `no crop has ${TRAIN.photos} new photos yet` };
}
