// Can GPS be trusted today? A strong geomagnetic storm (from the Sun) spoils satellite positions, so a boundary walked during one can be wrong.
// Storms are the ones NASA's DONKI catalogue records (Kp index); what each level does to satellite navigation is NOAA's own scale:
// Kp 7 (G3) "intermittent satellite navigation problems may occur", Kp 8 (G4) "degraded for hours", Kp 9 (G5) "may be degraded for days".
// https://www.swpc.noaa.gov/noaa-scales-explanation   How long we keep warning (WARN_HOURS) is our own choice, in docs/THRESHOLDS.md.
export const LOOK_BACK_DAYS = 3;
export const WARN_HOURS = { 7: 12, 8: 24, 9: 72 };
const HOUR = 3600000;

/** DONKI's GST list, cut to the readings we use: [{ t (ms), kp }], newest first. Null when the answer is not a list. */
export function stormReadings(list) {
  if (!Array.isArray(list)) return null;
  return list.flatMap((s) => (Array.isArray(s?.allKpIndex) ? s.allKpIndex : []))
    .map((k) => ({ t: Date.parse(k?.observedTime), kp: Number(k?.kpIndex) }))
    .filter((k) => Number.isFinite(k.t) && k.kp > 0 && k.kp <= 9)
    .sort((a, b) => b.t - a.t);
}

/** NOAA's planetary K index, the same Kp measured every three hours ([{ time_tag (UTC, start), Kp }]); used when NASA's list cannot be read. */
export function noaaReadings(list) {
  if (!Array.isArray(list) || !list.length) return null;
  const r = list.map((k) => ({ t: Date.parse(`${k?.time_tag}Z`), kp: Number(k?.Kp) })).filter((k) => Number.isFinite(k.t) && k.kp >= 0 && k.kp <= 9).sort((a, b) => b.t - a.t);
  return r.length ? r : null;
}

/** { level: 'clear' | 'storm', kp, t } from the readings, or null when nothing was read (never "clear" by default). */
export function gpsToday(readings, now) {
  if (!Array.isArray(readings)) return null;
  const on = readings.filter((r) => {
    const hours = WARN_HOURS[Math.min(9, Math.floor(r.kp))];
    return hours && r.t <= now + HOUR && now - r.t <= hours * HOUR;
  }).sort((a, b) => b.kp - a.kp || b.t - a.t)[0];
  return on ? { level: 'storm', kp: on.kp, t: on.t } : { level: 'clear', kp: null, t: null };
}

export function gpsWords(g) {
  if (!g) return null;
  if (g.level === 'clear') return { bn: `${g.source === 'NOAA' ? 'NOAA-র মাপে' : 'নাসার তালিকায়'} এখন জিপিএস নষ্ট করার মতো সূর্যঝড় নেই।`, en: `${g.source === 'NOAA' ? 'NOAA measures' : 'NASA lists'} no solar storm strong enough to spoil GPS now.` };
  return {
    bn: 'সূর্যঝড় চলছে বা সবে গেছে, জিপিএস ভুল দেখাতে পারে। জরুরি না হলে আইল মাপা কাল করুন, না হলে ছবিতে এঁকে মিলিয়ে নিন।',
    en: 'There is, or just was, a strong solar storm, so GPS may be wrong. Measure the boundary tomorrow if you can, or check it against the photo.',
  };
}
