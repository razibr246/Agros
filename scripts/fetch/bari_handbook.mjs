// BARI's Krishi Projukti Hatboi (কৃষি প্রযুক্তি হাতবই), 6th edition: checks that every step and cause in BOOK_REMEDIES
// (src/data/knowledge/disease_remedies.js, the app's own words) is in the book's passage for that same problem.
// The book is scanned page images in PDFs linked from HANDBOOK.url, with no text layer and no stated licence, so neither
// the pages nor the read text is in the repo. The check needs .cache/bari_handbook/book.json: { "p/<chapter>/x-….png":
// { c: confidence, t: text } }, made on 23 Dec 2026 with `pdfimages -png` on each chapter's PDF and tesseract.js (`ben`).
// Machine-read text has spelling slips; the passages used here were read by eye as well. Run: node scripts/fetch/bari_handbook.mjs
import fs from 'node:fs';
import path from 'node:path';
import { BOOK_REMEDIES, STEPS, HANDBOOK } from '../../src/data/knowledge/disease_remedies.js';

const FILE = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../.cache/bari_handbook/book.json');
if (!fs.existsSync(FILE)) { console.error(`No read text at ${FILE}. Get the PDFs from ${HANDBOOK.url} and read them first (see the header).`); process.exit(1); }
const nfc = (x) => x.normalize('NFC'), rx = (r) => new RegExp(nfc(r.source), 'u');
const book = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const text = (scans) => nfc(scans.map((s) => Object.entries(book).find(([k]) => k.includes(`/${s}-`))?.[1]?.t ?? '').join(' ')).replace(/\s+/g, ' ');

// where each passage is: the scans it is on, the words it starts with, and the words of the next problem on the page
const TIKKA = [['oil/x-053'], /চীনাবাদামের পাতার দাগ/];
const AT = {
  'wheat/spot_blotch': [['cereal/x-027', 'cereal/x-028'], /গমের পাতার দাগ রোগ/, /গমের গোড়া পচা/],
  'wheat/brown_rust': [['cereal/x-027'], /গমের পাতার মরিচা/, /গমের পাতার দাগ/],
  'wheat/smut': [['cereal/x-029'], /গমের আলগা ঝুল/],
  'maize/leaf_blight': [['cereal/x-090'], /ভুট্টার পাতা ঝলসানো/],
  'lentil/rust': [['pulse/x-021'], /মসুরের মরিচা/],
  'blackgram/cercospora_leaf_spot': [['pulse/x-050'], /মাসকলাইয়ের পাতার দাগ/, /পাউডারি মিলডিউ/],
  'blackgram/yellow_mosaic': [['pulse/x-051'], /মাসকলাইয়ের হলদে মোজাইক/],
  'mustard/alternaria': [['oil/x-023'], /সরিষার পাতা ঝলসানো/],
  'groundnut/early_leaf_spot': TIKKA, 'groundnut/late_leaf_spot': TIKKA,
  'groundnut/rust': [['oil/x-054'], /চীনাবাদামের মরিচা/],
  'potato/late_blight': [['tuber/x-049'], /নাবী ধ্বসা/],
  'potatotuber/common_scab': [['tuber/x-051', 'tuber/x-052'], /স্্রপ্টোমাইসিস|দাদ রোগে/, /কাটা আলু পচা/],
  'potatotuber/black_scurf': [['tuber/x-053'], /স্কার্ফ/],
  'potatotuber/soft_rot': [['tuber/x-055'], /এ রোগ দেখা দেয়/],
  'potatotuber/blackleg': [['tuber/x-055'], /এ রোগ দেখা দেয়/],
  'potatotuber/brown_rot': [['tuber/x-056'], /ব্যাকটেরিয়া জনিত ঢলে/],
  'potatotuber/dry_rot': [['tuber/x-057'], /শুকনো পচা/],
  'eggplant/phomopsis_blight': [['veg/x-060', 'veg/x-061'], /ফমপসি/, /ঢলেপড়া/],
  'eggplant/wilt': [['veg/x-061'], /ঢলেপড়া/, /গুচ্ছপাতা/],
  'guava/anthracnose': [['fruit1/x-054', 'fruit1/x-055'], /পেয়ারার এ্যান|এ্যানথাকনোজ|এ্যানপ্রাকনোজ/, /উই[নস].{0,2}ট বা ঢলে/],
  'banana/panama_wilt': [['fruit1/x-034'], /কলার পানামা/, /সিগাটোকা/],
  'lemon/citrus_canker': [['fruit1/x-093'], /ক্যাঙ্কার/],
};
const KIND = { fungus: /ছত্রাক/, bacterium: /ব্যাকটেরিয়া/, virus: /ভাইরাস/ };
const bad = []; let steps = 0, n = 0;
for (const [crop, g] of Object.entries(BOOK_REMEDIES)) for (const [id, r] of Object.entries(g)) {
  const key = `${crop}/${id}`, at = AT[key]; n++;
  if (!at) { bad.push(`${key}: no place in the book given`); continue; }
  let t = text(at[0]); const from = t.search(rx(at[1]));
  if (from < 0) { bad.push(`${key}: passage not found`); continue; }
  t = t.slice(from); const end = at[2] ? t.slice(20).search(rx(at[2])) : -1; if (end > 0) t = t.slice(0, end + 20);
  for (const k of [...r.now, ...r.next]) { steps++; if (!STEPS[k] || !rx(STEPS[k].on).test(t)) bad.push(`${key}: "${k}" is not in the passage`); }
  if (r.kind && !rx(KIND[r.kind]).test(t)) bad.push(`${key}: the passage does not say ${r.kind}`);
}
console.log(`${Object.keys(book).length} pages read; ${n} problems used here with ${steps} steps; ${bad.length} not supported`);
bad.forEach((x) => console.log(' -', x));
if (bad.length) process.exitCode = 1;
