// SRDI's fertiliser names and instructions in English, shared by the soil step and the simple farmer home.
const FERT_EN = {
  'ইউরিয়া': 'Urea', 'ইউরিয়া': 'Urea', 'টিএসপি': 'TSP', 'ডিএপি': 'DAP',
  'এমওপি': 'MoP', 'জিপসাম': 'Gypsum', 'জিংক সালফেট': 'Zinc sulphate',
  'বরিক এসিড': 'Boric acid', 'বোরিক এসিড': 'Boric acid',
  'গোবর/কম্পোস্ট': 'Cow dung / compost', 'গোবর/কম্পোষ্ট': 'Cow dung / compost', 'চুন': 'Lime',
};
export const fertName = (raw, lang) => {
  const b = String(raw || '').replace(/\s*\(.*\)/, '').trim();
  return lang === 'en' ? (FERT_EN[b] || FERT_EN[b.normalize('NFC')] || b) : b;
};
export const howText = (raw, lang) => {
  if (lang !== 'en' || !raw) return raw;
  const s = String(raw).trim();
  if (!/[\u0980-\u09ff]/.test(s)) return s;
  if (s.includes('জমি তৈরির')) return 'Apply at final land preparation';
  if (s.includes('কিস্তি')) return 'Apply in split doses per SRDI schedule (basal / tillering / panicle initiation)';
  return 'Apply as per SRDI schedule';
};
