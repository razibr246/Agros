// Photo credits: every photo in the app that its licence asks us to credit, in one place. The pictures themselves carry
// no names (clean images, 14 Dec 2026); this page, linked from the home footer, is where the authors and licences live.
// Gallery photos come from assets/images/index.js (`credit`), crop photos from data/media/crop_photos.json, and the
// live "crop growing in the field" photos are listed by Commons file, since their author is read from Commons.
import { IMAGES } from '../../assets/images';
import CROPS from '../../data/media/crop_photos.json' with { type: 'json' };
import SAMPLES from '../../data/media/crop_samples.json' with { type: 'json' };
import DOCTOR from '../../data/media/doctor_examples.json' with { type: 'json' };
import CHATAL from '../../data/media/chatal_photos.json' with { type: 'json' };
import { CROP_PHOTOS } from '../../data/crop_photos';
import { CROP_CLASS_NAMES } from '../../engine/cropModels';
import { useStore } from '../../store';

// what the home page's 3D films are built from (docs/DATA_SOURCES.md, "Home page films")
const FILM_PARTS = [
  { bn: 'গরুর শরীর (“Cow”; গড়ন, রং ও লোম বদলানো)', en: 'The cow (“Cow”; reshaped, re-dyed, hair added)', who: 'Josué Boisvert', licence: 'CC BY 4.0', page: 'https://sketchfab.com/3d-models/cow-99d333e3b4e4470a8d7d38436489c001' },
  { bn: 'ল্যান্ডস্যাট ৮ উপগ্রহের মডেল', en: 'Landsat 8 satellite model', who: 'NASA 3D Resources', licence: 'NASA', page: 'https://github.com/nasa/NASA-3D-Resources' },
  { bn: 'পৃথিবীর ছবি (Blue Marble)', en: 'The Earth (Blue Marble)', who: 'NASA Earth Observatory', licence: 'NASA', page: 'https://visibleearth.nasa.gov' },
  { bn: 'আকাশ, মাটি, গাছ', en: 'Skies, ground, trees', who: 'Poly Haven', licence: 'CC0', page: 'https://polyhaven.com' },
  { bn: 'মানুষের শরীর ও পোশাক', en: 'People’s bodies and clothes', who: 'MakeHuman', licence: 'CC0', page: 'http://www.makehumancommunity.org' },
];

const commons = (file) => `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file.replace(/ /g, '_'))}`;

function Row({ img, title, who, licence, page }) {
  return (
    <li className="flex items-center gap-3 py-2.5">
      {img ? <img src={img} alt="" loading="lazy" className="size-12 shrink-0 rounded-lg object-cover" /> : <span className="size-12 shrink-0 rounded-lg bg-canvas" />}
      <div className="min-w-0 text-[13.5px] leading-5">
        <a href={page} target="_blank" rel="noopener noreferrer" className="font-semibold text-ink hover:underline">{title}</a>
        <p className="truncate text-muted">{[who, licence].filter(Boolean).join(' · ')}</p>
      </div>
    </li>
  );
}

