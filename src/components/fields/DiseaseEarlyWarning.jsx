// Multi-Crop Weather-Based Disease Early Warning Card (Open-Meteo hourly -> Hutton Criteria + Rice Blast + Early Blight).
// Inspired by agro-ai/Onkur, adapted for Agros: 100% keyless, bilingual, zero unverified chemical doses, GBIF taxonomy links.
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldAlert, ShieldCheck, ExternalLink, Droplets, ScanLine, RefreshCw } from 'lucide-react';
import { useStore } from '../../store';
import { evaluateDiseaseAlerts } from '../../engine/diseaseAlerts';
import { num, bnDigits } from '../../engine/dates';

const LEVEL_STYLE = {
  high: {
    pill: 'bg-rose-600 text-white',
    soft: 'border-rose-200 bg-rose-50/80',
    badge: 'bg-rose-100 text-rose-800',
    bar: 'bg-rose-500',
    label: { bn: 'বেশি ঝুঁকি', en: 'High risk' },
  },
  medium: {
    pill: 'bg-amber-500 text-white',
    soft: 'border-amber-200 bg-amber-50/80',
    badge: 'bg-amber-100 text-amber-900',
    bar: 'bg-amber-500',
    label: { bn: 'মাঝারি ঝুঁকি', en: 'Watch' },
  },
  low: {
    pill: 'bg-emerald-600 text-white',
    soft: 'border-emerald-200 bg-emerald-50/70',
    badge: 'bg-emerald-100 text-emerald-800',
    bar: 'bg-emerald-500',
    label: { bn: 'ঝুঁকি কম', en: 'Low risk' },
  },
};

const _cache = new Map();
const TTL_MS = 20 * 60 * 1000;

