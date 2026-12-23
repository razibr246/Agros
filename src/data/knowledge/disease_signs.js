// The signs a farmer can check by eye, for "Which one looks like yours?" (engine/doctorCompare.js).
// `quote`: the source's own words, copied from the disease's TNAU page (tnau_diseases.json, entry `tnau`); a test checks that
// every one is on that page. `bn` / `en`: our short wording of those same words, in plain language. No agronomist has checked
// the Bangla yet (`reviewedBy` null). A problem with no page here shows its photo only; nothing is written from memory.
// The photos are in public/doctor/ (scripts/photos/doctor_examples.mjs), credited in data/media/doctor_examples.json.
import PHOTOS from '../media/doctor_examples.json' with { type: 'json' };

const s = (tnau, bn, en, ...quote) => ({ tnau, bn, en, quote, reviewedBy: null });
export const SIGNS = {
  rice: {
    blast: s('tnau-rice-1', 'মাকু আকৃতির দাগ: মাঝখানে ছাই রং, কিনারা গাঢ় বাদামি', 'Spindle-shaped spots: grey centre, dark brown edge', 'spindle shaped spots with grey centre and dark brown margin'),
    brown_spot: s('tnau-rice-2', 'ডিম্বাকার গাঢ় বাদামি দাগ, চারপাশে হলুদ আভা', 'Oval dark brown spots with a yellow halo', 'cylindrical or oval, dark brown with yellow halo'),
    tungro: s('tnau-rice-4', 'গাছ খাটো, কুশি কম; পাতা আগা থেকে হলুদ বা কমলা-হলুদ', 'Short plants, few tillers; leaves turn yellow or orange-yellow from the tip', 'exhibit stunting and reduced tillering', 'Leaves become yellow or orange-yellow', 'Yellowing starts from the tip of the leaf'),
    sheath_blight: s('tnau-rice-6', 'পানির কাছের খোলে সবুজাভ ছাই রঙের দাগ, পরে মাঝখান সাদাটে, কিনারা বাদামি', 'Greenish grey spots on sheaths near the water; later a whitish centre with a brown border', 'leaf sheaths near water level', 'irregular greenish grey spots', 'the centre becomes greyish white'),
    bacterial_leaf_streak: s('tnau-rice-8', 'শিরা বরাবর সরু আধা-স্বচ্ছ রেখা, পরে বাদামি', 'Fine see-through streaks along the veins, later brown', 'Fine translucent streaks are formed on the veins', 'turn brown'),
  },
  wheat: {
    brown_rust: s('tnau-wheat-1', 'গোল বা সামান্য লম্বাটে ফোসকায় কমলা-বাদামি গুঁড়া, বেশির ভাগ পাতার ওপর পিঠে', 'Round or slightly long pustules of orange-brown powder, mostly on the upper leaf side', 'circular or slightly elliptical', 'orange to orange-brown', 'upper surfaces of leaves'),
    yellow_rust: s('tnau-wheat-3', 'হলুদ থেকে কমলা-হলুদ গুঁড়া, পাতা বরাবর সরু সারি বেঁধে', 'Yellow to orange-yellow powder in narrow stripes along the leaf', 'yellow to orange-yellow', 'narrow stripes on the leaves'),
    black_rust: s('tnau-wheat-2', 'গাঢ় লালচে বাদামি ফোসকা; পাতার দুই পিঠে, কাণ্ডে ও শিষে', 'Dark reddish brown pustules on both leaf sides, stems and spikes', 'dark reddish brown', 'both sides of the leaves, on the stems, and on the spikes'),
    smut: s('tnau-wheat-4', 'শিষের দানার জায়গায় কালো গুঁড়া; উড়ে গেলে শুধু ডাঁটা থাকে', 'Black powder in place of the grain; only the bare stalk is left once it blows away', 'black teliospores often are blown away by the wind', 'leaving only the bare rachis'),
    mildew: s('tnau-wheat-5', 'পাতা, খোল ও কাণ্ডে ছাই-সাদা পাউডার', 'Greyish white powder on leaf, sheath and stem', 'Greyish white powdery growth appears on the leaf'),
  },
  maize: {
    leaf_blight: s('tnau-maize-2', 'নিচের পাতায় চুরুটের মতো লম্বা, ছাই-সবুজ থেকে তামাটে দাগ', 'Long cigar-shaped grey-green to tan patches on the lower leaves', 'Long cigar-shape grey-green to tan-coloured lesions on lower leaves'),
    common_rust: s('tnau-maize-4', 'পাতার দুই পিঠে দারুচিনি-বাদামি গুঁড়াভরা ফোসকা', 'Cinnamon brown powdery pustules on both leaf sides', 'cinnamon brown, powdery, erumpent pustules on both leaf surfaces'),
  },
  potato: {
    late_blight: s('tnau-potato-1', 'পাতায় পানিভেজা দাগ, বড় হয়ে বেগুনি-বাদামি ও কালো; পাতার নিচে সাদা ছাতা', 'Water-soaked leaf spots that grow and turn purple brown, then black; white growth under the leaf', 'Water soaked spots appear on leaves', 'turn purple brown', 'White growth develops on under surface of leaves'),
    fungal: s('tnau-potato-2', 'আগাম ধসা হলে: বাদামি-কালো দাগে গোল গোল বলয়', 'If early blight: brown-black spots with rings inside', 'Brown-black necrotic spot', 'concentric rings'),
  },
  mango: {
    anthracnose: s('tnau-mango-1', 'পাতা ও ডালে ছোট ফোসকার মতো দাগ; কচি পাতা শুকায়; ফলে কালো দাগ', 'Small blister-like spots on leaves and twigs; young leaves dry; black spots on fruit', 'Small blister like spots develop on the leaves and twigs', 'Black spots appear on fruits'),
    sooty_mould: s('tnau-mango-7', 'পাতার ওপর কালো কালির মতো আস্তর', 'A black crust on the leaf surface', 'Black encrustation is formed'),
  },
  banana: {
    sigatoka: s('tnau-banana-4', 'ডিম্বাকার দাগ: মাঝখান হালকা ছাই, চারপাশে হলুদ আভা; মিশে পাতা শুকায়', 'Oval spots: light grey centre, yellow halo; they join and the leaf dries', 'light grey colour surrounded by yellow halo', 'coalesce to form large irregular patches of dried tissue'),
    panama_wilt: s('tnau-banana-7', 'নিচের পাতা কিনারা থেকে হলুদ হয়ে নেতিয়ে পড়ে; গোড়ার খোল ফাটে', 'Lower leaves yellow from the edges and wilt; the base of the stem splits', 'light yellow colouring of the lower leaves, most prominent around the margins', 'Splitting of pseudostem base'),
    bract_mosaic_virus: s('tnau-banana-2', 'কাণ্ডে ও মধ্যশিরায় গোলাপি থেকে লালচে লম্বা দাগ', 'Pinkish to reddish streaks on the stem and midrib', 'pinkish to reddish streaks on pseudostem, midrib and peduncle'),
  },
  eggplant: {
    leaf_spot: s('tnau-eggplant-2', 'হলদে কোনাচে দাগ, পরে ছাই-বাদামি', 'Yellowish angular spots that later turn greyish brown', 'chlorotic lesions, angular to irregular in shape, later turn grayish-brown'),
    mosaic_virus: s('tnau-eggplant-5', 'পাতায় হালকা-গাঢ় ছোপ; পাতা ছোট ও বিকৃত', 'Mottled leaves; leaves small and deformed', 'conspicuous mottling of leaves', 'Infected leaves are deformed, small and leathery'),
  },
};

/** { signs: { bn, en, tnau } | null, photo: { src, author, licence, page } | null } for one class of one phone model, or null. */
export function signsOf(model, id) {
  const g = SIGNS[model]?.[id] ?? null, p = PHOTOS.photos[`${model}-${id}`] ?? null;
  return g || p ? { signs: g, photo: p ? { ...p, src: p.src ?? `doctor/${model}-${id}.webp` } : null } : null;
}
