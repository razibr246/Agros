// Open-standards agricultural & geospatial export builders for Agros:
//   - fiboa (Field Boundaries for Agriculture, v0.2.0) GeoJSON Feature & FeatureCollection
//   - STAC Item & Collection (v1.0.0) with WGS84 [minLon, minLat, maxLon, maxLat] bbox
//   - AgGateway ADAPT CropOperation JSON builder
//   - FAO AGROVOC SKOS Linked Open Data URI mapper
//
// Reuses src/engine/landgeom.js read-only for geodesic area, perimeter, and clean GeoJSON polygons.
// Pure, deterministic, no React, no network.

import { boundaryOf, cleanGeometry, measure, boundaryStatus } from './landgeom.js';

export const FIBOA_VERSION = '0.2.0';
export const STAC_VERSION = '1.0.0';
export const AGROVOC_BASE = 'https://aims.fao.org/aos/agrovoc/';

export const AGROVOC_CONCEPTS = {
  rice: { id: 'c_6599', en: 'rice (Oryza sativa)', bn: 'ধান', category: 'crop' },
  boro: { id: 'c_6599', en: 'rice (Boro season)', bn: 'বোরো ধান', category: 'crop' },
  aman: { id: 'c_6599', en: 'rice (Aman season)', bn: 'আমন ধান', category: 'crop' },
  aus: { id: 'c_6599', en: 'rice (Aus season)', bn: 'আউশ ধান', category: 'crop' },
  wheat: { id: 'c_8373', en: 'wheat (Triticum aestivum)', bn: 'গম', category: 'crop' },
  maize: { id: 'c_12332', en: 'maize (Zea mays)', bn: 'ভুট্টা', category: 'crop' },
  mustard: { id: 'c_5022', en: 'mustard (Brassica)', bn: 'সরিষা', category: 'crop' },
  lentil: { id: 'c_4268', en: 'lentil (Lens culinaris)', bn: 'মসুর ডাল', category: 'crop' },
  tomato: { id: 'c_7806', en: 'tomato (Solanum lycopersicum)', bn: 'টমেটো', category: 'crop' },
  potato: { id: 'c_6139', en: 'potato (Solanum tuberosum)', bn: 'আলু', category: 'crop' },
  irrigation: { id: 'c_3954', en: 'irrigation', bn: 'সেচ', category: 'practice' },
  awd: { id: 'c_3954', en: 'alternate wetting and drying irrigation', bn: 'পর্যায়ক্রমে ভেজানো ও শুকানো (AWD) সেচ', category: 'practice' },
  fertilizer: { id: 'c_2867', en: 'fertilizers', bn: 'সার', category: 'input' },
  urea: { id: 'c_8106', en: 'urea', bn: 'ইউরিয়া', category: 'input' },
  dap: { id: 'c_2867', en: 'diammonium phosphate fertilizer', bn: 'ডিএপি সার', category: 'input' },
  pesticide: { id: 'c_5734', en: 'pesticides', bn: 'বালাইনাশক', category: 'input' },
  salinity: { id: 'c_6750', en: 'soil salinity', bn: 'মাটির লবণাক্ততা', category: 'hazard' },
  flood: { id: 'c_2979', en: 'floods', bn: 'বন্যা', category: 'hazard' },
  drought: { id: 'c_2393', en: 'drought', bn: 'খরা', category: 'hazard' },
  methane: { id: 'c_4776', en: 'methane', bn: 'মিথেন', category: 'emission' },
  soil_organic_carbon: { id: 'c_331288', en: 'soil organic matter / carbon', bn: 'মাটির জৈব কার্বন', category: 'soil' },
};

const DETERMINATION_METHOD_MAP = {
  survey: 'survey',
  gps: 'gps',
  file: 'import',
  drawn: 'auto-imagery',
  sample: 'demo-sample',
};

const round4 = (v) => Math.round(v * 10000) / 10000;
const round2 = (v) => Math.round(v * 100) / 100;

function resolveParcelGeometry(parcel) {
  const b = boundaryOf(parcel);
  if (b) {
    return {
      geometry: cleanGeometry(b),
      source: b.source,
      status: boundaryStatus(b),
      at: b.at ?? null,
    };
  }
  if (parcel?.geometry) {
    const geometry = cleanGeometry(parcel.geometry);
    if (geometry) {
      return {
        geometry,
        source: parcel.source ?? 'file',
        status: parcel.status ?? 'unverified',
        at: parcel.at ?? null,
      };
    }
  }
  return null;
}

/**
 * Map a crop, practice, input, or hazard term/key to its FAO AGROVOC SKOS URI.
 * Unknown terms return found: false with uri: null rather than guessing an invalid URI.
 */
