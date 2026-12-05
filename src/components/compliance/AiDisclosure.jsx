// Reusable EU AI Act Art. 50 Bangla/English disclosure + BD PDPA 2026 (Law 63) revocable consent quick banner.
// Used across Voice, Chakra Agent, Crop Doctor, and Institutional consoles.
import { ShieldCheck, Info, Lock, CheckCircle2, AlertTriangle, ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useStore } from '../../store';
import {
  AI_DISCLOSURE_NOTICES,
  PDPA_LAW_REF,
  PDPA_PURPOSE_META,
  validateArt50Disclosure,
  validatePdpaProcessing,
} from '../../engine/compliance';

const PROV_TONES = {
  PROJECTION: {
    bn: 'প্রক্ষেপণ · PROJECTION',
    en: 'PROJECTION',
    cls: 'bg-amber-50 text-amber-900 ring-1 ring-amber-300',
    darkCls: 'bg-amber-400/15 text-amber-200 ring-1 ring-amber-400/40',
  },
  ASSUMPTION: {
    bn: 'অনুমান · ASSUMPTION',
    en: 'ASSUMPTION',
    cls: 'bg-orange-50 text-orange-900 ring-1 ring-orange-300',
    darkCls: 'bg-orange-400/15 text-orange-200 ring-1 ring-orange-400/40',
  },
  SIMULATED: {
    bn: 'সিমুলেটেড · SIMULATED',
    en: 'SIMULATED',
    cls: 'bg-violet-50 text-violet-900 ring-1 ring-violet-300',
    darkCls: 'bg-violet-400/15 text-violet-200 ring-1 ring-violet-400/40',
  },
  AI: {
    bn: 'এআই · AI',
    en: 'AI',
    cls: 'bg-indigo-50 text-indigo-900 ring-1 ring-indigo-300',
    darkCls: 'bg-indigo-400/15 text-indigo-200 ring-1 ring-indigo-400/40',
  },
  RULE: {
    bn: 'নিয়ম · RULE',
    en: 'RULE',
    cls: 'bg-slate-100 text-slate-800 ring-1 ring-slate-300',
    darkCls: 'bg-white/10 text-white/85 ring-1 ring-white/20',
  },
  MODEL: {
    bn: 'মডেল · MODEL',
    en: 'MODEL',
    cls: 'bg-teal-50 text-teal-900 ring-1 ring-teal-300',
    darkCls: 'bg-teal-400/15 text-teal-200 ring-1 ring-teal-400/40',
  },
  SAT: {
    bn: 'উপগ্রহ · SAT',
    en: 'SAT',
    cls: 'bg-sky-50 text-sky-900 ring-1 ring-sky-300',
    darkCls: 'bg-sky-400/15 text-sky-200 ring-1 ring-sky-400/40',
  },
  RECORD: {
    bn: 'রেকর্ড · RECORD',
    en: 'RECORD',
    cls: 'bg-emerald-50 text-emerald-900 ring-1 ring-emerald-300',
    darkCls: 'bg-emerald-400/15 text-emerald-200 ring-1 ring-emerald-400/40',
  },
  DEMO: {
    bn: 'নমুনা · DEMO',
    en: 'DEMO',
    cls: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200',
    darkCls: 'bg-amber-400/15 text-amber-200 ring-1 ring-amber-400/35',
  },
};

export function ProvenanceBadges({ list = [], dark = false, className = '' }) {
  const store = useStore();
  const lang = store?.s?.lang === 'bn' ? 'bn' : 'en';
  const items = [...new Set(list)].filter(Boolean);
  if (!items.length) return null;
  return (
    <span className={`inline-flex flex-wrap items-center gap-1 ${className}`}>
      {items.map((k) => {
        const meta = PROV_TONES[k] ?? PROV_TONES.RULE;
        return (
          <span
            key={k}
            className={`inline-flex items-center rounded-full px-2 py-0.5 font-mono text-[10.5px] font-bold tracking-wide ${dark ? meta.darkCls : meta.cls}`}
          >
            {lang === 'bn' ? meta.bn : meta.en}
          </span>
        );
      })}
    </span>
  );
}

