// A 3D film made in Blender that loops behind a scene: no sound, plays only while it is on screen, and stands still as
// its first frame under "reduced motion", with data saver on, or when the person pauses it. The files come from
// scripts/build/home_films.mjs (scenes in scripts/build/film/). They are illustrations: where one is shown, say so.
import { useEffect, useRef, useState } from 'react';
import FILMS from '../../data/media/home_films.json';

export const film = (name) => FILMS.films[name];
const BASE = import.meta.env.BASE_URL || '/';
const mq = (q) => typeof window !== 'undefined' && !!window.matchMedia?.(q).matches;
export const calm = () => mq('(prefers-reduced-motion: reduce)');

export default function Film({ name, paused = false, className = '', style, onTime, threshold = 0.2 }) {
  const ref = useRef(null), tell = useRef(onTime);
  tell.current = onTime;
  const [seen, setSeen] = useState(false), [near, setNear] = useState(false);
  const [quiet, setQuiet] = useState(() => calm() || !!globalThis.navigator?.connection?.saveData);
  const [small] = useState(() => !!film(name).small && mq('(max-width: 640px)'));
  useEffect(() => {
    const el = ref.current; if (!el) return undefined;
    const a = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold });
    const b = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); b.disconnect(); } }, { rootMargin: '500px' });
    a.observe(el); b.observe(el);
    const m = window.matchMedia('(prefers-reduced-motion: reduce)'), on = () => setQuiet(m.matches || !!navigator.connection?.saveData);
    m.addEventListener?.('change', on);
    return () => { a.disconnect(); b.disconnect(); m.removeEventListener?.('change', on); };
  }, [threshold]);
  const run = seen && near && !quiet && !paused;
  useEffect(() => {
    const v = ref.current; if (!v) return undefined;
    v.muted = true; // React does not write the attribute, and a phone refuses to start a film it thinks has sound
    if (!run) { v.pause(); tell.current?.(null); return undefined; }
    v.play()?.catch(() => {}); // refused (battery saver): the first frame stays
    if (!tell.current) return undefined;
    let raf = 0;
    const tick = () => { tell.current?.(v.paused ? null : v.currentTime); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [run]);
  return (
    <video ref={ref} className={`h-full w-full object-cover ${className}`} style={style} muted loop playsInline disablePictureInPicture disableRemotePlayback tabIndex={-1} aria-hidden="true"
      preload={near && !quiet ? 'auto' : 'none'} poster={near ? `${BASE}film/${name}.webp` : undefined} src={near && !quiet ? `${BASE}film/${name}${small ? '-s' : ''}.mp4` : undefined} />
  );
}
