// GET /api/gps: is a solar storm spoiling GPS now? NASA's DONKI storm list, read with the server's NASA_API_KEY (never sent to the browser).
// Everyone gets the same answer, so it is kept 30 minutes here and at the CDN: a hall full of phones costs one NASA request.
import { stormReadings, gpsToday, LOOK_BACK_DAYS } from '../src/engine/gpsWeather.js';

const KEEP = 30 * 60000;
let kept = null; // { at, readings }
export const forget = () => { kept = null; };

export default async function handler(req, res, { fetcher = fetch, env = process.env, now = Date.now() } = {}) {
  if (!['GET', 'HEAD'].includes(req.method)) { res.setHeader('Allow', 'GET, HEAD'); return res.status(405).json({ error: 'method not allowed' }); }
  res.setHeader('Cache-Control', 'no-store');
  if (!kept || now - kept.at > KEEP) {
    if (!env.NASA_API_KEY) return res.status(503).json({ error: 'not set up' });
    const day = (t) => new Date(t).toISOString().slice(0, 10);
    try {
      const q = new URLSearchParams({ startDate: day(now - LOOK_BACK_DAYS * 86400000), endDate: day(now), api_key: env.NASA_API_KEY });
      const r = await fetcher(`https://api.nasa.gov/DONKI/GST?${q}`, { signal: AbortSignal.timeout(8000) });
      const text = r.ok ? (await r.text()).trim() : null;
      // DONKI answers a quiet spell with an empty body or an empty list.
      const readings = text === null ? null : stormReadings(text ? JSON.parse(text) : []);
      if (!readings) throw new Error('unreadable');
      kept = { at: now, readings };
    } catch { return res.status(502).json({ error: 'NASA did not answer' }); } // the reason is not passed on: it could hold the key
  }
  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=1800');
  return res.status(200).json({ ...gpsToday(kept.readings, now), checked: kept.at, source: 'NASA DONKI' });
}
