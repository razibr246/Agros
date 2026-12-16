// The top-bar switch for the optional Nakshi Field look (useLook). Off = the usual Agros look.
// It flips the look in place (no page change), so tapping it again always brings the original design back.
// The choice stays on this device.
import { useEffect } from 'react';
import { useStore } from '../../store';
import { useLook } from './useLook';
import LookToast, { useLookToast } from './LookToast';
import './look-global.css';

export default function LookToggle({ className = '' }) {
  const { T } = useStore();
  const [look, setLook] = useLook();
  const [toast, setToast] = useLookToast();
  const on = look === 'nakshi';
  useEffect(() => { document.documentElement.classList.toggle('nk-look', on); }, [on]);
  const flip = () => { const next = on ? 'classic' : 'nakshi'; setLook(next); setToast(next); };
  return (
    <>
    <LookToast msg={toast} />
    <button type="button" onClick={flip} aria-pressed={on}
      title={on ? T('নকশি চালু — আসল নকশায় ফিরতে চাপুন', 'Nakshi is on — tap to go back to the original design') : T('নকশি মাঠ চেহারা চালু করুন (ঐচ্ছিক)', 'Switch on the Nakshi Field look (optional)')}
      aria-label={T('নকশি মাঠ চেহারা', 'Nakshi Field look')}
      className={`${on ? 'nk-switch-on ' : ''}glass-pill grid h-9 w-9 shrink-0 place-items-center rounded-full transition-all hover:scale-105 active:scale-95 2xl:h-10 2xl:w-10 ${on ? '' : 'hover:bg-white/85'} ${className}`}
      style={on ? { background: '#006a4e' } : undefined}>
      <svg width="18" height="18" viewBox="0 0 64 64" aria-hidden="true"><path d="M32 58 L32 26 M32 44 C26 36 22 30 20 20 M32 44 C38 36 42 30 44 20 M32 34 C28 28 27 20 28 10 M32 34 C36 28 37 20 36 10" fill="none" stroke={on ? '#f6d98b' : '#006a4e'} strokeWidth="5" strokeDasharray="7 5" strokeLinecap="round" /></svg>
    </button>
    </>
  );
}
