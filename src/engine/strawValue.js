// What the straw left after a rice harvest holds, in kilograms of N, P, K and S and in the bags of fertiliser carrying
// the same nutrients at the subsidised price (idea from AgriPulse AI's NutrientLoop, rebuilt; no AgriPulse code).
// Data: src/data/harvest/straw_nutrients.js. Not all of it reaches the next crop: straw decomposes slowly, and burning
// loses most of the N and S (same source), so the result is the straw's content, never a fertiliser recommendation.
import { STRAW_PCT, STRAW_PER_GRAIN, FERT } from '../data/harvest/straw_nutrients.js';

const r1 = (x) => Math.round(x * 10) / 10;

// grainT: tonnes of paddy harvested from the field. Returns straw tonnes, nutrient kg, the fertiliser kg and taka
// carrying the same N, P and K, and what burning would keep (P and K stay in the ash; N and S mostly go).
export function strawValue(grainT, { strawPerGrain = STRAW_PER_GRAIN } = {}) {
  const g = Number(grainT);
  if (!Number.isFinite(g) || g <= 0) return null;
  const strawT = g * strawPerGrain;
  const kg = Object.fromEntries(Object.entries(STRAW_PCT).map(([k, pct]) => [k, r1(strawT * 1000 * (pct / 100))]));
  const fert = Object.entries(FERT).map(([id, f]) => {
    const fkg = kg[f.nutrient] / f.share;
    return { id, bn: f.bn, en: f.en, nutrient: f.nutrient, kg: r1(fkg), tk: Math.round(fkg * f.tkKg) };
  });
  const tk = fert.reduce((a, f) => a + f.tk, 0);
  const burnKeepsTk = fert.filter((f) => f.nutrient !== 'N').reduce((a, f) => a + f.tk, 0);
  return { strawT: r1(strawT), kg, fert, tk, burnLosesTk: tk - burnKeepsTk };
}
