// Where season-loan requests made with a credit passport (engine/creditPassport.js) wait for the bank. In this build
// they live in this browser (localStorage, plus an event so the farmer's tab and the bank's tab update together),
// like the truck tracking bus. Between phones this needs a server route, which Agros does not have yet.
import { useEffect, useState } from 'react';
import { STORAGE_PREFIX } from '../config/brand';

const KEY = `${STORAGE_PREFIX}:credit:requests`;
const EV = 'agros-credit-box';

export function readRequests() {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; }
}
export function saveRequest(req) {
  const all = [...readRequests().filter((r) => r.id !== req.id), req].slice(-200);
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* storage full */ }
  try { window.dispatchEvent(new Event(EV)); } catch { /* */ }
}
export function useRequests() {
  const [list, setList] = useState(readRequests);
  useEffect(() => {
    const on = () => setList(readRequests());
    window.addEventListener(EV, on);
    window.addEventListener('storage', on);
    return () => { window.removeEventListener(EV, on); window.removeEventListener('storage', on); };
  }, []);
  return list;
}
