// Single source of truth for the product's name and brand copy.
// Change PROJECT_NAME here and every logo, title, footer, page heading and the HTML <title>/meta update.
// (vite.config.js reads this file to fill %PROJECT_NAME% and %PROJECT_DESCRIPTION% in index.html.)

export const PROJECT_NAME = 'Agros';
export const PROJECT_TEAM = 'BRM AstraX Team';

// The logo sets "Agro" in the primary ink and "s" in the accent colour.
export const PROJECT_NAME_PARTS = { main: 'Agro', accent: 's', space: false };

export const PROJECT_TAGLINE = {
  bn: 'এই রবিতে কী লাগাবেন, পরের মৌসুমে কী — জমির পাশে থেকে হিসাব',
  en: 'What to plant this Rabi and what comes next — worked out for your own field',
};

// Used for the meta description and link previews: keep it under about 155 characters so search results show it whole.
export const PROJECT_DESCRIPTION =
  `Climate-smart crop advice for Bangladesh’s farmers and agriculture officers: what to plant, when to water and what weather is coming, from NASA Earth data.`;

export const PROJECT_REGION = { bn: 'বাংলাদেশের ৭ বিভাগ', en: 'Bangladesh, all seven divisions' };
// The competition this build is entered in (CloudCamp Bangladesh), with its domain and challenge. Agros began at NASA
// Space Apps 2026 (PROJECT_ORIGIN); say so where the history matters, never as an award or endorsement.
export const PROJECT_EVENT = { bn: 'ক্লাউডক্যাম্প কংগ্রেস · এআই বিল্ডার প্রতিযোগিতা', en: 'CloudCamp Congress · AI Builder competition' };
export const PROJECT_COMPETITION = {
  domain: { bn: 'অ্যাগ্রিস্ফিয়ার এআই', en: 'AgriSphere AI' },
  challenge: { bn: 'ক্লাইমেট স্মার্ট ফার্মিং', en: 'Climate Smart Farming' },
};
// The public home's Data section (dataset register), its nav link and the dataset ticker: hidden on request
// (3 Dec 2026); set true to show them again. The source label on every number stays either way.
export const PUBLIC_SHOW_DATA = false;
export const PROJECT_ORIGIN = { bn: 'নাসা স্পেস অ্যাপস ২০২৬-এ শুরু', en: 'Started at NASA Space Apps 2026' };

// Storage key prefix derived from the name, so a rename does not mix old saved demo state.
export const STORAGE_PREFIX = PROJECT_NAME.toLowerCase().replace(/[^a-z0-9]+/g, '-');
