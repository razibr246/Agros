// Photos in the Chakra chat: the farmer attaches a crop photo, the crop doctor (api/doctor.js, a vision model) gives a
// first look, and its result goes into the conversation as `doctorContext` (the same path the Crop Doctor page uses),
// so Chakra answers with the photo's findings plus the field's weather, water and plan. Pure helpers; UI in
// components/chakra/ChakraPhoto.jsx. The photo is never stored; only the doctor's short findings travel on.

/** Crops the doctor accepts (keep in step with CROPS in api/doctor.js). */
export const PHOTO_CROPS = [
  { key: 'boro', bn: 'বোরো ধান', en: 'Boro rice' }, { key: 'aman', bn: 'আমন ধান', en: 'Aman rice' },
  { key: 'aus', bn: 'আউশ ধান', en: 'Aus rice' }, { key: 'tomato', bn: 'টমেটো', en: 'Tomato' },
  { key: 'wheat', bn: 'গম', en: 'Wheat' }, { key: 'lentil', bn: 'মসুর', en: 'Lentil' },
  { key: 'mustard', bn: 'সরিষা', en: 'Mustard' }, { key: 'mungbean', bn: 'মুগ', en: 'Mung bean' },
  { key: 'sesame', bn: 'তিল', en: 'Sesame' }, { key: 'jute', bn: 'পাট', en: 'Jute' },
];
export const MAX_PHOTO_BYTES = 25 * 1024 * 1024;

/** The crop to preselect: the farmer's current crop if the doctor knows it, else Boro rice. */
export function defaultPhotoCrop(cropKey) {
  return PHOTO_CROPS.some((c) => c.key === cropKey) ? cropKey : 'boro';
}

/** Why a picked file cannot be sent, or null. */
export function photoProblem(file) {
  if (!file) return { bn: 'কোনো ছবি বাছা হয়নি।', en: 'No photo chosen.' };
  if (!String(file.type || '').startsWith('image/')) return { bn: 'শুধু ছবি দেওয়া যাবে (jpg, png)।', en: 'Please choose a photo (jpg or png).' };
  if (file.size > MAX_PHOTO_BYTES) return { bn: 'ছবিটা খুব বড় (২৫ মেগাবাইটের বেশি)।', en: 'That photo is too large (over 25 MB).' };
  return null;
}

/**
 * Turns the doctor's report into the chat turn: the question Chakra is asked and the `doctorContext` it reads.
 * A photo that is not a crop, or is unusable, never becomes a diagnosis: the question asks for a retake instead.
 */
export function photoTurn(report, { crop, lang = 'bn' }) {
  const c = PHOTO_CROPS.find((x) => x.key === crop) ?? { bn: crop, en: crop };
  const cropName = lang === 'en' ? c.en : c.bn;
  const notCrop = !report || report.is_crop_photo === false || report.image_quality === 'unusable';
  if (notCrop) {
    const tip = report?.retake_tip ? String(report.retake_tip).slice(0, 200) : '';
    return {
      ok: false,
      question: lang === 'en'
        ? `I sent a photo of my ${cropName}, but the crop doctor could not read it as a crop photo.${tip ? ` Its tip: ${tip}` : ''} How should I take a better photo?`
        : `আমি আমার ${cropName} ফসলের ছবি পাঠিয়েছি, কিন্তু ফসলের ডাক্তার এটাকে ফসলের ছবি হিসেবে পড়তে পারেনি।${tip ? ` পরামর্শ: ${tip}` : ''} কীভাবে ভালো ছবি তুলব?`,
      doctorContext: { crop, photoInChat: true, unreadable: true, retakeTip: tip || null },
    };
  }
  const top = [...(report.findings ?? [])].sort((a, b) => (b.likelihood ?? 0) - (a.likelihood ?? 0))[0] ?? null;
  const label = top ? (lang === 'en' ? top.name_en : top.name_bn) : null;
  const pct = top && Number.isFinite(top.likelihood) ? Math.round(top.likelihood * 100) : null;
  return {
    ok: true,
    question: lang === 'en'
      ? (label ? `I sent a photo of my ${cropName}. The crop doctor's first look: "${label}"${pct != null ? ` (about ${pct}% likely)` : ''}. What should I do now for my field?` : `I sent a photo of my ${cropName}; the crop doctor found nothing clear. What should I watch for?`)
      : (label ? `আমি আমার ${cropName} ফসলের ছবি পাঠিয়েছি। ফসলের ডাক্তারের প্রথম ধারণা: "${label}"${pct != null ? ` (সম্ভাবনা প্রায় ${pct}%)` : ''}। এখন আমার মাঠে কী করা উচিত?` : `আমি আমার ${cropName} ফসলের ছবি পাঠিয়েছি; ফসলের ডাক্তার স্পষ্ট কিছু পায়নি। কী খেয়াল রাখব?`),
    doctorContext: {
      crop, photoInChat: true,
      topFinding: top ? { key: top.key, bn: top.name_bn, en: top.name_en, likelihood: top.likelihood } : null,
      others: (report.findings ?? []).filter((f) => f !== top).slice(0, 2).map((f) => ({ key: f.key, en: f.name_en, likelihood: f.likelihood })),
      urgency: report.urgency ?? null,
      summary: report.summary ? String(report.summary).slice(0, 400) : null,
      callOfficerIf: report.call_officer_if ? String(report.call_officer_if).slice(0, 200) : null,
    },
  };
}
