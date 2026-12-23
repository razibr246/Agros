// Farming steps from the TNAU Agritech Portal (Tamil Nadu, India) in the app's own Bangla, for problems where the Bangladesh
// guides (disease_remedies.js) give no spray-free step to take now. `quote`: the page's own words (tnau_diseases.json, entry
// `tnau`); a test checks that every one is there. No spray, dose or variety is ever written here, and no agronomist has
// checked the Bangla yet (`reviewedBy` null).
const s = (bn, en, quote) => ({ bn, en, quote });
export const TNAU_STEPS = {
  wheat: {
    yellow_rust: { tnau: 'tnau-wheat-3', now: [s('বাড়তি ইউরিয়া (নাইট্রোজেন) দেবেন না।', 'Do not give extra urea (nitrogen).', 'Avoid excess')],
      next: [s('একই জমিতে বারবার গম নয়: ফসল বদলান, মিশ্র ফসল করুন।', 'Do not grow wheat on wheat: rotate, or grow a mixed crop.', 'Mixed cropping and crop rotation')] },
    black_rust: { tnau: 'tnau-wheat-2', now: [s('বাড়তি ইউরিয়া (নাইট্রোজেন) দেবেন না।', 'Do not give extra urea (nitrogen).', 'Avoid excess')],
      next: [s('একই জমিতে বারবার গম নয়: ফসল বদলান, মিশ্র ফসল করুন।', 'Do not grow wheat on wheat: rotate, or grow a mixed crop.', 'Mixed cropping and crop rotation')] },
    brown_rust: { tnau: 'tnau-wheat-1', now: [s('বাড়তি ইউরিয়া (নাইট্রোজেন) দেবেন না।', 'Do not give extra urea (nitrogen).', 'Avoid excess dose of nitrogenous fertilizers')], next: [] },
    smut: { tnau: 'tnau-wheat-4', now: [s('আক্রান্ত কালো শিষ তুলে মাটিতে পুঁতে ফেলুন, যাতে রোগ না ছড়ায়।', 'Bury the affected ear heads in the soil so the disease does not spread.', 'Burry the infected ear heads in the soil')], next: [] },
  },
  maize: {
    common_rust: { tnau: 'tnau-maize-4', now: [s('জমি ও আলের আমরুল শাক (টক পাতা, Oxalis) তুলে ফেলুন: মরিচার জীবাণু এতে বেঁচে থাকে।', 'Remove Oxalis (wood sorrel) weeds in and around the field: the rust lives on them.', 'Remove the alternate hosts')],
      next: [s('ফসল তোলার পর পড়ে থাকা গাছ জড়ো করে পুড়িয়ে বা পুঁতে ফেলুন।', 'After harvest gather the crop remains and burn or bury them.', 'Collect the remains of the crop and destroy by burning or burying')] },
  },
  banana: {
    bract_mosaic_virus: { tnau: null, crop: 'banana', name: 'Bract', now: [
      s('আক্রান্ত গাছ দেখামাত্র গোড়াসহ তুলে সরিয়ে ফেলুন।', 'Remove a diseased plant as soon as you see it.', 'The diseased plants should be removed as and when noticed'),
      s('বাগান ও আশপাশ আগাছামুক্ত রাখুন: ভাইরাস আগাছায় বেঁচে থাকে।', 'Keep the garden and its surroundings free of weeds: the virus lives in them.', 'Weeds in the nearby areas should be removed'),
      s('নিয়মিত ঘুরে দেখুন, নতুন আক্রান্ত গাছ আছে কি না।', 'Walk the garden regularly to find newly diseased plants.', 'Early detection by regular inspection')],
      next: [s('রোগমুক্ত চারা লাগান।', 'Plant disease-free material.', 'Disease free planting materials should be used')] },
  },
};
