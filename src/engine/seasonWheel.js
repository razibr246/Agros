// Season wheel (Nakshi Field design): where today sits on the Bangla year, and which rice seasons
// are running. Pure; the drawing is components/nakshi/SeasonWheel.jsx.
// Months come from engine/dates.js (Bangladesh revised calendar, 1 Boishakh = 14 April).
// Season windows are the broad national calendar of the three rice seasons, in Bangla months
// (Aus: sown Boishakh, cut by Shrabon; Aman: planted Asharh–Shrabon, cut in Agrahayan;
// Boro: seedbed from mid-Agrahayan, cut by mid-Boishakh). Local dates differ; the farmer's own plan wins.
import { banglaDate, banglaMonthStart, yearOf, ymd, daysBetween } from './dates.js';

// start/end in month units from 1 Boishakh (0 = start of Boishakh, 12 = end of Chaitra; > 12 wraps).
export const RICE_SEASONS = [
  { id: 'aus', bn: 'আউশ', en: 'Aus', start: 0, end: 4, color: '#E3A21A' },
  { id: 'aman', bn: 'আমন', en: 'Aman', start: 2, end: 8, color: '#006A4E' },
  { id: 'boro', bn: 'বোরো', en: 'Boro', start: 7.5, end: 12.5, color: '#5B8DB8' },
];

// Where in the Bangla year a moment falls, as a month position (0–12) with the fraction of the month gone.
export function wheelPosition(t) {
  const b = banglaDate(t);
  const gYear = b.year + 593;
  const start = banglaMonthStart(gYear, b.month);
  const next = b.month === 11 ? ymd(gYear + 1, 4, 14) : banglaMonthStart(gYear, b.month + 1);
  const len = daysBetween(start, next);
  return { ...b, len, pos: b.month + (b.day - 1) / len };
}

// Is month position `pos` inside a season window (windows may run past Chaitra into the next year)?
export const inSeason = (s, pos) => (pos >= s.start && pos < s.end) || (pos + 12 >= s.start && pos + 12 < s.end);

// Angle in degrees for a month position: Boishakh starts at the top, months run clockwise.
export const angleOf = (pos) => -90 + pos * 30;

// Phase of a season at a month position: before (≤ 1 month ahead), growing, harvest (last month), or null.
export function seasonPhase(s, pos) {
  for (const p of [pos, pos + 12, pos - 12]) {
    if (p >= s.start - 1 && p < s.start) return 'before';
    if (p >= s.start && p < s.end - 1) return 'growing';
    if (p >= s.end - 1 && p < s.end) return 'harvest';
  }
  return null;
}

export function wheelState(t) {
  const w = wheelPosition(t);
  const seasons = RICE_SEASONS.map((s) => ({ ...s, active: inSeason(s, w.pos), phase: seasonPhase(s, w.pos) }));
  return { ...w, angle: angleOf(w.pos), seasons, gYear: yearOf(t) };
}
