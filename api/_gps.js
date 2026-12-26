// GET /api/gps: is a solar storm spoiling GPS now? NASA's DONKI storm list, read with the server's NASA_API_KEY (never sent to the browser);
// when NASA does not answer (its gateway was down on 26 Dec 2026), NOAA's own Kp measurements, which need no key.
// Everyone gets the same answer, so it is kept 30 minutes here and at the CDN: a hall full of phones costs one NASA request.
import { stormReadings, noaaReadings, gpsToday, LOOK_BACK_DAYS } from '../src/engine/gpsWeather.js';

const KEEP = 30 * 60000;
let kept = null; // { at, readings, source }
export const forget = () => { kept = null; };

export default async function handler(req, res, { fetcher = fetch, env = process.env, now = Date.now() } = {}) {
  if (!['GET', 'HEAD'].includes(req.method)) { res.setHeader('Allow', 'GET, HEAD'); return res.status(405).json({ error: 'method not allowed' }); }
  res.setHeader('Cache-Control', 'no-store');
  if (!kept || now - kept.at > KEEP) {
    const read = async (url, how, ms) => { const r = await fetcher(url, { signal: AbortSignal.timeout(ms) }); return r.ok ? how((await r.text()).trim()) : null; };
    const day = (t) => new Date(t).toISOString().slice(0, 10);
    // DONKI answers a quiet spell with an empty body or an empty list. A reason is never passed on or logged: it could hold the key.
    const nasa = async () => {
      if (!env.NASA_API_KEY) return null;
      const q = new URLSearchParams({ startDate: day(now - LOOK_BACK_DAYS * 86400000), endDate: day(now), api_key: env.NASA_API_KEY });
      return read(`https://api.nasa.gov/DONKI/GST?${q}`, (t) => stormReadings(t ? JSON.parse(t) : []), 5000);
    };
    const noaa = async () => { const r = await read('https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json', (t) => noaaReadings(JSON.parse(t)), 6000); return r && now - r[0].t < 9 * 3600000 ? r : null; }; // an old measurement says nothing of today
    for (const [source, ask] of [['NASA DONKI', nasa], ['NOAA', noaa]]) {
      const readings = await ask().catch(() => null);
      if (readings) { kept = { at: now, readings, source }; break; }
    }
    if (!kept || kept.at !== now) return res.status(502).json({ error: 'NASA and NOAA did not answer' });
  }
  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=1800');
  return res.status(200).json({ ...gpsToday(kept.readings, now), checked: kept.at, source: kept.source });
}
