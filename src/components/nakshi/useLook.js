// The Nakshi Field look is an option, not the default: a person turns it on (from /design or the farmer home) and it is
// kept on this device. 'classic' = the app's usual look; 'nakshi' = kantha stitch, alpana and the season wheel.
import { useEffect, useState } from 'react';
import { STORAGE_PREFIX } from '../../config/brand';

const KEY = `${STORAGE_PREFIX}:look`;
const EV = 'agros-look';
const read = () => { try { return localStorage.getItem(KEY) === 'nakshi' ? 'nakshi' : 'classic'; } catch { return 'classic'; } };

export function setLook(look) {
  try { localStorage.setItem(KEY, look === 'nakshi' ? 'nakshi' : 'classic'); } catch { /* */ }
  try { document.documentElement.classList.toggle('nk-look', look === 'nakshi'); } catch { /* */ }
  try { window.dispatchEvent(new Event(EV)); } catch { /* */ }
}

export function useLook() {
  const [look, set] = useState(read);
  useEffect(() => {
    const on = () => { const l = read(); set(l); try { document.documentElement.classList.toggle('nk-look', l === 'nakshi'); } catch { /* */ } };
    window.addEventListener(EV, on);
    window.addEventListener('storage', on);
    return () => { window.removeEventListener(EV, on); window.removeEventListener('storage', on); };
  }, []);
  return [look, setLook];
}
