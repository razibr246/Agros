// The fields map: each field's real outline (or its pin), coloured in the NDVI and moisture layers by that field's own
// latest Sentinel-2 pass (grey when there is none), the live forecast in a strip over the map, and under it the
// field's status cards (FieldStatusCards, from engine/fieldCards.js). No number here is a stand-in.
import { useMemo, useState } from 'react';
import L from 'leaflet';
import { Marker, Polygon, Tooltip } from 'react-leaflet';
import {
  Maximize,
  Layers,
  CloudSun,
  Droplets,
  Mountain,
  Eye,
  EyeOff,
  Sparkles,
} from 'lucide-react';
import { LEVEL_LOOK } from './look';
import FieldStatusCards, { ndviColor } from './FieldStatusCards';
import { seriesNow } from './useFieldWatch';
import { fieldCards } from '../../engine/fieldCards';
import { useStore } from '../../store';
import MapFrame from '../map/MapFrame';
import { Recenter } from '../map/MapView';
import UpazilaBoundary from '../map/UpazilaBoundary';
import { boundaryOf, measure, labelPoint } from '../../engine/landgeom';
import { leafletRings, boundaryLine } from '../map/FieldShape';
import { num, bnDigits } from '../../engine/dates';

export { LEVEL_LOOK } from './look';

// Crisp circular pin marker with bilingual number and radiant status halo
// above: anchored at its bottom, so it sits just above a field's outline instead of covering the field.
const numIcon = (n, color, selected, lang, cropLabel, above = false) => L.divIcon({
  className: 'fs-field-num-pin',
  html: `
    <div style="position:relative;display:flex;flex-direction:column;align-items:center;pointer-events:auto;cursor:pointer;">
      <div style="
        display:grid;place-items:center;
        width:${selected ? 36 : 30}px;height:${selected ? 36 : 30}px;
        border-radius:999px;background:${selected ? '#163020' : color};
        color:#ffffff;font:700 ${selected ? 15 : 13}px/1 system-ui,sans-serif;
        border:2.5px solid ${selected ? '#edc067' : '#ffffff'};
        box-shadow:0 3px 12px rgba(0,0,0,0.4), ${selected ? '0 0 0 5px rgba(237,192,103,0.5), 0 0 20px rgba(237,192,103,0.3)' : 'none'};
        transition:transform .2s cubic-bezier(.34,1.4,.64,1);
      ">
        ${lang === 'bn' ? bnDigits(n) : n}
      </div>
      ${selected && cropLabel ? `
        <div style="
          margin-top:3px;padding:2px 8px;border-radius:999px;
          background:rgba(22,48,32,0.94);color:#ffffff;
          font:700 11px/1.2 system-ui,sans-serif;white-space:nowrap;
          border:1px solid rgba(255,255,255,0.45);
          box-shadow:0 2px 8px rgba(0,0,0,0.4);backdrop-filter:blur(6px);
        ">${cropLabel}</div>
      ` : ''}
    </div>
  `,
  iconSize: [selected ? 36 : 30, selected ? 48 : 30],
  iconAnchor: above ? [selected ? 18 : 15, selected && cropLabel ? 60 : selected ? 40 : 32] : [selected ? 18 : 15, selected ? 18 : 15],
});

