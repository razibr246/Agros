import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { X, ShoppingCart, LogIn, UserPlus, ShieldCheck } from 'lucide-react';
import { useStore } from '../../store';
import { num } from '../../engine/dates';

export default function MarketAuthModal({ open, onClose, action = 'buy', lot = null }) {
  const { T, L, s } = useStore();
  const lang = s.lang;

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const isCart = action === 'cart';

  return (
    <div
      className="fixed inset-0 z-[2000] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="market-auth-title"
    >
      <div
        className="absolute inset-0 bg-primary-950/60 backdrop-blur-xs"
        onClick={onClose}
      />
      <div className="relative w-full max-w-md overflow-hidden rounded-3xl border border-border bg-white p-6 shadow-2xl space-y-5 motion-safe:animate-[fadeUp_.2s_var(--ease-spring)_both]">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-primary-50 text-primary-700 ring-1 ring-primary-200/80">
              <ShoppingCart size={20} />
            </span>
            <div>
              <h2 id="market-auth-title" className="text-[20px] font-bold leading-snug text-ink">
                {isCart
                  ? T('কার্ট দেখতে লগ ইন করুন', 'Log in to use your cart')
                  : T('অর্ডার করতে অ্যাকাউন্ট খুলুন বা লগ ইন করুন', 'Create an account or log in to buy')}
              </h2>
              <p className="mt-0.5 text-[13px] text-muted">
                {T('নিরাপদ এসক্রো ও সরাসরি কৃষক অর্ডারের জন্য', 'Required for escrow protection and direct farmer orders')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={T('বন্ধ করুন', 'Close')}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-black/5 text-ink/70 transition hover:bg-black/10 hover:text-ink cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {lot && (
          <div className="rounded-2xl border border-border bg-canvas p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-[15px] font-bold text-ink">{L(lot.crop)}</p>
                <p className="truncate text-[12.5px] text-muted">
                  {L(lot.upazila)}, {L(lot.district)} · {T(`গ্রেড ${lot.grade}`, `Grade ${lot.grade}`)}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-[16px] font-extrabold text-primary-900">৳{num(lot.farmGatePriceTk, lang)}/kg</p>
                <p className="text-[11.5px] text-muted">{num(lot.quantityKg, lang)} kg</p>
              </div>
            </div>
          </div>
        )}

        <p className="flex items-start gap-2 rounded-xl bg-emerald-50/80 p-3 text-[13px] leading-5 text-emerald-950 ring-1 ring-emerald-200/70">
          <ShieldCheck size={16} className="mt-0.5 shrink-0 text-emerald-700" />
          <span>
            {T(
              'মার্কেটপ্লেসে সব পণ্য অ্যাকাউন্ট ছাড়াই দেখা যায়। কার্টে রাখা বা কেনার জন্য নিজের ক্রেতা অ্যাকাউন্টে লগ ইন করুন বা নতুন অ্যাকাউন্ট খুলুন।',
              'You can browse every product without an account. To add to cart or place an order, log in or create your own buyer account.',
            )}
          </span>
        </p>

        <div className="grid gap-2.5 sm:grid-cols-2">
          <Link
            to="/join?role=buyer"
            onClick={onClose}
            className="btn-gloss inline-flex h-11 items-center justify-center gap-2 rounded-xl px-4 text-[14px] font-bold text-white shadow-sm transition hover:scale-[1.01] active:scale-[0.98]"
          >
            <UserPlus size={16} />
            {T('অ্যাকাউন্ট খুলুন', 'Create account')}
          </Link>
          <Link
            to="/login?role=buyer"
            onClick={onClose}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-primary-300 bg-primary-50/70 px-4 text-[14px] font-bold text-primary-900 transition hover:bg-primary-100 active:scale-[0.98]"
          >
            <LogIn size={16} />
            {T('লগ ইন করুন', 'Log in')}
          </Link>
        </div>
      </div>
    </div>
  );
}
