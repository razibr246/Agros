// Area alerts for the officer's selected union, most urgent first: live weather and disease-weather warnings from the
// 8-day forecast (published BMD thresholds, the Hutton late-blight criteria), registered fields that look wrong from
// Sentinel-2, clusters of the same problem reported nearby (AI), badly dry fields, and price-drop risk.
// Nothing reaches farmers until the officer reads, edits and sends it.
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BellRing, TrendingDown, Droplets, ChevronRight, CloudRain, ThermometerSun, Snowflake, Bug, Satellite, Send, CheckCircle2, Loader2, RefreshCw, Users, ShieldCheck, Waves, Download, Lock, AlertTriangle } from 'lucide-react';
import { useStore } from '../../store';
import { PageHeader, Card, Button, Tags, EmptyState, Note, RISK_STYLE, SmsMeter, Badge } from '../../components/ui';
import { ProvenanceBadges } from '../../components/compliance/AiDisclosure';
import { RABI_CROPS, cropName } from '../../engine/crops';
import { num, fmtDate, parseISO, todayDhaka, bnDigits, monthOf } from '../../engine/dates';
import { bnOf } from '../../engine/text';
import { fetchForecast, clockText } from '../../engine/forecast';
import { weatherWarnings } from '../../engine/weatherRisk';
import { seriesNow } from '../../components/fields/useFieldWatch';
import { readField } from '../../engine/fieldwatch';
import { weekStart } from '../../engine/glut';
import { haorFlashFloodAlert } from '../../engine/riverFlood';
import { FTW_SAFEGUARD, agroPolygonScaleMismatch } from '../../engine/harmonize';
import { DEFAULT_SURAKKHA_HUBS, hubMonitoringSummary, summarizeLoraDelta, validateVoiceConsent, revokeVoiceConsent } from '../../engine/surakkhaFL';
import { daeDpiCapacity } from '../../engine/institutional';
import { evaluateArt14OversightGate } from '../../engine/compliance';
import { toFiboaFeatureCollection, toAdaptCropOperation, mapAgrovocUri } from '../../engine/openExports';
import { useOfficerUnion, ClusterCard, unionGlut } from './shared';

