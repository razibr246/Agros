// Shown whenever the weather or river data on screen comes from the copy saved on this phone, not a live fetch.
import { CloudOff } from 'lucide-react';
import { useStore } from '../../store';

export function savedWhen(at, lang) {
  try {
    return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'bn-BD', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(at));
  } catch { return new Date(at).toISOString().slice(0, 16).replace('T', ' '); }
}

export default function SavedCopyBadge({ className = '' }) {
  const { s, T, savedFrom } = useStore();
  if (!savedFrom) return null;
  const when = savedWhen(savedFrom, s.lang);
  return (
    <span role="status" className={`inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[12px] font-semibold text-amber-900 ${className}`}>
      <CloudOff size={13} aria-hidden />{T(`সংরক্ষিত কপি, ${when}-এর`, `Saved copy from ${when}`)}
    </span>
  );
}
