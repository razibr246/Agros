// Officer triage (redesign step 5): every planned farm in the upazila through the farmer's own hazard list, worst
// first, with filters by union and hazard, a map of farms that share a hazard, the river flood outlook, and an SMS
// draft per group that the officer reads, edits and saves. Nothing goes out in the office's name without that.
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Send, CheckCircle2, Users, ChevronRight, Copy, AlertTriangle, ShieldCheck, Waves, Download, Lock } from 'lucide-react';
import { useStore } from '../../store';
import { PageHeader, Card, Button, Tags, Note, SmsMeter } from '../../components/ui';
import { ProvenanceBadges } from '../../components/compliance/AiDisclosure';
import MapView from '../../components/map/MapView';
import { LazyMount } from '../../components/SectionNav';
import FloodPanel from '../../components/officer/FloodPanel';
import VisitPlanner from '../../components/officer/VisitPlanner';
import { fetchLiveWeather } from '../../engine/water';
import { fetchRiverForecast, haorFlashFloodAlert } from '../../engine/riverFlood';
import { FTW_SAFEGUARD, agroPolygonScaleMismatch } from '../../engine/harmonize';
import { DEFAULT_SURAKKHA_HUBS, hubMonitoringSummary } from '../../engine/surakkhaFL';
import { daeDpiCapacity } from '../../engine/institutional';
import { evaluateArt14OversightGate } from '../../engine/compliance';
import { toFiboaFeatureCollection, toAdaptCropOperation, mapAgrovocUri } from '../../engine/openExports';
import { withSavedCopy, rebaseWeather } from '../../engine/savedCopy';
import { triageFarms, filterTriage, triageCounts, hazardClusters, smsDraft, smsInfo } from '../../engine/triage';
import { BLOCKER_CATALOG } from '../../engine/triangle';
import { HAZARD_NAMES, LIGHT_IDS } from '../../engine/farmerHome';
import { cropName } from '../../engine/crops';
import { num, bnDigits, iso, parseISO, fmtDate, todayDhaka } from '../../engine/dates';
import { STORAGE_PREFIX } from '../../config/brand';
import glofasCells from '../../data/water/glofas_cells.json';

const SEV = { high: ['#b42318', 'bg-red-100 text-red-800', 'বেশি', 'High'], medium: ['#d97706', 'bg-amber-100 text-amber-900', 'মাঝারি', 'Medium'] };
const store = () => { try { return window.localStorage; } catch { return null; } };