export default function DiseaseEarlyWarning({ lat, lon, compact = false }) {
  const { s, T, L } = useStore();
  const lang = s.lang;
  const [hourly, setHourly] = useState(null);
  const [err, setErr] = useState(false);
  const [loading, setLoading] = useState(false);
  const [activeId, setActiveId] = useState(null);

  const valid = Number.isFinite(+lat) && Number.isFinite(+lon);

  const load = async (force = false) => {
    if (!valid) return;
    const key = `${(Math.round(+lat * 20) / 20).toFixed(2)},${(Math.round(+lon * 20) / 20).toFixed(2)}`;
    const hit = _cache.get(key);
    if (!force && hit && Date.now() - hit.at < TTL_MS) {
      setHourly(hit.data);
      setErr(false);
      return;
    }
    if (!force && Date.now() < (_cache.get('_429') ?? 0)) {
      if (hit?.data) setHourly(hit.data);
      else setErr(true);
      return;
    }
    setLoading(true);
    setErr(false);
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 8000);
    try {
      const qLat = (Math.round(+lat * 20) / 20).toFixed(2);
      const qLon = (Math.round(+lon * 20) / 20).toFixed(2);
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(qLat)}&longitude=${encodeURIComponent(qLon)}&hourly=temperature_2m,relative_humidity_2m&timezone=Asia%2FDhaka&forecast_days=4`;
      const r = await fetch(url, { signal: ctl.signal });
      if (r.status === 429) {
        _cache.set('_429', Date.now() + 60_000);
        throw new Error('HTTP 429');
      }
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const json = await r.json();
      if (!json?.hourly?.time?.length) throw new Error('empty');
      _cache.set(key, { at: Date.now(), data: json.hourly });
      setHourly(json.hourly);
    } catch {
      setErr(true);
    } finally {
      clearTimeout(timer);
      setLoading(false);
    }
  };

  useEffect(() => {
    load(false);
  }, [lat, lon]);

  const result = useMemo(() => (hourly ? evaluateDiseaseAlerts(hourly) : null), [hourly]);
  const alerts = result?.alerts || [];
  const selected = alerts.find((a) => a.id === activeId) || alerts[0] || null;
  const st = selected ? LEVEL_STYLE[selected.level] : LEVEL_STYLE.low;

  if (!valid) return null;

  return (
    <div className="rounded-2xl border border-primary-900/10 bg-white/88 p-4 shadow-[0_8px_24px_-16px_rgba(11,31,20,0.22)] backdrop-blur-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-wide text-primary-800">
            {result?.highest === 'high' ? <ShieldAlert size={14} className="text-rose-600" /> : <ShieldCheck size={14} className="text-emerald-600" />}
            {T('রোগের আগাম সতর্কতা (আবহাওয়া ভিত্তিক)', 'Early Disease Warning (Weather-based)')}
          </p>
          <p className="mt-0.5 text-[12px] text-muted">
            {T('Open-Meteo ঘণ্টাভিত্তিক আর্দ্রতা ও তাপমাত্রা · GBIF শ্রেণিবিন্যাস', 'Open-Meteo hourly humidity & temp · GBIF taxonomy')}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          {result && (
            <span className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-bold ${LEVEL_STYLE[result.highest].badge}`}>
              {L(LEVEL_STYLE[result.highest].label)}
            </span>
          )}
          <button
            type="button"
            onClick={() => load(true)}
            disabled={loading}
            className="grid h-7 w-7 place-items-center rounded-lg border border-line bg-white text-muted transition hover:bg-primary-50 hover:text-primary-800 disabled:opacity-50"
            aria-label={T('পুনরায় দেখুন', 'Refresh')}
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {typeof navigator !== 'undefined' && !navigator.onLine && (
        <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50/90 px-3 py-2 text-[12px] font-semibold text-amber-950">
          {T('আপনি এখন অফলাইনে আছেন — ইন্টারনেট ফিরে এলে রোগের ঝুঁকি ও যেকোনো স্প্রে সিদ্ধান্ত পুনরায় যাচাই করুন।', 'You are offline — re-verify disease risk and any spray decision once connected.')}
        </p>
      )}

      {err && !hourly && (
        <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-[12.5px] text-amber-900">
          {T('এখন লাইভ আবহাওয়া পাওয়া যাচ্ছে না; কোনো অনুমানকৃত ঝুঁকি দেখানো হচ্ছে না।', 'Live hourly forecast unavailable right now; no estimated risk is shown.')}
        </p>
      )}

      {loading && !hourly && (
        <p className="mt-3 text-[12.5px] text-muted">{T('আবহাওয়ার আর্দ্রতা বিশ্লেষণ চলছে…', 'Checking hourly humidity…')}</p>
      )}

      {selected && (
        <>
          <div className="mt-3 flex flex-wrap gap-1.5" role="tablist" aria-label={T('রোগ বাছাই', 'Select disease')}>
            {alerts.map((a) => {
              const isAct = a.id === selected.id;
              const style = LEVEL_STYLE[a.level];
              return (
                <button
                  key={a.id}
                  type="button"
                  role="tab"
                  aria-selected={isAct}
                  onClick={() => setActiveId(a.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-bold transition ${isAct ? style.pill : 'bg-soft text-ink hover:bg-primary-100'}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${isAct ? 'bg-white' : style.bar}`} />
                  {L(a.name)}
                </button>
              );
            })}
          </div>

          <div className={`mt-3 rounded-xl border p-3.5 ${st.soft}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-[14.5px] font-bold text-ink">{L(selected.name)}</h3>
                <span className="text-[11.5px] italic text-muted">({selected.scientific})</span>
              </div>
              <a
                href={selected.gbifUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-primary-800 ring-1 ring-primary-900/10 hover:bg-white"
              >
                GBIF <ExternalLink size={10} />
              </a>
            </div>
            <p className="mt-1.5 text-[13px] leading-relaxed text-ink">{L(selected.summary)}</p>
            <p className="mt-1 text-[11.5px] text-muted">{L(selected.ruleLabel)}</p>

            {!compact && selected.days.length > 0 && (
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {selected.days.map((d) => {
                  const pct = Math.min(100, Math.round((d.wetHours / Math.max(d.thresholdHours * 1.5, 10)) * 100));
                  const label = d.date.slice(5);
                  return (
                    <div key={d.date} className="rounded-lg bg-white/90 p-2 ring-1 ring-black/5">
                      <div className="flex items-center justify-between text-[11px] font-bold">
                        <span className="font-mono text-ink">{lang === 'bn' ? bnDigits(label) : label}</span>
                        <span className={`rounded px-1 text-[10px] ${d.favourable ? 'bg-rose-100 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`}>
                          {d.favourable ? T('ঝুঁকি', 'Wet') : T('স্বাভাবিক', 'OK')}
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-center gap-1 text-[11px] text-muted">
                        <Droplets size={11} className="text-sky-600" />
                        <span className="font-mono">{num(d.wetHours, lang)}h</span>
                        <span>· {num(d.minTemp, lang, { dp: 0 })}–{num(d.maxTemp, lang, { dp: 0 })}°C</span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-soft">
                        <div className={`h-full rounded-full ${d.favourable ? 'bg-rose-500' : 'bg-emerald-500'}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {selected.actions.length > 0 && (
              <ul className="mt-3 space-y-1 text-[12.5px] text-ink">
                {selected.actions.map((act, idx) => (
                  <li key={idx} className="flex gap-1.5">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-primary-700" />
                    <span>{L(act)}</span>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Link to="/farmer/doctor" className="inline-flex items-center gap-1.5 rounded-full bg-primary-800 px-3 py-1 text-[12px] font-bold text-white transition hover:bg-primary-900">
                <ScanLine size={12} /> {T('পাতার ছবি পরীক্ষা করুন', 'Scan a leaf in Crop Doctor')}
              </Link>
              <span className="text-[11px] text-muted">
                {T('কোনো কীটনাশকের মাত্রা এখানে অনুমান করা হয় না; লেবেল ও SAAO দেখুন।', 'No chemical doses guessed here; confirm with label & SAAO.')}
              </span>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