export default function Credits() {
  const { T, L } = useStore();
  const gallery = Object.entries(IMAGES).filter(([, im]) => im.credit && !im.credit.ai);
  const base = import.meta.env.BASE_URL || '/';
  return (
    <main className="page-shell mx-auto max-w-3xl py-10">
      <h1 className="font-display text-[28px] font-bold text-ink">{T('ছবির কৃতজ্ঞতা', 'Photo credits')}</h1>
      <p className="mt-2 text-[14px] leading-6 text-muted">
        {T('অ্যাপের ছবির ওপর কোনো নাম লেখা থাকে না। যাঁদের ছবি উন্মুক্ত লাইসেন্সে ব্যবহার করা হয়েছে, তাঁদের নাম, লাইসেন্স আর মূল পাতা এখানে। ছবিতে মাউস রাখলেও নাম দেখা যায়।',
          'Pictures in the app carry no names. The photographers whose openly licensed photos are used, with each licence and source page, are listed here. Hovering over a picture also shows its author.')}
      </p>

      <h2 className="mt-8 text-[16px] font-bold text-ink">{T('প্রথম পাতার ছবি', 'Home page photos')}</h2>
      <ul className="divide-y divide-line">
        {gallery.map(([k, im]) => <Row key={k} img={im.src} title={L(im.alt)} who={im.credit.artist} licence={im.credit.license} page={im.credit.page} />)}
      </ul>

      <h2 className="mt-8 text-[16px] font-bold text-ink">{T('প্রথম পাতার 3D দৃশ্য', 'Home page 3D scenes')}</h2>
      <p className="text-[13px] text-muted">{T('ভিডিওগুলো আর ফুটারের ধানকাটার দৃশ্য Blender-এ বানানো চিত্র, আসল ভিডিও নয়; মানুষ, অফিস আর গ্রাম কল্পিত। যেসব মুক্ত মডেল ও ছবি কাজে লেগেছে:', 'The films and the harvest landscape above the footer are illustrations made in Blender, not footage; the people, the office and the villages are made up. The free models and pictures they are built from:')}</p>
      <ul className="divide-y divide-line">
        {FILM_PARTS.map((p) => <Row key={p.page} title={T(p.bn, p.en)} who={p.who} licence={p.licence} page={p.page} />)}
      </ul>

      <h2 className="mt-8 text-[16px] font-bold text-ink">{T('ফসলের ছবি', 'Crop photos')}</h2>
      <ul className="divide-y divide-line">
        {Object.entries(CROPS.photos).map(([k, c]) => <Row key={k} img={`${base}crops/${k}-480.webp`} title={c.title.replace(/\.[a-z]+$/i, '')} who={c.author} licence={c.licence} page={c.page} />)}
      </ul>

      <h2 className="mt-8 text-[16px] font-bold text-ink">{T('কৃষি চাতালের ছবি', 'Krishi Chatal photos')}</h2>
      <p className="text-[13px] text-muted">{T('নমুনা পোস্টের প্রতীকী ছবি; ছবির মানুষেরা পোস্ট লেখেননি। ছবিগুলো ছোট করা হয়েছে, মাড়াইয়ের ছবিটা কাটাও হয়েছে।', 'Illustrations for sample posts; the people in them did not write the posts. The photos were made smaller, and the threshing photo was also cropped.')}</p>
      <ul className="divide-y divide-line">
        {Object.entries(CHATAL.photos).map(([k, c]) => <Row key={k} img={`${base}chatal/${k}.webp`} title={L(c)} who={c.author} licence={c.licence} page={c.page} />)}
      </ul>

      <h2 className="mt-8 text-[16px] font-bold text-ink">{T('রোগ মেলানোর উদাহরণ ছবি (ফসলের ডাক্তার)', 'Example photos of diseases (Crop Doctor)')}</h2>
      <p className="text-[13px] text-muted">{T('ছবিগুলো চারকোনা করে কাটা হয়েছে; আর কিছু বদলানো হয়নি।', 'The photos were cropped to a square; nothing else was changed.')}</p>
      <ul className="divide-y divide-line">
        {Object.entries(DOCTOR.photos).filter(([, c]) => !c.src).map(([k, c]) => { const [crop, id] = [k.slice(0, k.indexOf('-')), k.slice(k.indexOf('-') + 1)];
          return <Row key={k} img={`${base}doctor/${k}.webp`} title={L(CROP_CLASS_NAMES[crop]?.[id] ?? { bn: id, en: id })} who={c.author || null} licence={c.licence} page={c.page} />; })}
      </ul>

      <h2 className="mt-8 text-[16px] font-bold text-ink">{T('নমুনা ছবি (ফসলের ডাক্তার)', 'Sample photos (Crop Doctor)')}</h2>
      <p className="text-[13px] text-muted">{T('ছবিগুলো ছোট করা হয়েছে; আর কিছু বদলানো হয়নি।', 'The photos were made smaller; nothing else was changed.')}</p>
      <ul className="divide-y divide-line">
        {Object.entries(SAMPLES.photos).map(([k, c]) => <Row key={k} img={`${base}samples/${k}.webp`} title={L(c)} who={c.author} licence={c.licence} page={c.page} />)}
      </ul>

      <h2 className="mt-8 text-[16px] font-bold text-ink">{T('খেতে ফসলের ছবি (উইকিমিডিয়া কমন্স থেকে সরাসরি)', 'Crops in the field (loaded live from Wikimedia Commons)')}</h2>
      <p className="text-[13px] text-muted">{T('এগুলোর লেখক আর লাইসেন্স কমন্সের পাতায়; ছবির কোণের ছোট "i"-তেও দেখা যায়।', 'Their author and licence are on each Commons page, and in the small "i" on the picture.')}</p>
      <ul className="divide-y divide-line">
        {Object.entries(CROP_PHOTOS).map(([k, c]) => <Row key={k} title={c.file.replace(/\.[a-z]+$/i, '')} who={c.where ? L(c.where) : null} licence="Wikimedia Commons" page={commons(c.file)} />)}
      </ul>

      <p className="mt-8 text-[12.5px] text-muted">{T('উপগ্রহের ছবি: নাসা (পাবলিক ডোমেইন); নাসা এই অ্যাপের পৃষ্ঠপোষক নয়। মানচিত্র © OpenStreetMap (ODbL)।', 'Satellite images: NASA (public domain); NASA does not endorse this app. Maps © OpenStreetMap contributors (ODbL).')}</p>
    </main>
  );
}
