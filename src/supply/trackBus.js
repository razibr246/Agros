// How a driver's GPS fixes reach the farmer's or buyer's screen, as they arrive. In this build the fixes travel inside
// one browser: kept in localStorage (so a reload keeps the trail) and announced on a BroadcastChannel, with the
// `storage` event as a fallback, so the driver app (/driver) and the customer's page in another tab update within a
// second. The live map between two phones is another path: trips agreed between two checked
// accounts go through api/_track.js (supply/useLiveTrip.js).
// The phone shares only while the trip is live (engine/truckTracking.js mayShare) and only after the driver turns it on.
import { STORAGE_PREFIX } from '../config/brand';

const KEY = (id) => `${STORAGE_PREFIX}:track:${id}`;
const KEEP = 400;
let channel = null;
const chan = () => {
  if (channel || typeof BroadcastChannel === 'undefined') return channel;
  channel = new BroadcastChannel(`${STORAGE_PREFIX}:track`);
  return channel;
};

// A BroadcastChannel does not echo to its own tab, so this tab hears its own news through a window event.
const LOCAL = 'agros-trip-bus';
const local = (data) => { try { window.dispatchEvent(new CustomEvent(LOCAL, { detail: data })); } catch { /* */ } };
function listen(c, onMsg) {
  const onLocal = (e) => onMsg({ data: e.detail });
  c?.addEventListener('message', onMsg);
  window.addEventListener(LOCAL, onLocal);
  return () => { c?.removeEventListener('message', onMsg); window.removeEventListener(LOCAL, onLocal); };
}

export function readFixes(bookingId) {
  try { return JSON.parse(localStorage.getItem(KEY(bookingId)) ?? '[]'); } catch { return []; }
}

export function publishFix(bookingId, fix) {
  const all = [...readFixes(bookingId), fix].slice(-KEEP);
  try { localStorage.setItem(KEY(bookingId), JSON.stringify(all)); } catch { /* storage full: still announce it */ }
  chan()?.postMessage({ bookingId, fix });
  local({ bookingId, fix });
}

export function clearFixes(bookingId) {
  try { localStorage.removeItem(KEY(bookingId)); } catch { /* */ }
}

// cb(fix) for every new fix of this booking, from this tab or another. Returns the unsubscribe.
export function subscribeFixes(bookingId, cb) {
  const c = chan();
  const onMsg = (e) => { if (e.data?.bookingId === bookingId && e.data.fix) cb(e.data.fix); };
  const onStorage = (e) => {
    if (e.key !== KEY(bookingId) || c) return; // the channel already told us
    try { const last = JSON.parse(e.newValue ?? '[]').at(-1); if (last) cb(last); } catch { /* */ }
  };
  const off = listen(c, onMsg);
  window.addEventListener('storage', onStorage);
  return () => { off(); window.removeEventListener('storage', onStorage); };
}

// The driver's phone: watch the GPS and publish each fix. Returns stop(). onError(message) for a refused permission.
export function shareLocation(bookingId, { onFix, onError } = {}) {
  if (typeof navigator === 'undefined' || !navigator.geolocation) { onError?.('no-gps'); return () => {}; }
  let wake = null;
  navigator.wakeLock?.request?.('screen').then((w) => { wake = w; }, () => {});
  const id = navigator.geolocation.watchPosition(
    (pos) => {
      const fix = { at: new Date(pos.timestamp || Date.now()).toISOString(), lat: pos.coords.latitude, lon: pos.coords.longitude, accuracyM: Math.round(pos.coords.accuracy), source: 'gps' };
      publishFix(bookingId, fix);
      onFix?.(fix);
    },
    (err) => onError?.(err.code === 1 ? 'denied' : err.code === 3 ? 'timeout' : 'unavailable'),
    { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 },
  );
  return () => { navigator.geolocation.clearWatch(id); wake?.release?.().catch(() => {}); };
}

// ---- trip messages (engine/tripTalk.js), on the same channel and with the same limits ----
const TALK = (id) => `${STORAGE_PREFIX}:talk:${id}`;
const READ = (id, me) => `${STORAGE_PREFIX}:talk-read:${id}:${me}`;

export function readTalk(bookingId) {
  try { return JSON.parse(localStorage.getItem(TALK(bookingId)) ?? '[]'); } catch { return []; }
}

export function publishTalk(bookingId, msg) {
  const all = [...readTalk(bookingId).filter((m) => m.id !== msg.id), msg].slice(-200);
  try { localStorage.setItem(TALK(bookingId), JSON.stringify(all)); } catch { /* */ }
  chan()?.postMessage({ bookingId, talk: msg });
  local({ bookingId, talk: msg });
}

export function subscribeTalk(bookingId, cb) {
  const c = chan();
  const onMsg = (e) => { if (e.data?.bookingId === bookingId && e.data.talk) cb(e.data.talk); };
  const onStorage = (e) => { if (e.key === TALK(bookingId) && !c) { try { const last = JSON.parse(e.newValue ?? '[]').at(-1); if (last) cb(last); } catch { /* */ } } };
  const off = listen(c, onMsg);
  window.addEventListener('storage', onStorage);
  return () => { off(); window.removeEventListener('storage', onStorage); };
}

export const readAt = (bookingId, me) => { try { return localStorage.getItem(READ(bookingId, me)); } catch { return null; } };
export const markRead = (bookingId, me, at) => { try { localStorage.setItem(READ(bookingId, me), at); } catch { /* */ } };
