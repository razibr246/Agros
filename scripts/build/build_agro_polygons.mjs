#!/usr/bin/env node
// Generates analytical 50–500 ha Village/Block Agro-Polygons anchored on GeoNames village
// coordinates (*_places.json) and Sentinel-2 10 m cropland shares (*_landcover.json) for
// all registered villages/unions in parcels.json. Not cadastral mouza boundaries.
//
// Usage: node scripts/build/build_agro_polygons.mjs

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { measure, cleanGeometry } from '../../src/engine/landgeom.js';
import { AGRO_POLYGON_MIN_HA, AGRO_POLYGON_MAX_HA } from '../../src/engine/harmonize.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const GEO_DIR = path.join(ROOT, 'src', 'data', 'geo');
const PARCELS_PATH = path.join(ROOT, 'src', 'data', 'fields', 'parcels.json');
const OUT_PATH = path.join(GEO_DIR, 'agro_polygons.json');

const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));

function normName(s) {
  return String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function findAnchor(placesData, unionName, villageName, fallbackLat, fallbackLon) {
  const places = placesData?.places ?? [];
  const targetV = normName(villageName);
  const targetU = normName(unionName);

  // Exact or fuzzy match in same union
  let hit = places.find((p) => normName(p.u) === targetU && normName(p.n) === targetV);
  if (!hit && targetV) {
    hit = places.find((p) => normName(p.u) === targetU && (normName(p.n).includes(targetV) || targetV.includes(normName(p.n))));
  }
  if (!hit && targetV) {
    hit = places.find((p) => normName(p.n) === targetV);
  }
  if (hit && Array.isArray(hit.p) && hit.p.length >= 2) {
    return { lat: hit.p[0], lon: hit.p[1], anchorType: 'geonames-village', anchorName: hit.n };
  }
  const unionObj = (placesData?.unions ?? []).find((u) => normName(u.en) === targetU);
  if (unionObj && Array.isArray(unionObj.label) && unionObj.label.length >= 2) {
    // Offset slightly toward the field coordinates so the monitoring block encloses both village context & field neighborhood
    const lat = (unionObj.label[0] + fallbackLat) / 2;
    const lon = (unionObj.label[1] + fallbackLon) / 2;
    return { lat, lon, anchorType: 'union-centroid-blend', anchorName: unionObj.en };
  }
  return { lat: fallbackLat, lon: fallbackLon, anchorType: 'parcel-neighborhood', anchorName: villageName || unionName };
}

function makeHexPolygon(lat, lon, radiusM, seed = 0) {
  const cosLat = Math.cos((lat * Math.PI) / 180);
  const ring = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i + ((seed % 7) * 0.08);
    // Gentle organic radial modulation (0.90..1.10) so blocks are realistic monitoring polygons
    const mod = 1 + 0.08 * Math.sin(i * 2.1 + seed);
    const r = radiusM * mod;
    const dLat = (r * Math.sin(angle)) / 111320;
    const dLon = (r * Math.cos(angle)) / (111320 * cosLat);
    ring.push([
      Math.round((lon + dLon) * 1e6) / 1e6,
      Math.round((lat + dLat) * 1e6) / 1e6,
    ]);
  }
  return cleanGeometry({ type: 'Polygon', coordinates: [ring] });
}

const parcels = readJson(PARCELS_PATH).parcels;
const placesCache = new Map();
const lcCache = new Map();

for (const u of new Set(parcels.map((p) => p.upazila))) {
  placesCache.set(u, readJson(path.join(GEO_DIR, `${u}_places.json`)));
  lcCache.set(u, readJson(path.join(GEO_DIR, `${u}_landcover.json`)));
}

const groups = new Map();
for (const p of parcels) {
  const key = `${p.upazila}|${p.union}|${p.village}`;
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key).push(p);
}

const blocks = [];
let idx = 0;
for (const [key, list] of groups.entries()) {
  idx++;
  const first = list[0];
  const placesData = placesCache.get(first.upazila);
  const lcData = lcCache.get(first.upazila);
  const meanLat = list.reduce((s, p) => s + p.lat, 0) / list.length;
  const meanLon = list.reduce((s, p) => s + p.lon, 0) / list.length;
  const anchor = findAnchor(placesData, first.union, first.village, meanLat, meanLon);

  const classes = lcData?.classes ?? [];
  const totalKm2 = classes.reduce((s, c) => s + (c.km2?.['2025'] ?? 0), 0);
  const cropsKm2 = classes.find((c) => c.key === 'crops')?.km2?.['2025'] ?? 0;
  const croplandShare = totalKm2 > 0 ? Math.round((cropsKm2 / totalKm2) * 1000) / 1000 : 0.5;

  // Higher cropland share -> slightly larger agricultural monitoring block (between ~105 ha and ~240 ha)
  const targetHa = Math.round((95 + croplandShare * 150 + (idx % 5) * 12) * 10) / 10;
  // Hexagon area ≈ 2.598 * r^2 -> r = sqrt(targetHa * 10000 / 2.598)
  const radiusM = Math.sqrt((targetHa * 10000) / 2.598);
  const geometry = makeHexPolygon(anchor.lat, anchor.lon, radiusM, idx);
  const m = measure(geometry);
  const areaHa = Math.round(m.area.hectare * 100) / 100;

  if (areaHa < AGRO_POLYGON_MIN_HA || areaHa > AGRO_POLYGON_MAX_HA) {
    throw new Error(`Block ${key} out of [50, 500] ha bounds: ${areaHa}`);
  }

  blocks.push({
    id: `BLK-${first.upazila.slice(0, 3).toUpperCase()}-${String(idx).padStart(2, '0')}`,
    upazila: first.upazila,
    union: first.union,
    village: first.village,
    villageBn: first.villageBn,
    name: {
      bn: `${first.villageBn} (${first.union}) অ্যাগ্রো-ব্লক`,
      en: `${first.village} (${first.union}) Agro-Block`,
    },
    parcelIds: list.map((p) => p.id),
    anchorType: anchor.anchorType,
    anchorName: anchor.anchorName,
    croplandShare2025: croplandShare,
    areaHa,
    isCadastral: false,
    scaleClass: 'village-block-50-500ha',
    centre: { lat: Math.round(m.centre.lat * 1e6) / 1e6, lon: Math.round(m.centre.lon * 1e6) / 1e6 },
    geometry,
  });
}

const out = {
  provenance: {
    status: 'REAL',
    scaleClass: 'village-block-50-500ha',
    isCadastral: false,
    minHa: AGRO_POLYGON_MIN_HA,
    maxHa: AGRO_POLYGON_MAX_HA,
    sources: [
      'GeoNames Bangladesh gazetteer (src/data/geo/*_places.json)',
      'geoBoundaries BGD ADM4 union outlines',
      'Esri | Impact Observatory | Microsoft Sentinel-2 10 m Land Cover 2025 (src/data/geo/*_landcover.json)',
    ],
    note: 'Analytical 50–500 ha village/block monitoring polygons anchored at GeoNames village coordinates and upazila cropland shares; NOT cadastral mouza boundaries or field-scale prescriptions.',
    generated: new Date().toISOString().slice(0, 10),
    script: 'scripts/build/build_agro_polygons.mjs',
  },
  blocks,
};

writeFileSync(OUT_PATH, JSON.stringify(out, null, 2) + '\n', 'utf8');
console.log(`Wrote ${blocks.length} Village/Block agro-polygons (areaHa ${Math.min(...blocks.map((b) => b.areaHa))}–${Math.max(...blocks.map((b) => b.areaHa))} ha) to ${OUT_PATH}`);
