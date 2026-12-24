// The admin portal's district map on the real ground: the country's satellite picture (Sentinel-2, Esri closer in) with its
// relief, each district tinted by its value, and the land outside the country dimmed. The tint is the data; the ground under
// it is a photograph. Drawn by MapLibre; DistrictMap.jsx keeps the plain drawing for a device that cannot start it.
import { useEffect, useRef, useState } from 'react';
import { Mountain, RotateCcw, Layers } from 'lucide-react';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { useStore } from '../../store';
import { districtShapes } from '../../engine/national';
import { BASE, groundSources, groundLayers } from '../exchange3d/ground.js';
import '../exchange3d/exchange3d.css';

const VIEW = { bounds: [[88.0, 20.55], [92.7, 26.65]] };
const fc = (features) => ({ type: 'FeatureCollection', features });

export default function RealDistrictMap({ map: shapes, colourOf, rows, onPick, onHover, picked, onFail }) {
  const { T, L } = useStore();
  const box = useRef(null), made = useRef(null), cb = useRef({}); cb.current = { onPick, onHover, onFail };
  const [ready, setReady] = useState(false), [tilt, setTilt] = useState(false), [tint, setTint] = useState(true);
  useEffect(() => {
    let gone = false, m = null, ro = null;
    (async () => {
      const [ml, outline] = await Promise.all([import('maplibre-gl'), fetch(`${BASE}geo/bd_outline.json`).then((r) => r.json()), import('maplibre-gl/dist/maplibre-gl.css')]);
      if (gone) return; ml.setWorkerUrl(workerUrl);
      const { relief, night, ...sources } = groundSources(), ground = groundLayers().filter((l) => ['bg', 'ground', 'esri', 'hill'].includes(l.id)), far = { id: 'far', type: 'raster', source: 'esri', paint: { 'raster-fade-duration': 0 } }; // beyond the bundled picture's edge
      ground.splice(1, 0, far); for (const l of ground) if (l.id === 'ground') l.paint = { ...l.paint, 'raster-saturation': 0.32, 'raster-contrast': 0.12, 'raster-brightness-min': 0.1 };
      const all = districtShapes(shapes), size = ([r]) => Math.max(...r.map((q) => q[0])) - Math.min(...r.map((q) => q[0])), lines = all.map((d) => ({ ...d, geometry: { ...d.geometry, coordinates: d.geometry.coordinates.filter((r) => size(r) > 0.17) } })); // no outline round every small island
      const world = [[60, 5], [120, 5], [120, 45], [60, 45], [60, 5]], hot = ['boolean', ['feature-state', 'hot'], false];
      m = new ml.Map({
        container: box.current, ...VIEW, fitBoundsOptions: { padding: 18 }, minZoom: 4.6, maxZoom: 13, maxPitch: 65, maxBounds: [[82, 16], [98.5, 31]], attributionControl: false, cooperativeGestures: true, fadeDuration: 0, pixelRatio: Math.min(2, window.devicePixelRatio || 1),
        locale: { 'CooperativeGesturesHandler.WindowsHelpText': T('ম্যাপ বড় করতে Ctrl চেপে স্ক্রল করুন', 'Hold Ctrl and scroll to zoom the map'), 'CooperativeGesturesHandler.MacHelpText': T('ম্যাপ বড় করতে ⌘ চেপে স্ক্রল করুন', 'Hold ⌘ and scroll to zoom the map'), 'CooperativeGesturesHandler.MobileHelpText': T('ম্যাপ সরাতে দুই আঙুল ব্যবহার করুন', 'Use two fingers to move the map') },
        style: { version: 8,
          sources: { ...sources, d: { type: 'geojson', data: fc(all), promoteId: 'en' }, e: { type: 'geojson', data: fc(lines), promoteId: 'en' }, out: { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [world, ...outline.rings] } } }, hq: { type: 'geojson', data: fc([]) } },
          layers: [...ground,
            { id: 'tint', type: 'fill', source: 'd', paint: { 'fill-color': ['coalesce', ['feature-state', 'colour'], '#8d968c'], 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 6, ['case', hot, 0.3, 0.58], 8.5, ['case', hot, 0.1, 0.24]] } },
            { id: 'river', type: 'fill', source: 'omt', 'source-layer': 'water', paint: { 'fill-color': '#2c6f8c', 'fill-opacity': 0.8 } },
            { id: 'stream', type: 'line', source: 'omt', 'source-layer': 'waterway', filter: ['==', ['get', 'class'], 'river'], paint: { 'line-color': '#3d86a4', 'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.7, 11, 3], 'line-opacity': 0.75 } },
            { id: 'out', type: 'fill', source: 'out', paint: { 'fill-color': '#06131c', 'fill-opacity': 0.5 } },
            { id: 'edge-dark', type: 'line', source: 'e', paint: { 'line-color': '#06130d', 'line-width': 2.6, 'line-opacity': 0.5, 'line-blur': 1.4 } },
            { id: 'edge', type: 'line', source: 'e', paint: { 'line-color': '#fffdf4', 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 0.5, 6.5, 0.9, 9, 1.8], 'line-opacity': 0.8 } },
            { id: 'edge-hot', type: 'line', source: 'd', layout: { 'line-join': 'round' }, paint: { 'line-color': '#ffd45e', 'line-width': ['case', hot, 3.6, 0] } },
            { id: 'office', type: 'circle', source: 'hq', filter: ['!', ['get', 'missing']], paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 5, 0.7, 6.5, 1.2, 9, 4], 'circle-color': '#fffdf4', 'circle-opacity': 0.85, 'circle-stroke-color': '#06130d', 'circle-stroke-width': 0.6 } },
            { id: 'missing', type: 'circle', source: 'hq', filter: ['get', 'missing'], paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 5, 3, 6.5, 4.2, 9, 7], 'circle-color': '#fff', 'circle-stroke-color': '#d92d20', 'circle-stroke-width': 2.2 } }] },
      });
      m.addControl(new ml.AttributionControl({ compact: true, customAttribution: 'Sentinel-2 cloudless 2016 by EOX (Copernicus) · geoBoundaries' }), 'bottom-right');
      let was = null; const heat = (en) => { if (en === was) return; if (was) m.setFeatureState({ source: 'd', id: was }, { hot: false }); if (en) m.setFeatureState({ source: 'd', id: en }, { hot: true }); was = en; m.getCanvas().style.cursor = en ? 'pointer' : ''; };
      m.on('mousemove', 'tint', (e) => { const en = e.features[0].properties.en; if (en !== was) { heat(en); cb.current.onHover(en); } });
      m.on('mouseleave', 'tint', () => { heat(null); cb.current.onHover(null); });
      m.on('click', 'tint', (e) => cb.current.onPick(e.features[0].properties.en)); m.on('error', () => {});
      m.once('load', () => { if (gone) return; box.current?.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'); made.current = { m, heat }; if (import.meta.env.DEV) window.__admMap = m; setReady(true); });
      ro = new ResizeObserver(() => m.resize()); ro.observe(box.current);
    })().catch((e) => { console.error(e); if (!gone) cb.current.onFail?.(); });
    return () => { gone = true; made.current = null; ro?.disconnect(); try { m?.remove(); } catch { /* already gone */ } };
  }, [shapes]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const x = made.current; if (x) for (const d of shapes.districts) x.m.setFeatureState({ source: 'd', id: d.en }, { colour: colourOf(d.en) }); }, [ready, colourOf]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { made.current?.m.getSource('hq').setData(fc(rows.map((r) => ({ type: 'Feature', properties: { missing: !r.officer?.name && r.kind === 'upazila' }, geometry: { type: 'Point', coordinates: [r.hq[1], r.hq[0]] } })))); }, [ready, rows]);
  useEffect(() => { if (picked) made.current?.heat(picked); }, [ready, picked]);
  useEffect(() => { made.current?.m.setLayoutProperty('tint', 'visibility', tint ? 'visible' : 'none'); }, [ready, tint]);
  const still = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const lean = (on) => { setTilt(on); made.current?.m.easeTo({ pitch: on ? 52 : 0, bearing: on ? -12 : 0, duration: still() ? 0 : 1100 }); };
  const home = () => { setTilt(false); made.current?.m.fitBounds(VIEW.bounds, { padding: 18, pitch: 0, bearing: 0, duration: still() ? 0 : 1100 }); };
  const btn = 'ex3d-glass ex3d-btn !min-h-11 !px-3.5';
  return (
    <div className="ex3d-stage relative overflow-hidden rounded-2xl bg-[#16304a]" style={{ aspectRatio: '4 / 5', maxHeight: 'max(480px, 84vh)', width: '100%' }}>
      <div className="absolute inset-0"><div ref={box} className="h-full w-full" role="img" aria-label={T('স্যাটেলাইট ছবির ওপর জেলার মানচিত্র', 'Map of districts on a satellite picture')} /></div>
      {!ready && <p className="absolute inset-0 z-[3] grid place-items-center bg-[#16304a] text-[15px] font-semibold text-[#f7f4e6]" role="status">{T('ম্যাপ আসছে…', 'Loading the map…')}</p>}
      {ready && <div className="absolute bottom-3 left-3 flex flex-wrap gap-1.5 pr-12">
        <button type="button" className={btn} aria-pressed={tint} onClick={() => setTint((v) => !v)}><Layers size={16} />{tint ? T('শুধু ছবি', 'Photo only') : T('রঙ দেখান', 'Show the colours')}</button>
        <button type="button" className={btn} aria-pressed={tilt} onClick={() => lean(!tilt)}><Mountain size={16} />{tilt ? T('সোজা দেখুন', 'From above') : T('কাত করে দেখুন', 'Tilt')}</button>
        <button type="button" className={btn} onClick={home} aria-label={T('পুরো দেশ দেখুন', 'Show the whole country')}><RotateCcw size={16} /></button>
      </div>}
      {/* the same choice without a mouse */}
      <ul className="sr-only">{shapes.districts.map((d) => <li key={d.en}><button type="button" onFocus={() => { made.current?.heat(d.en); onHover(d.en); }} onBlur={() => { made.current?.heat(null); onHover(null); }} onClick={() => onPick(d.en)}>{L(d)}</button></li>)}</ul>
    </div>
  );
}
