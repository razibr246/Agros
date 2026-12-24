// The ground of the national exchange's 3D map (components/exchange3d/): a satellite picture of the whole country that
// ships with the app, so the map is never an empty background when the live satellite tiles are slow or offline.
//   node scripts/build/build_exchange_ground.mjs
// Picture: Sentinel-2 cloudless 2016 by EOX (https://cloudless.eox.at; contains modified Copernicus Sentinel data 2016),
// CC BY 4.0. The 2017 mosaic has no land here, and the 2018 and later mosaics are non-commercial: do not switch to them.
// Night: NASA Black Marble (Suomi NPP VIIRS, 2016 composite) from NASA GIBS, public domain: where the lights really are.
// Outline: geoBoundaries BGD ADM0 (CC0). It only dims the neighbouring land on the country view; it is not a survey line.
// Output: public/geo/bd_ground.webp, bd_night.webp, bd_outline.json
import { mkdirSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const Z = 9, PX = 256, W = 87.2, E = 93.4, S = 20.2, N = 27.0; // zoom 9: about 280 m a pixel
const OUT = new URL('../../public/geo/', import.meta.url);
const UA = { 'user-agent': 'map-build-script' };
const tx = (lon) => ((lon + 180) / 360) * 2 ** Z;
const ty = (lat) => ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * 2 ** Z;

// stitches the tiles that cover the box and cuts it out exactly
async function sheet(z, url) {
  const k = 2 ** (z - Z), at = { l: tx(W) * k, r: tx(E) * k, t: ty(N) * k, b: ty(S) * k };
  const x0 = Math.floor(at.l), x1 = Math.floor(at.r), y0 = Math.floor(at.t), y1 = Math.floor(at.b), jobs = [], parts = [];
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) jobs.push([x, y]);
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (jobs.length) {
      const [x, y] = jobs.pop(), r = await fetch(url(z, x, y), { headers: UA });
      if (!r.ok) throw new Error(`tile ${z}/${x}/${y}: ${r.status}`);
      parts.push({ input: Buffer.from(await r.arrayBuffer()), left: (x - x0) * PX, top: (y - y0) * PX });
    }
  }));
  const all = await sharp({ create: { width: (x1 - x0 + 1) * PX, height: (y1 - y0 + 1) * PX, channels: 3, background: '#0b2233' } }).composite(parts).png().toBuffer();
  const px = (v) => Math.round(v * PX);
  return sharp(all).extract({ left: px(at.l - x0), top: px(at.t - y0), width: px(at.r - at.l), height: px(at.b - at.t) });
}
mkdirSync(OUT, { recursive: true });
const file = (n) => new URL(n, OUT).pathname;
const [day, night] = await Promise.all([
  sheet(Z, (z, x, y) => `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/${z}/${y}/${x}.jpg`),
  sheet(8, (z, x, y) => `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/${z}/${y}/${x}.png`),
]);
const info = await day.webp({ quality: 74, effort: 6 }).toFile(file('bd_ground.webp'));
// the night picture keeps only its lights: the dark blue land becomes transparent
{
  const { data, info: i } = await night.removeAlpha().raw().toBuffer({ resolveWithObject: true }), out = Buffer.alloc(i.width * i.height * 4);
  for (let p = 0, q = 0; p < data.length; p += 3, q += 4) {
    const light = Math.max(0, Math.min(1, (data[p] - 42) / 150)); // red is near zero on unlit land and water
    out[q] = 255; out[q + 1] = 188 + 50 * light; out[q + 2] = 104 + 110 * light; out[q + 3] = 255 * light ** 0.8;
  }
  const n = await sharp(out, { raw: { width: i.width, height: i.height, channels: 4 } }).webp({ quality: 80, alphaQuality: 90 }).toFile(file('bd_night.webp'));
  console.log(`bd_night.webp ${n.width}x${n.height} ${(n.size / 1024).toFixed(0)} KB`);
}

const meta = await (await fetch('https://www.geoboundaries.org/api/current/gbOpen/BGD/ADM0/', { headers: UA })).json();
const gj = await (await fetch(meta.gjDownloadURL, { headers: UA })).json();
const g = gj.features[0].geometry, polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
const rings = polys.map((p) => p[0].map(([lo, la]) => [+lo.toFixed(4), +la.toFixed(4)])).filter((r) => r.length > 3);
writeFileSync(new URL('bd_outline.json', OUT), JSON.stringify({
  source: `geoBoundaries ${meta.boundaryID}`, licence: meta.boundaryLicense, note: 'For dimming the map outside the country only; not a survey line.', rings,
}));
console.log(`bd_ground.webp ${info.width}x${info.height} ${(info.size / 1024).toFixed(0)} KB; outline ${rings.length} rings, ${rings.flat().length} points`);
