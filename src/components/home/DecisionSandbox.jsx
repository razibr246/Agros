// Interactive Agros Decision Sandbox (Home Page).
// Lets farmers, officers, and NASA Space Apps judges interactively test how
// NASA POWER climate, soil physics, and farmer priorities dynamically drive crop rotation decisions in 0ms.
import { useState, useMemo, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Sprout, Droplets, Coins, ShieldCheck, Layers, Timer, ChevronRight, Sparkles, SlidersHorizontal, MapPin, Loader2 } from 'lucide-react';
import { useStore, climates, soilData, loadClimate } from '../../store';
import { ScoreRing, Tags, LABEL_STYLE, climateTag } from '../ui';
import SeasonRibbon from '../charts/SeasonRibbon';
import { decide } from '../../engine/decision';
import { buildDemo } from '../../data/demo';
import { makeUnion } from '../../engine/world';
import { recommendRotation } from '../../engine/rotation';
import { PLAN_SEASON, THEN, NOW } from '../../engine/climate';
import amanNormals from '../../data/radar/aman_normals.json';
import { num, fmtDate, fmtBangla, banglaDate, daysBetween, bnDigits } from '../../engine/dates';

const DEMO = buildDemo();

const SIM_PLACES = [
  { id: 'godagari', farmerId: 'RAHIM', unionId: 'Deopara', nameBn: 'গোদাগাড়ী · বরেন্দ্র', nameEn: 'Godagari · Barind' },
  { id: 'dhamrai', farmerId: 'RAZIB', unionId: 'Chauhat', nameBn: 'ধামরাই · পলল', nameEn: 'Dhamrai · Floodplain' },
  { id: 'gowainghat', farmerId: 'RAHIMA', unionId: 'Rustampur', nameBn: 'গোয়াইনঘাট · হাওর', nameEn: 'Gowainghat · Haor' },
  { id: 'dacope', farmerId: 'PRAHLAD', unionId: 'Tildanga', nameBn: 'দাকোপ · উপকূল', nameEn: 'Dacope · Coast' },
  { id: 'bakerganj', farmerId: 'KADER', unionId: 'Garuria', nameBn: 'বাকেরগঞ্জ · জোয়ার', nameEn: 'Bakerganj · Tidal' },
  { id: 'gangachara', farmerId: 'MOFIZUL', unionId: 'Kolkanda', nameBn: 'গঙ্গাচড়া · চর', nameEn: 'Gangachara · Char' },
  { id: 'sitakunda', farmerId: 'DIDARUL', unionId: 'Saidpur', nameBn: 'সীতাকুণ্ড · পাহাড়', nameEn: 'Sitakunda · Hills' },
];

const DS_CSS = `
@keyframes ds-pop{0%{opacity:0;transform:translateY(8px) scale(.97)}100%{opacity:1;transform:translateY(0) scale(1)}}
@keyframes ds-bar{from{transform:scaleX(0)}to{transform:scaleX(1)}}
@keyframes ds-ping{0%{transform:scale(1);opacity:.72}100%{transform:scale(2.5);opacity:0}}
@keyframes ds-sheen{0%{transform:translateX(-110%)}100%{transform:translateX(120%)}}
.ds-pop{animation:ds-pop .42s cubic-bezier(.2,.85,.25,1) both}
.ds-bar{transform-origin:0% 50%;animation:ds-bar .65s cubic-bezier(.2,.8,.2,1) both}
.ds-ping{animation:ds-ping 1.7s ease-out infinite}
.ds-pill{transition:transform .18s cubic-bezier(.2,.8,.2,1),box-shadow .2s,background-color .2s,color .2s,border-color .2s}
.ds-pill:hover{transform:translateY(-1px)}
.ds-card{position:relative;transition:transform .35s cubic-bezier(.2,.8,.2,1),box-shadow .35s}
.ds-card::before{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(115deg,transparent 35%,rgba(255,255,255,.32) 50%,transparent 65%);transform:translateX(-110%);border-radius:inherit}
.ds-card:hover::before{animation:ds-sheen .9s cubic-bezier(.2,.8,.2,1)}
@media (prefers-reduced-motion:reduce){.ds-pop,.ds-bar,.ds-ping,.ds-card::before{animation:none!important}.ds-pill:hover{transform:none}}
`;

