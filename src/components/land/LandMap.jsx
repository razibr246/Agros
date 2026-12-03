// Map for land applications: draw a field by tapping its corners on the satellite photo, or walk it with GPS; or show
// one or more applications' fields (the officer's live map). Boundaries are GeoJSON [lon, lat], as everywhere else.
import { useEffect, useRef, useState } from 'react';
import { Polygon, CircleMarker, useMap, useMapEvents, Tooltip } from 'react-leaflet';
import { Footprints, PenLine, Undo2, Eraser, Square } from 'lucide-react';
import { useStore } from '../../store';
import MapFrame from '../map/MapFrame';
import { Button, Segmented } from '../ui';
import { polygonFrom, fromTrack, polygonsOf, latLngs } from '../../engine/landgeom';

const ringOf = (g) => (polygonsOf(g)[0]?.[0] ? latLngs(polygonsOf(g)[0][0]) : []);

function Tap({ on }) { useMapEvents({ click: (e) => on([e.latlng.lat, e.latlng.lng]) }); return null; }
function Fit({ rings, k, maxZoom = 19 }) {
  const map = useMap();
  useEffect(() => { const pts = rings.flat(); if (pts.length) map.fitBounds(pts, { padding: [40, 40], maxZoom }); }, [k]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

const TONE = { submitted: '#0ea5e9', pending_review: '#f59e0b', info_required: '#f59e0b', field_inspection: '#8b5cf6', confirmed: '#16a34a', referred: '#8b5cf6', rejected: '#dc2626', withdrawn: '#64748b' };

/** Read-only map of applications; `selected` is highlighted; `onPick(id)` when a field is tapped. */
export function ApplicationsMap({ apps, selected, clashes = [], onPick, center, height = 380 }) {
  const { T } = useStore();
  const shown = apps.filter((a) => a.boundary);
  const sel = shown.find((a) => a.id === selected);
  return (
    <MapFrame center={center} zoom={13} height={height} basemap="satellite" label={T('আবেদনের জমির মানচিত্র', 'Map of applied fields')} locateZoom={17}>
      {shown.map((a) => (
        <Polygon key={a.id} positions={ringOf(a.boundary)} eventHandlers={{ click: () => onPick?.(a.id) }}
          pathOptions={{ color: a.id === selected ? '#facc15' : clashes.includes(a.id) ? '#ef4444' : TONE[a.status] ?? '#fff', weight: a.id === selected || clashes.includes(a.id) ? 4 : 2, dashArray: clashes.includes(a.id) ? '6 5' : undefined, fillOpacity: a.id === selected ? 0.35 : 0.18 }}>
          <Tooltip>{a.id}</Tooltip>
        </Polygon>
      ))}
      <Fit rings={sel ? [sel, ...shown.filter((a) => clashes.includes(a.id))].map((a) => ringOf(a.boundary)) : shown.map((a) => ringOf(a.boundary))} k={`${sel?.id ?? shown.length}-${clashes.join()}`} maxZoom={17} />
    </MapFrame>
  );
}

/** Drawing map. Calls onChange({ boundary, source, gpsAccM }) whenever the shape changes (boundary null until 3 corners). */
export function DrawField({ center, onChange, initial = null }) {
  const { T } = useStore();
  const [how, setHow] = useState('drawn');
  const [pts, setPts] = useState(initial ? ringOf(initial) : []);
  const [walking, setWalking] = useState(false);
  const [gpsNote, setGpsNote] = useState('');
  const track = useRef([]); const watch = useRef(null);

  const emit = (next, source, acc = null) => {
    setPts(next);
    onChange({ boundary: next.length >= 3 ? polygonFrom(next) : null, source, gpsAccM: acc });
  };
  const stopWalk = () => {
    if (watch.current != null) navigator.geolocation.clearWatch(watch.current);
    watch.current = null; setWalking(false);
    const r = fromTrack(track.current);
    emit(r.points, 'gps', r.medianAcc);
    setGpsNote(T(`${r.points.length}টি বিন্দু রাখা হলো, ${r.dropped}টি বাদ (খারাপ নির্ভুলতা বা খুব কাছে)।`, `${r.points.length} points kept, ${r.dropped} dropped (poor accuracy or too close).`));
  };
  const startWalk = () => {
    if (!navigator.geolocation) { setGpsNote(T('এই ফোনে জিপিএস নেই।', 'This device has no GPS.')); return; }
    track.current = []; setWalking(true); setGpsNote(T('জমির চারপাশে হাঁটুন, শেষে থামুন চাপুন।', 'Walk around the field, then press Stop.'));
    watch.current = navigator.geolocation.watchPosition(
      (p) => { track.current.push({ lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy }); setPts(track.current.map((x) => [x.lat, x.lon])); },
      () => { setGpsNote(T('অবস্থান পাওয়া যায়নি; অনুমতি দিন।', 'Could not get your location; allow location access.')); stopWalk(); },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
  };
  useEffect(() => () => { if (watch.current != null) navigator.geolocation.clearWatch(watch.current); }, []);

  return (
    <div>
      <Segmented className="mb-2 grid w-full grid-cols-2" value={how} onChange={(v) => { setHow(v); emit([], v); }}
        options={[{ value: 'drawn', icon: PenLine, label: T('ছবিতে আঁকুন', 'Draw on photo') }, { value: 'gps', icon: Footprints, label: T('জিপিএসে হাঁটুন', 'Walk with GPS') }]} />
      <MapFrame center={center} zoom={17} height={380} basemap="satellite" label={T('জমির সীমানা আঁকুন', 'Draw the field boundary')} locateZoom={19}>
        {how === 'drawn' && <Tap on={(p) => emit([...pts, p], 'drawn')} />}
        {pts.length >= 3 && <Polygon positions={pts} pathOptions={{ color: '#facc15', weight: 3, fillOpacity: 0.25 }} />}
        {pts.map((p, i) => <CircleMarker key={i} center={p} radius={5} pathOptions={{ color: '#fff', fillColor: '#16a34a', fillOpacity: 1, weight: 2 }} />)}
      </MapFrame>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {how === 'drawn' ? (<>
          <span className="text-[13px] text-muted">{T('ছবিতে জমির প্রতিটি কোণে পরপর চাপুন।', 'Tap each corner of the field in order.')}</span>
          <Button variant="secondary" disabled={!pts.length} onClick={() => emit(pts.slice(0, -1), 'drawn')}><Undo2 size={15} />{T('শেষ কোণ বাদ', 'Undo')}</Button>
          <Button variant="secondary" disabled={!pts.length} onClick={() => emit([], 'drawn')}><Eraser size={15} />{T('মুছুন', 'Clear')}</Button>
        </>) : walking
          ? <Button onClick={stopWalk}><Square size={15} />{T('থামুন', 'Stop')}</Button>
          : <Button onClick={startWalk}><Footprints size={15} />{T('হাঁটা শুরু', 'Start walking')}</Button>}
        {gpsNote && <span className="text-[13px] text-muted">{gpsNote}</span>}
      </div>
    </div>
  );
}
