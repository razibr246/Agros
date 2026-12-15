// Harvest machinery costs, copied by hand from two Bangladeshi studies. Both are dated (field work 2016-2018), so the
// app shows them as a yardstick for checking a quote, never as today's price; the farmer types the rate the machine
// owner actually asks (OWN). Re-check before changing a figure; never fill a gap from memory.
export const CHECKED = '2026-12-14';

export const SOURCES = {
  nath2022: {
    title: 'Nath BC et al. (2022) Combine Harvester: Small Machine Solves Big Rice Harvesting Problem of Bangladesh. Agricultural Sciences 13, Table 7 and Table 9 (BRRI field trial, Gazipur, Boro 2016-2018)',
    url: 'https://www.scirp.org/journal/paperinformation?paperid=115219',
  },
  islam2017: {
    title: 'Islam AKMS, Kabir MJ (2017) Rental Service Market of Farm Machinery in Rice Cultivation: A Farm Level Investigation. Bangladesh Rice Journal (field survey 2017, Rajshahi and Rangpur divisions)',
    url: 'https://banglajol.info/index.php/BRJ/article/view/37376/25300',
  },
  ifpri2025: {
    title: 'Bakhtiar MM et al. (2025) Agricultural Mechanization Policy in Bangladesh. CGIAR Climate Change x Agriculture Working Paper 001',
    url: 'https://cgspace.cgiar.org/server/api/core/bitstreams/4ce57cee-5d92-4b92-911b-cd1728d4b4e4/content',
  },
};

// Nath et al. 2022, Table 9 (total harvesting cost, Tk per hectare) and Table 7 (labour, man-hours per hectare): cutting,
// carrying, threshing and cleaning for each system, in the same field trial.
export const SYSTEMS = [
  { id: 'manual', tkHa: 27500, manH: 283, bn: 'হাতে কাটা ও মাড়াই', en: 'By hand (sickle, carry, beat)' },
  { id: 'reaper', tkHa: 20208, manH: 154, bn: 'রিপার + থ্রেশার', en: 'Reaper + thresher' },
  { id: 'combine', tkHa: 10944, manH: 9.87, bn: 'কম্বাইন হারভেস্টার', en: 'Combine harvester' },
];

// Islam & Kabir 2017: what farmers paid per bigha (33 decimal) in the 2017 survey.
export const RENT_2017 = {
  reaper: { lo: 500, hi: 550, bn: 'রিপারে কাটা (বহন বাদে)', en: 'Reaper cutting (carrying not included)' },
  thresher: { lo: 500, hi: 700, bn: 'থ্রেশারে মাড়াই', en: 'Threshing by thresher' },
  manual: { lo: 1500, hi: 2100, bn: 'শ্রমিকে কাটা (বহনসহ)', en: 'Hand cutting by hired labour (with carrying)' },
};
export const BIGHA_DEC = 33; // "One bigha equals 33 decimal" (Islam & Kabir 2017)

// Bakhtiar et al. 2025 (difference-in-differences): where many combines were allotted, labour costs fell by
// BDT 10,357 a hectare (38%).
export const LABOUR_SAVING = { tkHa: 10357, pct: 38 };

export const MACHINES = [
  { id: 'combine', bn: 'কম্বাইন হারভেস্টার', en: 'Combine harvester' },
  { id: 'reaper', bn: 'রিপার', en: 'Reaper' },
  { id: 'thresher', bn: 'থ্রেশার', en: 'Thresher' },
];
