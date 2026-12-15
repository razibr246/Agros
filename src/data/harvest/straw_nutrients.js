// Nutrients in rice straw at harvest, copied by hand from Table 1 of Linquist B. (2020) "Nutrients in Rice Grain and
// Straw at Harvest", UC Davis Agronomy Research and Information Center fact sheet 1, which takes its concentrations from
// Dobermann & Fairhurst (2000), Rice: Nutrient Disorders and Management, IRRI (Asian data). Straw amount: "for most
// modern high yielding varieties, the amount of straw is roughly equal to the grain yield" (same sheet).
export const SOURCE = {
  title: 'Linquist (2020) Nutrients in Rice Grain and Straw at Harvest, Table 1 (concentrations from Dobermann & Fairhurst 2000, IRRI)',
  url: 'https://alfalfa.ucdavis.edu/sites/g/files/dgvnsk12586/files/media/documents/factsheet1_nutrients_in_rice_grain_and_straw_at_harvest.pdf',
  checked: '2026-12-14',
};

// % of dry straw.
export const STRAW_PCT = { N: 0.65, P: 0.1, K: 1.4, S: 0.075 };
export const STRAW_PER_GRAIN = 1;

// Nutrient grade of the fertilisers sold in Bangladesh (urea 46% N; TSP 46% P2O5 = 20% P; MoP 60% K2O = 50% K, using
// the sheet's own factors P2O5 = P x 2.29 and K2O = K x 1.2), and the government's subsidised farm-gate price per kg
// (src/data/support/bd_support.js, record fert_price: urea 27, TSP 27, MoP 20 taka).
export const FERT = {
  urea: { nutrient: 'N', share: 0.46, tkKg: 27, bn: 'ইউরিয়া', en: 'Urea' },
  tsp: { nutrient: 'P', share: 0.46 / 2.29, tkKg: 27, bn: 'টিএসপি', en: 'TSP' },
  mop: { nutrient: 'K', share: 0.6 / 1.2, tkKg: 20, bn: 'এমওপি', en: 'MoP' },
};
export const FERT_PRICE_SRC = 'https://www.tbsnews.net/node/614670';