export default function FieldsMap({
  parcels,
  levels,
  selectedId,
  focusAll,
  onSelect,
  onShowAll,
  height = 480,
  upazila,
}) {
  const { s, T, L: tr, weather, chosen, activeParcel } = useStore();
  const lang = s.lang;

  // Active layer mode: 'satellite' | 'ndvi' | 'terrain' | 'moisture'
  const [mapMode, setMapMode] = useState('satellite');
  // HUD cards visibility toggle
  const [showHud, setShowHud] = useState(true);

  // Each field's real boundary, or null: a field without one is shown by its pin only, never as a made-up shape.
  const shapes = useMemo(
    () => Object.fromEntries(parcels.map((p) => { const b = boundaryOf(p); const box = b && measure(b).bbox; return [p.id, b ? { b, rings: leafletRings(b), box, label: [box[1][0], labelPoint(b)[1]] } : null]; })),
    [parcels]
  );
  // What to frame for a field: its boundary, or about 150 m round its pin.
  const extentOf = (p) => shapes[p.id]?.box ?? [[p.lat - 0.0007, p.lon - 0.0007], [p.lat + 0.0007, p.lon + 0.0007]];

  const sel = parcels.find((p) => p.id === selectedId) || parcels[0];

  const bounds = useMemo(() => {
    const pts = (focusAll || !sel ? parcels : [sel]).flatMap(extentOf);
    if (!pts.length) return null;
    const b = L.latLngBounds(pts);
    return focusAll || !sel ? b.pad(0.25) : b.pad(1.2);
  }, [parcels, shapes, sel, focusAll]); // eslint-disable-line react-hooks/exhaustive-deps

  const centerCoord = parcels[0] ? [parcels[0].lat, parcels[0].lon] : [24, 90];

  // Every field's own satellite reading (saved passes plus any fetched in this browser); the chosen field also gets
  // the forecast and its next crop, for the cards under the map.
  const reads = useMemo(() => Object.fromEntries(parcels.map((p) => [p.id, fieldCards({ series: seriesNow(p), parcel: p })])), [parcels]);
  const card = useMemo(() => (sel ? fieldCards({ series: seriesNow(sel), parcel: sel, weather, nextCrop: sel.id === activeParcel?.id ? chosen?.crop?.id : null }) : null), [sel, weather, activeParcel?.id, chosen?.crop?.id]);
  const wx = card?.weather ?? null;
  const ndmiColor = (v) => (v == null ? '#94a3b8' : v < -0.1 ? '#d97706' : v < 0.1 ? '#fcd34d' : v < 0.25 ? '#38bdf8' : '#0369a1');
  const layerColor = (p) => (mapMode === 'ndvi' ? ndviColor(reads[p.id]?.ndvi?.value) : mapMode === 'moisture' ? ndmiColor(reads[p.id]?.ndvi?.ndmi) : null);
  const latestPass = Object.values(reads).map((r) => r.date).filter(Boolean).sort().at(-1);

  // Dynamic polygon styles based on active layer mode
  const getPolygonStyle = (p, isSelected) => {
    const look = LEVEL_LOOK[levels[p.id] ?? 'none'];
    if (mapMode === 'ndvi') {
      const fill = layerColor(p);
      return {
        color: isSelected ? '#ffffff' : '#a7f3d0',
        weight: isSelected ? 3.5 : 2,
        fillColor: fill,
        fillOpacity: isSelected ? 0.65 : 0.45,
        dashArray: p.pending ? '6 5' : undefined,
      };
    }
    if (mapMode === 'terrain') {
      return {
        color: isSelected ? '#edc067' : '#d97706',
        weight: isSelected ? 3.5 : 2,
        fillColor: '#b45309',
        fillOpacity: isSelected ? 0.5 : 0.35,
        dashArray: p.pending ? '6 5' : undefined,
      };
    }
    if (mapMode === 'moisture') {
      return {
        color: isSelected ? '#ffffff' : '#7dd3fc',
        weight: isSelected ? 3.5 : 2,
        fillColor: layerColor(p),
        fillOpacity: isSelected ? 0.55 : 0.38,
        dashArray: p.pending ? '6 5' : undefined,
      };
    }
    // Default satellite view
    return {
      color: isSelected ? '#edc067' : '#ffffff',
      weight: isSelected ? 3.5 : 2.5,
      dashArray: p.pending ? '6 5' : undefined,
      fillColor: look.color,
      fillOpacity: isSelected ? 0.45 : 0.28,
    };
  };

  return (
    <div className="space-y-3">
    <div className="relative isolate w-full overflow-hidden rounded-2xl border border-white/80 bg-slate-900 shadow-xl transition-all duration-300">
      <MapFrame
        center={centerCoord}
        zoom={14}
        height={height}
        basemap={mapMode === 'terrain' ? 'terrain' : 'satellite'}
        label={T('স্মার্ট কৃষি জিআইএস মানচিত্র', 'Smart Precision Agricultural Map')}
        locateZoom={16}
        overlay={
          <div className="pointer-events-none flex w-full flex-wrap items-center justify-between gap-2 p-2">
            {/* Left controls: All fields button & HUD toggle */}
            <div className="flex items-center gap-1.5 pointer-events-auto">
              {!focusAll && sel && parcels.length > 1 && (
                <button
                  type="button"
                  onClick={onShowAll}
                  className="flex items-center gap-1.5 rounded-xl border border-white/60 bg-white/95 px-3 py-1.5 text-[12.5px] font-bold text-ink shadow-md backdrop-blur-md transition-all duration-200 hover:bg-white active:scale-95"
                >
                  <Maximize size={14} className="text-primary-700" />
                  {T('সব জমি', 'All fields')}
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowHud(!showHud)}
                className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[12.5px] font-bold shadow-md backdrop-blur-md transition-all duration-200 active:scale-95 ${
                  showHud
                    ? 'border-primary-400 bg-primary-950/90 text-white shadow-primary-950/30'
                    : 'border-white/60 bg-white/95 text-ink hover:bg-white'
                }`}
                title={T('আবহাওয়ার পট্টি দেখান বা লুকান', 'Show or hide the weather strip')}
              >
                {showHud ? <Eye size={14} className="text-paddy-300" /> : <EyeOff size={14} />}
                <span>{T('আবহাওয়া', 'Weather')}</span>
              </button>
            </div>

            {/* Right controls: GIS Layer Mode Selector */}
            <div className="pointer-events-auto flex items-center gap-1 rounded-xl border border-white/50 bg-white/95 p-1 shadow-md backdrop-blur-md">
              {[
                { id: 'satellite', label: T('উপগ্রহ', 'Satellite'), icon: Layers },
                { id: 'ndvi', label: T('NDVI স্বাস্থ্য', 'NDVI Health'), icon: Sparkles },
                { id: 'terrain', label: T('ভূমিরূপ', 'Terrain'), icon: Mountain },
                { id: 'moisture', label: T('আর্দ্রতা', 'Moisture'), icon: Droplets },
              ].map((m) => {
                const Icon = m.icon;
                const active = mapMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMapMode(m.id)}
                    className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-[12px] font-bold transition-all duration-200 active:scale-95 ${
                      active
                        ? 'bg-primary-800 text-white shadow-sm'
                        : 'text-ink/80 hover:bg-black/5 hover:text-ink'
                    }`}
                  >
                    <Icon size={13} className={active ? 'text-paddy-300' : 'text-muted'} />
                    <span className="hidden sm:inline">{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        }
      >
        {bounds && <Recenter center={centerCoord} bounds={bounds} />}
        {upazila && <UpazilaBoundary upazila={upazila} mask={false} look="soft" />}

        {/* Polygons with custom GIS styling */}
        {parcels.map((p, i) => {
          const shape = shapes[p.id];
          if (!shape) return null;
          const on = p.id === sel?.id;
          const style = { ...getPolygonStyle(p, on), ...boundaryLine(shape.b) };
          return (
            <Polygon
              key={p.id}
              positions={shape.rings}
              eventHandlers={{ click: () => onSelect(p.id) }}
              pathOptions={style}
            >
              <Tooltip direction="top" opacity={0.96}>
                <div className="p-1 font-sans">
                  <div className="text-[13px] font-bold text-slate-900">
                    {`${num(i + 1, lang)}. ${tr(p.name)}`}
                  </div>
                  <div className="text-[11.5px] text-slate-600">
                    {T(`${num(p.area_dec, 'bn')} শতক (${num(p.area_dec / 33, 'bn', { dp: 1 })} বিঘা)`, `${num(p.area_dec, 'en')} decimals (${num(p.area_dec / 33, 'en', { dp: 1 })} bigha)`)}
                  </div>
                  {reads[p.id]?.stage && (
                    <div className="mt-0.5 text-[11px] font-semibold text-primary-700">
                      {tr(reads[p.id].stage.name)} · {tr(reads[p.id].stage)}
                    </div>
                  )}
                  {reads[p.id]?.ndvi && (
                    <div className="text-[11px] text-slate-600">NDVI {num(reads[p.id].ndvi.value, lang, { dp: 2 })}</div>
                  )}
                </div>
              </Tooltip>
            </Polygon>
          );
        })}

        {/* Each field's number, inside its outline (a field without one keeps its pin) */}
        {parcels.map((p, i) => (
          <Marker
            key={`marker-${p.id}`}
            position={shapes[p.id]?.label ?? [p.lat, p.lon]}
            icon={numIcon(
              i + 1,
              layerColor(p) ?? LEVEL_LOOK[levels[p.id] ?? 'none'].color,
              p.id === sel?.id,
              lang,
              sel && p.id === sel.id ? tr(sel.name) : undefined,
              !!shapes[p.id]
            )}
            eventHandlers={{ click: () => onSelect(p.id) }}
            keyboard
            title={`${num(i + 1, lang)}. ${tr(p.name)}`}
            zIndexOffset={p.id === sel?.id ? 600 : 100}
          />
        ))}
      </MapFrame>

      {/* The forecast strip over the map (the HUD button hides it) */}
      {showHud && (
        <div className="pointer-events-none absolute inset-0 z-[400] flex flex-col justify-between p-3">
          {/* The live 16-day forecast at the farm (Open-Meteo): today's high and low, evaporation, rain in 3 days */}
          <div className="flex justify-center">
            <div className="pointer-events-auto flex items-center gap-3 rounded-2xl border border-white/30 bg-[#163020]/92 px-4 py-2 text-white shadow-xl backdrop-blur-xl motion-safe:animate-[fsIn_.4s_ease-out_both]">
              {wx ? (
                <>
                  <div className="flex items-center gap-2 border-r border-white/20 pr-3">
                    <CloudSun size={20} className="text-paddy-300" />
                    <span className="text-[15px] font-black tabular">{num(Math.round(wx.tmax), lang)}°</span>
                    <span className="text-[12px] text-white/60 tabular">/ {num(Math.round(wx.tmin), lang)}°C</span>
                  </div>
                  <div className="flex items-center gap-3 text-[12px] font-semibold">
                    <div><span className="mr-1 text-white/60">{T('৩ দিনে বৃষ্টি', 'Rain 3 d')}</span><span className="tabular">{num(wx.rainNext3 ?? 0, lang, { dp: 0 })} {T('মিমি', 'mm')}</span></div>
                    <div className="hidden sm:block"><span className="mr-1 text-white/60">{T('বাষ্পীভবন', 'ET₀')}</span><span className="tabular">{num(wx.et0, lang, { dp: 1 })} {T('মিমি/দিন', 'mm/d')}</span></div>
                    <span className="hidden md:inline rounded-full bg-white/10 px-2 py-0.5 text-[10.5px] text-white/75">{wx.saved ? T('সংরক্ষিত পূর্বাভাস', 'Saved forecast') : T('আজকের পূর্বাভাস', 'Today’s forecast')}</span>
                  </div>
                </>
              ) : (
                <span className="flex items-center gap-2 text-[12.5px] text-white/80"><CloudSun size={18} className="text-paddy-300" />{weather?.loading ? T('পূর্বাভাস আসছে…', 'Loading the forecast…') : T('পূর্বাভাস এখন পাওয়া যাচ্ছে না', 'Forecast not available right now')}</span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
      {/* Under the map (so it never covers the map's buttons): the colour scale each field is painted on, and its source */}
      {mapMode !== 'satellite' && (
        <div>
          <div className="rounded-xl border border-white/20 bg-[#163020] px-3 py-2 text-[11.5px] text-white shadow-md motion-safe:animate-[fsIn_.3s_ease-out_both]">
            {mapMode === 'ndvi' && (
              <>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-bold text-emerald-300">NDVI</span>
                  {[[0.2, T('খালি/কাটা', 'Bare/cut')], [0.35, T('কম', 'Low')], [0.5, T('মাঝারি', 'Mid')], [0.65, T('ভালো', 'Good')], [0.8, T('ঘন', 'Dense')]].map(([v, l]) => (
                    <span key={v} className="flex items-center gap-1"><span className="h-2.5 w-4 rounded-sm" style={{ background: ndviColor(v) }} /><span className="text-[10.5px]">{l}</span></span>
                  ))}
                </div>
                <p className="mt-1 text-[10.5px] text-white/65">{T('প্রতিটি জমি তার নিজের শেষ সেন্টিনেল-২ ছবি দিয়ে রং করা; ধূসর = ছবি নেই', 'Each field coloured by its own latest Sentinel-2 pass; grey = no reading')}{latestPass ? ` · ${latestPass}` : ''}</p>
              </>
            )}
            {mapMode === 'moisture' && (
              <>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-bold text-sky-300">NDMI</span>
                  {[[-0.2, T('শুকনো', 'Dry')], [0, T('কম', 'Low')], [0.15, T('ভেজা', 'Moist')], [0.3, T('খুব ভেজা', 'Wet')]].map(([v, l]) => (
                    <span key={v} className="flex items-center gap-1"><span className="h-2.5 w-4 rounded-sm" style={{ background: v < -0.1 ? '#d97706' : v < 0.1 ? '#fcd34d' : v < 0.25 ? '#38bdf8' : '#0369a1' }} /><span className="text-[10.5px]">{l}</span></span>
                  ))}
                </div>
                <p className="mt-1 text-[10.5px] text-white/65">{T('পাতা ও মাটির আর্দ্রতার সূচক, শেষ সেন্টিনেল-২ ছবি থেকে; মাটির ভেতরের পানির মাপ নয়', 'Leaf and surface moisture index from the latest Sentinel-2 pass; not a root-zone measurement')}</p>
              </>
            )}
            {mapMode === 'terrain' && (
              <div className="flex items-center gap-2">
                <span className="font-bold text-amber-300">{T('ভূমিরূপ', 'Terrain')}</span>
                <span>{T('উচ্চতার রেখা ও ছায়া: OpenTopoMap (SRTM)', 'Contours and hill shading: OpenTopoMap (SRTM)')}</span>
              </div>
            )}
          </div>
        </div>
      )}

      <FieldStatusCards card={card} parcel={sel} />
    </div>
  );
}
