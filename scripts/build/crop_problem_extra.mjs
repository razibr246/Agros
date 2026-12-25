// Problems of the crops the government guide says little about (tea is not in it at all), from other official pages. Each step
// carries the page's own words; scripts/build/crop_problems.mjs fails when they are not in the text kept in
// .cache/problem_sources/<source>.txt (the page's text, saved by hand from `url`; not committed).
export const SOURCES = {
  'pv-radish': { bn: 'প্ল্যান্টভিলেজ, পেন স্টেট বিশ্ববিদ্যালয়', en: 'PlantVillage, Penn State University', url: 'https://plantvillage.psu.edu/topics/radish/infos' },
  'pv-spinach': { bn: 'প্ল্যান্টভিলেজ, পেন স্টেট বিশ্ববিদ্যালয়', en: 'PlantVillage, Penn State University', url: 'https://plantvillage.psu.edu/topics/spinach/infos' },
  'pv-watermelon': { bn: 'প্ল্যান্টভিলেজ, পেন স্টেট বিশ্ববিদ্যালয়', en: 'PlantVillage, Penn State University', url: 'https://plantvillage.psu.edu/topics/watermelon/infos' },
  'pv-tea': { bn: 'প্ল্যান্টভিলেজ, পেন স্টেট বিশ্ববিদ্যালয়', en: 'PlantVillage, Penn State University', url: 'https://plantvillage.psu.edu/topics/tea/infos' },
  'iisr-turmeric': { bn: 'ভারতীয় মসলা গবেষণা প্রতিষ্ঠান (ICAR-IISR)', en: 'ICAR-Indian Institute of Spices Research', url: 'https://www.spices.res.in/storage/app/public/media/Good_Agricultural_Practices_for_Turmeric__16_.pdf' },
  'aciar-taro': { bn: 'TaroPest, ACIAR (অস্ট্রেলিয়া)', en: 'TaroPest, ACIAR (Australia)', url: 'https://www.aciar.gov.au/sites/default/files/legacy/node/9250/MN132%20Part%201.pdf' },
};
const e = (source, title, bn, en, kind, now, next) => ({ source, title, bn, en, kind, now, next });
const APHID = ['aphid', 'জাব পোকা', 'aphid', 'pest', { cut_parts: 'the infestation can be pruned out', water_jet: 'strong jet of water to knock aphids' }, { tolerant: 'use tolerant varieties if available' }];
// the Department of Agricultural Extension's own entries (src/data/knowledge/bamis_*.json): it names a medicine, and no other step
export const DAE = { lentil: {
  wilt: { file: 'bamis_diseases', id: 'bamis-58-2', bn: 'ঢলে পড়া', en: 'wilt', kind: 'fungus' },
  fruit_borer: { file: 'bamis_pests', id: 'bamis-pest-58-1', bn: 'ফল ছিদ্রকারী পোকা', en: 'pod borer', kind: 'pest' },
  aphid: { file: 'bamis_pests', id: 'bamis-pest-58-2', bn: 'জাব পোকা', en: 'aphid', kind: 'pest' },
} };
export const EXTRA = {
  radish: {
    clubroot: e('pv-radish', 'Clubroot', 'ক্লাবরুট (শিকড় ফোলা)', 'clubroot (swollen, distorted roots)', 'fungus', {}, { clean_seed: 'plant only certified seed', lime: 'applying lime to the soil can reduce' }),
    fusarium_wilt: e('pv-radish', 'Fusarium wilt (Yellows)', 'ফিউজেরিয়াম উইল্ট', 'Fusarium wilt / yellows (one side turns yellow)', 'fungus', { tools: 'sanitizing all equipment regularly' }, { tolerant: 'planting resistant radish varieties', rotate: 'do not plant susceptible crops in previously infested soils' }),
    white_rust: e('pv-radish', 'White rust', 'সাদা মরিচা', 'white rust (white pustules)', 'fungus', {}, { rotate: 'Rotate crops', clean_seed: 'plant only disease-free seed' }),
    damping_off: e('pv-radish', 'Wirestem (Damping-off)', 'চারা ধসা', 'damping off / wirestem of seedlings', 'fungus', {}, { clean_seed: 'Plant pathogen-free seed' }),
    black_root: e('pv-radish', 'Black root', 'কালো শিকড়', 'black root (black areas on the root)', 'fungus', {}, { tolerant: 'Plant resistant radish varieties', rotate: 'rotate crops with non-brassica species' }),
    scab: e('pv-radish', 'Scab', 'দাদ (স্ক্যাব)', 'scab (rough sunken spots on the root)', 'bacterium', { steady_water: 'maintain a high level of soil moisture' }, { rotate: 'rotate crops to non-host for four years' }),
  },
  spinach: {
    white_rust: e('pv-spinach', 'White rust', 'সাদা মরিচা', 'white rust (white blisters under the leaf)', 'fungus', {}, { tolerant: 'Some spinach varieties are more tolerant' }),
    fusarium_wilt: e('pv-spinach', 'Fusarium wilt', 'ফিউজেরিয়াম উইল্ট', 'Fusarium wilt', 'fungus', {}, { rotate: 'Avoid planting spinach in soils known to be infested', early: 'planting early can help protect the seedlings' }),
    mosaic_virus: e('pv-spinach', 'Mosaic and other viruses', 'মোজাইক', 'mosaic virus', 'virus', { clean: 'Practice good weed management around plants' }, {}),
    aphid: e('pv-spinach', 'Aphids', ...APHID.slice(1)),
    leaf_caterpillar: e('pv-spinach', 'Cabbage looper', 'লেদা বা ঘোড়া পোকা', 'leaf-eating caterpillar (looper, armyworm)', 'pest', { hand_kill: 'larvae can be hand-picked from the plants' }, {}),
  },
  watermelon: {
    alternaria: e('pv-watermelon', 'Alternaria leaf blight', 'অল্টারনারিয়া পাতা ঝলসানো', 'Alternaria leaf blight (ringed spots)', 'fungus', { root_water: 'water plants from the base rather than from above' }, { rotate: 'rotated with another crop every 2 years', residue: 'crop debris should be removed from the field' }),
    cercospora_leaf_spot: e('pv-watermelon', 'Cercospora leaf spot', 'সারকোস্পোরা পাতার দাগ', 'Cercospora leaf spot', 'fungus', { pull_plants: 'diseased plants should be removed and destroyed' }, { residue: 'crop debris should be removed after harvest' }),
    fusarium_wilt: e('pv-watermelon', 'Fusarium wilt', 'ফিউজেরিয়াম উইল্ট', 'Fusarium wilt (vines wilt one by one)', 'fungus', { drainage: 'well draining soils and avoid waterlogging' }, { rotate: 'rotate crops on 4 year rotation' }),
    powdery_mildew: e('pv-watermelon', 'Powdery mildew', 'পাউডারি মিলডিউ', 'powdery mildew', 'fungus', { tools: 'sanitize equipment regularly' }, { spacing: 'do not overcrowd plants' }),
    fruit_blotch: e('pv-watermelon', 'Bacterial fruit blotch', 'ফলের ব্লচ', 'bacterial fruit blotch', 'bacterium', { root_water: 'avoid the use of overhead irrigation' }, { clean_seed: 'Use pathogen-free seed', rotate: 'rotate crops; avoid the use of overhead' }),
    blossom_end_rot: e('pv-watermelon', 'Blossom-end rot', 'ব্লসম এন্ড রট', 'blossom-end rot of fruit', 'soil', { steady_water: 'watering plants evenly and regularly', no_urea: 'application of excess nitrogen fertilizer' }, {}),
    aphid: e('pv-watermelon', 'Aphids', ...APHID.slice(1)),
  },
  tea: {
    blister_blight: e('pv-tea', 'Blister blight', 'ব্লিস্টার ব্লাইট (ফোস্কা)', 'blister blight', 'fungus', {}, { tolerant: 'Plant tea varieties which are less susceptible' }),
    die_back: e('pv-tea', 'Camellia dieback and canker', 'আগা মরা ও ক্যাংকার', 'die-back and canker of branches', 'fungus', { cut_parts: 'remove diseased twigs by cutting several inches below', tools: 'disinfecting tools between cuts' }, { drainage: 'Plant in well draining' }),
    horse_hair_blight: e('pv-tea', 'Horse hair blight', 'হর্স হেয়ার ব্লাইট', 'horse hair blight (black hair-like threads)', 'fungus', { cut_parts: 'prune out infected or dead branches', fallen: 'destroy all crop debris from around plants' }, {}),
    red_root: e('pv-tea', 'Poria root disease', 'লাল শিকড় রোগ', 'red root disease', 'fungus', { pull_plants: 'Remove any visibly infected bushes' }, {}),
    foot_rot: e('pv-tea', 'Root rot', 'শিকড় পচা', 'Phytophthora root rot', 'fungus', {}, { drainage: 'always plant tea in well-draining soils' }),
    aphid: e('pv-tea', 'Aphids', ...APHID.slice(1)),
    scale_insect: e('pv-tea', 'Tea scale', 'খোসা পোকা', 'tea scale insect', 'pest', { cut_parts: 'infested leaves can be hand picked', hand_kill: 'Light infestations can be scraped off the plant' }, {}),
  },
  turmeric: {
    leaf_spot2: e('iisr-turmeric', 'Leaf spot', 'কোলেটোট্রিকাম পাতার দাগ', 'Colletotrichum leaf spot (brown spots with grey centre)', 'fungus', {}, {}),
    leaf_blight: e('iisr-turmeric', 'Leaf blight', 'পাতা ঝলসানো', 'Rhizoctonia leaf blight (papery white patches)', 'fungus', {}, {}),
    scale_insect: e('iisr-turmeric', 'Rhizome scale', 'কন্দের খোসা পোকা', 'rhizome scale', 'pest', {}, { clean_seed: 'discard severely infested rhizomes' }),
    lacewing_bug: e('iisr-turmeric', 'Lacewing bug', 'লেসউইং বাগ', 'lacewing bug', 'pest', {}, {}),
    leaf_roller: e('iisr-turmeric', 'Leaf roller', 'পাতা মোড়ানো পোকা', 'leaf roller', 'pest', {}, {}),
  },
  taro: {
    soft_rot: e('aciar-taro', 'Bacterial soft rot', 'নরম পচা', 'bacterial soft rot of the corm', 'bacterium', {}, { no_own_seed: 'should not be used as propagating material' }),
    sclerotium_rot: e('aciar-taro', 'Corm rot', 'গোড়ার সাদা ছত্রাক পচা', 'southern blight / Athelia corm rot (white threads at the base)', 'fungus', { pull_plants: 'removing and destroying infected plants' }, { deep_plough: 'deep ploughing', solarize: 'using soil solarisation', rotate: 'using crop rotation' }),
    ghost_spot: e('aciar-taro', 'Brown leaf spot (or ghost spot)', 'বাদামি বা ঘোস্ট স্পট', 'brown leaf spot / ghost spot', 'fungus', { cut_parts: 'destruction by burning of infected leaves' }, {}),
  },
};
