// The Nakshi look switch inside every role's app (farmer, officer, buyer, cold store, driver, bank, desks): a small
// stitched button at the bottom-left. Public pages have it in the top bar instead (LookToggle in PublicLayout).
import { useLocation } from 'react-router-dom';
import { useStore } from '../../store';
import { useLook } from './useLook';
import LookToast, { useLookToast } from './LookToast';

const ROLE_ROOTS = ['farmer', 'officer', 'buyer', 'coldstore', 'driver', 'bank', 'desk', 'me', 'bazar'];

export default function RoleLookSwitch() {
  const { T } = useStore();
  const { pathname } = useLocation();
  const [look, setLook] = useLook();
  const [toast, setToast] = useLookToast();
  if (!ROLE_ROOTS.includes(pathname.split('/')[1])) return null;
  const on = look === 'nakshi';
  const onFarmer = pathname.startsWith('/farmer');
  return (
    <>
    <LookToast msg={toast} />
    <button type="button" onClick={() => { const next = on ? 'classic' : 'nakshi'; setLook(next); setToast(next); }} aria-pressed={on}
      aria-label={T('নকশি মাঠ চেহারা', 'Nakshi Field look')}
      title={on ? T('নকশি চালু — আসল নকশায় ফিরতে চাপুন', 'Nakshi is on — tap to go back to the original design') : T('নকশি মাঠ চেহারা চালু করুন (ঐচ্ছিক)', 'Switch on the Nakshi Field look (optional)')}
      className={`nk-role-switch ${on ? 'nk-switch-on ' : ''}fixed ${onFarmer ? 'bottom-[calc(env(safe-area-inset-bottom,0px)+5.4rem)] left-2.5' : 'bottom-3 left-3'} z-30 grid h-9 w-9 place-items-center rounded-full opacity-85 shadow-md transition-all hover:scale-105 hover:opacity-100 active:scale-95 lg:bottom-5 lg:left-3 lg:h-11 lg:w-11 lg:opacity-100`}
      style={{ background: on ? 'var(--nk-t, #006a4e)' : 'rgba(255,253,246,0.95)', outline: `1.6px dashed ${on ? '#fffdf6' : '#006a4e'}`, outlineOffset: -5 }}>
      <svg width="20" height="20" viewBox="0 0 64 64" aria-hidden="true"><path d="M32 58 L32 26 M32 44 C26 36 22 30 20 20 M32 44 C38 36 42 30 44 20 M32 34 C28 28 27 20 28 10 M32 34 C36 28 37 20 36 10" fill="none" stroke={on ? '#f6d98b' : '#006a4e'} strokeWidth="5" strokeDasharray="7 5" strokeLinecap="round" /></svg>
    </button>
    </>
  );
}
