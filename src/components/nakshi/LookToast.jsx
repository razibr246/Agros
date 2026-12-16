// A short message after the look switch is tapped, so the change is never silent (the home page's photo hero shows
// little of the restyle). It says which look is now on and how to go back.
import { useEffect, useState } from 'react';
import { useStore } from '../../store';

export function useLookToast() {
  const [msg, setMsg] = useState(null);
  useEffect(() => { if (!msg) return undefined; const t = setTimeout(() => setMsg(null), 3200); return () => clearTimeout(t); }, [msg]);
  return [msg, setMsg];
}

export default function LookToast({ msg }) {
  const { T } = useStore();
  if (!msg) return null;
  const on = msg === 'nakshi';
  return (
    <div role="status" aria-live="polite" style={{ position: 'fixed', left: '50%', top: 96, transform: 'translateX(-50%)', zIndex: 80, padding: '10px 16px', borderRadius: 14, fontSize: 14, fontWeight: 600, background: on ? '#131b3d' : '#fffdf6', color: on ? '#f6d98b' : '#1b1712', outline: `1.6px dashed ${on ? '#e3a21a' : '#006a4e'}`, outlineOffset: -5, boxShadow: '0 8px 24px rgba(0,0,0,.18)', maxWidth: '90vw', textAlign: 'center' }}>
      {on ? T('নকশি মাঠ চেহারা চালু। আবার চাপলে আসল নকশা ফিরবে।', 'Nakshi Field look is on. Tap the same button again for the original design.')
        : T('আসল নকশা ফিরে এসেছে।', 'The original design is back.')}
    </div>
  );
}