// The live 16-day forecast at each union centre (one call per union, shared by its farms), with the saved copy offline.
function useUnionForecasts(unions) {
  const [wx, setWx] = useState({});
  const key = unions.map((u) => u.id).join(',');
  useEffect(() => {
    let alive = true;
    setWx({});
    const todayISO = iso(todayDhaka());
    for (const u of unions) {
      const { lat, lon } = u.meta ?? {};
      if (!Number.isFinite(lat)) continue;
      withSavedCopy(() => fetchLiveWeather(lat, lon), store(), `${STORAGE_PREFIX}.wx.${lat.toFixed(2)},${lon.toFixed(2)}`, { rebase: (w) => rebaseWeather(w, todayISO) })
        .then((w) => { if (alive) setWx((m) => ({ ...m, [u.id]: w || false })); });
    }
    return () => { alive = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return wx;
}

function useRiver(cell) {
  const [river, setRiver] = useState({ loading: true, data: null });
  useEffect(() => {
    let alive = true;
    setRiver({ loading: true, data: null });
    if (!cell?.applies) { setRiver({ loading: false, data: null }); return undefined; }
    withSavedCopy(() => fetchRiverForecast(cell.cell[0], cell.cell[1]), store(), `${STORAGE_PREFIX}.river.${cell.cell.join(',')}`)
      .then((r) => { if (alive) setRiver({ loading: false, data: r }); });
    return () => { alive = false; };
  }, [cell]);
  return river;
}

export default function Triage() {
  const { s, dispatch, T, L, toast, unionsAll, upazilaFarmers, officerUpazila, parcels, today, ffwcOfflineSim, art14Approvals } = useStore();
  const lang = s.lang;
  const unions = useMemo(() => Object.values(unionsAll), [unionsAll]);
  const wxByUnion = useUnionForecasts(unions);
  const riverCell = glofasCells.upazilas[officerUpazila.id] ?? null;
  const river = useRiver(riverCell);
  const [union, setUnion] = useState('');
  const [hazard, setHazard] = useState('');
  const [shown, setShown] = useState(20);

  const flSummary = useMemo(() => hubMonitoringSummary(DEFAULT_SURAKKHA_HUBS), []);
  const haorAlert = useMemo(() => haorFlashFloodAlert({
    sarSaturation: officerUpazila.id === 'gowainghat' || ffwcOfflineSim ? 0.66 : 0.22,
    barakRainMm36h: officerUpazila.id === 'gowainghat' || ffwcOfflineSim ? 128 : 20,
    ffwcGauge: ffwcOfflineSim ? null : { levelM: 10.1, dangerM: 10.75 },
    ffwcOnline: !ffwcOfflineSim,
    maturityPct: 82,
  }), [officerUpazila.id, ffwcOfflineSim]);
  const dpi = useMemo(() => daeDpiCapacity({ saaoCount: 28 }), []);
  const scaleWarning = useMemo(() => agroPolygonScaleMismatch({ polygonHa: 150, fieldHa: 0.45 }), []);
  const art14Approved = Boolean(art14Approvals?.triage_broadcast?.humanApproved);
  const art14Gate = useMemo(() => evaluateArt14OversightGate({
    actionType: 'officer_advisory_broadcast',
    humanApproved: art14Approved,
    reviewerRole: art14Approvals?.triage_broadcast?.reviewerRole ?? null,
    reviewerId: art14Approvals?.triage_broadcast?.reviewerId ?? null,
    reviewedAt: art14Approvals?.triage_broadcast?.reviewedAt ?? null,
  }), [art14Approved, art14Approvals?.triage_broadcast]);

  const exportTriageFiboa = () => {
    const fc = toFiboaFeatureCollection(parcels.slice(0, 8), { crop: 'boro' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(fc, null, 2)], { type: 'application/json' }));
    a.download = `agros-triage-${officerUpazila.id}.fiboa.geojson`;
    a.click();
    toast('ট্রায়াজ fiboa GeoJSON ডাউনলোড হয়েছে', 'Triage fiboa GeoJSON downloaded');
  };
  const exportTriageAdapt = () => {
    const op = toAdaptCropOperation({
      id: `TRIAGE-OP-${officerUpazila.id}`,
      fieldId: `${officerUpazila.id}-triage`,
      operationType: 'irrigation',
      crop: 'boro',
      productName: 'awd',
      rateValue: 15,
      rateUnit: 'cm_pani_pipe',
      areaHa: 0.4,
      notes: `AGROVOC ${mapAgrovocUri('awd').uri}`,
      provenance: 'RULE',
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(op, null, 2)], { type: 'application/json' }));
    a.download = `agros-triage-${officerUpazila.id}-adapt.json`;
    a.click();
    toast('ADAPT/AGROVOC JSON ডাউনলোড হয়েছে', 'ADAPT/AGROVOC JSON downloaded');
  };

  const rows = useMemo(() => {
    const plans = unions.flatMap((u) => u.plans);
    const landform = Object.fromEntries(parcels.filter((p) => p.landform && p.main).map((p) => [p.owner, p.landform]));
    const soilEc = {};
    for (const [k, t] of Object.entries(s.soilTests ?? {})) {
      if (t?.ec == null) continue;
      const owner = parcels.find((p) => p.id === k)?.owner ?? k;
      soilEc[owner] = t.ec;
    }
    const wx = Object.fromEntries(Object.entries(wxByUnion).filter(([, w]) => w));
    return triageFarms({ farms: upazilaFarmers, plans, wxByUnion: wx, river: river.data, riverCell, today, soilEc, landform });
  }, [unions, parcels, s.soilTests, wxByUnion, upazilaFarmers, river.data, riverCell, today]);
  const view = useMemo(() => filterTriage(rows, { union: union || null, hazard: hazard || null }), [rows, union, hazard]);
  const counts = useMemo(() => triageCounts(view), [view]);
  const clusters = useMemo(() => hazardClusters(view).filter((c) => !hazard || c.hazardId === hazard), [view, hazard]);
  const loaded = unions.filter((u) => wxByUnion[u.id] !== undefined).length;
  const failed = unions.filter((u) => wxByUnion[u.id] === false).length;
  const saved = Object.values(wxByUnion).some((w) => w?.saved);
  const sign = T(`উপজেলা কৃষি অফিস, ${officerUpazila.name.bn}`, `Upazila agriculture office, ${officerUpazila.name.en}`);
  const center = union && unionsAll[union] ? [unionsAll[union].meta.lat, unionsAll[union].meta.lon] : officerUpazila.center;
  const points = view.filter((r) => r.worst).slice(0, 300).map((r) => ({ id: r.id, lat: r.lat, lon: r.lon, color: SEV[r.worst][0], r: r.worst === 'high' ? 6 : 4, label: `${L(r.name)}: ${r.hazards.map((h) => L(HAZARD_NAMES[h.id])).join(', ')}` }));

  return (
    <div className="min-w-0 space-y-5">
      <PageHeader eyebrow={T(`${officerUpazila.name.bn} উপজেলা`, `${officerUpazila.name.en} upazila`)} title={T('কোন জমি আগে দেখবেন', 'Which farms first')}
        subtitle={T('প্রতিটি পরিকল্পিত জমি কৃষকের নিজের ঝুঁকির তালিকা দিয়ে দেখা, সবচেয়ে খারাপটি ওপরে। পূর্বাভাস ইউনিয়নের মাঝখানের; কৃষক আর পরিকল্পনা নমুনা।', 'Every planned farm run through the farmer’s own risk list, worst first. The forecast is at each union centre; farmers and plans are sample data.')}
        tags={['MODEL', 'RULE', 'DEMO']} />

      <Card className="p-4 sm:p-5">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[[T('জমি', 'Farms'), counts.farms], [T('দেখা হয়েছে', 'Checked'), counts.checked], [T('ঝুঁকিতে', 'At risk'), counts.atRisk], [T('বেশি ঝুঁকি', 'High risk'), counts.high]].map(([k, v]) => (
            <div key={k} className="rounded-xl bg-canvas px-3 py-2"><div className="text-[12.5px] text-muted">{k}</div><div className="font-display text-[22px] font-bold tabular">{num(v, lang)}</div></div>
          ))}
        </div>
        <p className="mt-2 text-[12.5px] text-muted">
          {loaded < unions.length ? T(`পূর্বাভাস আসছে: ${bnDigits(loaded)}/${bnDigits(unions.length)} ইউনিয়ন`, `Forecasts in: ${loaded} of ${unions.length} unions`) : T('সব ইউনিয়নের পূর্বাভাস এসেছে।', 'Forecasts in for every union.')}
          {failed > 0 && T(` ${bnDigits(failed)}টি ইউনিয়নের পূর্বাভাস আনা যায়নি; সেখানে আবহাওয়ার ঝুঁকি দেখা হয়নি।`, ` ${failed} union forecasts could not be fetched; their weather risks are not checked.`)}
          {saved && T(' কিছু পূর্বাভাস ফোনে সংরক্ষিত কপি থেকে।', ' Some forecasts are from the saved copy on this device.')}
          {' '}{T('জমির মাটির পানির হিসাব এখানে চালানো হয় না (প্রতিটি জমির নিজের মাটি আর সেচের তথ্য লাগে)।', 'The soil water balance is not run here (it needs each field’s own soil and irrigation record).')}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label className="text-[13.5px] font-semibold text-muted" htmlFor="tri-union">{T('ইউনিয়ন', 'Union')}</label>
          <select id="tri-union" value={union} onChange={(e) => setUnion(e.target.value)} className="h-10 rounded-xl border border-border bg-white px-3 text-[14px] leading-tight">
            <option value="">{T('সব ইউনিয়ন', 'All unions')}</option>
            {unions.map((u) => <option key={u.id} value={u.id}>{L(u.meta.full)}</option>)}
          </select>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={T('ঝুঁকি বেছে নিন', 'Filter by hazard')}>
            <button type="button" aria-pressed={!hazard} onClick={() => setHazard('')} className={`min-h-[36px] rounded-full px-3 text-[13px] font-semibold ring-1 ${!hazard ? 'bg-primary-700 text-white ring-primary-700' : 'bg-white ring-border'}`}>{T('সব', 'All')}</button>
            {LIGHT_IDS.filter((id) => id !== 'water').map((id) => {
              const c = counts.by[id];
              return <button key={id} type="button" aria-pressed={hazard === id} onClick={() => setHazard(hazard === id ? '' : id)} className={`min-h-[36px] rounded-full px-3 text-[13px] font-semibold ring-1 ${hazard === id ? 'bg-primary-700 text-white ring-primary-700' : 'bg-white ring-border'}`}>{L(HAZARD_NAMES[id])}{c ? ` ${num(c.high + c.medium, lang)}` : ''}</button>;
            })}
          </div>
        </div>
      </Card>

      <div className="grid items-start gap-5 xl:grid-cols-[1.1fr_.9fr]">
        <Card className="p-4 sm:p-5">
          <h2 className="text-[18px] font-bold">{T('ঝুঁকির জমি মানচিত্রে', 'Farms at risk on the map')}</h2>
          <p className="text-[13px] text-muted">{T('লাল বিন্দু বেশি, কমলা মাঝারি; বৃত্ত একই ঝুঁকির কয়েকটি জমি। অবস্থান আনুমানিক।', 'Red dots high, amber medium; circles are several farms with the same risk. Positions approximate.')}</p>
          <div className="mt-3 overflow-hidden rounded-xl ring-1 ring-border/80">
            <LazyMount height={380} idle><MapView center={center} zoom={union ? 13 : 11} focus={union || undefined} points={points} circles={clusters.map((c) => ({ id: c.key, lat: c.lat, lon: c.lon, radius: 700 + 60 * Math.min(c.n, 20), color: SEV[c.severity][0] }))} height={380} label={T('ঝুঁকির মানচিত্র', 'Risk map')} /></LazyMount>
          </div>
        </Card>
        <FloodPanel river={river.data} riverCell={riverCell} loading={river.loading} />
        <VisitPlanner rows={rows} />
      </div>

      {/* Blueprint M1/M4 Officer Integration Strip: 72h Haor SAR Fallback, Surakkha-FL, FTW Non-Cadastral, DAE DPI & Art. 14 Gate, Exports */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4 sm:p-5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-[16px] font-bold">
              <Waves size={17} className="text-sky-700" />
              {T('হাওর ৭২ঘণ্টা SAR ও সুরক্ষা-এফএল অবস্থা', 'Haor 72h SAR Fallback & Surakkha-FL Status')}
            </h2>
            <ProvenanceBadges list={haorAlert.fallbackUsed ? ['SAT', 'SIMULATED'] : ['STATION', 'SIMULATED']} />
          </div>
          <p className="text-[13px] text-ink/85">{L(haorAlert.headline)}</p>
          <div className="flex flex-wrap items-center gap-2 text-[12px]">
            <button
              type="button"
              onClick={() => dispatch({ type: 'toggleFfwcOffline' })}
              className={`min-h-[34px] rounded-full px-3 py-1 font-bold ring-1 cursor-pointer ${ffwcOfflineSim ? 'bg-red-600 text-white ring-red-700' : 'bg-white text-ink ring-border'}`}
            >
              {ffwcOfflineSim ? T('FFWC অফলাইন → SAR ফলব্যাক চালু', 'FFWC Offline → SAR Fallback ON') : T('FFWC->SAR ফলব্যাক টেস্ট', 'Test FFWC->SAR Fallback')}
            </button>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-900 ring-1 ring-emerald-200">
              <Lock size={12} /> Surakkha-FL: ε={flSummary.maxEpsilonObserved} ≤ {flSummary.epsilonCap} ({num(flSummary.activeHubs, lang)} hubs)
            </span>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-2.5 text-[12px] text-amber-950">
            <b>{T('নন-ক্যাডাস্ট্রাল FTW ১০মি সতর্কতা:', 'Non-cadastral FTW 10m warning:')}</b> {L(FTW_SAFEGUARD.caveat)}
            {scaleWarning?.warning && <span className="mt-1 block text-muted">{L(scaleWarning.warning)}</span>}
          </div>
        </Card>

        <Card className="p-4 sm:p-5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-[16px] font-bold">
              <ShieldCheck size={17} className="text-primary-700" />
              {T('DAE SAAO DPI, Art. 14 গেট ও উন্মুক্ত এক্সপোর্ট', 'DAE SAAO DPI, Art. 14 Gate & Open Exports')}
            </h2>
            <ProvenanceBadges list={['ASSUMPTION', 'RULE']} />
          </div>
          <p className="text-[13px] text-muted">
            {T(`${num(dpi.saaoCount, 'bn')} SAAO · ${num(dpi.totalAssignedFarmers, 'bn')} কৃষক · মাসে ${num(dpi.netHoursFreedForFieldVisits, 'bn')} ঘণ্টা মাঠের কাজ সাশ্রয়`, `${dpi.saaoCount} SAAOs · ${dpi.totalAssignedFarmers} farmers · ${dpi.netHoursFreedForFieldVisits} hrs/mo freed`)}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => dispatch(art14Approved ? { type: 'revokeArt14', key: 'triage_broadcast' } : { type: 'approveArt14', key: 'triage_broadcast', actionType: 'officer_advisory_broadcast', reviewerRole: 'officer' })}
              className={`min-h-[38px] rounded-xl px-3.5 py-1.5 text-[12.5px] font-bold cursor-pointer ${art14Gate.allowed ? 'bg-emerald-700 text-white' : 'bg-amber-600 text-white'}`}
            >
              {art14Gate.allowed ? T('Art. 14 মানব-তদারকি অনুমোদিত ✓', 'Art. 14 Oversight Approved ✓') : T('Art. 14 SMS ব্রডকাস্ট অনুমোদন দিন', 'Approve Art. 14 SMS Gate')}
            </button>
            <Button variant="secondary" onClick={exportTriageFiboa} className="!py-1.5 !px-3 text-[12.5px]">
              <Download size={14} /> fiboa GeoJSON
            </Button>
            <Button variant="secondary" onClick={exportTriageAdapt} className="!py-1.5 !px-3 text-[12.5px]">
              <Download size={14} /> ADAPT / AGROVOC
            </Button>
          </div>
        </Card>
      </div>

      <section aria-labelledby="clusters-h" className="space-y-3">
        <h2 id="clusters-h" className="text-[20px] font-bold">{T('একসঙ্গে বার্তা পাঠানোর দল', 'Groups to message together')}</h2>
        {clusters.length === 0 ? <Note tone="ok">{T('একই ঝুঁকিতে দুই বা বেশি জমির কোনো দল নেই।', 'No group of two or more farms with the same risk.')}</Note>
          : clusters.slice(0, 6).map((c) => <ClusterSms key={c.key} c={c} rows={view} union={unionsAll[c.union]} sign={sign} />)}
      </section>

      <Card className="p-4 sm:p-5">
        <h2 className="text-[20px] font-bold">{T('জমির তালিকা, খারাপ আগে', 'Farms, worst first')}</h2>
        <ol className="mt-3 divide-y divide-border/70">
          {view.slice(0, shown).map((r) => {
            const farmerBlockers = (s.farmerFeedback ?? []).filter((fb) => fb.farmerId === r.id && fb.blocker);
            return (
            <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
              <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${r.worst === 'high' ? 'bg-red-500' : r.worst === 'medium' ? 'bg-amber-500' : r.checked ? 'bg-emerald-500' : 'bg-slate-300'}`} aria-hidden />
              <Link to={`/officer/farmers/${r.id}`} className="min-w-0 font-semibold text-ink hover:underline">{L(r.name)}</Link>
              <span className="text-[13px] text-muted">{L(unionsAll[r.union]?.meta.full)} · {r.crop ? cropName(r.crop, lang) : T('পরিকল্পনা নেই', 'no plan')}</span>
              {farmerBlockers.map((fb) => (
                <span key={fb.id} className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11.5px] font-bold text-amber-950">
                  <AlertTriangle size={11} />
                  {L(BLOCKER_CATALOG[fb.blocker])}
                </span>
              ))}
              <span className="flex flex-wrap gap-1 sm:ml-auto">
                {r.hazards.length ? r.hazards.map((h) => (
                  <span key={h.id} className={`rounded-full px-2 py-0.5 text-[12px] font-semibold ${SEV[h.severity][1]}`}>{L(HAZARD_NAMES[h.id])}{h.daysAhead != null ? ` · ${h.daysAhead <= 0 ? T('আজ', 'today') : T(`${bnDigits(h.daysAhead)} দিনে`, `${h.daysAhead}d`)}` : ''}</span>
                )) : <span className="text-[12px] text-muted">{r.checked ? T('দেখা ঝুঁকি নেই', 'none found') : T('দেখা হয়নি', 'not checked')}</span>}
              </span>
            </li>
            );
          })}
        </ol>
        {view.length > shown && <Button variant="ghost" onClick={() => setShown(shown + 40)} className="mt-2 w-full justify-center">{T(`আরও দেখুন (${bnDigits(view.length - shown)})`, `Show more (${view.length - shown})`)}<ChevronRight size={16} /></Button>}
      </Card>
    </div>
  );
}

// One group's message: drafted from the hazard rule, edited by the officer, saved only on their tap.
function ClusterSms({ c, rows, union, sign }) {
  const { s, dispatch, T, L, toast } = useStore();
  const lang = s.lang;
  const h = rows.find((r) => r.id === c.ids[0])?.hazards.find((x) => x.id === c.hazardId);
  const base = useMemo(() => smsDraft({ hazardId: c.hazardId, date: c.date, advice: h?.advice?.[0], sign, lang }).text, [c.hazardId, c.date, h, sign, lang]);
  const [text, setText] = useState(null);
  const draft = text ?? base;
  const info = smsInfo(draft);
  const advId = `TRI-${c.key}-${c.date ?? 'now'}`;
  const sent = s.advisories.some((a) => a.id === advId);
  const save = () => {
    dispatch({ type: 'addAdvisory', adv: { id: advId, text: draft, to: c.ids, at: todayDhaka(), triage: c.key } });
    toast(`${num(c.ids.length, 'bn')} জনের জন্য নমুনা বার্তা এই ব্রাউজারে রাখা হয়েছে; পৌঁছায়নি`, `Demo message saved in this browser for ${c.ids.length} farmers; not delivered`);
  };
  return (
    <Card className={`border-l-4 p-4 sm:p-5 ${c.severity === 'high' ? '!border-l-red-500' : '!border-l-amber-500'}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded-full px-2.5 py-0.5 text-[12.5px] font-bold ${SEV[c.severity][1]}`}>{T(SEV[c.severity][2], SEV[c.severity][3])}</span>
        <h3 className="text-[16px] font-bold">{L(HAZARD_NAMES[c.hazardId])} · {L(union?.meta.full)}</h3>
        {c.date && <span className="text-[13px] text-muted">{fmtDate(parseISO(c.date), lang)}</span>}
        <span className="ml-auto inline-flex items-center gap-1 text-[13px] font-semibold"><Users size={14} aria-hidden />{T(`${bnDigits(c.n)} জন`, `${c.n} farmers`)}</span>
      </div>
      {h?.rule && <p className="mt-1 text-[12.5px] text-muted">{T('নিয়ম: ', 'Rule: ')}{L(h.rule)} <Tags list={h.tags} /></p>}
      <label className="mt-3 block" htmlFor={advId}>
        <span className="mb-1 block text-[13px] font-semibold text-muted">{T('এসএমএসের খসড়া, দরকারমতো বদলান', 'SMS draft, edit as needed')}</span>
        <textarea id={advId} value={draft} onChange={(e) => setText(e.target.value)} rows={3} disabled={sent} className="w-full rounded-xl border border-border bg-white p-3 text-[15px] leading-7 outline-none focus:border-primary-500 focus:ring-4 focus:ring-primary-500/15 disabled:bg-canvas" />
      </label>
      <SmsMeter text={draft} />
      <p className={`text-[12px] ${info.fits ? 'text-muted' : 'text-red-700'}`}>{info.unicode
        ? T(`বাংলা বার্তা ইউনিকোডে যায়: এক ভাগে ৭০ অক্ষর, ভাগ করলে প্রতি ভাগে ৬৭।`, 'Bangla goes as Unicode: 70 characters in one part, 67 a part when split.')
        : T('ইংরেজি বার্তা: এক ভাগে ১৬০ অক্ষর।', 'English text: 160 characters a part.')}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button disabled={sent} onClick={save}>{sent ? <><CheckCircle2 size={16} />{T('ডেমোতে রাখা হয়েছে', 'Saved in demo')}</> : <><Send size={16} />{T('পড়েছি, ডেমোতে রাখুন', 'Reviewed: save in demo')}</>}</Button>
        <Button variant="secondary" onClick={() => { navigator.clipboard?.writeText(draft); toast('এসএমএস কপি হয়েছে', 'SMS text copied'); }}><Copy size={15} />{T('কপি করুন', 'Copy SMS')}</Button>
        <span className="text-[12.5px] text-muted">{T('কর্মকর্তা পড়ে চাপ না দিলে অফিসের নামে কিছুই যায় না।', 'Nothing goes out in the office’s name until an officer reads it and taps.')}</span>
      </div>
    </Card>
  );
}
