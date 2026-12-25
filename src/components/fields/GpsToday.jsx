import { useEffect, useState } from 'react';
import { useStore } from '../../store';
import { Note, Tags } from '../ui';
import { gpsWords } from '../../engine/gpsWeather';

// Shown while walking a boundary: NASA's word on solar storms. With no answer it shows nothing, never "GPS is fine".
export default function GpsToday() {
  const { T } = useStore();
  const [g, setG] = useState(null);
  useEffect(() => {
    const c = new AbortController();
    fetch('/api/gps', { signal: c.signal }).then((r) => (r.ok ? r.json() : null)).then((j) => setG(j?.level ? j : null)).catch(() => {});
    return () => c.abort();
  }, []);
  const w = gpsWords(g);
  if (!w) return null;
  const line = <>{T(w.bn, w.en)} <Tags list={['RECORD']} /></>;
  return g.level === 'storm' ? <Note tone="warn" className="mt-2">{line}</Note> : <div className="mt-1.5 text-[12.5px] text-muted">{line}</div>;
}
