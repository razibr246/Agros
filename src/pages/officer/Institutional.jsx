// Institutional Buyers, Unit Economics, Causal Honesty, Compliance & Open-Standards Console (/officer/institutional).
// Houses all 4 buyers (B2B2C SaaS, Parametric Insurance Basis-Risk API + bKash preview, Verra VM0051 AWD dMRV 60/25/15,
// DAE SAAO DPI), bottom-up Unit Economics ($0.218 COGS / ~103k break-even), Modeled ROI & RCT Causal Honesty,
// EU AI Act Annex III Risk Register, and STAC / fiboa / ADAPT / AGROVOC export controls.
// Every projection/simulation is explicitly tagged PROJECTION / ASSUMPTION / SIMULATED.
import { useMemo, useState } from 'react';
import {
  Building2, ShieldCheck, Coins, Leaf, Calculator, FileJson, Download, CheckCircle2,
  AlertTriangle, Scale, Lock, Activity, Sparkles, Database, ArrowRight,
} from 'lucide-react';
import { useStore } from '../../store';
import { PageHeader, Card, Button, Note, Badge } from '../../components/ui';
import AiDisclosure, { ProvenanceBadges } from '../../components/compliance/AiDisclosure';
import { num, bnDigits } from '../../engine/dates';
import aiCost from '../../../docs/evidence/ai_cost.json';
import {
  INSTITUTIONAL_BUYERS,
  calculateSaasCohort,
  daeDpiCapacity,
  aggregateInstitutionalPortfolio,
} from '../../engine/institutional';
import {
  calculateInsuranceApiCohort,
  verifyBasisRisk,
  previewMobileWalletPayout,
} from '../../engine/parametricInsurance';
import {
  triangulateAwdEvidence,
  checkVm0051SocSafeguards,
  computeDmrvIssuance,
  verifyDmrvLedger,
} from '../../engine/verraDmrv';
import {
  DEFAULT_TECH_COGS_COMPONENTS,
  computeUnitEconomics,
  runUnitEconomicsSensitivity,
} from '../../engine/unitEconomics';
import {
  RCT_CAUSAL_HONESTY,
  calculateSmallholderRoi,
  evaluateCausalReadiness,
} from '../../engine/roiHonesty';
import {
  ANNEX_III_RISK_REGISTER,
  auditTraceRetention,
  evaluateArt14OversightGate,
  validateAgRaiNonTenureDenial,
  validateVm0051Compliance,
} from '../../engine/compliance';
import {
  AGROVOC_CONCEPTS,
  mapAgrovocUri,
  toFiboaFeatureCollection,
  toStacItem,
  toStacCollection,
  toAdaptCropOperation,
} from '../../engine/openExports';
import { verifyThreeLedgers } from '../../engine/ledgers';
import { buildParametricClaimPacket, buildUnionCarbonReport } from '../../engine/packets';

function openPrintCertificate(title, entries, sealHash, disclaimer) {
  const win = window.open('', '_blank', 'width=820,height=720');
  if (!win) return;
  const rowsHtml = entries
    .map(([k, v]) => `<tr><th style="text-align:left;padding:8px;border-bottom:1px solid #e5e7eb;color:#374151">${k}</th><td style="padding:8px;border-bottom:1px solid #e5e7eb;font-family:monospace;font-weight:600">${v}</td></tr>`)
    .join('');
  win.document.write(`<!doctype html><html><head><title>${title}</title></head><body style="font-family:system-ui,sans-serif;padding:32px;max-width:720px;margin:auto;color:#111827">
    <h1 style="font-size:20px;margin-bottom:4px">${title}</h1>
    <p style="font-size:12px;color:#6b7280;margin-top:0">Agros Tamper-Evident Verification Packet</p>
    <table style="width:100%;border-collapse:collapse;margin:18px 0;font-size:13px">${rowsHtml}</table>
    <div style="background:#f3f4f6;padding:12px;border-radius:8px;font-family:monospace;font-size:11px;word-break:break-all"><strong>SHA-256 Seal:</strong> ${sealHash}</div>
    <p style="font-size:11.5px;color:#b45309;margin-top:16px">${disclaimer}</p>
    <script>setTimeout(() => window.print(), 250);</script>
  </body></html>`);
  win.document.close();
}

