// Pure Google Maps Platform URLs (v1) & coordinate formatting helpers for Agros maps.
// Uses official Maps URLs v1 (no deprecated endpoints) and includes gmp_git_agentskills_v1 attribution metadata.

import { bnDigits } from './dates.js';

export const GMP_ATTRIBUTION_ID = 'gmp_git_agentskills_v1';
export const GMP_TERMS_URL = 'https://cloud.google.com/maps-platform/terms?utm_campaign=gmp_git_agentskills_v1';

export function isValidCoord(lat, lon) {
  return Number.isFinite(Number(lat)) && Number.isFinite(Number(lon))
    && Math.abs(Number(lat)) <= 90 && Math.abs(Number(lon)) <= 180;
}

export function formatCoordPair(lat, lon, lang = 'en', dp = 4) {
  if (!isValidCoord(lat, lon)) return '';
  const la = Number(lat).toFixed(dp);
  const lo = Number(lon).toFixed(dp);
  const raw = `${la}, ${lo}`;
  return lang === 'bn' ? bnDigits(raw) : raw;
}

export function googleMapViewUrl({ lat, lon, zoom = 16, basemap = 'satellite' } = {}) {
  if (!isValidCoord(lat, lon)) return 'https://www.google.com/maps';
  const z = Math.max(3, Math.min(21, Math.round(Number(zoom) || 16)));
  const bm = ['roadmap', 'satellite', 'terrain'].includes(basemap) ? basemap : 'satellite';
  return `https://www.google.com/maps/@?api=1&map_action=map&center=${Number(lat).toFixed(6)},${Number(lon).toFixed(6)}&zoom=${z}&basemap=${bm}`;
}

export function googleDirectionsUrl({ originLat, originLon, destLat, destLon, travelMode = 'driving' } = {}) {
  if (!isValidCoord(originLat, originLon) || !isValidCoord(destLat, destLon)) {
    return 'https://www.google.com/maps';
  }
  const mode = ['driving', 'walking', 'bicycling', 'transit'].includes(travelMode) ? travelMode : 'driving';
  return `https://www.google.com/maps/dir/?api=1&origin=${Number(originLat).toFixed(6)},${Number(originLon).toFixed(6)}&destination=${Number(destLat).toFixed(6)},${Number(destLon).toFixed(6)}&travelmode=${mode}`;
}
