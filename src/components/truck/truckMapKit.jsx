// The pieces both truck maps share (the farmer's or buyer's booking map, and the driver's maps): labelled pick-up and
// drop pins, vehicle markers that say how far the driver is and how long to reach the pick-up, a road route with a
// moving direction line and a "km · hours" chip, the ring the app searches for drivers in, and a small legend.
// Times use the cited 19 km/h truck average (engine/exchange.js TRUCK_KMH); distances are along the road where the
// OSM road graph has a route, otherwise straight-line × 1.3 (said on the chip).
import { useMemo } from 'react';
import L from 'leaflet';
import { Marker, Polyline, Circle, Tooltip } from 'react-leaflet';
import { TRUCK_KMH } from '../../engine/exchange';
import './truckMap.css';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const pinIcon = (kind, label) => L.divIcon({
  className: 'tm-pin-wrap', iconSize: [36, 46], iconAnchor: [18, 44], tooltipAnchor: [0, -40],
  html: `<div class="tm-pin tm-pin-${kind}"><span>${kind === 'pickup' ? 'A' : 'B'}</span></div>${label ? `<div class="tm-pin-label">${esc(label)}</div>` : ''}<div class="tm-pin-shadow"></div>`,
});
export function PinMarker({ at, kind = 'pickup', label, title }) {
  const icon = useMemo(() => pinIcon(kind, label), [kind, label]);
  return at ? <Marker position={at} icon={icon} zIndexOffset={kind === 'drop' ? 800 : 900} keyboard title={title || label} /> : null;
}

const VEH_COLOR = { truck: '#c2410c', pickup: '#0e7490', auto: '#7c3aed' };
const vehSvg = (v) => v === 'auto'
  ? '<path d="M4 15h11l3-5h2v5" /><circle cx="7" cy="17" r="1.8"/><circle cx="17" cy="17" r="1.8"/>'
  : '<path d="M3 6h11v10H3z"/><path d="M14 9h4l3 3v4h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>';
const vehicleIcon = (vehicle, text, live) => L.divIcon({
  className: 'tm-veh-wrap', iconSize: [40, 40], iconAnchor: [20, 20], tooltipAnchor: [0, -18],
  html: `<div class="tm-veh ${live ? 'is-live' : ''}" style="--tm-c:${VEH_COLOR[vehicle] || VEH_COLOR.truck}"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${vehSvg(vehicle)}</svg></div>${text ? `<div class="tm-veh-chip">${esc(text)}</div>` : ''}`,
});
// d: a driver with loc; km: road or straight km to the pick-up.
export function VehicleMarker({ at, vehicle = 'truck', chip, live = false, children }) {
  const icon = useMemo(() => vehicleIcon(vehicle, chip, live), [vehicle, chip, live]);
  return at ? <Marker position={at} icon={icon} zIndexOffset={700}>{children}</Marker> : null;
}
export const hoursAt = (km, kmh = TRUCK_KMH) => Math.round((Number(km) / kmh) * 10) / 10;

// A road route: a white casing, the line, and a moving dash that shows the direction of travel.
export function RouteLine({ path, how = 'road', color = '#c2410c', label, done = false }) {
  if (!path || path.length < 2) return null;
  const mid = path[Math.floor(path.length / 2)];
  return (
    <>
      <Polyline positions={path} pathOptions={{ color: '#fff', weight: 10, opacity: 0.85, lineCap: 'round', lineJoin: 'round' }} interactive={false} />
      <Polyline positions={path} pathOptions={{ color, weight: 6, opacity: done ? 0.35 : 0.95, lineCap: 'round', lineJoin: 'round', dashArray: how === 'road' ? null : '8 8' }} interactive={false} />
      {!done && <Polyline positions={path} pathOptions={{ color: '#fffbeb', weight: 2.4, opacity: 0.95, dashArray: '2 14', lineCap: 'round', className: 'tm-flow' }} interactive={false} />}
      {label && <Marker position={mid} icon={L.divIcon({ className: 'tm-chip-wrap', iconSize: [0, 0], html: `<div class="tm-route-chip">${esc(label)}</div>` })} interactive={false} />}
    </>
  );
}

// The area the app searches for drivers around the pick-up.
export function ReachRing({ at, km }) {
  return at ? <Circle center={at} radius={km * 1000} pathOptions={{ color: '#c2410c', weight: 1.5, dashArray: '6 8', fillColor: '#fb923c', fillOpacity: 0.05 }} interactive={false} /> : null;
}

// A small legend for the map's overlay slot (MapFrame `overlay`).
export function MapLegend({ items }) {
  return (
    <div className="tm-legend pointer-events-auto" role="note">
      {items.map(([kind, text]) => <span key={kind} className="tm-legend-row"><i className={`tm-key tm-key-${kind}`} aria-hidden="true" />{text}</span>)}
    </div>
  );
}

export { Tooltip };