export function mapAgrovocUri(termOrKey) {
  const raw = String(termOrKey ?? '').trim().toLowerCase();
  const normalized = raw.replace(/[\s-]+/g, '_');
  const hit = AGROVOC_CONCEPTS[normalized]
    ?? Object.entries(AGROVOC_CONCEPTS).find(([, v]) => v.en.toLowerCase() === raw || v.bn === String(termOrKey ?? '').trim())?.[1];

  if (!hit) {
    return {
      found: false,
      query: termOrKey ?? null,
      conceptId: null,
      uri: null,
      prefLabel: null,
      category: null,
      scheme: AGROVOC_BASE,
    };
  }
  return {
    found: true,
    query: termOrKey,
    conceptId: hit.id,
    uri: `${AGROVOC_BASE}${hit.id}`,
    prefLabel: { bn: hit.bn, en: hit.en },
    category: hit.category,
    scheme: AGROVOC_BASE,
  };
}

/**
 * Build a fiboa v0.2.0 compliant GeoJSON Feature from a parcel boundary.
 * Returns null if the parcel has no valid polygon geometry.
 */
export function toFiboaGeoJSON(parcel, {
  collection = 'agros_bd_fields',
  determinationDatetime = null,
  crop = null,
} = {}) {
  const resolved = resolveParcelGeometry(parcel);
  if (!resolved) return null;
  const m = measure(resolved.geometry);
  if (!m) return null;

  const id = String(parcel?.id ?? 'field-unknown');
  const nonCadastral = resolved.source !== 'survey' || resolved.status !== 'verified';
  const agrovoc = crop ? mapAgrovocUri(crop) : null;

  return {
    type: 'Feature',
    id,
    geometry: resolved.geometry,
    properties: {
      id,
      collection,
      area: round4(m.area.hectare),
      perimeter: round2(m.perimeterM),
      determination_datetime: determinationDatetime ?? resolved.at ?? '2026-12-03T00:00:00Z',
      determination_method: DETERMINATION_METHOD_MAP[resolved.source] ?? 'unknown',
      fiboa_version: FIBOA_VERSION,
      crs: 'EPSG:4326',
      'agros:area_decimal': round2(m.area.decimal),
      'agros:boundary_source': resolved.source,
      'agros:boundary_status': resolved.status,
      'agros:non_cadastral': nonCadastral,
      'agros:cadastral_notice': nonCadastral
        ? 'Non-cadastral field boundary; not a legal land title.'
        : 'Surveyed and office-checked boundary.',
      ...(agrovoc?.found ? { 'agros:crop_agrovoc_uri': agrovoc.uri } : {}),
      'agros:provenance': resolved.source === 'sample' ? 'DEMO' : 'RECORD',
    },
  };
}

/**
 * Wrap multiple parcels into a fiboa v0.2.0 GeoJSON FeatureCollection.
 */
export function toFiboaFeatureCollection(parcels = [], opts = {}) {
  const features = parcels.map((p) => toFiboaGeoJSON(p, opts)).filter(Boolean);
  return {
    type: 'FeatureCollection',
    fiboa_version: FIBOA_VERSION,
    features,
  };
}

/**
 * Build a STAC Item (v1.0.0) for a parcel boundary with WGS84 [minLon, minLat, maxLon, maxLat] bbox.
 * Returns null if the parcel has no valid polygon geometry.
 */
export function toStacItem(parcel, {
  collectionId = 'agros-bd-fields',
  datetime = '2026-12-03T00:00:00Z',
  startDatetime = null,
  endDatetime = null,
  crop = null,
  s2CloudPct = null,
  s1FallbackUsed = false,
  assets = null,
} = {}) {
  const resolved = resolveParcelGeometry(parcel);
  if (!resolved) return null;
  const m = measure(resolved.geometry);
  if (!m) return null;

  // landgeom.measure returns [[minLat, minLon], [maxLat, maxLon]] -> STAC/GeoJSON uses [minLon, minLat, maxLon, maxLat]
  const bbox = [
    round4(m.bbox[0][1]),
    round4(m.bbox[0][0]),
    round4(m.bbox[1][1]),
    round4(m.bbox[1][0]),
  ];
  const id = String(parcel?.id ?? 'stac-field-unknown');
  const agrovoc = crop ? mapAgrovocUri(crop) : null;

  return {
    stac_version: STAC_VERSION,
    stac_extensions: [
      'https://stac-extensions.github.io/projection/v1.1.0/schema.json',
      'https://stac-extensions.github.io/eo/v1.1.0/schema.json',
    ],
    type: 'Feature',
    id,
    collection: collectionId,
    geometry: resolved.geometry,
    bbox,
    properties: {
      datetime,
      ...(startDatetime ? { start_datetime: startDatetime } : {}),
      ...(endDatetime ? { end_datetime: endDatetime } : {}),
      'proj:epsg': 4326,
      ...(s2CloudPct != null ? { 'eo:cloud_cover': Number(s2CloudPct) } : {}),
      'agros:area_ha': round4(m.area.hectare),
      'agros:boundary_status': resolved.status,
      'agros:non_cadastral': resolved.source !== 'survey' || resolved.status !== 'verified',
      'agros:s1_sar_fallback': Boolean(s1FallbackUsed),
      ...(agrovoc?.found ? { 'agros:crop_agrovoc_uri': agrovoc.uri } : {}),
    },
    assets: assets ?? {
      boundary: {
        href: `./${id}.fiboa.geojson`,
        type: 'application/geo+json',
        title: 'fiboa Field Boundary',
        roles: ['data'],
      },
    },
    links: [
      { rel: 'collection', href: './collection.json', type: 'application/json' },
      { rel: 'self', href: `./${id}.item.json`, type: 'application/geo+json' },
    ],
  };
}

