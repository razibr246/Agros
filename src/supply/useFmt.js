// Number words for the supply pages: tonnes, taka, hours ago, in the page's language.
import { useStore } from '../store';
import { num } from '../engine/dates';

export function useFmt() {
  const { s, T } = useStore();
  const lang = s.lang;
  const n = (x, dp = 0) => num(x, lang, { dp });
  const tonnes = (kg) => (Math.abs(kg) >= 1000 ? T(`${n(kg / 1000, kg >= 100000 ? 0 : 1)} টন`, `${n(kg / 1000, kg >= 100000 ? 0 : 1)} t`) : T(`${n(kg)} কেজি`, `${n(kg)} kg`));
  const tk = (bdt) => `৳${n(bdt)}`;
  const pct = (x) => `${n(x * 100)}%`;
  const ago = (iso) => {
    if (!iso) return T('কখনো না', 'never');
    const h = (Date.now() - Date.parse(iso)) / 3600e3;
    if (h < 1) return T(`${n(Math.max(1, h * 60))} মিনিট আগে`, `${n(Math.max(1, h * 60))} min ago`);
    if (h < 48) return T(`${n(h)} ঘণ্টা আগে`, `${n(h)} h ago`);
    return T(`${n(h / 24)} দিন আগে`, `${n(h / 24)} days ago`);
  };
  const date = (iso) => (iso ? new Date(iso).toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '–');
  return { n, tonnes, tk, pct, ago, date, lang };
}