export default function AiDisclosure({
  surface = 'chakra',
  purpose = null,
  compact = false,
  dark = false,
  showConsent = Boolean(purpose),
  showProfileLink = true,
  className = '',
}) {
  const store = useStore();
  const s = store?.s;
  const dispatch = store?.dispatch;
  const lang = s?.lang === 'bn' ? 'bn' : 'en';
  const T = store?.T ?? ((bn, en) => (lang === 'bn' ? bn : en));

  const art50 = validateArt50Disclosure({
    surface: AI_DISCLOSURE_NOTICES[surface] ? surface : 'chakra',
    disclosureShown: true,
    isAiGenerated: true,
    lang,
  });

  const pdpaState = s?.pdpaConsent;
  const purposeMeta = purpose ? PDPA_PURPOSE_META[purpose] : null;
  const pdpaCheck = purpose && pdpaState ? validatePdpaProcessing(pdpaState, purpose) : null;
  const isErased = Boolean(pdpaState?.erased);
  const isRevoked = Boolean(pdpaState?.revoked) || pdpaState?.onboardingAccepted === false;

  const togglePurpose = () => {
    if (!dispatch || !purpose) return;
    if (!pdpaState?.onboardingAccepted || pdpaState?.revoked) {
      dispatch({ type: 'pdpaAcceptOnboarding', purposes: { [purpose]: true } });
      return;
    }
    dispatch({
      type: 'pdpaTogglePurpose',
      purpose,
      enabled: !(pdpaState?.purposes?.[purpose] === true),
    });
  };

  const revokeAll = () => {
    if (!dispatch) return;
    dispatch({ type: 'pdpaRevoke', reason: `banner_${surface}` });
  };

  if (compact) {
    return (
      <div
        role="note"
        aria-label={T('এআই স্বচ্ছতা ও সম্মতি', 'AI transparency and consent')}
        className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[12px] leading-5 ${
          dark
            ? 'border-white/15 bg-white/[.06] text-white/85'
            : 'border-sky-200 bg-sky-50/80 text-sky-950'
        } ${className}`}
      >
        <div className="flex min-w-0 flex-1 items-start gap-2">
          <Info size={14} className={`mt-0.5 shrink-0 ${dark ? 'text-sky-300' : 'text-sky-700'}`} />
          <span className="min-w-0">{art50.noticeText}</span>
        </div>
        {showConsent && purpose && purposeMeta && pdpaState && (
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              disabled={isErased}
              onClick={togglePurpose}
              className={`inline-flex min-h-7 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold transition disabled:opacity-40 cursor-pointer ${
                pdpaCheck?.allowed
                  ? dark
                    ? 'bg-emerald-400/20 text-emerald-200 ring-1 ring-emerald-400/40'
                    : 'bg-emerald-100 text-emerald-900 ring-1 ring-emerald-300'
                  : dark
                    ? 'bg-amber-400/20 text-amber-200 ring-1 ring-amber-400/40'
                    : 'bg-amber-100 text-amber-900 ring-1 ring-amber-300'
              }`}
            >
              {pdpaCheck?.allowed ? <CheckCircle2 size={11} /> : <Lock size={11} />}
              {pdpaCheck?.allowed
                ? T('PDPA সম্মতি চালু (বন্ধ করুন)', 'PDPA consent ON (revoke)')
                : T('PDPA সম্মতি দিন', 'Grant PDPA consent')}
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <section
      aria-label={T('EU AI Act Art. 50 এবং PDPA সম্মতি', 'EU AI Act Art. 50 & PDPA Consent')}
      className={`rounded-2xl border p-3.5 sm:p-4 ${
        dark
          ? 'border-white/15 bg-white/[.05] text-white'
          : 'border-sky-200/90 bg-gradient-to-r from-sky-50/90 via-white to-emerald-50/40 text-ink shadow-2xs'
      } ${className}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl ${dark ? 'bg-sky-400/15 text-sky-300' : 'bg-sky-100 text-sky-800'}`}>
            <ShieldCheck size={17} />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={`font-mono text-[11px] font-bold uppercase tracking-wider ${dark ? 'text-sky-300' : 'text-sky-800'}`}>
                EU AI Act Art. 50
              </span>
              <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${dark ? 'bg-white/10 text-white/80' : 'bg-white text-muted ring-1 ring-border'}`}>
                {PDPA_LAW_REF}
              </span>
            </div>
            <p className={`mt-1 text-[13px] leading-6 ${dark ? 'text-white/85' : 'text-ink/85'}`}>
              {art50.noticeText}
            </p>
          </div>
        </div>
      </div>

      {showConsent && pdpaState && (
        <div className={`mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-2.5 text-[12.5px] ${dark ? 'border-white/10' : 'border-sky-200/60'}`}>
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            {isErased ? (
              <span className="inline-flex items-center gap-1 font-semibold text-red-700">
                <AlertTriangle size={14} />
                {T('তথ্য মুছে ফেলার অনুরোধ সম্পন্ন (PDPA Erased)', 'Right to Erasure executed')}
              </span>
            ) : purpose && purposeMeta ? (
              <>
                <span className={dark ? 'text-white/75' : 'text-muted'}>
                  {T('উদ্দেশ্য:', 'Purpose:')} <strong className={dark ? 'text-white' : 'text-ink'}>{purposeMeta[lang]}</strong>
                </span>
                <button
                  type="button"
                  onClick={togglePurpose}
                  className={`inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-bold transition cursor-pointer ${
                    pdpaCheck?.allowed
                      ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                      : 'bg-amber-600 text-white hover:bg-amber-700'
                  }`}
                >
                  {pdpaCheck?.allowed ? <CheckCircle2 size={13} /> : <Lock size={13} />}
                  {pdpaCheck?.allowed
                    ? T('সম্মতি সক্রিয় · প্রত্যাহার করুন', 'Consent active · Toggle off')
                    : T('সম্মতি দিন', 'Opt in')}
                </button>
              </>
            ) : (
              <span className={dark ? 'text-white/75' : 'text-muted'}>
                {isRevoked
                  ? T('PDPA সম্মতি প্রত্যাহার করা আছে', 'PDPA consent currently revoked')
                  : T('PDPA Law 63 স্পষ্ট ও প্রত্যাহারযোগ্য সম্মতি সক্রিয়', 'PDPA Law 63 explicit revocable consent active')}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!isErased && !isRevoked && (
              <button
                type="button"
                onClick={revokeAll}
                className={`inline-flex min-h-8 items-center rounded-full border px-2.5 py-1 text-[11.5px] font-semibold transition cursor-pointer ${
                  dark
                    ? 'border-white/20 text-white/80 hover:bg-white/10'
                    : 'border-border bg-white text-ink/80 hover:bg-red-50 hover:text-red-700'
                }`}
              >
                {T('সব সম্মতি প্রত্যাহার', 'Revoke all')}
              </button>
            )}
            {showProfileLink && (
              <Link
                to="/farmer/profile"
                className={`inline-flex items-center gap-1 text-[12px] font-semibold underline underline-offset-2 ${
                  dark ? 'text-paddy-300 hover:text-white' : 'text-primary-700 hover:text-primary-900'
                }`}
              >
                {T('সম্মতি ও মুছুন', 'Manage PDPA')}
                <ExternalLink size={11} />
              </Link>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