const KIND = {
  rain: { icon: CloudRain, tone: 'sky', bar: '!border-l-sky-600', chip: 'bg-sky-50 text-sky-700' },
  heat: { icon: ThermometerSun, tone: 'red', bar: '!border-l-red-500', chip: 'bg-red-50 text-red-700' },
  cold: { icon: Snowflake, tone: 'sky', bar: '!border-l-sky-500', chip: 'bg-sky-50 text-sky-700' },
  disease: { icon: Bug, tone: 'violet', bar: '!border-l-violet-500', chip: 'bg-violet-50 text-violet-700' },
};
const LEVEL = { high: { bn: 'জরুরি', en: 'Urgent', cls: 'bg-red-50 text-red-700 ring-1 ring-red-200' }, medium: { bn: 'সাবধান', en: 'Watch', cls: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200' } };

// Days before transplanting that a crop already sits in a seedbed and can be hit (tomato nursery ~30 d, Boro ~45 d).
const NURSERY = { tomato: 30, boro: 45 };
// Who a warning is for: for a crop warning, only the plots whose crop is in the seedbed or the field on a warning day;
// for general weather, every plot with a plan in the union.
export function exposedPlots(w, plans) {
  if (!w.crop) return [...new Set(plans.map((p) => p.plot_id))];
  const days = w.dates.map(parseISO);
  return [...new Set(plans.filter((p) => p.crop === w.crop && days.some((d) => d >= p.date - (NURSERY[p.crop] ?? 0) * 864e5 && d <= (p._hw?.end ?? p.date + 120 * 864e5))).map((p) => p.plot_id))];
}

// One live weather warning: what, when, the rule behind it, who grows the crop at risk, and an advice draft to send.
function WeatherCard({ w, union, sign }) {
  const { s, dispatch, T, L, toast } = useStore();
  const lang = s.lang;
  const k = KIND[w.kind];
  const to = exposedPlots(w, union.plans);
  const [open, setOpen] = useState(w.level === 'high');
  const [text, setText] = useState(null);
  const draft = text ?? `${L(w.advice)}\n— ${sign}`;
  const advId = `WX-${union.id}-${w.id}-${w.dates[0]}`;
  const sent = s.advisories.some((a) => a.id === advId);
  const when = w.dates.length > 1 ? `${fmtDate(parseISO(w.dates[0]), lang)} – ${fmtDate(parseISO(w.dates[w.dates.length - 1]), lang)}` : fmtDate(parseISO(w.dates[0]), lang);
  const ahead = Math.round((parseISO(w.dates[0]) - todayDhaka()) / 864e5);
  const value = w.kind === 'rain' ? T(`সর্বোচ্চ ${num(w.value, 'bn')} মিমি এক দিনে`, `up to ${num(w.value, 'en')} mm in a day`) : w.kind === 'heat' ? T(`সর্বোচ্চ ${num(w.value, 'bn', { dp: 1 })}°`, `highs to ${num(w.value, 'en', { dp: 1 })} °C`) : w.kind === 'cold' ? T(`সর্বনিম্ন ${num(w.value, 'bn', { dp: 1 })}°`, `lows to ${num(w.value, 'en', { dp: 1 })} °C`) : w.id === 'late_blight' ? T(`দিনে ${bnDigits(w.value)} ঘণ্টা আর্দ্রতা ৯০%+`, `${w.value} hours a day at 90%+ humidity`) : T(`${bnDigits(w.value)} দিন ঝুঁকির`, `${w.value} risky days`);
  const send = () => {
    dispatch({ type: 'addAdvisory', adv: { id: advId, text: draft, to, at: todayDhaka(), weather: w.id } });
    toast(`${num(to.length, 'bn')} জনের জন্য নমুনা সতর্কবার্তা এই ব্রাউজারে রাখা হয়েছে; পৌঁছায়নি`, `Demo warning saved in this browser for ${num(to.length, 'en')} farmers; not delivered`);
  };
  return (
    <Card className={`lift cv-auto border-l-4 ${k.bar} p-5 transition-all duration-200 hover:shadow-md`}>
      <div className="flex flex-wrap items-start gap-3">
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl shadow-2xs ${k.chip}`}><k.icon size={19} /></span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2"><h2 className="text-[17px] font-bold text-ink">{L(w.title)}</h2><span className={`chip ${LEVEL[w.level].cls}`}>{L(LEVEL[w.level])}</span><Tags list={['REAL', 'RULE']} /></div>
          <p className="mt-0.5 text-[14px] leading-6">{when}{ahead > 0 ? T(` (আর ${bnDigits(ahead)} দিন পর)`, ` (in ${ahead} days)`) : T(' (আজ থেকে)', ' (from today)')} · <span className="font-semibold">{value}</span>{w.crop ? ` · ${cropName(w.crop, lang)}` : ''}</p>
          <p className="mt-0.5 text-[12.5px] text-muted">{T('নিয়ম: ', 'Rule: ')}{L(w.rule)} · {T('পূর্বাভাস: Open-Meteo, ইউনিয়নের মাঝখানে', 'Forecast: Open-Meteo at the union centre')}</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-lg border border-border/80 bg-canvas/80 px-2.5 py-1.5 text-[13px] font-semibold text-ink/80 shadow-2xs"><Users size={14} className="text-primary-700" />{T(`${num(to.length, 'bn')} জন কৃষক`, `${num(to.length, 'en')} farmers`)}</span>
      </div>
      {!open && !sent && <button type="button" onClick={() => setOpen(true)} className="mt-3 inline-flex min-h-9 items-center gap-1 text-[14px] font-semibold text-primary-700 hover:text-primary-800 hover:underline">{T('নমুনা সতর্কবার্তা লিখুন', 'Draft a demo warning')}<ChevronRight size={16} /></button>}
      {(open || sent) && (
        <div className="mt-3 grid gap-3 md:grid-cols-[1fr_auto]">
          <label className="block" htmlFor={advId}>
            <span className="mb-1 block text-[13.5px] font-semibold text-muted">{T('সতর্কবার্তার খসড়া — দরকারমতো বদলে নিন', 'Draft warning — edit as needed')}</span>
            <textarea id={advId} value={draft} onChange={(e) => setText(e.target.value)} rows={4} disabled={sent} className="w-full rounded-xl border border-border bg-white p-3 text-[15px] leading-7 shadow-2xs outline-none transition-all duration-200 focus:border-primary-500 focus:ring-4 focus:ring-primary-500/15 disabled:bg-canvas" />
            <SmsMeter text={draft} className="mt-1" />
          </label>
          <div className="flex flex-col gap-2 md:w-60">
            <Button disabled={sent || !to.length} onClick={send} className="btn-gloss py-3 shadow-sm">{sent ? <><CheckCircle2 size={16} />{T('ডেমোতে রাখা হয়েছে', 'Saved in demo')}</> : <><Send size={16} />{T('ডেমোতে রাখুন', 'Save in demo')}</>}</Button>
            <p className="text-[12.5px] leading-5 text-muted">{w.crop ? T(`কারা পাবেন: এই দিনগুলোতে যাঁদের ${cropName(w.crop, 'bn')} বীজতলায় বা জমিতে থাকবে।`, `Who gets it: everyone whose ${cropName(w.crop, 'en').toLowerCase()} is in the seedbed or field on these days.`) : T('কারা পাবেন: এই ইউনিয়নের পরিকল্পনা করা সব কৃষক।', 'Who gets it: every farmer with a plan in this union.')}</p>
          </div>
        </div>
      )}
    </Card>
  );
}

export default function Alerts() {
  const { s, dispatch, T, L, toast, hotspots, farmerOf, parcels, officerUpazila, ffwcOfflineSim, art14Approvals } = useStore();
  const lang = s.lang;
  const union = useOfficerUnion();
  const hs = hotspots.filter((h) => h.members.some((m) => m.union === union.id));
  const gluts = Object.keys(RABI_CROPS).map((c) => ({ c, g: unionGlut(union, c) })).filter((x) => x.g.risk.level !== 'Low').sort((a, b) => (a.g.risk.level === 'High' ? -1 : 0) - (b.g.risk.level === 'High' ? -1 : 0));
  const waterAlerts = s.requests.filter((r) => r.union === union.id && r.type === 'water_alert' && r.status === 'open');
  const sign = T(`উপজেলা কৃষি অফিস, ${officerUpazila.name.bn}`, `Upazila agriculture office, ${officerUpazila.name.en}`);

  // Surakkha-FL Privacy-Preserving Federated Pest Radar state (epsilon <= 0.5, LoRA weights, revocable voice consent)
  const [hubs, setHubs] = useState(DEFAULT_SURAKKHA_HUBS);
  const flSummary = useMemo(() => hubMonitoringSummary(hubs), [hubs]);
  const activeHub = hubs.find((h) => h.upazila === officerUpazila.id) ?? hubs[0];
  const loraPreview = useMemo(() => summarizeLoraDelta({
    hubId: activeHub.id,
    round: activeHub.lastRound,
    rank: activeHub.loraRank,
    numClasses: activeHub.headClasses,
    sampleCount: activeHub.participants,
    epsilon: Math.min(0.5, activeHub.epsilonSpent),
  }), [activeHub]);
  const toggleHubConsent = (hubId) => {
    setHubs((prev) => prev.map((h) => {
      if (h.id !== hubId) return h;
      const check = validateVoiceConsent(h.consent);
      return {
        ...h,
        consent: check.eligible
          ? revokeVoiceConsent(h.consent, { reason: 'officer_demo_toggle' })
          : { granted: true, revoked: false, lang, recordedAt: new Date().toISOString(), phraseMatched: true, method: 'voice' },
      };
    }));
  };

  // 72-hr Haor Flash-Flood & FFWC->SAR fallback status
  const isHaorUpazila = officerUpazila.id === 'gowainghat';
  const [haorMaturity, setHaorMaturity] = useState(84);
  const haorAlert = useMemo(() => haorFlashFloodAlert({
    sarSaturation: isHaorUpazila || ffwcOfflineSim ? 0.68 : 0.25,
    barakRainMm36h: isHaorUpazila || ffwcOfflineSim ? 132 : 24,
    ffwcGauge: ffwcOfflineSim ? null : { levelM: 10.2, dangerM: 10.75 },
    ffwcOnline: !ffwcOfflineSim,
    maturityPct: haorMaturity,
  }), [isHaorUpazila, ffwcOfflineSim, haorMaturity]);

  // DAE SAAO DPI capacity & Art. 14 Human-Oversight gate
  const dpi = useMemo(() => daeDpiCapacity({ saaoCount: 28 }), []);
  const art14Approved = Boolean(art14Approvals?.alerts_broadcast?.humanApproved);
  const art14Gate = useMemo(() => evaluateArt14OversightGate({
    actionType: 'officer_advisory_broadcast',
    humanApproved: art14Approved,
    reviewerRole: art14Approvals?.alerts_broadcast?.reviewerRole ?? null,
    reviewerId: art14Approvals?.alerts_broadcast?.reviewerId ?? null,
    reviewedAt: art14Approvals?.alerts_broadcast?.reviewedAt ?? null,
  }), [art14Approved, art14Approvals?.alerts_broadcast]);
  const scaleWarning = useMemo(() => agroPolygonScaleMismatch({ polygonHa: 120, fieldHa: 0.4 }), []);

  const exportUnionFiboa = () => {
    const unionParcels = parcels.filter((p) => p.union === union.id);
    const fc = toFiboaFeatureCollection(unionParcels.length ? unionParcels : parcels.slice(0, 4), { crop: 'boro' });
    const blob = new Blob([JSON.stringify(fc, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `agros-${union.id}-fields.fiboa.geojson`;
    a.click();
    toast('ইউনিয়নের fiboa GeoJSON ডাউনলোড হয়েছে', 'Union fiboa GeoJSON downloaded');
  };
  const exportAdaptAlert = () => {
    const op = toAdaptCropOperation({
      id: `ALERT-OP-${union.id}`,
      fieldId: `${union.id}-cluster`,
      operationType: 'spraying',
      crop: 'boro',
      productName: 'pesticide',
      rateValue: 0,
      rateUnit: 'review_only',
      areaHa: 0.4,
      notes: `AGROVOC ${mapAgrovocUri('rice').uri}`,
      provenance: 'RULE',
    });
    const blob = new Blob([JSON.stringify(op, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `agros-${union.id}-adapt.json`;
    a.click();
    toast('ADAPT/AGROVOC JSON ডাউনলোড হয়েছে', 'ADAPT/AGROVOC JSON downloaded');
  };
  // Live forecast at the union centre.
  const [fc, setFc] = useState({ status: 'loading', unionId: null });
  const [forecastAttempt, setForecastAttempt] = useState(0);
  const load = () => setForecastAttempt((attempt) => attempt + 1);
  useEffect(() => {
    let live = true;
    const unionId = union.id;
    const { lat, lon } = union.meta ?? {};
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      setFc({ status: 'error', unionId });
      return () => { live = false; };
    }
    setFc({ status: 'loading', unionId });
    fetchForecast(lat, lon)
      .then((d) => { if (live) setFc({ status: 'ok', d, at: Date.now(), unionId }); })
      .catch(() => { if (live) setFc({ status: 'error', unionId }); });
    return () => { live = false; };
  }, [union.id, union.meta?.lat, union.meta?.lon, forecastAttempt]);
  const activeFc = fc.unionId === union.id ? fc : { status: 'loading' };
  const crops = useMemo(() => new Set(union.plans.map((p) => p.crop)), [union.plans]);
  // A crop warning with nobody's crop exposed on those days is dropped: there is no one it would help.
  const wx = activeFc.status === 'ok' ? weatherWarnings(activeFc.d, { crops, month: monthOf(todayDhaka()) }).filter((w) => exposedPlots(w, union.plans).length > 0) : [];
  // Registered fields in this union whose latest Sentinel-2 reading has a warning.
  const sat = useMemo(() => parcels.filter((p) => p.union === union.id).map((p) => {
    const series = seriesNow(p);
    if (!series.length) return null;
    const r = readField({ series }, { today: todayDhaka() });
    const f = r.findings.find((x) => x.tone === 'warn') ?? r.findings.find((x) => x.tone === 'watch');
    return r.level === 'ok' || !f ? null : { p, r, f };
  }).filter(Boolean).sort((a, b) => (a.r.level === 'warn' ? -1 : 1) - (b.r.level === 'warn' ? -1 : 1)), [parcels, union.id]);
  const weatherKnown = activeFc.status === 'ok';
  const counts = [
    [CloudRain, T('আবহাওয়া', 'Weather'), weatherKnown ? wx.filter((w) => w.kind !== 'disease').length : null],
    [Bug, T('রোগের আবহাওয়া', 'Disease weather'), weatherKnown ? wx.filter((w) => w.kind === 'disease').length : null],
    [Satellite, T('উপগ্রহে জমি', 'Fields from space'), sat.length],
    [BellRing, T('একই সমস্যার গুচ্ছ', 'Problem clusters'), hs.length],
    [Droplets, T('শুকনো জমি', 'Dry fields'), waterAlerts.length],
    [TrendingDown, T('দাম পড়ার ঝুঁকি', 'Price-drop risk'), gluts.length],
  ];
  const none = !wx.length && !sat.length && !hs.length && !gluts.length && !waterAlerts.length;
  return (
    <div className="min-w-0">
      <PageHeader eyebrow={T(`আগাম সতর্কতা · ${L(union.meta)} ইউনিয়ন · ${fmtDate(todayDhaka(), lang)}`, `Early warnings · ${L(union.meta)} union · ${fmtDate(todayDhaka(), lang)}`)} title={T('এলাকার সতর্কতা', 'Area alerts')}
        subtitle={T('আগামী ৮ দিনের আবহাওয়া আর রোগের ঝুঁকি, উপগ্রহে দুর্বল দেখানো জমি, কাছাকাছি একই সমস্যা, খুব শুকনো জমি আর দাম পড়ার ঝুঁকি — সবচেয়ে জরুরিটা আগে।', 'Weather and disease risk for the next 8 days, fields that look weak from space, the same problem nearby, badly dry fields and price-drop risk — most urgent first.')} tags={['REAL', 'AI', 'RULE', 'DEMO']} />
      <div className="mb-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6" data-stagger>
        {counts.map(([Icon, label, n]) => (
          <div key={label} className={`lift group rounded-xl border p-3.5 transition-all duration-200 hover:shadow-md ${n ? 'border-amber-200 bg-amber-50/70 shadow-2xs hover:border-amber-300' : 'border-border bg-white shadow-2xs hover:border-primary-300'}`}>
            <div className="flex items-center gap-1.5 text-[12.5px] font-medium text-muted"><Icon size={15} className={`transition-transform duration-200 group-hover:scale-110 ${n ? 'text-amber-700' : 'text-primary-700'}`} />{label}</div>
            <div className={`font-display mt-1 text-[24px] font-bold tabular tracking-tight ${n ? 'text-amber-950' : 'text-ink'}`}>{n == null ? '—' : num(n, lang)}</div>
          </div>
        ))}
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-2 text-[13px] text-muted">
        {activeFc.status === 'loading' && <span className="inline-flex items-center gap-1.5"><Loader2 size={14} className="animate-spin text-primary-600" />{T('আবহাওয়ার পূর্বাভাস আনা হচ্ছে…', 'Fetching the forecast…')}</span>}
        {activeFc.status === 'ok' && <span className="inline-flex items-center gap-1.5"><span className="live-dot" />{T(`লাইভ পূর্বাভাস, হালনাগাদ ${clockText(activeFc.at, 'bn')}`, `Live forecast, updated ${clockText(activeFc.at, 'en')}`)}{!wx.length && T(' · আগামী ৮ দিনে আবহাওয়ার কোনো সতর্কতা নেই', ' · no weather warnings in the next 8 days')}</span>}
        {activeFc.status === 'error' && <span>{T('পূর্বাভাস আনা যায়নি।', 'Could not fetch the forecast.')}</span>}
        {activeFc.status !== 'loading' && <button type="button" onClick={load} className="inline-flex min-h-8 items-center gap-1 rounded-lg px-2 font-semibold text-primary-700 hover:bg-primary-50 active:scale-95 transition"><RefreshCw size={13} />{T('আবার আনুন', 'Refresh')}</button>}
      </div>
      <div className="space-y-4">
        {none && weatherKnown && <EmptyState icon={BellRing} title={T('এখন কোনো সতর্কতা নেই', 'No alerts right now')} text={T('নতুন কিছু দেখা দিলে এখানে আসবে।', 'New warnings will appear here.')} />}
        {wx.filter((w) => w.level === 'high').map((w) => <WeatherCard key={`${union.id}-${w.id}`} w={w} union={union} sign={sign} />)}
        {hs.map((h) => <ClusterCard key={h.id} h={h} union={union} />)}
        {wx.filter((w) => w.level !== 'high').map((w) => <WeatherCard key={`${union.id}-${w.id}`} w={w} union={union} sign={sign} />)}
        {sat.length > 0 && (
          <Card className="lift border-l-4 !border-l-sky-700 p-5 transition-all duration-200 hover:shadow-md">
            <div className="flex flex-wrap items-center gap-2"><Satellite size={19} className="text-sky-700" /><h2 className="text-[17px] font-bold">{T(`উপগ্রহে ${num(sat.length, 'bn')}টি জমি দুর্বল বা অস্বাভাবিক দেখাচ্ছে`, `${num(sat.length, 'en')} ${sat.length === 1 ? 'field looks' : 'fields look'} weak or unusual from space`)}</h2><Tags list={['REAL', 'RULE']} /></div>
            <p className="mt-0.5 text-[12.5px] text-muted">{T('সেন্টিনেল-২-এর শেষ পরিষ্কার ছবি, ১০ মিটার। উপগ্রহ রোগ চিনতে পারে না, শুধু দেখায় কোথায় ফসল দুর্বল; জমিতে গিয়ে দেখা দরকার।', 'Latest clear Sentinel-2 pass, 10 m. A satellite cannot name a disease, only show where the crop is weaker; it needs a field visit.')}</p>
            <ul className="mt-3 divide-y divide-border">
              {sat.map(({ p, r, f }) => (
                <li key={p.id} className="flex flex-wrap items-start justify-between gap-3 py-2.5 transition hover:bg-black/[.01] rounded-lg px-1">
                  <div className="min-w-0 flex-1">
                    <div className="text-[14.5px] font-semibold">{L(farmerOf(p.owner)?.name) || p.owner} · {L(p.name)} <span className={`chip ml-1 ${r.level === 'warn' ? LEVEL.high.cls : LEVEL.medium.cls}`}>{r.level === 'warn' ? L(LEVEL.high) : L(LEVEL.medium)}</span></div>
                    <div className="text-[13.5px] leading-5 text-ink/80">{L(f)}</div>
                    <div className="text-[12px] text-muted">{T(`ছবি ${fmtDate(parseISO(r.last.d), 'bn')} · সবুজ ${num(r.last.ndvi, 'bn', { dp: 2 })}`, `Pass ${fmtDate(parseISO(r.last.d), 'en')} · NDVI ${num(r.last.ndvi, 'en', { dp: 2 })}`)}</div>
                  </div>
                  <Link to={`/officer/farmers/${p.owner}`} className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2.5 text-[14px] font-semibold text-primary-700 hover:bg-primary-50 transition active:scale-95">{T('জমি দেখুন', 'See field')}<ChevronRight size={16} /></Link>
                </li>
              ))}
            </ul>
          </Card>
        )}
        {waterAlerts.map((r) => (
          <Card key={r.id} className="lift flex flex-wrap items-center gap-3 border-l-4 !border-l-clay-500 p-5 transition-all duration-200 hover:shadow-md">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-clay-50 text-clay-700"><Droplets size={19} /></span>
            <div className="min-w-0 flex-1"><div className="font-bold">{T(`জমি খুব শুকনো: ${L(farmerOf(r.farmerId)?.name)}`, `Field badly dry: ${L(farmerOf(r.farmerId)?.name)}`)}</div><div className="text-[13.5px] text-muted">{cropName(r.crop, lang)}, {lang === 'bn' ? r.villageBn : r.village} · {T('FAO-56 মাটির পানির হিসাবে লাল সংকেত', 'red on the FAO-56 soil-water balance')}</div></div>
            <Link to={`/officer/requests/${r.id}`} className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2.5 text-[14px] font-semibold text-primary-700 hover:bg-primary-50 transition active:scale-95">{T('খুলুন', 'Open')}<ChevronRight size={16} /></Link>
          </Card>
        ))}
        {gluts.map(({ c, g }) => {
          const peakWeek = g.bins.size ? [...g.bins.entries()].reduce((a, b) => (b[1] > a[1] ? b : a))[0] : null;
          const growers = new Set(union.plans.filter((p) => p.crop === c).map((p) => p.plot_id)).size;
          return (
            <Card key={c} className="lift flex flex-wrap items-center gap-3 border-l-4 !border-l-paddy-500 p-5 transition-all duration-200 hover:shadow-md">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-paddy-50 text-paddy-700"><TrendingDown size={19} /></span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 font-bold">{T(`${bnOf(cropName(c, 'bn'))} দাম পড়ার ঝুঁকি`, `${cropName(c, 'en')}: price-drop risk`)} <span className={`chip ${RISK_STYLE[g.risk.level].cls}`}>{L(RISK_STYLE[g.risk.level])}</span></div>
                <div className="text-[13.5px] text-muted">{T(`সবচেয়ে ব্যস্ত সপ্তাহে (${peakWeek != null ? fmtDate(weekStart(peakWeek), 'bn') : '–'}) স্বাভাবিকের ${num(g.peak, 'bn', { dp: 1 })} গুণ ফসল উঠবে · ${num(growers, 'bn')} জন কৃষক`, `The busiest week (${peakWeek != null ? fmtDate(weekStart(peakWeek), 'en') : '–'}) brings ${num(g.peak, 'en', { dp: 1 })}× the normal amount · ${num(growers, 'en')} farmers`)}</div>
              </div>
              <Link to="/officer/planting" className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2.5 text-[14px] font-semibold text-primary-700 hover:bg-primary-50 transition active:scale-95">{T('লাগানোর পালা দেখুন', 'See planting slots')}<ChevronRight size={16} /></Link>
            </Card>
          );
        })}
      </div>
      <Note className="mt-6">{T('এখানে সতর্কবার্তা শুধু এই ব্রাউজারের ডেমোতে সংরক্ষিত হয়; কৃষকের ফোনে বা অন্য ডিভাইসে পৌঁছায় না। লাইভ বার্তা পাঠাতে অনুমোদিত কর্মকর্তা-লগইন ও সার্ভার সংযোগ দরকার।', 'Warnings here are saved only in this browser’s demo; they do not reach farmers’ phones or other devices. Live delivery requires authenticated officer access and a configured server.')} <Tags list={['AI']} /></Note>

      {/* Surakkha-FL Privacy-Preserving Federated Pest Radar + 72h Haor SAR Fallback + DAE Art. 14 Oversight & Open Exports */}
      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <Card className="p-5 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-[17px] font-bold">
                <Lock size={17} className="text-primary-700" />
                {T('সুরক্ষা-এফএল গোপনীয়তা-সুরক্ষিত পেস্ট রাডার', 'Surakkha-FL Privacy-Preserving Pest Radar')}
              </h2>
              <p className="text-[12.5px] text-muted">
                {T('কোনো ছবি বা কণ্ঠস্বর ডিভাইস ছাড়ে না; শুধু DP-নয়েজড LoRA ওজন (ε ≤ ০.৫) যুক্ত হয়।', 'No raw field photos or voice clips leave the hub; only DP-noised LoRA deltas (ε <= 0.5) aggregate.')}
              </p>
            </div>
            <ProvenanceBadges list={['SIMULATED', 'ASSUMPTION']} />
          </div>
          <div className="grid grid-cols-3 gap-2 rounded-xl bg-canvas p-3 text-[12.5px]">
            <div><dt className="text-muted">{T('সর্বোচ্চ ε', 'Max ε spent')}</dt><dd className="font-mono font-bold text-emerald-700">{flSummary.maxEpsilonObserved} / {flSummary.epsilonCap}</dd></div>
            <div><dt className="text-muted">{T('সক্রিয় হাব', 'Active hubs')}</dt><dd className="font-mono font-bold">{num(flSummary.activeHubs, lang)}/{num(flSummary.totalHubs, lang)}</dd></div>
            <div><dt className="text-muted">{T('সম্মত কৃষক', 'Consented')}</dt><dd className="font-mono font-bold">{num(flSummary.consentedFarmers, lang)}</dd></div>
          </div>
          <div className="rounded-xl border border-border bg-white p-3 text-[12px]">
            <div className="font-semibold text-ink">{L(activeHub.name)} · LoRA r={loraPreview.loraRank} ({num(loraPreview.totalUpdateParams, lang)} params)</div>
            <div className="mt-1 font-mono text-[11px] text-muted break-all">
              weights[0..5]: [{loraPreview.previewWeights.join(', ')}] · rawUploaded: {String(loraPreview.rawDataUploaded)}
            </div>
          </div>
          <div className="space-y-1.5">
            {flSummary.rows.map((row) => (
              <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 px-3 py-2 text-[12.5px]">
                <div className="min-w-0">
                  <span className="font-semibold">{L(row.name)}</span>
                  <span className="ml-2 font-mono text-[11px] text-muted">ε={row.epsilonSpent} · {row.dominantSignal}</span>
                </div>
                <button
                  type="button"
                  onClick={() => toggleHubConsent(row.id)}
                  className={`min-h-[32px] rounded-full px-2.5 py-0.5 text-[11px] font-bold cursor-pointer ${row.consentStatus === 'active' ? 'bg-emerald-100 text-emerald-900' : 'bg-red-100 text-red-800'}`}
                >
                  {row.consentStatus === 'active' ? T('কণ্ঠ সম্মতি চালু (প্রত্যাহার)', 'Voice consent ON (revoke)') : T('প্রত্যাহারকৃত (পুনরায় দিন)', 'Revoked (re-grant)')}
                </button>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-5 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-[17px] font-bold">
                <Waves size={17} className="text-sky-700" />
                {T('৭২-ঘণ্টা হাওর আগাম বন্যা ও FFWC→SAR ফলব্যাক', '72-hr Haor Flash-Flood & FFWC→SAR Fallback')}
              </h2>
              <p className="text-[12.5px] text-muted">{L(haorAlert.headline)}</p>
            </div>
            <ProvenanceBadges list={haorAlert.fallbackUsed ? ['SAT', 'MODEL', 'SIMULATED'] : ['STATION', 'RULE']} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => dispatch({ type: 'toggleFfwcOffline' })}
              className={`min-h-[36px] rounded-full px-3 py-1 text-[12px] font-bold ring-1 cursor-pointer ${ffwcOfflineSim ? 'bg-red-600 text-white ring-red-700' : 'bg-white text-ink ring-border'}`}
            >
              {ffwcOfflineSim ? T('FFWC অফলাইন → S1 SAR + বরাক ৩৬ঘণ্টা সক্রিয়', 'FFWC Offline → S1 SAR + Barak 36h Active') : T('FFWC গেজ অনলাইন (ফলব্যাক টেস্ট করুন)', 'FFWC Online (simulate offline fallback)')}
            </button>
            <label className="text-[12px] font-semibold">
              {T('পাকা (%)', 'Maturity (%)')}: {num(haorMaturity, lang)}%
              <input type="range" min={50} max={95} step={5} value={haorMaturity} onChange={(e) => setHaorMaturity(Number(e.target.value))} className="ml-2 align-middle accent-primary-700" />
            </label>
          </div>
          {haorAlert.advice.map((a, idx) => (
            <Note key={idx} tone={haorAlert.earlyHarvestAlert ? 'warn' : 'info'}>{L(a)}</Note>
          ))}
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-[12px] text-amber-950 space-y-1">
            <div className="flex items-center gap-1.5 font-bold"><AlertTriangle size={14} />{T('নন-ক্যাডাস্ট্রাল FTW ১০মি সতর্কতা ও স্কেল অমিল', 'Non-Cadastral FTW 10m & Scale Safeguard')}</div>
            <p>{L(FTW_SAFEGUARD.caveat)}</p>
            {scaleWarning?.warning && <p className="text-muted">{L(scaleWarning.warning)}</p>}
          </div>
        </Card>
      </div>

      <Card className="mt-5 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-[17px] font-bold">
              <ShieldCheck size={17} className="text-primary-700" />
              {T('DAE SAAO DPI সক্ষমতা, Art. 14 গেট ও উন্মুক্ত এক্সপোর্ট', 'DAE SAAO DPI Capacity, Art. 14 Gate & Open Exports')}
            </h2>
            <p className="text-[12.5px] text-muted">
              {T(`${num(dpi.saaoCount, 'bn')} জন SAAO · মাসে ${num(dpi.netHoursFreedForFieldVisits, 'bn')} ঘণ্টা মাঠের কাজের জন্য সাশ্রয় (${num(dpi.fteEquivalentSaved, 'bn')} FTE)`, `${dpi.saaoCount} SAAOs · ${dpi.netHoursFreedForFieldVisits} hrs/mo freed for field visits (${dpi.fteEquivalentSaved} FTE)`)}
            </p>
          </div>
          <ProvenanceBadges list={['ASSUMPTION', 'RULE']} />
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => dispatch(art14Approved ? { type: 'revokeArt14', key: 'alerts_broadcast' } : { type: 'approveArt14', key: 'alerts_broadcast', actionType: 'officer_advisory_broadcast', reviewerRole: 'officer' })}
            className={`min-h-[40px] rounded-xl px-4 py-2 text-[13px] font-bold cursor-pointer ${art14Gate.allowed ? 'bg-emerald-700 text-white' : 'bg-amber-600 text-white'}`}
          >
            {art14Gate.allowed ? T('Art. 14 মানব-অনুমোদন সক্রিয় ✓', 'Art. 14 Human Oversight Approved ✓') : T('Art. 14 ব্রডকাস্ট অনুমোদন দিন', 'Approve Art. 14 Broadcast Gate')}
          </button>
          <Button variant="secondary" onClick={exportUnionFiboa} className="!py-2 text-[13px]">
            <Download size={15} />
            {T('fiboa GeoJSON', 'Export fiboa GeoJSON')}
          </Button>
          <Button variant="secondary" onClick={exportAdaptAlert} className="!py-2 text-[13px]">
            <Download size={15} />
            {T('ADAPT / AGROVOC', 'Export ADAPT / AGROVOC')}
          </Button>
          <Link to="/officer/institutional" className="ml-auto text-[13px] font-bold text-primary-700 underline">
            {T('প্রাতিষ্ঠানিক কনসোল দেখুন →', 'Open Institutional Console →')}
          </Link>
        </div>
      </Card>
    </div>
  );
}
