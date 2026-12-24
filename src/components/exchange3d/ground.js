// The real ground every satellite map here stands on: the bundled Sentinel-2 picture of the country, Esri's photo closer in,
// the relief and the night lights. MapLibre sources and layers only, no three.js, so a plain map can use them too.
export const BASE = import.meta.env.BASE_URL, BOX = { w: 87.2, e: 93.4, s: 20.2, n: 27.0 }; // the bundled pictures (scripts/build/build_exchange_ground.mjs)
export const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?blankTile=false';
export const DEM = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
export const OMT = 'https://tiles.openfreemap.org/planet';

const corners = [[BOX.w, BOX.n], [BOX.e, BOX.n], [BOX.e, BOX.s], [BOX.w, BOX.s]], still = { duration: 0, delay: 0 };
const raster = { 'raster-fade-duration': 250, 'raster-brightness-max-transition': still, 'raster-saturation-transition': still, 'raster-contrast-transition': still };
export const groundSources = () => ({
      ground: { type: 'image', url: `${BASE}geo/bd_ground.webp`, coordinates: corners }, night: { type: 'image', url: `${BASE}geo/bd_night.webp`, coordinates: corners },
      esri: { type: 'raster', tiles: [ESRI], tileSize: 256, maxzoom: 18, bounds: [86, 19, 95, 28], attribution: 'Imagery © Esri, Maxar, Earthstar Geographics' },
      dem: { type: 'raster-dem', tiles: [DEM], tileSize: 256, maxzoom: 9, encoding: 'terrarium', bounds: [86, 19, 95, 28], attribution: 'Relief: Mapzen/AWS Terrain Tiles' },
      relief: { type: 'raster-dem', tiles: [DEM], tileSize: 256, maxzoom: 8, encoding: 'terrarium', bounds: [86, 19, 95, 28] },
      omt: { type: 'vector', url: OMT },
});
export const groundLayers = () => [
      { id: 'bg', type: 'background', paint: { 'background-color': '#16304a' } },
      { id: 'ground', type: 'raster', source: 'ground', paint: { ...raster, 'raster-resampling': 'linear' } },
      { id: 'esri', type: 'raster', source: 'esri', minzoom: 7, paint: { ...raster, 'raster-opacity': ['interpolate', ['linear'], ['zoom'], 7.2, 0, 9, 1] } },
      { id: 'hill', type: 'hillshade', source: 'dem', maxzoom: 12, paint: { 'hillshade-exaggeration': ['interpolate', ['linear'], ['zoom'], 5, 0.55, 11, 0.2, 12, 0], 'hillshade-shadow-color': '#07140f', 'hillshade-highlight-color': '#fff1cf', 'hillshade-accent-color': '#0f2219' } },
      { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water', minzoom: 11, paint: { 'fill-color': '#2d6377', 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 11, 0, 14, 0.28] } },
      { id: 'plots', type: 'fill', source: 'omt', 'source-layer': 'building', minzoom: 14, paint: { 'fill-color': '#0d1510', 'fill-opacity': 0.35 } }, // the ground under a house; town.js builds the house
];
export const nightLayer = () => ({ id: 'night', type: 'raster', source: 'night', paint: { 'raster-opacity': 0, 'raster-opacity-transition': still, 'raster-resampling': 'linear' } });
