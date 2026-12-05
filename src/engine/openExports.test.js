import test from 'node:test';
import assert from 'node:assert/strict';
import { polygonFrom } from './landgeom.js';
import {
  FIBOA_VERSION,
  STAC_VERSION,
  toFiboaGeoJSON,
  toFiboaFeatureCollection,
  toStacItem,
  toStacCollection,
  toAdaptCropOperation,
  mapAgrovocUri,
} from './openExports.js';

const sampleParcel = (source = 'drawn', checked = false) => ({
  id: 'godagari-p1',
  name: { bn: 'উত্তর মাঠ', en: 'North plot' },
  boundary: {
    source,
    checked,
    at: '2026-11-20T05:00:00Z',
    ...polygonFrom([
      [24.4600, 88.3300],
      [24.4600, 88.3310],
      [24.4610, 88.3310],
      [24.4610, 88.3300],
    ]),
  },
});

test('toFiboaGeoJSON exports fiboa v0.2.0 Feature with geodesic area and non-cadastral notice', () => {
  const f = toFiboaGeoJSON(sampleParcel('drawn', false), { crop: 'boro' });
  assert.equal(f.type, 'Feature');
  assert.equal(f.id, 'godagari-p1');
  assert.equal(f.properties.fiboa_version, FIBOA_VERSION);
  assert.equal(f.properties.determination_method, 'auto-imagery');
  assert.equal(f.properties['agros:non_cadastral'], true);
  assert.ok(f.properties.area > 1.0 && f.properties.area < 1.3); // ~1.12 ha
  assert.equal(f.properties['agros:crop_agrovoc_uri'], 'https://aims.fao.org/aos/agrovoc/c_6599');

  const surveyed = toFiboaGeoJSON(sampleParcel('survey', true));
  assert.equal(surveyed.properties['agros:non_cadastral'], false);
  assert.equal(surveyed.properties.determination_method, 'survey');
  assert.equal(surveyed.properties['agros:provenance'], 'RECORD');

  const demoSample = toFiboaGeoJSON(sampleParcel('sample', false));
  assert.equal(demoSample.properties['agros:provenance'], 'DEMO');
  assert.equal(demoSample.properties['agros:non_cadastral'], true);

  const fc = toFiboaFeatureCollection([sampleParcel('drawn'), { id: 'empty' }]);
  assert.equal(fc.type, 'FeatureCollection');
  assert.equal(fc.features.length, 1);
  assert.equal(toFiboaGeoJSON({ id: 'none' }), null);
});

test('toStacItem & toStacCollection export valid STAC v1.0.0 with [minLon, minLat, maxLon, maxLat] bbox', () => {
  const item = toStacItem(sampleParcel('gps'), { crop: 'wheat', s2CloudPct: 12, s1FallbackUsed: false });
  assert.equal(item.stac_version, STAC_VERSION);
  assert.equal(item.type, 'Feature');
  assert.deepEqual(item.bbox, [88.33, 24.46, 88.331, 24.461]);
  assert.equal(item.properties['proj:epsg'], 4326);
  assert.equal(item.properties['eo:cloud_cover'], 12);
  assert.equal(item.properties['agros:crop_agrovoc_uri'], 'https://aims.fao.org/aos/agrovoc/c_8373');

  const item2 = toStacItem({
    id: 'dacope-p2',
    geometry: polygonFrom([
      [22.570, 89.510],
      [22.570, 89.512],
      [22.572, 89.512],
      [22.572, 89.510],
    ]),
  }, { datetime: '2026-12-01T00:00:00Z' });

  const col = toStacCollection([item, item2]);
  assert.equal(col.type, 'Collection');
  assert.equal(col.stac_version, STAC_VERSION);
  assert.deepEqual(col.extent.spatial.bbox, [[88.33, 22.57, 89.512, 24.461]]);
  assert.equal(col.summaries.item_count, 2);
  assert.equal(col.links.filter((l) => l.rel === 'item').length, 2);

  // Empty collection falls back cleanly to Bangladesh bbox
  const emptyCol = toStacCollection([]);
  assert.equal(emptyCol.summaries.item_count, 0);
  assert.equal(emptyCol.extent.spatial.bbox[0].length, 4);
});

test('toAdaptCropOperation & mapAgrovocUri map crops, inputs, practices, and unknown terms safely', () => {
  const op = toAdaptCropOperation({
    id: 'op-urea-1',
    fieldId: 'godagari-p1',
    operationType: 'fertilizing',
    crop: 'boro',
    productName: 'urea',
    rateValue: 65,
    rateUnit: 'kg/ha',
    areaHa: 0.5,
  });
  assert.equal(op.$type, 'CropOperation');
  assert.equal(op.OperationType, 'Fertilizing');
  assert.equal(op.Crop.AgrovocUri, 'https://aims.fao.org/aos/agrovoc/c_6599');
  assert.equal(op.ProductApplications[0].AgrovocUri, 'https://aims.fao.org/aos/agrovoc/c_8106');
  assert.equal(op.ProductApplications[0].Rate.Value, 65);

  const awd = toAdaptCropOperation({ operationType: 'awd_drainage', crop: 'boro', productName: 'AWD' });
  assert.equal(awd.OperationType, 'Irrigating');
  assert.equal(awd.ProductApplications[0].AgrovocUri, 'https://aims.fao.org/aos/agrovoc/c_3954');

  const hit = mapAgrovocUri('salinity');
  assert.equal(hit.found, true);
  assert.equal(hit.conceptId, 'c_6750');

  const miss = mapAgrovocUri('nonexistent_crop_xyz');
  assert.equal(miss.found, false);
  assert.equal(miss.uri, null);
});
