// The photos in Krishi Chatal (/farmer/community): real farming in Bangladesh, from Wikimedia Commons, picked by eye from
// contact sheets. Each one is an illustration of a SAMPLE post, never the poster: people in them are not the sample names,
// so a photo with a face to recognise is used only for the page's cover, beside no name.
// Usage: npm run photos:chatal     (a photo already in public/chatal is kept; delete it to fetch it again)
// Writes public/chatal/<id>.webp and src/data/media/chatal_photos.json (author, licence, page; listed on /credits).
import sharp from 'sharp';
import { writeFileSync, mkdirSync, existsSync } from 'node:fs';

const ROOT = new URL('../../', import.meta.url).pathname;
// id: [file on Commons, what the picture shows (bn, en), share of the height cut from the top (keeps a face out)]
const PICKS = {
  cover: ['Smiling farmer in Bangladesh.jpg', 'মাথাল মাথায় হাসিমুখে একজন কৃষক', 'A smiling farmer in a bamboo hat'],
  tomato: ['টমেটো.jpg', 'গাছে কাঁচা টমেটো', 'Green tomatoes on the plant'],
  trolley: ['2011 Dec Bangladesh 014.JPG', 'বস্তাবোঝাই পাওয়ার টিলার ট্রলি', 'A power tiller trolley loaded with sacks'],
  potato: ['Potato of Bangladesh.jpg', 'তোলা আলু', 'Harvested potatoes'],
  mustard: ['A wide mustard field.jpg', 'হলুদ ফুলে ভরা সরিষার মাঠ', 'A wide mustard field in flower'],
  cauliflower: ['ফুলকপি.jpg', 'ঝুড়িভরা ফুলকপি', 'A basket of cauliflowers'],
  rickshaw: ['Vegetables on a transport rickshaw in Rajshahi 02.jpg', 'ভ্যানে শীতের সবজি', 'Winter vegetables on a cycle van'],
  market: ['Winter vegetable at Rajganj bazar, Cumilla 08.jpg', 'বাজারে শীতের সবজি', 'Winter vegetables at a bazar'],
  pump: ['Unstoppable farmer.jpg', 'শ্যালো মেশিনে সেচ', 'Irrigation with a diesel pump'],
  tiller: ['Agriculture in Bangladesh 3.JPG', 'পাওয়ার টিলারে জমি চাষ', 'Ploughing with a power tiller'],
  ladder: ['মই দেওয়া ২.jpg', 'গরু দিয়ে জমিতে মই দেওয়া', 'Levelling a field with an ox-drawn ladder'],
  weeding: ['Agricultural workers in a crop field at Bangladesh Agricultural University, Mymensingh.jpg', 'সারি করা খেতে নিড়ানি', 'Hoeing between the rows'],
  thresher: ['Farmer harvesting paddy.jpg', 'মেশিনে ধান মাড়াই', 'Threshing paddy on a drum thresher', 0.4],
  drying: ['Drying rice in the backyard is our agricultural tradition.jpg', 'চাতালে ধান শুকানো', 'Drying paddy on a chatal'],
  carry: ['Our farmer our pride 02.jpg', 'মাঠ থেকে ধানের আঁটি তোলা', 'Bringing sheaves in from the field'],
  carts: ['Ananto Biswas Utshow Farmers are taking their crops home in buffalo carts.jpg', 'মহিষের গাড়িতে ফসল ঘরে তোলা', 'Bringing the crop home on buffalo carts'],
  goats: ['Goat farming in char area.jpg', 'চরে ছাগল চরানো', 'Goats grazing on a char'],
  morning: ['A Peaceful Winter Morning in Rural Bangladesh বাংলাদেশের গ্রামীণ অঞ্চলের শান্ত এক শীতের সকাল.jpg', 'শীতের সকালে কুয়াশায় ঢাকা মাঠ', 'Fields in the mist on a winter morning'],
  bean: ['Hyacinth bean (Lablab purpureus) flower and pods in Bangladesh.jpg', 'শিমের ফুল ও ফল', 'Country bean flowers and pods'],
};
const OPEN = /^(CC0|CC BY(-SA)? [1-4]\.\d|Public domain)$/;
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const get = async (u, opts = {}) => {
  for (let t = 0; ; t += 1) {
    const r = await fetch(u, { ...opts, headers: { 'User-Agent': 'photo-credit-script/1.0', ...opts.headers }, signal: AbortSignal.timeout(60000) }).catch(() => null);
    if (r?.ok) return r;
    if (t === 4) throw new Error(`${r?.status ?? 'no answer'} ${u.slice(0, 120)}`);
    await wait(3000 * (t + 1));   // Commons asks fast callers to slow down (429)
  }
};
const text = (h) => String(h ?? '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

const j = await (await get('https://commons.wikimedia.org/w/api.php', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', titles: Object.values(PICKS).map((p) => `File:${p[0]}`).join('|'), prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: '1280', iiextmetadatafilter: 'LicenseShortName|Artist' }) })).json();
const of = Object.fromEntries(j.query.pages.map((p) => [p.title.slice(5).normalize('NFC'), p.imageinfo?.[0]]));
mkdirSync(`${ROOT}public/chatal`, { recursive: true });
const photos = {};
for (const [id, [file, bn, en, cut]] of Object.entries(PICKS)) {
  const im = of[file.normalize('NFC')], licence = text(im?.extmetadata?.LicenseShortName?.value);
  if (!im || !OPEN.test(licence)) throw new Error(`${id}: ${file} is now "${licence || 'missing'}"`);   // read again every run, never assumed
  const out = `${ROOT}public/chatal/${id}.webp`;
  if (!existsSync(out)) { const whole = Buffer.from(await (await get(im.thumburl)).arrayBuffer()), m = await sharp(whole).metadata(), top = Math.round(m.height * (cut ?? 0));
    await sharp(whole).extract({ left: 0, top, width: m.width, height: m.height - top }).resize(960, 960, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 76 }).toFile(out); await wait(400); }
  const { width, height } = await sharp(out).metadata();
  photos[id] = { bn, en, w: width, h: height, author: text(im.extmetadata.Artist?.value).slice(0, 80), licence, page: im.descriptionurl };
}
writeFileSync(`${ROOT}src/data/media/chatal_photos.json`, `${JSON.stringify({ source: 'Wikimedia Commons', fetched: new Date().toISOString().slice(0, 10), note: 'Illustrations for sample posts. The people in them did not write the posts. Made smaller (the threshing photo also cropped); nothing else was changed.', photos }, null, 1)}\n`);
console.log(Object.keys(photos).length, 'photos');