/**
 * Build a STAC Collection (v1.0.0) aggregating spatial and temporal extents across STAC Items.
 */
export function toStacCollection(items = [], {
  id = 'agros-bd-fields',
  title = 'Agros Bangladesh Field Boundaries & Climate-Smart Monitoring',
  description = 'Non-cadastral agricultural field boundaries and Sentinel/NASA monitoring summaries in Bangladesh.',
  license = 'CC-BY-4.0',
} = {}) {
  const validItems = items.filter((it) => Array.isArray(it?.bbox) && it.bbox.length === 4);
  const spatialBbox = validItems.length
    ? [[
      Math.min(...validItems.map((it) => it.bbox[0])),
      Math.min(...validItems.map((it) => it.bbox[1])),
      Math.max(...validItems.map((it) => it.bbox[2])),
      Math.max(...validItems.map((it) => it.bbox[3])),
    ]]
    : [[88.0, 20.5, 92.7, 26.6]]; // Bangladesh bounding box fallback

  const times = validItems
    .flatMap((it) => [it.properties?.start_datetime, it.properties?.datetime, it.properties?.end_datetime])
    .filter((t) => typeof t === 'string' && !Number.isNaN(Date.parse(t)))
    .sort();

  const temporalInterval = times.length
    ? [[times[0], times[times.length - 1]]]
    : [['2026-01-01T00:00:00Z', null]];

  return {
    type: 'Collection',
    stac_version: STAC_VERSION,
    id,
    title,
    description,
    license,
    extent: {
      spatial: { bbox: spatialBbox },
      temporal: { interval: temporalInterval },
    },
    summaries: {
      'proj:epsg': [4326],
      item_count: validItems.length,
    },
    links: [
      { rel: 'self', href: './collection.json', type: 'application/json' },
      ...validItems.map((it) => ({ rel: 'item', href: `./${it.id}.item.json`, type: 'application/geo+json' })),
    ],
  };
}

const ADAPT_OP_TYPES = {
  sowing: 'SowingAndPlanting',
  fertilizing: 'Fertilizing',
  irrigation: 'Irrigating',
  awd_drainage: 'Irrigating',
  spraying: 'CropProtection',
  harvesting: 'Harvesting',
};

/**
 * Build an AgGateway ADAPT-aligned CropOperation JSON object linked to FAO AGROVOC URIs.
 */
export function toAdaptCropOperation({
  id = 'op-1',
  fieldId = 'field-1',
  operationType = 'fertilizing',
  crop = 'boro',
  productName = 'Urea',
  rateValue = 0,
  rateUnit = 'kg/ha',
  areaHa = 0.4,
  startAt = '2026-01-15T06:00:00Z',
  endAt = '2026-01-15T08:00:00Z',
  notes = '',
  provenance = 'RULE',
} = {}) {
  const normalizedType = ADAPT_OP_TYPES[operationType] ?? 'CropOperation';
  const cropAgrovoc = mapAgrovocUri(crop);
  const practiceOrProduct = mapAgrovocUri(
    operationType === 'awd_drainage' ? 'awd' : operationType === 'irrigation' ? 'irrigation' : productName,
  );

  return {
    $type: 'CropOperation',
    adapt_standard: 'AgGateway-ADAPT-JSON',
    Id: String(id),
    FieldId: String(fieldId),
    OperationType: normalizedType,
    AgrosOperationKey: operationType,
    Crop: {
      Name: crop,
      AgrovocUri: cropAgrovoc.uri,
      AgrovocLabel: cropAgrovoc.prefLabel,
    },
    TimeScopes: [
      {
        DateContext: 'ActualStart',
        TimeStamp1: startAt,
        TimeStamp2: endAt,
      },
    ],
    Area: {
      Value: round4(Math.max(0, Number(areaHa) || 0)),
      Unit: 'ha',
    },
    ProductApplications: productName
      ? [{
        ProductName: productName,
        AgrovocUri: practiceOrProduct.uri,
        Rate: {
          Value: round2(Math.max(0, Number(rateValue) || 0)),
          Unit: rateUnit,
        },
      }]
      : [],
    Notes: String(notes ?? ''),
    Provenance: provenance,
  };
}
