// Map for land applications: draw a field by tapping its corners on the satellite photo, or walk it with GPS; or show
// one or more applications' fields (the officer's live map). Boundaries are GeoJSON [lon, lat], as everywhere else.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Polygon, Polyline, CircleMarker, useMap, useMapEvents, Tooltip } from 'react-leaflet';
import { Footprints, PenLine, Undo2, Eraser, Square, Crosshair, Maximize } from 'lucide-react';
import { useStore } from '../../store';
import MapFrame from '../map/MapFrame';
import UpazilaBoundary from '../map/UpazilaBoundary';
import './landMap.css';
import { Button, Segmented } from '../ui';
import { polygonFrom, fromTrack, polygonsOf, latLngs, labelPoint, measure, UNIT_M2 } from '../../engine/landgeom';
import { landCtx } from '../../land/landCtx';
import { verifyApplication, edgeSides, fieldSides, latestWitness, SIDES, KINDS, STATUS } from '../../engine/landApplication';
import { num } from '../../engine/dates';
import { GEO } from '../../data/geo';

const ringOf = (g) => (polygonsOf(g)[0]?.[0] ? latLngs(polygonsOf(g)[0][0]) : []);

function Tap({ on }) { useMapEvents({ click: (e) => on([e.latlng.lat, e.latlng.lng]) }); return null; }
function Fit({ rings, k, maxZoom = 19, pad = [40, 40] }) {
  const map = useMap();
  useEffect(() => { const pts = rings.flat(); if (pts.length) map.fitBounds(pts, { padding: pad, maxZoom }); }, [k]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

const TONE = { submitted: '#0ea5e9', pending_review: '#f59e0b', info_required: '#f59e0b', field_inspection: '#8b5cf6', confirmed: '#16a34a', referred: '#8b5cf6', rejected: '#dc2626', withdrawn: '#64748b' };
// What the agent found, in three groups a person can tell apart on a photo; the legend names each one.
const FOUND = {
  ok: { color: '#22c55e', bn: 'তথ্য মিলেছে', en: 'Details match' }, look: { color: '#f59e0b', bn: 'দেখা দরকার', en: 'Needs a look' },
  bad: { color: '#ef4444', bn: 'অন্য আবেদনের সাথে সংঘাত', en: 'Clashes with another' }, none: { color: '#cbd5e1', bn: 'যাচাই হয়নি', en: 'Not checked' },
};
const foundOf = (band) => ({ consistent: 'ok', check: 'look', weak: 'look', conflict: 'bad' }[band] ?? 'none');
const SAYS = { agree: ['#22c55e', { bn: 'মেনেছেন', en: 'agreed' }], disagree: ['#ef4444', { bn: 'আপত্তি', en: 'disputes' }], wait: ['#f59e0b', { bn: 'উত্তর বাকি', en: 'no answer yet' }] };
const NONE = {};
const OUT = { north: 'top', south: 'bottom', east: 'right', west: 'left' };

/** The selected field's four sides: each side's line coloured by the neighbour's answer, with who is there and how long it is. */
function Sides({ app }) {
  const { T, L, s } = useStore();
  const edges = edgeSides(app.boundary);
  return fieldSides(app.boundary).flatMap((f) => {
    const said = (app.chauhaddi ?? []).find((c) => c.side === f.side), mine = edges.filter((e) => e.side === f.side), long = mine.reduce((m, e) => (e.lengthM > m.lengthM ? e : m));
    const [color, word] = said?.kind === 'neighbour' ? SAYS[latestWitness(app, f.side)?.says ?? 'wait'] : ['#ffffff', null];
    const mid = [(long.from[1] + long.to[1]) / 2, (long.from[0] + long.to[0]) / 2];
    return [
      ...mine.map((e, i) => <Polyline key={`${f.side}${i}`} positions={[[e.from[1], e.from[0]], [e.to[1], e.to[0]]]} interactive={false} pathOptions={{ color, weight: 5, lineCap: 'butt' }} />),
      <CircleMarker key={`${f.side}-t`} center={mid} radius={1} interactive={false} pathOptions={{ opacity: 0, fillOpacity: 0 }}>
        <Tooltip permanent direction={OUT[f.side]} offset={[0, 0]} className="land-side">
          <b>{L(SIDES[f.side])}</b> {num(f.lengthM, s.lang, { dp: 0 })} {T('মি', 'm')}{said ? <><br />{said.name || L(KINDS[said.kind])}</> : null}{word ? <> · {L(word)}</> : null}
        </Tooltip>
      </CircleMarker>,
    ];
  });
}

/**
 * Map of applications. The selected field shows its dag, size and four sides; `bands` ({ id: band }) colours every field by
 * what the agent found, or by its status. `onPick(id)` when a field is tapped; `upazila` draws that upazila's border.
 */
export function ApplicationsMap({ apps, selected, clashes = [], onPick, center, height = 380, bands = NONE, upazila = null }) {
  const { T, L, s } = useStore();
  const [by, setBy] = useState('found');
  const [all, setAll] = useState(false);
  useEffect(() => { setAll(false); }, [selected]);
  const shown = apps.filter((a) => a.boundary);
  const sel = shown.find((a) => a.id === selected);
  // Today's rules on every field, so farmer and office see one colour. A clash the server found stays: a farmer's own list cannot show it.
  const now = useMemo(() => Object.fromEntries(apps.filter((a) => a.boundary).map((a) => [a.id, bands[a.id] ?? (a.agent?.band === 'conflict' ? 'conflict' : verifyApplication(a, landCtx(a, apps)).band)])), [apps, bands]);
  const group = (a) => (clashes.includes(a.id) ? 'bad' : foundOf(now[a.id]));
  const color = (a) => (by === 'found' ? FOUND[group(a)].color : TONE[a.status] ?? '#fff');
  const others = sel ? shown.filter((a) => a.id !== sel.id && a.applicantId === sel.applicantId) : [];
  const legend = by === 'found'
    ? Object.keys(FOUND).filter((k) => shown.some((a) => group(a) === k)).map((k) => [FOUND[k].color, L(FOUND[k])])
    : [...new Set(shown.map((a) => a.status))].map((k) => [TONE[k], L(STATUS[k])]);
  const focus = sel && !all ? [sel, ...shown.filter((a) => clashes.includes(a.id))] : shown;
  const at = sel && labelPoint(sel.boundary);
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <Segmented value={by} onChange={setBy} options={[{ value: 'found', label: T('এজেন্টের ফল', 'Agent’s result') }, { value: 'status', label: T('আবেদনের অবস্থা', 'Status') }]} />
        {sel && shown.length > 1 && <Button variant="secondary" onClick={() => setAll((x) => !x)}>{all ? <><Crosshair size={15} />{T('বাছাই করা জমি', 'Selected field')}</> : <><Maximize size={15} />{T('সব জমি দেখুন', 'Show all fields')}</>}</Button>}
      </div>
      <MapFrame center={center} zoom={13} height={height} basemap="satellite" label={T('আবেদনের জমির মানচিত্র', 'Map of applied fields')} locateZoom={17}>
        {upazila && GEO[upazila]?.boundary && <UpazilaBoundary upazila={upazila} mask={false} look="soft" />}
        {shown.map((a) => (
          <Polygon key={`${a.id}-${a.id === selected}`} positions={ringOf(a.boundary)} eventHandlers={{ click: () => onPick?.(a.id) }}
            pathOptions={{ color: a.id === selected ? '#ffffff' : color(a), fillColor: color(a), weight: a.id === selected || clashes.includes(a.id) ? 4 : 2.5, dashArray: clashes.includes(a.id) ? '6 5' : undefined, fillOpacity: a.id === selected ? 0.15 : 0.35 }}>
            {a.id !== selected && <Tooltip>{T('দাগ', 'Dag')} {a.claim?.dag} · {a.id}{others.includes(a) ? T(' · একই কৃষক', ' · same farmer') : ''}</Tooltip>}
          </Polygon>
        ))}
        {sel && !all && <Sides key={sel.id} app={sel} />}
        {at && !all && (
          <CircleMarker key={`c-${sel.id}`} center={at} radius={1} interactive={false} pathOptions={{ opacity: 0, fillOpacity: 0 }}>
            <Tooltip permanent direction="center" className="land-dag"><b>{T('দাগ', 'Dag')} {sel.claim?.dag}</b><br />{num(measure(sel.boundary).areaM2 / UNIT_M2.decimal, s.lang, { dp: 1 })} {T('শতক', 'dec')}</Tooltip>
          </CircleMarker>
        )}
        <Fit rings={focus.map((a) => ringOf(a.boundary))} k={`${sel?.id ?? shown.length}-${clashes.join()}-${all}`} maxZoom={all || !sel ? 16 : 19} pad={sel && !all ? [84, 56] : [40, 40]} />
      </MapFrame>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted">
        {legend.map(([c, name]) => <li key={name} className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm ring-1 ring-black/20" style={{ background: c }} aria-hidden />{name}</li>)}
        {clashes.length > 0 && <li className="font-semibold text-red-700">{T('কাটা লাল দাগ: যে আবেদনের সাথে এই জমি বা দাগ মেলে', 'Dashed red: shares this field or dag number')}</li>}
        {others.length > 0 && <li>{T(`এই কৃষকের আরও ${num(others.length, s.lang)}টি জমি মানচিত্রে আছে`, `${others.length} more of this farmer’s fields on the map`)}</li>}
      </ul>
    </div>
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
