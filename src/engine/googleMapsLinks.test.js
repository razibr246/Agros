import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GMP_ATTRIBUTION_ID,
  isValidCoord,
  formatCoordPair,
  googleMapViewUrl,
  googleDirectionsUrl,
} from './googleMapsLinks.js';

test('googleMapsLinks builds valid Maps URLs v1 and Bangla/English coords', () => {
  assert.equal(GMP_ATTRIBUTION_ID, 'gmp_git_agentskills_v1');
  assert.equal(isValidCoord(24.467, 88.331), true);
  assert.equal(isValidCoord(999, 88), false);

  assert.equal(formatCoordPair(24.4671, 88.3312, 'en'), '24.4671, 88.3312');
  assert.equal(formatCoordPair(24.4671, 88.3312, 'bn'), '২৪.৪৬৭১, ৮৮.৩৩১২');

  const view = googleMapViewUrl({ lat: 24.467, lon: 88.331, zoom: 17, basemap: 'satellite' });
  assert.equal(view, 'https://www.google.com/maps/@?api=1&map_action=map&center=24.467000,88.331000&zoom=17&basemap=satellite');

  const dir = googleDirectionsUrl({ originLat: 24.467, originLon: 88.331, destLat: 23.8103, destLon: 90.4125 });
  assert.equal(dir, 'https://www.google.com/maps/dir/?api=1&origin=24.467000,88.331000&destination=23.810300,90.412500&travelmode=driving');
});