function downloadJson(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function Institutional() {
  const {
    s, dispatch, T, L, toast, parcels, activeParcel, farmer, officerUpazila,
    myPaniPipeLogs, pdpaConsent, executionTraces, traceRetentionDays,
    ledgers, dmrvLedger, art14Approvals,
  } = useStore();
  const [lastClaimPacket, setLastClaimPacket] = useState(null);
  const [lastCarbonReport, setLastCarbonReport] = useState(null);
  const lang = s.lang === 'bn' ? 'bn' : 'en';
  const [tab, setTab] = useState('buyers');

  // Interactive cohort parameters
  const [saasFarmers, setSaasFarmers] = useState(120000);
  const [saasDiscount, setSaasDiscount] = useState(0);
  const [insFarmers, setInsFarmers] = useState(25000);
  const [weatherTriggered, setWeatherTriggered] = useState(false);
  const [sarFloodFrac, setSarFloodFrac] = useState(0.68);
  const [s2CloudPct, setS2CloudPct] = useState(75);
  const [dmrvHa, setDmrvHa] = useState(250);
  const [s1Cycles, setS1Cycles] = useState(2);
  const [socDelta, setSocDelta] = useState(0.12);
  const [openBurning, setOpenBurning] = useState(false);
  const [saaoCount, setSaaoCount] = useState(30);
  const [cogsMult, setCogsMult] = useState(1.0);
  const [agrovocKey, setAgrovocKey] = useState('awd');

  const saas = useMemo(
    () => calculateSaasCohort({ farmers: saasFarmers, tierDiscountPct: saasDiscount }),
    [saasFarmers, saasDiscount],
  );
  const insCohort = useMemo(
    () => calculateInsuranceApiCohort({ insuredFarmers: insFarmers }),
    [insFarmers],
  );
  const basisCheck = useMemo(
    () => verifyBasisRisk({
      plotId: activeParcel?.id ?? 'DEMO-PLOT-1',
      triggerType: 'flood',
      weatherTriggerFired: weatherTriggered,
      sarFloodFrac10m: sarFloodFrac,
      s2NdwiMean: 0.34,
      s2CloudPct,
    }),
    [activeParcel?.id, weatherTriggered, sarFloodFrac, s2CloudPct],
  );
  const payoutPreview = useMemo(
    () => previewMobileWalletPayout({
      farmerId: farmer.id,
      walletProvider: 'bKash',
      sumInsuredBdt: 12000,
      payoutFactor: basisCheck.recommendedPayoutFactor,
      basisRiskCheck: basisCheck,
      triggerType: 'flood',
    }),
    [farmer.id, basisCheck],
  );

  const samplePipeLogs = useMemo(() => {
    if (myPaniPipeLogs.length) return myPaniPipeLogs;
    return [{
      id: 'PP-DEMO-1',
      at: '2026-02-10T08:00:00Z',
      waterLevelCm: -16,
      lat: activeParcel?.lat ?? farmer.lat,
      lon: activeParcel?.lon ?? farmer.lon,
    }];
  }, [myPaniPipeLogs, activeParcel?.lat, activeParcel?.lon, farmer.lat, farmer.lon]);

  const triangulation = useMemo(
    () => triangulateAwdEvidence({
      s1DryCycles: s1Cycles,
      s2NdwiDryCycles: 2,
      s2CloudPct: 20,
      paniPipeLogs: samplePipeLogs,
      parcelCentroid: { lat: activeParcel?.lat ?? farmer.lat, lon: activeParcel?.lon ?? farmer.lon },
    }),
    [s1Cycles, samplePipeLogs, activeParcel?.lat, activeParcel?.lon, farmer.lat, farmer.lon],
  );
  const socSafeguards = useMemo(
    () => checkVm0051SocSafeguards({ socDeltaMgHaYr: socDelta, strawRetainedPct: 55, openBurning, peatland: false, floweringStressDays: 0 }),
    [socDelta, openBurning],
  );
  const dmrvIssuance = useMemo(
    () => computeDmrvIssuance({ areaHa: dmrvHa, triangulation, safeguards: socSafeguards }),
    [dmrvHa, triangulation, socSafeguards],
  );
  const vm0051Compliance = useMemo(
    () => validateVm0051Compliance({ pdpaState: pdpaConsent, socSafeguards, triangulation }),
    [pdpaConsent, socSafeguards, triangulation],
  );
  const dpiModel = useMemo(() => daeDpiCapacity({ saaoCount }), [saaoCount]);
  const portfolio = useMemo(
    () => aggregateInstitutionalPortfolio({ saasCohort: saas, insuranceCohort: insCohort, dmrvIssuance, dpiModel }),
    [saas, insCohort, dmrvIssuance, dpiModel],
  );

  const unitEcon = useMemo(
    () => computeUnitEconomics({ farmers: saasFarmers, cogsMultiplier: cogsMult }),
    [saasFarmers, cogsMult],
  );
  const sensitivity = useMemo(() => runUnitEconomicsSensitivity(), []);
  const smallholderRoi = useMemo(() => calculateSmallholderRoi({ areaHa: 0.5 }), []);
  const causalReadiness = useMemo(() => evaluateCausalReadiness(), []);
  const traceAudit = useMemo(
    () => auditTraceRetention({ traces: executionTraces, retentionPolicyDays: traceRetentionDays }),
    [executionTraces, traceRetentionDays],
  );
  const ledgerStatus = useMemo(() => verifyThreeLedgers(ledgers), [ledgers]);
  const dmrvChainStatus = useMemo(() => verifyDmrvLedger(dmrvLedger), [dmrvLedger]);
  const agRaiCheck = useMemo(
    () => validateAgRaiNonTenureDenial({ hasLandTitle: false, boundarySource: activeParcel?.source ?? 'sample', advisoryRequested: true, accessBlocked: false }),
    [activeParcel?.source],
  );

  const payoutGateApproved = Boolean(art14Approvals?.ins_payout?.humanApproved);
  const payoutGate = useMemo(
    () => evaluateArt14OversightGate({
      actionType: 'insurance_payout_release',
      humanApproved: payoutGateApproved,
      reviewerRole: art14Approvals?.ins_payout?.reviewerRole ?? null,
      reviewerId: art14Approvals?.ins_payout?.reviewerId ?? null,
      reviewedAt: art14Approvals?.ins_payout?.reviewedAt ?? null,
      basisRiskFlagged: basisCheck.requiresHumanAudit,
    }),
    [payoutGateApproved, art14Approvals?.ins_payout, basisCheck.requiresHumanAudit],
  );

  const fiboaCollection = useMemo(() => toFiboaFeatureCollection(parcels.slice(0, 8), { crop: 'boro' }), [parcels]);
  const stacItems = useMemo(
    () => parcels.slice(0, 8).map((p) => toStacItem(p, { crop: 'boro', s2CloudPct, s1FallbackUsed: s2CloudPct > 40 })).filter(Boolean),
    [parcels, s2CloudPct],
  );
  const stacCollection = useMemo(() => toStacCollection(stacItems), [stacItems]);
  const adaptOp = useMemo(
    () => toAdaptCropOperation({
      id: `OP-${activeParcel?.id ?? 'DEMO'}`,
      fieldId: activeParcel?.id ?? 'DEMO-FIELD',
      operationType: 'awd_drainage',
      crop: 'boro',
      productName: 'Alternate Wetting and Drying',
      rateValue: 15,
      rateUnit: 'cm_pani_pipe',
      areaHa: (farmer.area_dec || 33) * 0.00404686,
      notes: 'Simulated ADAPT export with AGROVOC SKOS URI',
      provenance: 'SIMULATED',
    }),
    [activeParcel?.id, farmer.area_dec],
  );
  const agrovocLookup = useMemo(() => mapAgrovocUri(agrovocKey), [agrovocKey]);

  const appendSampleDmrv = () => {
    dispatch({
      type: 'appendDmrvEntry',
      entry: {
        parcelId: activeParcel?.id ?? 'DEMO-PARCEL',
        issuableTco2e: dmrvIssuance.issuableTco2e,
        farmerBdt: dmrvIssuance.split.farmerBdt,
        triangulationScore: triangulation.triangulationScore,
      },
    });
    dispatch({
      type: 'appendLedger',
      kind: 'Tracking',
      entry: {
        actor: `UAO-${s.officerUpazila}`,
        provenance: 'SIMULATED',
        payload: { event: 'VM0051_DMRV_LOGGED', issuableTco2e: dmrvIssuance.issuableTco2e, farmerBdt: dmrvIssuance.split.farmerBdt },
      },
    });
    toast('Verra dMRV ও Tracking লেজার এন্ট্রি যুক্ত হয়েছে (সিমুলেটেড)', 'Verra dMRV & Tracking ledger entry appended (SIMULATED)');
  };

  const tabs = [
    ['buyers', Building2, T('৪টি প্রাতিষ্ঠানিক ক্রেতা', '4 Institutional Buyers')],
    ['economics', Calculator, T('ইউনিট ইকোনমিক্স ও ROI', 'Unit Economics & ROI')],
    ['compliance', ShieldCheck, T('EU AI Act ও ৩-লেজার', 'Compliance & 3-Ledger')],
    ['exports', FileJson, T('STAC / fiboa / ADAPT', 'Open Exports')],
  ];

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        eyebrow={T('প্রাতিষ্ঠানিক ও বি২বি২সি কনসোল', 'Institutional & DPI Console')}
        title={T('প্রাতিষ্ঠানিক ক্রেতা, অর্থনীতি ও কমপ্লায়েন্স', 'Institutional Buyers, Unit Economics & Compliance')}
        subtitle={T(
          'সব আর্থিক প্রক্ষেপণ, কার্বন/বিমা সিমুলেশন এবং RCT পূর্ব-হিসাব স্পষ্টভাবে PROJECTION / ASSUMPTION / SIMULATED হিসেবে চিহ্নিত।',
          'All financial projections, carbon/insurance simulations, and ex-ante ROI breakdowns are explicitly labeled PROJECTION, ASSUMPTION, or SIMULATED.',
        )}
        tags={['RULE', 'DEMO']}
        action={<ProvenanceBadges list={['PROJECTION', 'ASSUMPTION', 'SIMULATED']} />}
      />

      <AiDisclosure surface="institutional" purpose="insurer" />

      {/* Top Portfolio Rollup */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12.5px] font-semibold text-muted">{T('প্রক্ষেপিত মোট ARR', 'Projected Portfolio ARR')}</span>
            <ProvenanceBadges list={['PROJECTION']} />
          </div>
          <div className="font-display mt-1 text-[26px] font-bold text-ink tabular">
            ${num(Math.round(portfolio.totalAgrosArrUsd), lang)}
          </div>
          <div className="mt-1 text-[12px] text-muted">
            {T('SaaS + বিমা API + ১৫% কার্বন শেয়ার', 'SaaS + Insurance API + 15% Agros dMRV')}
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12.5px] font-semibold text-muted">{T('কৃষকপ্রতি টেক COGS', 'Tech COGS / Farmer / Yr')}</span>
            <ProvenanceBadges list={['ASSUMPTION']} />
          </div>
          <div className="font-display mt-1 text-[26px] font-bold text-primary-800 tabular">
            ${unitEcon.techCogsUsd.toFixed(3)}
          </div>
          <div className="mt-1 text-[12px] text-muted">
            {T(`ব্রেক-ইভেন: ${num(unitEcon.breakEvenFarmers ?? 0, 'bn')} জন`, `Break-even: ${num(unitEcon.breakEvenFarmers ?? 0, 'en')} farmers`)}
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12.5px] font-semibold text-muted">{T('কৃষকের কার্বন অংশ (৬০%)', 'Farmer Carbon Share (60%)')}</span>
            <ProvenanceBadges list={['SIMULATED']} />
          </div>
          <div className="font-display mt-1 text-[26px] font-bold text-emerald-700 tabular">
            ৳{num(dmrvIssuance.split.farmerBdt, lang)}
          </div>
          <div className="mt-1 text-[12px] text-muted">
            {T(`${num(dmrvIssuance.issuableTco2e, 'bn')} tCO₂e · সিমুলেটেড bKash`, `${dmrvIssuance.issuableTco2e} tCO₂e · Simulated bKash`)}
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12.5px] font-semibold text-muted">{T('৩-লেজার ও ট্রেস নিরীক্ষা', '3-Ledger & Trace Audit')}</span>
            <ProvenanceBadges list={['RULE']} />
          </div>
          <div className="font-display mt-1 text-[26px] font-bold text-ink tabular">
            {ledgerStatus.ok && traceAudit.compliant ? T('অক্ষত', 'INTACT') : T('সতর্কতা', 'CHECK')}
          </div>
          <div className="mt-1 text-[12px] text-muted">
            {T(`এন্ট্রি ${num(ledgerStatus.totalEntries, 'bn')}টি · ${num(traceAudit.retentionPolicyDays, 'bn')} দিন নীতি`, `${ledgerStatus.totalEntries} ledger entries · ${traceAudit.retentionPolicyDays}d retention`)}
          </div>
        </Card>
      </div>

      {/* Console Sub-Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-3" role="tablist">
        {tabs.map(([id, Icon, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2 text-[14px] font-bold transition cursor-pointer ${
              tab === id
                ? 'bg-primary-800 text-white shadow-sm'
                : 'bg-white text-ink/80 ring-1 ring-border hover:bg-primary-50'
            }`}
          >
            <Icon size={16} />
            {label}
          </button>
        ))}
      </div>

      {tab === 'buyers' && (
        <div className="grid gap-5 lg:grid-cols-2">
          {/* 1. B2B2C SaaS */}
          <Card className="p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-[18px] font-bold">{L(INSTITUTIONAL_BUYERS[0].name)}</h2>
                <p className="text-[13px] text-muted">{L(INSTITUTIONAL_BUYERS[0].buyers)}</p>
              </div>
              <ProvenanceBadges list={['PROJECTION', 'ASSUMPTION']} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-[13px] font-semibold">
                {T('নিবন্ধিত কৃষক সংখ্যা', 'Enrolled farmers')}: <span className="font-mono">{num(saasFarmers, lang)}</span>
                <input type="range" min={10000} max={300000} step={5000} value={saasFarmers} onChange={(e) => setSaasFarmers(Number(e.target.value))} className="mt-1.5 w-full accent-primary-700" />
              </label>
              <label className="text-[13px] font-semibold">
                {T('ভলিউম ছাড় (%)', 'Volume discount (%)')}: <span className="font-mono">{num(saasDiscount, lang)}%</span>
                <input type="range" min={0} max={30} step={5} value={saasDiscount} onChange={(e) => setSaasDiscount(Number(e.target.value))} className="mt-1.5 w-full accent-primary-700" />
              </label>
            </div>
            <dl className="grid grid-cols-3 gap-2 rounded-xl bg-canvas p-3 text-[13px]">
              <div><dt className="text-muted">{T('কার্যকর ফি', 'Effective fee')}</dt><dd className="font-mono font-bold">${saas.effectiveUnitPriceUsd.toFixed(2)}/yr</dd></div>
              <div><dt className="text-muted">{T('বার্ষিক ARR', 'Net ARR')}</dt><dd className="font-mono font-bold text-primary-800">${num(Math.round(saas.netArrUsd), lang)}</dd></div>
              <div><dt className="text-muted">{T('টাকায় সমতুল্য', 'BDT equiv.')}</dt><dd className="font-mono font-bold">৳{num(saas.netArrBdt, lang)}</dd></div>
            </dl>
          </Card>

          {/* 2. Parametric Insurance Basis-Risk API + bKash preview */}
          <Card className="p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-[18px] font-bold">{L(INSTITUTIONAL_BUYERS[1].name)}</h2>
                <p className="text-[13px] text-muted">{T('$০.৮০/কৃষক/বছর · ১০মি S1/S2 বেসিস-রিস্ক যাচাই', '$0.80/insured farmer/yr · 10m S1/S2 basis-risk check')}</p>
              </div>
              <ProvenanceBadges list={['PROJECTION', 'SIMULATED']} />
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="text-[12.5px] font-semibold">
                {T('বিমাকৃত কৃষক', 'Insured farmers')}: {num(insFarmers, lang)}
                <input type="range" min={5000} max={100000} step={5000} value={insFarmers} onChange={(e) => setInsFarmers(Number(e.target.value))} className="mt-1 w-full accent-primary-700" />
              </label>
              <label className="text-[12.5px] font-semibold">
                {T('S1 SAR বন্যা অংশ', 'S1 SAR flood frac')}: {sarFloodFrac.toFixed(2)}
                <input type="range" min={0} max={1} step={0.05} value={sarFloodFrac} onChange={(e) => setSarFloodFrac(Number(e.target.value))} className="mt-1 w-full accent-primary-700" />
              </label>
              <label className="text-[12.5px] font-semibold">
                {T('S2 মেঘ (%)', 'S2 cloud (%)')}: {num(s2CloudPct, lang)}%
                <input type="range" min={0} max={100} step={5} value={s2CloudPct} onChange={(e) => setS2CloudPct(Number(e.target.value))} className="mt-1 w-full accent-primary-700" />
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setWeatherTriggered((v) => !v)}
                className={`min-h-[38px] rounded-full px-3 py-1 text-[12.5px] font-bold ring-1 cursor-pointer ${weatherTriggered ? 'bg-amber-600 text-white ring-amber-700' : 'bg-white text-ink ring-border'}`}
              >
                {weatherTriggered ? T('আবহাওয়া সূচক ট্রিগার: চালু', 'Coarse weather trigger: FIRED') : T('আবহাওয়া সূচক ট্রিগার: বন্ধ', 'Coarse weather trigger: OFF')}
              </button>
              <span className="rounded-full bg-sky-50 px-2.5 py-1 text-[12px] font-semibold text-sky-900 ring-1 ring-sky-200">
                {basisCheck.verificationSource} · {basisCheck.basisRiskType}
              </span>
            </div>
            <div className="rounded-xl border border-violet-200 bg-violet-50/70 p-3 text-[13px]">
              <div className="flex flex-wrap items-center justify-between gap-2 font-bold text-violet-950">
                <span>{T(`সিমুলেটেড bKash প্রিভিউ: ৳${num(payoutPreview.netDisbursementBdt, 'bn')}`, `Simulated bKash payout preview: ৳${payoutPreview.netDisbursementBdt}`)}</span>
                <ProvenanceBadges list={['SIMULATED']} />
              </div>
              <p className="mt-1 text-[12px] text-violet-900">{L(payoutPreview.notice)}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => dispatch(payoutGateApproved ? { type: 'revokeArt14', key: 'ins_payout' } : { type: 'approveArt14', key: 'ins_payout', actionType: 'insurance_payout_release', reviewerRole: 'insurer_adjuster' })}
                  className={`min-h-[36px] rounded-lg px-3 py-1 text-[12px] font-bold cursor-pointer ${payoutGate.allowed ? 'bg-emerald-700 text-white' : 'bg-amber-600 text-white'}`}
                >
                  {payoutGate.allowed ? T('Art. 14 অ্যাডজাস্টার অনুমোদিত', 'Art. 14 Adjuster Approved') : T('Art. 14 মানব-অনুমোদন দিন', 'Approve Art. 14 Payout Gate')}
                </button>
                <span className="text-[11.5px] text-muted">{T(`API ARR: $${num(Math.round(insCohort.apiArrUsd), 'bn')}`, `API ARR: $${insCohort.apiArrUsd}`)}</span>
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-violet-200/70 pt-2.5">
                <button
                  type="button"
                  onClick={async () => {
                    const pkt = await buildParametricClaimPacket({
                      upazila: officerUpazila,
                      farmer,
                      triggerKind: sarFloodFrac >= 0.5 ? 'SAR_FLOOD' : 'FAO56_DROUGHT',
                      sarFloodFrac,
                      fao56DeficitMm: 48,
                      s2CloudPct,
                      insuredFarmers: insFarmers,
                      payoutBdt: payoutPreview.netDisbursementBdt,
                      verificationSource: basisCheck.verificationSource,
                      basisRiskType: basisCheck.basisRiskType,
                      art14Approved: payoutGate.allowed,
                    });
                    setLastClaimPacket(pkt);
                    downloadJson(`${pkt.certificateId}.json`, pkt);
                    toast('SHA-256 সিলযুক্ত ক্লেম প্যাকেট ডাউনলোড হয়েছে', 'SHA-256 sealed claim packet downloaded');
                  }}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-violet-900 px-3 py-1 text-[12px] font-bold text-white hover:bg-violet-800 cursor-pointer"
                >
                  <FileJson size={13} />
                  {T('SHA-256 ক্লেম প্যাকেট (JSON)', 'Sealed Claim Packet (JSON)')}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const pkt = await buildParametricClaimPacket({
                      upazila: officerUpazila,
                      farmer,
                      triggerKind: sarFloodFrac >= 0.5 ? 'SAR_FLOOD' : 'FAO56_DROUGHT',
                      sarFloodFrac,
                      fao56DeficitMm: 48,
                      s2CloudPct,
                      insuredFarmers: insFarmers,
                      payoutBdt: payoutPreview.netDisbursementBdt,
                      verificationSource: basisCheck.verificationSource,
                      basisRiskType: basisCheck.basisRiskType,
                      art14Approved: payoutGate.allowed,
                    });
                    setLastClaimPacket(pkt);
                    openPrintCertificate(
                      `Agros Parametric Risk Certificate (${pkt.certificateId})`,
                      [
                        ['Upazila', `${pkt.upazila.nameEn} (${pkt.upazila.districtEn})`],
                        ['Trigger Type', pkt.triggerKind],
                        ['S1 SAR Flood Frac / S2 Cloud', `${pkt.triggerMetrics.sarFloodFraction} / ${pkt.triggerMetrics.sentinel2CloudPct}%`],
                        ['Basis Risk Verification', `${pkt.triggerMetrics.verificationSource} · ${pkt.triggerMetrics.basisRiskType}`],
                        ['Insured Farmers / Payout Preview', `${pkt.financialSummary.insuredFarmersCohort} · ৳${pkt.financialSummary.simulatedDisbursementBdt}`],
                        ['EU AI Act Art. 14 Oversight', pkt.financialSummary.art14HumanOversightApproved ? 'APPROVED' : 'PENDING HUMAN REVIEW'],
                      ],
                      pkt.sha256Seal,
                      pkt.disclaimer,
                    );
                  }}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-violet-300 bg-white px-3 py-1 text-[12px] font-bold text-violet-900 hover:bg-violet-50 cursor-pointer"
                >
                  <Download size={13} />
                  {T('রিস্ক সার্টিফিকেট (PDF)', 'Print Risk Certificate (PDF)')}
                </button>
              </div>
              {lastClaimPacket && (
                <div className="mt-2 rounded-lg bg-white/90 px-2.5 py-1.5 font-mono text-[10.5px] text-violet-950 truncate">
                  {lastClaimPacket.certificateId} · SHA-256: {lastClaimPacket.sha256Seal.slice(0, 24)}…
                </div>
              )}
            </div>
          </Card>

          {/* 3. Verra VM0051 AWD dMRV 60/25/15 Ledger + SOC check */}
          <Card className="p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-[18px] font-bold">{L(INSTITUTIONAL_BUYERS[2].name)}</h2>
                <p className="text-[13px] text-muted">{T('S1 SAR + S2 NDWI + পানি-পাইপ ত্রিমুখী যাচাই · ৬০/২৫/১৫ লভ্যাংশ', '6d S1 SAR + 10m S2 NDWI + pani-pipe triangulation · 60/25/15 split')}</p>
              </div>
              <ProvenanceBadges list={['PROJECTION', 'SIMULATED', 'ASSUMPTION']} />
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="text-[12.5px] font-semibold">
                {T('AWD এলাকা (হেক্টর)', 'AWD area (ha)')}: {num(dmrvHa, lang)}
                <input type="range" min={10} max={1000} step={10} value={dmrvHa} onChange={(e) => setDmrvHa(Number(e.target.value))} className="mt-1 w-full accent-primary-700" />
              </label>
              <label className="text-[12.5px] font-semibold">
                {T('S1 শুকনো চক্র', 'S1 dry cycles')}: {num(s1Cycles, lang)}
                <input type="range" min={0} max={4} step={1} value={s1Cycles} onChange={(e) => setS1Cycles(Number(e.target.value))} className="mt-1 w-full accent-primary-700" />
              </label>
              <label className="text-[12.5px] font-semibold">
                {T('SOC পরিবর্তন (Mg/ha/yr)', 'SOC delta')}: {socDelta.toFixed(2)}
                <input type="range" min={-0.2} max={0.4} step={0.04} value={socDelta} onChange={(e) => setSocDelta(Number(e.target.value))} className="mt-1 w-full accent-primary-700" />
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
              <button
                type="button"
                onClick={() => setOpenBurning((v) => !v)}
                className={`min-h-[36px] rounded-full px-3 py-1 font-semibold ring-1 cursor-pointer ${openBurning ? 'bg-red-600 text-white ring-red-700' : 'bg-white text-ink ring-border'}`}
              >
                {openBurning ? T('খড় পোড়ানো: হ্যাঁ (VM0051 ব্লক)', 'Open burning: YES (blocked)') : T('খড় পোড়ানো: না (নিরাপদ)', 'Open burning: NO (safe)')}
              </button>
              <Badge tone={triangulation.verified && socSafeguards.passed ? 'green' : 'red'}>
                {triangulation.verified && socSafeguards.passed ? T('ত্রিমুখী যাচাই ও SOC পাস', 'Triangulated & SOC Safe') : T('ব্লকড', 'Blocked')}
              </Badge>
            </div>
            <dl className="grid grid-cols-3 gap-2 rounded-xl bg-canvas p-3 text-[12.5px]">
              <div><dt className="text-muted">{T('৬০% কৃষক (bKash)', '60% Farmer bKash')}</dt><dd className="font-mono font-bold text-emerald-700">৳{num(dmrvIssuance.split.farmerBdt, lang)}</dd></div>
              <div><dt className="text-muted">{T('২৫% অ্যাগ্রিগেটর', '25% Aggregator')}</dt><dd className="font-mono font-bold">৳{num(dmrvIssuance.split.aggregatorBdt, lang)}</dd></div>
              <div><dt className="text-muted">{T('১৫% এগ্রস', '15% Agros')}</dt><dd className="font-mono font-bold">৳{num(dmrvIssuance.split.agrosBdt, lang)}</dd></div>
            </dl>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button onClick={appendSampleDmrv} className="!py-2 text-[13px]">
                <Database size={15} />
                {T('dMRV ও Tracking লেজারে লিখুন', 'Append to dMRV & Tracking Ledger')}
              </Button>
              <button
                type="button"
                onClick={async () => {
                  const rep = await buildUnionCarbonReport({
                    upazila: officerUpazila,
                    parcelsCount: parcels.length,
                    dmrvHa,
                    s1Cycles,
                    socDelta,
                    openBurning,
                  });
                  setLastCarbonReport(rep);
                  downloadJson(`${rep.reportId}.json`, rep);
                  toast('ইউনিয়ন কার্বন dMRV রিপোর্ট ডাউনলোড হয়েছে', 'Union Carbon dMRV Report downloaded');
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-[12.5px] font-bold text-emerald-900 hover:bg-emerald-100 cursor-pointer"
              >
                <Leaf size={14} />
                {T('ইউনিয়ন কার্বন রিপোর্ট তৈরি করুন', 'Generate Union Carbon Report')}
              </button>
              <span className="text-[12px] text-muted">
                {T(`লেজার: ${num(dmrvLedger.length, 'bn')} এন্ট্রি (${dmrvChainStatus.ok ? 'অক্ষত' : 'ত্রুটি'}) · VM0051 সম্মতি: ${vm0051Compliance.compliant ? 'হ্যাঁ' : 'PDPA সম্মতি দিন'}`, `Chain: ${dmrvLedger.length} entries (${dmrvChainStatus.ok ? 'valid' : 'broken'}) · PDPA+SOC: ${vm0051Compliance.compliant ? 'Ready' : vm0051Compliance.violations.join(', ')}`)}
              </span>
            </div>
            {lastCarbonReport && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-[12px] space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2 font-bold text-emerald-950">
                  <span>
                    {T(
                      `বার্ষিক ${num(lastCarbonReport.emissionsAndRevenue.annualTotalTco2e, 'bn')} tCO₂e · ১০-বছর ${num(lastCarbonReport.emissionsAndRevenue.tenYearTotalTco2e, 'bn')} tCO₂e ($${num(lastCarbonReport.emissionsAndRevenue.tenYearGrossUsd, 'bn')})`,
                      `Annual ${lastCarbonReport.emissionsAndRevenue.annualTotalTco2e} tCO₂e · 10-yr ${lastCarbonReport.emissionsAndRevenue.tenYearTotalTco2e} tCO₂e ($${lastCarbonReport.emissionsAndRevenue.tenYearGrossUsd})`,
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => openPrintCertificate(
                      `Agros Union Carbon dMRV Audit (${lastCarbonReport.reportId})`,
                      [
                        ['Upazila', `${lastCarbonReport.upazila.nameEn} (${lastCarbonReport.upazila.districtEn})`],
                        ['Modeled AWD Area', `${lastCarbonReport.scope.modeledAwdAreaHa} ha (${lastCarbonReport.scope.sentinel1DryCyclesDetected} S1 cycles)`],
                        ['Annual Methane + SOC', `${lastCarbonReport.emissionsAndRevenue.annualMethaneReductionTco2e} + ${lastCarbonReport.emissionsAndRevenue.annualSoilCarbonTco2e} = ${lastCarbonReport.emissionsAndRevenue.annualTotalTco2e} tCO2e/yr`],
                        ['10-Year Projection / Gross USD', `${lastCarbonReport.emissionsAndRevenue.tenYearTotalTco2e} tCO2e / $${lastCarbonReport.emissionsAndRevenue.tenYearGrossUsd}`],
                        ['Certification Status', lastCarbonReport.certificationStatus],
                      ],
                      lastCarbonReport.sha256Seal,
                      lastCarbonReport.certificationGapDisclosure,
                    )}
                    className="underline font-semibold text-emerald-800 cursor-pointer"
                  >
                    {T('PDF প্রিন্ট', 'Print PDF')}
                  </button>
                </div>
                <div className="font-mono text-[10.5px] text-emerald-900 truncate">
                  {lastCarbonReport.reportId} · {lastCarbonReport.certificationStatus} · SHA-256: {lastCarbonReport.sha256Seal.slice(0, 20)}…
                </div>
              </div>
            )}
          </Card>

          {/* 4. DAE SAAO DPI */}
          <Card className="p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-[18px] font-bold">{L(INSTITUTIONAL_BUYERS[3].name)}</h2>
                <p className="text-[13px] text-muted">{T('জনস্বার্থ সম্প্রসারণ ও EU AI Act Art. 14 মানব-তদারকি', 'Public extension capacity & EU AI Act Art. 14 human oversight')}</p>
              </div>
              <ProvenanceBadges list={['ASSUMPTION', 'PROJECTION']} />
            </div>
            <label className="block text-[13px] font-semibold">
              {T('উপজেলায় SAAO সংখ্যা', 'SAAOs per cluster')}: <span className="font-mono">{num(saaoCount, lang)}</span>
              <input type="range" min={5} max={100} step={5} value={saaoCount} onChange={(e) => setSaaoCount(Number(e.target.value))} className="mt-1.5 w-full accent-primary-700" />
            </label>
            <dl className="grid grid-cols-2 gap-2 rounded-xl bg-canvas p-3 text-[13px] sm:grid-cols-3">
              <div><dt className="text-muted">{T('আওতাভুক্ত কৃষক', 'Assigned farmers')}</dt><dd className="font-mono font-bold">{num(dpiModel.totalAssignedFarmers, lang)}</dd></div>
              <div><dt className="text-muted">{T('মাসিক সাশ্রয় ঘণ্টা', 'Net hrs freed/mo')}</dt><dd className="font-mono font-bold text-primary-800">{num(dpiModel.netHoursFreedForFieldVisits, lang)} h</dd></div>
              <div><dt className="text-muted">{T('সমতুল্য FTE', 'FTE equivalent')}</dt><dd className="font-mono font-bold">{num(dpiModel.fteEquivalentSaved, lang)}</dd></div>
            </dl>
            <Note tone="info">
              {T(
                'Art. 14 মানব-তদারকি: কোনো সতর্কবার্তা বা কীটনাশক পরামর্শ অফিসারের অনুমোদন ছাড়া যায় না।',
                'Art. 14 Human Oversight: No broadcast advisory, payout release, or abstained crop escalation executes without an authorized human reviewer.',
              )}
            </Note>
          </Card>
        </div>
      )}

      {tab === 'economics' && (
        <div className="space-y-5">
          <div className="grid gap-5 lg:grid-cols-2">
            {/* Interactive Unit Economics */}
            <Card className="p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-[18px] font-bold">{T('বটম-আপ ইউনিট ইকোনমিক্স ($0.218 COGS)', 'Bottom-up Pro Forma Unit Economics ($0.218 COGS)')}</h2>
                  <p className="text-[13px] text-muted">{T('বেসলাইন ARPU $১.৫০ ও বার্ষিক স্থায়ী ব্যয় $১০৮,০০০ ধরে', 'Baseline ARPU $1.50/yr, partner ops $0.232, fixed OPEX $108,000/yr')}</p>
                </div>
                <ProvenanceBadges list={['PROJECTION', 'ASSUMPTION']} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-[13px] font-semibold">
                  {T('স্কেল (কৃষক)', 'Scale (farmers)')}: <span className="font-mono">{num(saasFarmers, lang)}</span>
                  <input type="range" min={20000} max={250000} step={5000} value={saasFarmers} onChange={(e) => setSaasFarmers(Number(e.target.value))} className="mt-1 w-full accent-primary-700" />
                </label>
                <label className="text-[13px] font-semibold">
                  {T('COGS গুণক', 'Tech COGS multiplier')}: <span className="font-mono">{cogsMult.toFixed(1)}×</span>
                  <input type="range" min={0.5} max={2.5} step={0.1} value={cogsMult} onChange={(e) => setCogsMult(Number(e.target.value))} className="mt-1 w-full accent-primary-700" />
                </label>
              </div>
              <ul className="divide-y divide-border text-[13px]">
                {unitEcon.techBreakdown.map((c) => (
                  <li key={c.id} className="flex items-center justify-between py-1.5">
                    <span className="text-ink/85">{L(c.label)}</span>
                    <span className="font-mono font-semibold">${c.effectiveUsd.toFixed(3)}</span>
                  </li>
                ))}
              </ul>
              <p className="text-[13px] leading-6 text-muted">{T(`মাপা (${bnDigits(aiCost.run.slice(0, 10))}): একটি AI উত্তর $${aiCost.usdOnModel['gemini-3.5-flash-lite'].toFixed(4)} (Flash-Lite), Gemini 4 Hydrogen-এ $${aiCost.usdOnModel['gemini-4-hydrogen'].toFixed(4)}। ওপরের AI অনুমানে বছরে ${num(Math.floor(unitEcon.techBreakdown[0].effectiveUsd / aiCost.usdOnModel['gemini-3.5-flash-lite']), lang)} বা ${num(Math.floor(unitEcon.techBreakdown[0].effectiveUsd / aiCost.usdOnModel['gemini-4-hydrogen']), lang)}টি উত্তর চলে।`, `Measured (${aiCost.run.slice(0, 10)}): one AI answer costs $${aiCost.usdOnModel['gemini-3.5-flash-lite'].toFixed(4)} on Flash-Lite and $${aiCost.usdOnModel['gemini-4-hydrogen'].toFixed(4)} on Gemini 4 Hydrogen. The AI assumption above pays for ${Math.floor(unitEcon.techBreakdown[0].effectiveUsd / aiCost.usdOnModel['gemini-3.5-flash-lite'])} or ${Math.floor(unitEcon.techBreakdown[0].effectiveUsd / aiCost.usdOnModel['gemini-4-hydrogen'])} answers a farmer a year.`)}</p>
              <dl className="grid grid-cols-2 gap-2 rounded-xl bg-canvas p-3 text-[13px] sm:grid-cols-4">
                <div><dt className="text-muted">{T('মোট টেক COGS', 'Tech COGS')}</dt><dd className="font-mono font-bold">${unitEcon.techCogsUsd.toFixed(3)}</dd></div>
                <div><dt className="text-muted">{T('কন্ট্রিবিউশন', 'Contribution')}</dt><dd className="font-mono font-bold">${unitEcon.contributionMarginUsd.toFixed(3)}</dd></div>
                <div><dt className="text-muted">{T('ব্রেক-ইভেন', 'Break-even')}</dt><dd className="font-mono font-bold text-primary-800">{num(unitEcon.breakEvenFarmers ?? 0, lang)}</dd></div>
                <div><dt className="text-muted">{T('বার্ষিক EBITDA', 'Annual EBITDA')}</dt><dd className={`font-mono font-bold ${unitEcon.annualEbitdaUsd >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>${num(Math.round(unitEcon.annualEbitdaUsd), lang)}</dd></div>
              </dl>
            </Card>

            {/* Smallholder ROI & RCT Causal Honesty */}
            <Card className="p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-[18px] font-bold">{T('ক্ষুদ্র কৃষক ROI ও RCT কারণগত সততা', 'Smallholder Modeled ROI & RCT Causal Honesty')}</h2>
                  <p className="text-[13px] text-muted">{T('০.৫ হেক্টর জমিতে ৩০% সংরক্ষণশীল কাটছাঁটসহ প্রাক-হিসাব', 'Ex-ante projection for 0.5 ha with 30% execution-friction haircut')}</p>
                </div>
                <ProvenanceBadges list={['PROJECTION', 'ASSUMPTION']} />
              </div>
              <dl className="grid grid-cols-2 gap-2 rounded-xl bg-canvas p-3 text-[13px] sm:grid-cols-3">
                <div><dt className="text-muted">{T('সার সাশ্রয়', 'Urea saved')}</dt><dd className="font-mono font-bold">৳{num(smallholderRoi.breakdown.fertilizerSavedBdt, lang)}</dd></div>
                <div><dt className="text-muted">{T('সেচ সাশ্রয়', 'Irrigation saved')}</dt><dd className="font-mono font-bold">৳{num(smallholderRoi.breakdown.irrigationSavedBdt, lang)}</dd></div>
                <div><dt className="text-muted">{T('ক্ষতি এড়ানো', 'Loss avoided')}</dt><dd className="font-mono font-bold">৳{num(smallholderRoi.breakdown.lossAvoidedBdt, lang)}</dd></div>
                <div><dt className="text-muted">{T('নিট প্রক্ষেপিত লাভ', 'Net projected gain')}</dt><dd className="font-mono font-bold text-emerald-700">৳{num(smallholderRoi.breakdown.netBenefitBdt, lang)}</dd></div>
                <div><dt className="text-muted">{T('ROI গুণিতক', 'ROI multiple')}</dt><dd className="font-mono font-bold">{num(smallholderRoi.roiMultiple, lang)}×</dd></div>
                <div><dt className="text-muted">{T('RCT অবস্থা', 'RCT status')}</dt><dd className="font-mono font-bold text-amber-800">{causalReadiness.status}</dd></div>
              </dl>
              <div className="space-y-2">
                {RCT_CAUSAL_HONESTY.map((c) => (
                  <div key={c.id} className="rounded-xl border border-amber-200 bg-amber-50/70 p-2.5 text-[12.5px]">
                    <div className="flex items-center justify-between gap-2 font-bold text-amber-950">
                      <span>{L(c.title)}</span>
                      <ProvenanceBadges list={[c.provenance]} />
                    </div>
                    <p className="mt-0.5 text-amber-900">{L(c.detail)}</p>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          {/* Sensitivity Table */}
          <Card className="min-w-0 p-5 overflow-x-auto">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[16px] font-bold">{T('ARPU × COGS সংবেদনশীলতা ম্যাট্রিক্স', 'ARPU × COGS Sensitivity Matrix')}</h3>
              <ProvenanceBadges list={['PROJECTION', 'ASSUMPTION']} />
            </div>
            <table className="w-full min-w-[540px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-border text-muted">
                  <th className="py-2 pr-3">ARPU</th>
                  <th className="py-2 pr-3">COGS ×</th>
                  <th className="py-2 pr-3">Tech COGS</th>
                  <th className="py-2 pr-3">Contribution</th>
                  <th className="py-2 pr-3">Break-even</th>
                  <th className="py-2">EBITDA @ {num(sensitivity.baseFarmers, lang)}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70 font-mono">
                {sensitivity.scenarios.map((row, idx) => (
                  <tr key={idx}>
                    <td className="py-1.5 pr-3">${row.arpuUsd.toFixed(2)}</td>
                    <td className="py-1.5 pr-3">{row.cogsMultiplier.toFixed(1)}×</td>
                    <td className="py-1.5 pr-3">${row.techCogsUsd.toFixed(3)}</td>
                    <td className="py-1.5 pr-3">${row.contributionMarginUsd.toFixed(3)}</td>
                    <td className="py-1.5 pr-3">{row.breakEvenFarmers != null ? num(row.breakEvenFarmers, lang) : '—'}</td>
                    <td className={`py-1.5 font-bold ${row.annualEbitdaUsd >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>${num(Math.round(row.annualEbitdaUsd), lang)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
      )}

      {tab === 'compliance' && (
        <div className="space-y-5">
          {/* EU AI Act Annex III Risk Register */}
          <Card className="p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-[18px] font-bold">
                <Scale size={18} className="text-primary-700" />
                {T('EU AI Act Annex III ঝুঁকি নিবন্ধন ও FAO Ag-RAI', 'EU AI Act Annex III Risk Register & FAO Ag-RAI')}
              </h2>
              <ProvenanceBadges list={['RULE']} />
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {ANNEX_III_RISK_REGISTER.map((item) => (
                <div key={item.id} className="rounded-xl border border-border bg-canvas/70 p-3.5 text-[13px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-ink">{item.area}</span>
                    <Badge tone={item.riskTier === 'high' ? 'amber' : 'blue'}>{item.riskTier.toUpperCase()}</Badge>
                  </div>
                  <p className="mt-1 text-[11.5px] font-mono text-muted">{item.annexCategory}</p>
                  <p className="mt-1.5 text-ink/85"><b>{T('ঝুঁকি:', 'Hazard:')}</b> {L(item.hazard)}</p>
                  <p className="mt-1 text-primary-900"><b>{T('প্রশমন:', 'Mitigation:')}</b> {L(item.mitigation)}</p>
                </div>
              ))}
            </div>
            <Note tone="ok">
              <b>FAO Ag-RAI:</b> {L(agRaiCheck.notice)} ({agRaiCheck.compliant ? T('সম্মত', 'COMPLIANT') : T('অসম্মত', 'VIOLATION')})
            </Note>
          </Card>

          {/* Immutable 3-Ledger & >= 180-day Trace Retention */}
          <div className="grid gap-5 lg:grid-cols-2">
            <Card className="p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-[17px] font-bold">
                  <Lock size={17} className="text-primary-700" />
                  {T('অপরিবর্তনীয় ৩-লেজার SHA-256 চেইন', 'Immutable 3-Ledger SHA-256 Chain')}
                </h3>
                <Badge tone={ledgerStatus.ok ? 'green' : 'red'}>{ledgerStatus.ok ? T('চেইন যাচাইকৃত', 'VERIFIED') : T('ত্রুটি', 'BROKEN')}</Badge>
              </div>
              <div className="grid grid-cols-3 gap-2 text-[12.5px]">
                {['GeoTrack', 'Product', 'Tracking'].map((k) => {
                  const r = ledgerStatus.ledgers?.[k];
                  return (
                    <div key={k} className="rounded-xl bg-canvas p-3">
                      <div className="font-bold">{k}</div>
                      <div className="mt-0.5 font-mono text-[12px] text-muted">{num(r?.n ?? 0, lang)} {T('টি', 'entries')}</div>
                      <div className="mt-1 truncate font-mono text-[10.5px] text-primary-700">{(r?.headHash ?? '').slice(0, 12)}…</div>
                    </div>
                  );
                })}
              </div>
              <div className="flex flex-wrap gap-2">
                {['GeoTrack', 'Product', 'Tracking'].map((k) => (
                  <Button
                    key={k}
                    variant="secondary"
                    className="!py-1.5 !px-3 text-[12.5px]"
                    onClick={() => {
                      dispatch({
                        type: 'appendLedger',
                        kind: k,
                        entry: { actor: `UAO-${s.officerUpazila}`, provenance: 'RULE', payload: { parcelId: activeParcel?.id ?? 'DEMO', check: `${k}_checkpoint` } },
                      });
                      toast(`${k} লেজারে হ্যাশ-চেইন এন্ট্রি যোগ হয়েছে`, `${k} ledger entry sealed`);
                    }}
                  >
                    + {k}
                  </Button>
                ))}
              </div>
            </Card>

            <Card className="p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-[17px] font-bold">
                  <Activity size={17} className="text-primary-700" />
                  {T('১৮০+ দিন এক্সিকিউশন ট্রেস অডিট', '>= 180-Day Trace Retention Audit')}
                </h3>
                <Badge tone={traceAudit.compliant ? 'green' : 'red'}>{traceAudit.compliant ? 'COMPLIANT' : 'VIOLATION'}</Badge>
              </div>
              <p className="text-[13px] text-muted">
                {T(
                  `নথিভুক্ত স্প্যান: ${num(traceAudit.traceCount, 'bn')}টি · নীতি: ${num(traceAudit.retentionPolicyDays, 'bn')} দিন (EU AI Act ৬ মাস+)। চক্র এজেন্ট থেকে বিস্তারিত ট্রেস দেখুন।`,
                  `Recorded spans: ${traceAudit.traceCount} · Policy: ${traceAudit.retentionPolicyDays} days (EU AI Act >= 6 months). Open Chakra Agent -> Traces to inspect individual turns.`,
                )}
              </p>
            </Card>
          </div>
        </div>
      )}

      {tab === 'exports' && (
        <div className="space-y-5">
          <Card className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[18px] font-bold">{T('উন্মুক্ত মানদণ্ড এক্সপোর্ট (fiboa · STAC · ADAPT · AGROVOC)', 'Open-Standards Exports (fiboa · STAC · ADAPT · AGROVOC)')}</h2>
                <p className="text-[13px] text-muted">{T('সকল সীমানা নন-ক্যাডাস্ট্রাল ফ্ল্যাগসহ GeoJSON/STAC/ADAPT ফরম্যাটে ডাউনলোডযোগ্য।', 'All boundaries export with non-cadastral safeguard flags in fiboa v0.2.0, STAC v1.0.0, and AgGateway ADAPT JSON.')}</p>
              </div>
              <ProvenanceBadges list={['RECORD', 'RULE', 'SIMULATED']} />
            </div>

            <div className="flex flex-wrap gap-2.5">
              <Button onClick={() => { downloadJson('agros-fields.fiboa.geojson', fiboaCollection); toast('fiboa GeoJSON ডাউনলোড হয়েছে', 'fiboa GeoJSON downloaded'); }}>
                <Download size={16} />
                {T('fiboa v0.2 GeoJSON ডাউনলোড', 'Download fiboa v0.2 GeoJSON')} ({num(fiboaCollection.features.length, lang)})
              </Button>
              <Button variant="secondary" onClick={() => { downloadJson('agros-stac-collection.json', { collection: stacCollection, items: stacItems }); toast('STAC Collection ডাউনলোড হয়েছে', 'STAC Collection downloaded'); }}>
                <Download size={16} />
                {T('STAC v1.0 Collection ডাউনলোড', 'Download STAC v1.0 Collection')} ({num(stacItems.length, lang)})
              </Button>
              <Button variant="secondary" onClick={() => { downloadJson('agros-adapt-crop-operation.json', adaptOp); toast('ADAPT CropOperation ডাউনলোড হয়েছে', 'ADAPT CropOperation downloaded'); }}>
                <Download size={16} />
                {T('ADAPT CropOperation JSON', 'Download ADAPT CropOperation')}
              </Button>
            </div>

            <div className="rounded-xl border border-border bg-canvas p-4 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-[13px] font-bold" htmlFor="agrovoc-sel">{T('FAO AGROVOC SKOS URI ম্যাপার:', 'FAO AGROVOC SKOS URI Mapper:')}</label>
                <select id="agrovoc-sel" value={agrovocKey} onChange={(e) => setAgrovocKey(e.target.value)} className="h-9 rounded-lg border border-border bg-white px-2.5 text-[13px] font-semibold">
                  {Object.keys(AGROVOC_CONCEPTS).map((k) => <option key={k} value={k}>{k} ({AGROVOC_CONCEPTS[k].bn})</option>)}
                </select>
              </div>
              {agrovocLookup.found && (
                <p className="font-mono text-[12.5px] text-primary-900 break-all">
                  {agrovocLookup.uri} · {agrovocLookup.prefLabel.en} ({agrovocLookup.prefLabel.bn})
                </p>
              )}
            </div>

            <pre className="max-h-72 max-w-full overflow-auto rounded-xl bg-void-950 p-4 font-mono text-[11.5px] text-emerald-200">
              {JSON.stringify({ stacCollection, sampleFiboa: fiboaCollection.features[0], adaptOp }, null, 2)}
            </pre>
          </Card>
        </div>
      )}
    </div>
  );
}