const SIM_PRIORITIES = [
  { id: 'water', icon: Droplets, nameBn: 'সেচ কম', nameEn: 'Water Saver' },
  { id: 'income', icon: Coins, nameBn: 'আয় বেশি', nameEn: 'Max Profit' },
  { id: 'risk', icon: ShieldCheck, nameBn: 'ঝুঁকি কম', nameEn: 'Low Risk' },
  { id: 'soil', icon: Layers, nameBn: 'মাটি সুরক্ষা', nameEn: 'Soil Health' },
  { id: 'early', icon: Timer, nameBn: 'আগাম ফসল', nameEn: 'Early Harvest' },
];

const SIM_CROPS = [
  { id: 'wheat', nameBn: 'গম', nameEn: 'Wheat' },
  { id: 'maize', nameBn: 'ভুট্টা', nameEn: 'Maize' },
  { id: 'mustard', nameBn: 'সরিষা', nameEn: 'Mustard' },
  { id: 'lentil', nameBn: 'মসুর', nameEn: 'Lentil' },
  { id: 'potato', nameBn: 'আলু', nameEn: 'Potato' },
];

export default function DecisionSandbox() {
  const { s, T, L, decision: d, dispatch, today, econ } = useStore();
  const navigate = useNavigate();
  const lang = s.lang;
  const [tab, setTab] = useState('sim'); // 'field' | 'sim'

  // Simulator interactive state
  const [placeId, setPlaceId] = useState('godagari');
  const [priorityId, setPriorityId] = useState('water');
  const [cropId, setCropId] = useState('wheat');
  const [climMap, setClimMap] = useState(() => ({ ...climates }));
  const [loadingClim, setLoadingClim] = useState(false);

  const place = SIM_PLACES.find((p) => p.id === placeId) ?? SIM_PLACES[0];
  const farmer = DEMO.farmers.find((f) => f.id === place.farmerId) ?? DEMO.farmers[0];

  // Lazily load NASA POWER climate data when switching to any of the 7 divisions
  useEffect(() => {
    if (climMap[placeId] || climates[placeId]) {
      setLoadingClim(false);
      if (!climMap[placeId] && climates[placeId]) setClimMap((prev) => ({ ...prev, [placeId]: climates[placeId] }));
      return undefined;
    }
    let alive = true;
    setLoadingClim(true);
    loadClimate(placeId)
      .then((loaded) => {
        if (!alive) return;
        const c = loaded || climates[placeId];
        if (c) setClimMap((prev) => (prev[placeId] === c ? prev : { ...prev, [placeId]: c }));
        setLoadingClim(false);
      })
      .catch(() => { if (alive) setLoadingClim(false); });
    return () => { alive = false; };
  }, [placeId, climMap]);

  // Run pure decision engine in real-time
  const simDecision = useMemo(() => {
    const clim = climMap[placeId] ?? climates[placeId] ?? climates.godagari;
    if (!clim) return d;
    const soil = soilData.unions[place.unionId] ?? soilData.unions.Deopara;
    const union = makeUnion(clim, DEMO, place.unionId);
    const plot = { ...farmer, last_crop: cropId };
    return decide({
      clim,
      soil,
      plot,
      union,
      priorities: [priorityId],
      econ,
      today,
    });
  }, [placeId, priorityId, cropId, place.unionId, farmer, econ, today, d, climMap]);

  // The calendar under the answer follows the same settings: the crop above, what comes after it, then T. Aman on the
  // place's usual transplanting day (Sentinel-1 radar), exactly as the farmer pages work it out.
  const simPlan = useMemo(() => {
    const clim = climMap[placeId] ?? climates[placeId] ?? climates.godagari;
    if (!clim || simDecision === d) return null;
    const soil = soilData.unions[place.unionId] ?? soilData.unions.Deopara;
    const doy = amanNormals.transplantNormal[placeId];
    const rotation = recommendRotation({ clim, soil, plot: { ...farmer, last_crop: cropId }, chosen: simDecision.rec, priorities: [priorityId], amanT: doy ? Date.UTC(PLAN_SEASON, 0, doy) : null });
    return { chosen: simDecision.rec, rotation };
  }, [simDecision, d, placeId, place.unionId, farmer, cropId, priorityId, climMap]);

  const activeDec = tab === 'field' ? d : simDecision;
  const st = LABEL_STYLE[activeDec.label] ?? LABEL_STYLE.KEEP;
  const animKey = tab === 'field' ? `field-${d.rec.crop.id}` : `${placeId}-${priorityId}-${cropId}-${climMap[placeId] ? '1' : '0'}`;
  const btThen = activeDec.rec?.bt?.then;
  const btNow = activeDec.rec?.bt?.now;
  const thenPct = btThen?.n ? Math.round((btThen.safe / btThen.n) * 100) : 0;
  const nowPct = btNow?.n ? Math.round((btNow.safe / btNow.n) * 100) : 0;

  // Apply simulated settings and navigate to Planner
  const handleApplyToPlanner = () => {
    dispatch({ type: 'chooseFarmer', id: place.farmerId });
    dispatch({ type: 'set', patch: { priorities: [priorityId] } });
    navigate('/farmer/plan');
  };

  return (
    <div
      className="ds-card surface-card spotlight-card lift mt-6 overflow-hidden rounded-[28px] border border-primary-200/80 bg-white/95 p-5 sm:p-7 shadow-[var(--shadow-card)] transition-all duration-300 hover:shadow-xl"
      style={{ animation: 'rise 1.2s var(--ease-smooth) .65s both' }}
    >
      <style>{DS_CSS}</style>
      {/* Tab Switcher & Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-4">
        <div className="flex items-center gap-2" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'sim'}
            onClick={() => setTab('sim')}
            className={`flex items-center gap-2 rounded-full px-4 py-2 text-[13.5px] font-bold transition-all duration-200 active:scale-95 ${
              tab === 'sim'
                ? 'bg-gradient-to-r from-primary-700 to-sky-700 text-white shadow-xs'
                : 'bg-canvas text-muted hover:bg-border/60 hover:text-ink'
            }`}
          >
            <Sparkles size={15} className={tab === 'sim' ? 'text-amber-300' : ''} />
            <span>{T('নিজে বদলে দেখুন', 'Try your own settings')}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === 'field'}
            onClick={() => setTab('field')}
            className={`flex items-center gap-2 rounded-full px-4 py-2 text-[13.5px] font-bold transition-all duration-200 active:scale-95 ${
              tab === 'field'
                ? 'bg-primary-700 text-white shadow-xs'
                : 'bg-canvas text-muted hover:bg-border/60 hover:text-ink'
            }`}
          >
            <Sprout size={15} />
            <span>{T('নমুনা কৃষক রহিমের মাঠ', 'Sample farmer Rahim’s field')}</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11.5px] font-bold text-emerald-800 ring-1 ring-emerald-200">
            {loadingClim
              ? <Loader2 size={12} className="animate-spin text-emerald-700" aria-hidden />
              : <span className="relative inline-flex h-2 w-2"><span className="ds-ping absolute inset-0 rounded-full bg-emerald-500" /><span className="relative h-2 w-2 rounded-full bg-emerald-500" /></span>}
            <span>{loadingClim ? T('আবহাওয়া আসছে…', 'Loading climate…') : T('আপনার ব্রাউজারেই হিসাব', 'Worked out in your browser')}</span>
          </span>
          <Tags list={[climateTag(), 'RULE']} />
        </div>
      </div>

      {/* Simulator Controls Strip (Only in 'sim' tab) */}
      {tab === 'sim' && (
        <div className="mt-4 space-y-3 rounded-2xl border border-border/80 bg-canvas/60 p-4 transition-all">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] font-semibold text-muted">
            <span className="flex items-center gap-1.5 uppercase tracking-wider">
              <SlidersHorizontal size={13} className="text-primary-600" />
              {T('তিনটি জিনিস বদলে দেখুন', 'Change any of the three')}
            </span>
            <span className="text-primary-700">
              {T('চাপ দিলেই নিচের সুপারিশ বদলায়', 'The advice below updates as you click')}
            </span>
          </div>

          {/* Place Selector */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-20 text-[12px] font-semibold text-muted flex items-center gap-1">
              <MapPin size={12} /> {T('এলাকা:', 'Place:')}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {SIM_PLACES.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPlaceId(p.id)}
                  className={`ds-pill rounded-full px-3 py-1 text-[12.5px] font-semibold active:scale-95 ${
                    placeId === p.id
                      ? 'border border-primary-600 bg-primary-600 text-white shadow-xs'
                      : 'border border-border bg-white text-muted hover:border-primary-300 hover:text-ink'
                  }`}
                >
                  {L({ bn: p.nameBn, en: p.nameEn })}
                </button>
              ))}
            </div>
          </div>

          {/* Priority Selector */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-20 text-[12px] font-semibold text-muted">
              {T('চাওয়া:', 'Goal:')}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {SIM_PRIORITIES.map((pr) => {
                const Icon = pr.icon;
                return (
                  <button
                    key={pr.id}
                    type="button"
                    onClick={() => setPriorityId(pr.id)}
                    className={`ds-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12.5px] font-semibold active:scale-95 ${
                      priorityId === pr.id
                        ? 'border border-sky-600 bg-sky-600 text-white shadow-xs'
                        : 'border border-border bg-white text-muted hover:border-sky-300 hover:text-ink'
                    }`}
                  >
                    <Icon size={13} />
                    <span>{L({ bn: pr.nameBn, en: pr.nameEn })}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Base Crop Selector */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-20 text-[12px] font-semibold text-muted">
              {T('আগের ফসল:', 'Last crop:')}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {SIM_CROPS.map((cr) => (
                <button
                  key={cr.id}
                  type="button"
                  onClick={() => setCropId(cr.id)}
                  className={`ds-pill rounded-full px-3 py-1 text-[12px] font-semibold active:scale-95 ${
                    cropId === cr.id
                      ? 'border border-amber-600 bg-amber-600 text-white shadow-xs'
                      : 'border border-border bg-white text-muted hover:border-amber-300 hover:text-ink'
                  }`}
                >
                  {L({ bn: cr.nameBn, en: cr.nameEn })}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Main Dynamic Decision Viewport */}
      <div key={animKey} className="ds-pop mt-5 flex flex-wrap items-center justify-between gap-5">
        <div className="flex min-w-0 grow basis-[18rem] items-center gap-4">
          <div className="flex flex-col items-center">
            <div className="rounded-2xl bg-gradient-to-br from-emerald-50/80 to-white p-1.5 shadow-2xs ring-1 ring-primary-100">
              <ScoreRing value={activeDec.rec.score} size={64} />
            </div>
            <span className="mt-1 whitespace-nowrap text-[11px] font-semibold text-muted">
              {T('১০০-এর মধ্যে', 'out of 100')}
            </span>
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-2.5 py-0.5 text-[12px] font-bold text-white shadow-2xs ${st.bg}`}>
                {L(st)}
              </span>
              <p className="font-display text-[22px] font-bold leading-tight sm:text-[26px]">
                {L(activeDec.rec.crop.name)}
              </p>
              {tab === 'sim' && (
                <span className="rounded-full bg-canvas px-2 py-0.5 text-[11.5px] font-semibold text-muted ring-1 ring-border/70">
                  {L({ bn: place.nameBn, en: place.nameEn })}
                </span>
              )}
            </div>

            <p className="mt-1.5 text-[15px] font-semibold text-ink/85">
              {(() => {
                const left = daysBetween(today, activeDec.rec.t0);
                const y = banglaDate(activeDec.rec.t0).year;
                const when = T(
                  `লাগানোর দিন ${fmtBangla(activeDec.rec.t0, 'bn')} ${bnDigits(y)} (${fmtDate(activeDec.rec.t0, 'bn')})`,
                  `Plant on ${fmtDate(activeDec.rec.t0, 'en')} (${fmtBangla(activeDec.rec.t0, 'en')} ${y})`
                );
                const cd =
                  left > 0
                    ? T(`আর ${num(left, 'bn')} দিন`, `${left} ${left === 1 ? 'day' : 'days'} to go`)
                    : left === 0
                    ? T('আজই', 'today')
                    : T(`${num(-left, 'bn')} দিন আগে পেরিয়েছে`, `${-left} ${-left === 1 ? 'day' : 'days'} ago`);
                return (
                  <>
                    {when} ·{' '}
                    <span className={`font-bold tabular ${left < 0 ? 'text-clay-700' : 'text-paddy-700'}`}>
                      {cd}
                    </span>
                  </>
                );
              })()}
            </p>

            {/* Animated 25-season reliability bars: THEN vs NOW */}
            {btThen && btNow && (
              <div className="mt-2.5 grid max-w-md grid-cols-1 gap-1.5 sm:grid-cols-2">
                <div className="rounded-xl bg-canvas/85 px-2.5 py-1.5 ring-1 ring-border/60">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-muted">
                    <span>{T(`আগে (${bnDigits(`${THEN[0]}–${THEN[THEN.length - 1]}`)})`, `Before (${THEN[0]}–${THEN[THEN.length - 1]})`)}</span>
                    <span className="tabular font-bold text-ink">{T(`${num(btThen.safe, 'bn')}/${num(btThen.n, 'bn')}`, `${btThen.safe}/${btThen.n}`)}</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-border/60">
                    <div className="ds-bar h-full rounded-full bg-sky-500" style={{ width: `${thenPct}%` }} />
                  </div>
                </div>
                <div className="rounded-xl bg-canvas/85 px-2.5 py-1.5 ring-1 ring-border/60">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-muted">
                    <span>{T(`এখন (${bnDigits(`${NOW[0]}–${NOW[NOW.length - 1]}`)})`, `Now (${NOW[0]}–${NOW[NOW.length - 1]})`)}</span>
                    <span className="tabular font-bold text-primary-800">{T(`${num(btNow.safe, 'bn')}/${num(btNow.n, 'bn')}`, `${btNow.safe}/${btNow.n}`)}</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-border/60">
                    <div className="ds-bar h-full rounded-full bg-emerald-600" style={{ width: `${nowPct}%`, animationDelay: '100ms' }} />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Action Link / Buttons */}
        <div className="flex flex-col items-end gap-2.5">
          {tab === 'sim' ? (
            <button
              type="button"
              onClick={handleApplyToPlanner}
              className="btn-gloss inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-[14px] font-semibold text-white shadow-sm transition-transform active:scale-95"
            >
              <Sprout size={16} />
              <span>{T('এই পছন্দ নিয়ে পরিকল্পনায় যান', 'Open with these settings')}</span>
              <ChevronRight size={15} />
            </button>
          ) : (
            <Link
              to="/farmer/plan"
              className="inline-flex items-center gap-1.5 text-[14.5px] font-semibold text-primary-700 underline-offset-4 hover:underline transition-colors hover:text-paddy-700"
            >
              {T('পুরো হিসাব দেখুন', 'See the full working')}
              <ChevronRight size={15} />
            </Link>
          )}
        </div>
      </div>

      {/* Season Timeline Ribbon (in both tabs) */}
      <div className="mt-5">
        <SeasonRibbon plan={tab === 'sim' ? simPlan : null} />
      </div>
    </div>
  );
}
