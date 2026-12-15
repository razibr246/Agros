// The public gallery's paddy photo: ripening golden paddy with no people in it (it replaced the harvest scene with
// farmers on 14 Dec 2026). One freely licensed Wikimedia Commons photo, fetched at full size and written as 900 / 1600 /
// 2400 / 3200 px WebP to src/assets/images/golden-paddy-*.webp. Its credit is in src/assets/images/index.js
// (goldenPaddy.credit) and on the Photo credits page. Run: npm run photos:paddy
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'src/assets/images');
const UA = { 'User-Agent': 'AgrosPhotos/1.0 (open-source farm app; build script)' };
export const FILE = 'File:Ripened paddy.jpg';
const WIDTHS = [900, 1600, 2400, 3200];

const api = `https://commons.wikimedia.org/w/api.php?action=query&format=json&titles=${encodeURIComponent(FILE)}&prop=imageinfo&iiprop=url|size|extmetadata`;
const info = Object.values((await (await fetch(api, { headers: UA })).json()).query.pages)[0].imageinfo[0];
const licence = info.extmetadata.LicenseShortName?.value ?? '';
if (!/^(CC0|Public domain|CC BY(-SA)? [0-9.]+)/i.test(licence)) throw new Error(`licence not allowed: ${licence}`);
const buf = Buffer.from(await (await fetch(info.url, { headers: UA })).arrayBuffer());
for (const w of WIDTHS) {
  const out = path.join(OUT, `golden-paddy-${w}.webp`);
  const meta = await sharp(buf).rotate().resize({ width: w }).webp({ quality: 86 }).toFile(out);
  console.log(path.relative(ROOT, out), `${meta.width}×${meta.height}`);
}
console.log('licence', licence, '· author', info.extmetadata.Artist?.value.replace(/<[^>]+>/g, '').trim());
