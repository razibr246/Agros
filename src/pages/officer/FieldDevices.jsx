// Officer catalogue of Agros's 8 field-device designs (/officer/devices).
// Honest scope: every item is clearly marked as a DESIGN / SIMULATION — NOT a tested or shipped hardware product.

import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Cpu, Radio, ExternalLink, ShieldAlert, ArrowLeft, Wrench, Gauge, Droplets, Thermometer, Activity, AlertTriangle,
} from 'lucide-react';
import { useStore } from '../../store';
import { num } from '../../engine/dates';
import { PageHeader, Card, Badge, Note } from '../../components/ui';
import {
  FIELD_DEVICES,
  decideValve,
  gateDrive,
  guardLight,
  assessGrainStore,
  VALVE_REASON_LABEL,
  GATE_REASON_LABEL,
  GUARD_LIGHT_LABEL,
} from '../../engine/fieldDevices';
import {
  computeFieldTwin,
  clusterOutbreakAlerts,
  TWIN_SOURCE,
  TWIN_STATUS_LABEL,
} from '../../engine/fieldTwin';

const STATUS_TONE = {
  sim: 'gold',
  firmware: 'sky',
  design: 'muted',
};

const LIGHT_STYLE = {
  dry: 'border-emerald-200 bg-emerald-50 text-emerald-950',
  damp: 'border-amber-200 bg-amber-50 text-amber-950',
  wet: 'border-red-200 bg-red-50 text-red-950',
  hot: 'border-red-300 bg-red-100 text-red-950',
  fault: 'border-orange-300 bg-orange-50 text-orange-950',
};

export default function FieldDevices() {
  const { s, T, L } = useStore();
  const fmt = (n) => num(n, s.lang);
  const [filter, setFilter] = useState('all');

  // Interactive Grain Store Guard simulator (pure FSA-1074 table + guardLight)
  const [grainTemp, setGrainTemp] = useState(26);
  const [grainRh, setGrainRh] = useState(55);
  const [probeFault, setProbeFault] = useState(false);
  const probes = [
    { tempC: grainTemp, rh: grainRh, ageS: 120 },
    probeFault ? { tempC: grainTemp, rh: 0, ageS: 9999 } : { tempC: grainTemp, rh: grainRh, ageS: 120 },
    { tempC: grainTemp, rh: grainRh, ageS: 120 },
  ];
  const gLight = guardLight(probes);
  const gCheck = assessGrainStore({ tempC: grainTemp, rh: grainRh, horizon: 'longTerm' });

  // Interactive Paddy Water Valve fail-closed simulator (pure decideValve + gateDrive)
  const [waterCm, setWaterCm] = useState(2);
  const [batteryLow, setBatteryLow] = useState(false);
  const [openBlocked, setOpenBlocked] = useState(false);
  const [linkQuiet, setLinkQuiet] = useState(false);
  const [limitSet, setLimitSet] = useState(false);
  const [manual, setManual] = useState('auto');

  const now = 1_000_000;
  const valve = decideValve({
    order: { verified: true, issuedAt: now - 60_000, expiresAt: now + 30 * 60_000 },
    now,
    waterCm,
    targetCm: 5,
    lastLinkAt: linkQuiet ? now - 240_000 : now - 10_000,
    manualOverride: manual === 'auto' ? null : manual,
    batteryLow,
    openBlocked,
  });
  const motor = gateDrive({
    wantOpen: valve.open,
    limitMa: limitSet ? 800 : 0,
    currentMa: 220,
    movingMs: 1000,
    fault: openBlocked ? 'GATE_JAMMED' : null,
  });

  // Interactive Hyper-Local Field Digital Twin (satellite/model baseline vs simulated point sensor)
  const satBase = { airT: 26, rh: 72, vwc: 30, waterCm: 2 };
  const [twinAir, setTwinAir] = useState(26.5);
  const [twinRh, setTwinRh] = useState(89);
  const [twinVwc, setTwinVwc] = useState(22);
  const [twinStale, setTwinStale] = useState(false);
  const twin = computeFieldTwin({
    satellite: satBase,
    sensor: twinStale ? { airT: twinAir, rh: twinRh, vwc: twinVwc, waterCm, ageS: 7200 } : { airT: twinAir, rh: twinRh, vwc: twinVwc, waterCm, leafPct: twinRh >= 88 ? 78 : 25, ageS: 120 },
    source: 'simulated',
  });

  // Union-level outbreak cluster watch (explicitly SAMPLE / DEMO reports; officer approval always required)
  const [sampleReports, setSampleReports] = useState(2);
  const refNow = 1_800_000_000_000;
  const demoReports = [
    { upazilaId: 'dhaka-dhamrai', crop: 'boro', hazard: 'rice-blast', severity: 'medium', source: 'sample', at: refNow - 2 * 3600_000 },
    { upazilaId: 'dhaka-dhamrai', crop: 'boro', hazard: 'rice-blast', severity: 'medium', source: 'sample', at: refNow - 6 * 3600_000 },
    { upazilaId: 'dhaka-dhamrai', crop: 'boro', hazard: 'rice-blast', severity: 'high', source: 'sample', at: refNow - 1 * 3600_000 },
  ].slice(0, sampleReports);
  const clusters = clusterOutbreakAlerts(demoReports, { minClusterCount: 2, maxAgeHours: 72, now: refNow });

  const shown = FIELD_DEVICES.filter((d) => {
    if (filter === 'firmware') return d.status === 'sim' || d.status === 'firmware';
    if (filter === 'design') return d.status === 'design';
    return true;
  });

  const filters = [
    { id: 'all', label: T('সব (৮)', 'All (8)') },
    { id: 'firmware', label: T('ফার্মওয়্যার ও সিম (৫)', 'Firmware & sim (5)') },
    { id: 'design', label: T('শুধু ৩ডি ডিজাইন (৩)', '3D design only (3)') },
  ];

  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        eyebrow={T('মাঠের যন্ত্র · ডিজাইন ক্যাটালগ', 'Field devices · Design catalogue')}
        title={T('৮টি মাঠের যন্ত্রের নকশা (পণ্য নয়)', 'Eight field-device designs (not products)')}
        subtitle={T(
          'স্যাটেলাইটের পাশাপাশি নিজের জমির তথ্য নেওয়ার জন্য আমাদের নকশা ও রেফারেন্স ফার্মওয়্যার। ২৭ ডিসেম্বর ২০২৬ পর্যন্ত ৬টি স্কেচ Wokwi-তে কম্পাইল হলেও কোনো যন্ত্রই হার্ডওয়্যারে তৈরি বা পরীক্ষা করা হয়নি।',
          'Designs and reference firmware so Agros does not rely on satellites alone. As of 27 December 2026, all 6 sketches compile in Wokwi, but nothing here has been built or tested on hardware.'
        )}
      />

      <Note tone="gold">
        <div>
          <strong>{T('জরুরি নিরাপত্তা সতর্কতা (অফিস গেটওয়ে ও ফিল্ড স্টেশন):', 'Power-safety warning (gateway & field station):')}</strong>{' '}
          {T(
            '২৬–২৭ ডিসেম্বরের ডিজাইন রিভিউয়ে খোলা লিথিয়াম সেলে অগ্নিঝুঁকি ধরা পড়ায় মডেল থেকে তা সরানো হয়েছে। ডিফল্ট বিল্ডে HAS_BATTERY 0 — কোনো খোলা সেল যুক্ত করবেন না; গেটওয়েতে সার্টিফায়েড ৫V মিনি-UPS এবং স্টেশনে কারখানার সুরক্ষিত প্যাক ব্যবহার করুন।',
            'A 26–27 Dec design review flagged fire risk in loose lithium cells, so they were removed from the models. Firmware defaults to HAS_BATTERY 0 — use a certified 5 V mini-UPS for the gateway and a factory-protected pack for the field station.'
          )}
        </div>
      </Note>

      <div className="flex flex-wrap gap-2" role="group" aria-label={T('ডিভাইস ফিল্টার', 'Filter devices')}>
        {filters.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            aria-pressed={filter === f.id}
            className={`min-h-[40px] rounded-full border px-4 text-[13px] font-semibold transition ${
              filter === f.id
                ? 'border-primary-800 bg-primary-800 text-white shadow-sm'
                : 'border-border bg-white text-ink hover:border-primary-600'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {shown.map((d) => (
          <Card key={d.id} className="flex h-full min-w-0 flex-col justify-between gap-4 p-5">
            <div className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 text-[17px] font-bold text-ink">
                    {d.status === 'design' ? <Wrench size={17} className="text-muted" aria-hidden /> : d.id === 'office-gateway' ? <Radio size={17} className="text-primary-700" aria-hidden /> : <Cpu size={17} className="text-primary-700" aria-hidden />}
                    {L(d.name)}
                  </h2>
                  <p className="mt-0.5 text-[12.5px] font-medium text-muted">{T('ব্যবহারকারী:', 'For:')} {L(d.audience)}</p>
                </div>
                <Badge tone={STATUS_TONE[d.status] ?? 'muted'}>{L(d.statusLabel)}</Badge>
              </div>

              <p className="text-[14px] leading-6 text-ink/90">{L(d.desc)}</p>

              {d.warning && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[12.5px] leading-5 text-red-900">
                  <ShieldAlert size={14} className="mr-1.5 inline -mt-0.5 text-red-700" aria-hidden />
                  {L(d.warning)}
                </div>
              )}

              <p className="rounded-xl bg-canvas px-3 py-2 text-[12.5px] leading-5 text-muted">
                <Gauge size={13} className="mr-1.5 inline -mt-0.5" aria-hidden />
                {L(d.note)}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-[13px]">
              <span className="font-mono text-[11.5px] text-muted">
                {d.firmware ? d.firmware : T('কোনো ফার্মওয়্যার নেই', 'No firmware yet')}
              </span>
              <a
                href={d.designUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-[36px] items-center gap-1 font-semibold text-primary-800 hover:underline"
              >
                {T('৩ডি নকশা', '3D design')}<ExternalLink size={13} aria-hidden />
              </a>
            </div>
          </Card>
        ))}
      </div>

      {/* Interactive safety-rule simulators powered strictly by tested pure engine functions */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="min-w-0 space-y-4 p-5">
          <div>
            <h2 className="flex items-center gap-2 text-[16px] font-bold text-ink">
              <Thermometer size={17} className="text-primary-700" aria-hidden />
              {T('শস্য গুদাম গার্ড সিমুলেটর (FSA-1074)', 'Grain store guard simulator (FSA-1074)')}
            </h2>
            <p className="mt-1 text-[12.5px] text-muted">
              {T('`guardLight()` ও মার্কিন ধানের EMC টেবিল (আনুমানিক, BD জাতে যাচাই হয়নি)।', 'Runs `guardLight()` against US rough-rice EMC table (estimate only for BD varieties).')}
            </p>
          </div>

          <div className="space-y-3 text-[13px]">
            <label className="block">
              <span className="flex justify-between font-medium text-ink">
                <span>{T('ধানের তাপমাত্রা', 'Grain temperature')}</span>
                <span className="font-mono">{fmt(grainTemp)} °C</span>
              </span>
              <input type="range" min={10} max={45} value={grainTemp} onChange={(e) => setGrainTemp(Number(e.target.value))} className="mt-1 w-full accent-primary-700" />
            </label>
            <label className="block">
              <span className="flex justify-between font-medium text-ink">
                <span>{T('আপেক্ষিক আর্দ্রতা (RH)', 'Relative humidity (RH)')}</span>
                <span className="font-mono">{fmt(grainRh)}%</span>
              </span>
              <input type="range" min={30} max={96} value={grainRh} onChange={(e) => setGrainRh(Number(e.target.value))} className="mt-1 w-full accent-primary-700" />
            </label>
            <label className="flex min-h-[36px] cursor-pointer items-center gap-2 text-ink">
              <input type="checkbox" checked={probeFault} onChange={(e) => setProbeFault(e.target.checked)} className="h-4 w-4 accent-primary-700" />
              {T('একটি প্রোব নীরব/পুরোনো রিডিং হলে', 'Simulate one silent/stale probe')}
            </label>
          </div>

          <div className={`rounded-xl border px-3.5 py-3 text-[13px] ${LIGHT_STYLE[gLight]}`}>
            <p className="font-bold">{L(GUARD_LIGHT_LABEL[gLight])}</p>
            <p className="mt-1 font-mono text-[12px] opacity-85">
              {gCheck.emc != null
                ? `${T('আনুমানিক আর্দ্রতা (EMC):', 'Estimated EMC:')} ${fmt(gCheck.emc)}% · ${T('সীমা:', 'Limit:')} ≤ ${fmt(gCheck.limit)}%`
                : `${T('কারণ:', 'Reason:')} ${gCheck.reason}`}
            </p>
          </div>
        </Card>

        <Card className="min-w-0 space-y-4 p-5">
          <div>
            <h2 className="flex items-center gap-2 text-[16px] font-bold text-ink">
              <Droplets size={17} className="text-primary-700" aria-hidden />
              {T('পানির ভালভ নিরাপত্তা সিমুলেটর', 'Paddy water valve safety simulator')}
            </h2>
            <p className="mt-1 text-[12.5px] text-muted">
              {T('যেকোনো ঝুঁকি থাকলে নিজেই বন্ধ থাকে (`decideValve` ও `gateDrive`)।', 'Fail-closed rules from `decideValve()` and `gateDrive()`.')}
            </p>
          </div>

          <div className="space-y-3 text-[13px]">
            <label className="block">
              <span className="flex justify-between font-medium text-ink">
                <span>{T('জমে থাকা পানি (লক্ষ্য ৫ সেমি)', 'Standing water (target 5 cm)')}</span>
                <span className="font-mono">{fmt(waterCm)} cm</span>
              </span>
              <input type="range" min={0} max={8} step={0.5} value={waterCm} onChange={(e) => setWaterCm(Number(e.target.value))} className="mt-1 w-full accent-primary-700" />
            </label>

            <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[12.5px]">
              <label className="flex min-h-[32px] cursor-pointer items-center gap-2">
                <input type="checkbox" checked={batteryLow} onChange={(e) => setBatteryLow(e.target.checked)} className="h-4 w-4 accent-primary-700" />
                {T('ব্যাটারি কম', 'Battery low')}
              </label>
              <label className="flex min-h-[32px] cursor-pointer items-center gap-2">
                <input type="checkbox" checked={openBlocked} onChange={(e) => setOpenBlocked(e.target.checked)} className="h-4 w-4 accent-primary-700" />
                {T('গেট আটকে গেছে', 'Gate blocked')}
              </label>
              <label className="flex min-h-[32px] cursor-pointer items-center gap-2">
                <input type="checkbox" checked={linkQuiet} onChange={(e) => setLinkQuiet(e.target.checked)} className="h-4 w-4 accent-primary-700" />
                {T('লিংক বিচ্ছিন্ন', 'Link quiet >3m')}
              </label>
              <label className="flex min-h-[32px] cursor-pointer items-center gap-2">
                <input type="checkbox" checked={limitSet} onChange={(e) => setLimitSet(e.target.checked)} className="h-4 w-4 accent-primary-700" />
                {T('জোরের সীমা সেট', 'Force limit set')}
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[12.5px]">
              <span className="font-medium text-muted">{T('হ্যান্ডেল:', 'Handle:')}</span>
              {['auto', 'open', 'closed'].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setManual(m)}
                  aria-pressed={manual === m}
                  className={`rounded-full border px-2.5 py-1 font-semibold ${
                    manual === m ? 'border-primary-800 bg-primary-800 text-white' : 'border-border bg-white text-ink'
                  }`}
                >
                  {m === 'auto' ? T('স্বয়ংক্রিয়', 'Auto') : m === 'open' ? T('খোলা', 'Open') : T('বন্ধ', 'Closed')}
                </button>
              ))}
            </div>
          </div>

          <div className={`rounded-xl border px-3.5 py-3 text-[13px] ${valve.open ? 'border-emerald-200 bg-emerald-50 text-emerald-950' : 'border-border bg-canvas text-ink'}`}>
            <p className="font-bold">
              {valve.open ? T('ভালভ: খোলা', 'Valve: OPEN') : T('ভালভ: বন্ধ', 'Valve: CLOSED')} · {L(VALVE_REASON_LABEL[valve.reason])}
            </p>
            <p className="mt-1 font-mono text-[12px] text-muted">
              {T('মোটর:', 'Motor:')} {motor.motor.toUpperCase()} · {L(GATE_REASON_LABEL[motor.reason])}
            </p>
          </div>
        </Card>
      </div>

      {/* Hyper-Local Field Digital Twin & Union Outbreak Cluster Watch */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="min-w-0 space-y-4 p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-[16px] font-bold text-ink">
                <Activity size={17} className="text-primary-700" aria-hidden />
                {T('হাইপার-লোকাল ফিল্ড ডিজিটাল টুইন', 'Hyper-local field digital twin')}
              </h2>
              <p className="mt-1 text-[12.5px] text-muted">
                {T('স্যাটেলাইট/মডেল ভিত্তির সাথে মাঠের পয়েন্ট সেন্সরের পার্থক্য (`computeFieldTwin`).', 'Satellite/model grid baseline vs. point-level field sensor (`computeFieldTwin`).')}
              </p>
            </div>
            <Badge tone={twin.source === 'sensor' ? 'primary' : 'gold'}>{L(TWIN_SOURCE[twin.source])}</Badge>
          </div>

          <div className="space-y-3 text-[13px]">
            <label className="block">
              <span className="flex justify-between font-medium text-ink">
                <span>{T('সেন্সর তাপমাত্রা (স্যাটেলাইট: ২৬ °C)', 'Sensor air temp (satellite: 26 °C)')}</span>
                <span className="font-mono">{fmt(twinAir)} °C</span>
              </span>
              <input type="range" min={14} max={42} step={0.5} value={twinAir} onChange={(e) => setTwinAir(Number(e.target.value))} className="mt-1 w-full accent-primary-700" />
            </label>
            <label className="block">
              <span className="flex justify-between font-medium text-ink">
                <span>{T('সেন্সর আর্দ্রতা (স্যাটেলাইট: ৭২%)', 'Sensor humidity (satellite: 72%)')}</span>
                <span className="font-mono">{fmt(twinRh)}%</span>
              </span>
              <input type="range" min={40} max={98} value={twinRh} onChange={(e) => setTwinRh(Number(e.target.value))} className="mt-1 w-full accent-primary-700" />
            </label>
            <label className="block">
              <span className="flex justify-between font-medium text-ink">
                <span>{T('মাটির আর্দ্রতা (স্যাটেলাইট: ৩০%)', 'Soil moisture (satellite: 30%)')}</span>
                <span className="font-mono">{fmt(twinVwc)}%</span>
              </span>
              <input type="range" min={8} max={50} value={twinVwc} onChange={(e) => setTwinVwc(Number(e.target.value))} className="mt-1 w-full accent-primary-700" />
            </label>
            <label className="flex min-h-[36px] cursor-pointer items-center gap-2 text-ink">
              <input type="checkbox" checked={twinStale} onChange={(e) => setTwinStale(e.target.checked)} className="h-4 w-4 accent-primary-700" />
              {T('সেন্সর ২ ঘণ্টা পুরোনো হলে (স্যাটেলাইট ফলব্যাক)', 'Simulate stale sensor >1h (satellite fallback)')}
            </label>
          </div>

          <div className={`rounded-xl border px-3.5 py-3 text-[13px] ${
            twin.status === 'alert' ? 'border-red-200 bg-red-50 text-red-950'
              : twin.status === 'watch' ? 'border-amber-200 bg-amber-50 text-amber-950'
                : 'border-emerald-200 bg-emerald-50 text-emerald-950'
          }`}>
            <p className="font-bold">{L(TWIN_STATUS_LABEL[twin.status])}</p>
            <p className="mt-1 text-[12.5px] leading-5 opacity-90">{L(twin.message)}</p>
            {!twin.sensorMissing && (
              <p className="mt-1.5 font-mono text-[11.5px] opacity-85">
                ΔT: {twin.deltas.airT > 0 ? `+${fmt(twin.deltas.airT)}` : fmt(twin.deltas.airT)} °C · ΔRH: {twin.deltas.rh > 0 ? `+${fmt(twin.deltas.rh)}` : fmt(twin.deltas.rh)}% · ΔVWC: {twin.deltas.vwc > 0 ? `+${fmt(twin.deltas.vwc)}` : fmt(twin.deltas.vwc)}%
              </p>
            )}
          </div>
        </Card>

        <Card className="min-w-0 space-y-4 p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-[16px] font-bold text-ink">
                <AlertTriangle size={17} className="text-primary-700" aria-hidden />
                {T('ইউনিয়ন রোগ ও দুর্যোগ ক্লাস্টার ওয়াচ', 'Union outbreak cluster watch')}
              </h2>
              <p className="mt-1 text-[12.5px] text-muted">
                {T('একই উপজেলায় ৭২ ঘণ্টার মধ্যে ২ বা তার বেশি রিপোর্ট জমলে কর্মকর্তার অনুমোদনের জন্য খসড়া সতর্কতা তৈরি হয়।', 'Groups 2+ reports within 72 hours into an officer-approval-gated alert draft.')}
              </p>
            </div>
            <Badge tone="muted">{T('নমুনা ডেমো', 'Sample demo')}</Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[13px]">
            <span className="font-medium text-muted">{T('সাম্প্রতিক ব্লাস্ট রিপোর্ট:', 'Recent blast reports:')}</span>
            {[0, 1, 2, 3].map((cnt) => (
              <button
                key={cnt}
                type="button"
                onClick={() => setSampleReports(cnt)}
                aria-pressed={sampleReports === cnt}
                className={`min-h-[36px] min-w-[40px] rounded-full border px-3 font-mono text-[13px] font-semibold transition ${
                  sampleReports === cnt ? 'border-primary-800 bg-primary-800 text-white' : 'border-border bg-white text-ink hover:border-primary-600'
                }`}
              >
                {fmt(cnt)}
              </button>
            ))}
          </div>

          {clusters.length === 0 ? (
            <div className="rounded-xl border border-border bg-canvas px-3.5 py-3 text-[13px] text-muted">
              {T('কোনো ক্লাস্টার সীমা (২টি রিপোর্ট) পার হয়নি — অযথা গণ-সতর্কতা পাঠানো হয় না।', 'No cluster threshold (2 reports) crossed — no alert draft is raised.')}
            </div>
          ) : (
            clusters.map((c) => (
              <div
                key={c.key}
                className={`rounded-xl border px-3.5 py-3 text-[13px] ${
                  c.level === 'high' ? 'border-red-200 bg-red-50 text-red-950' : 'border-amber-200 bg-amber-50 text-amber-950'
                }`}
              >
                <p className="font-bold">
                  {c.level === 'high' ? T('উচ্চ ঝুঁকি ক্লাস্টার', 'High cluster alert') : T('নজরদারি ক্লাস্টার', 'Watch cluster')} · {T('বোরো ধান (ব্লাস্ট)', 'Boro rice (blast)')} · {fmt(c.count)} {T('টি রিপোর্ট', 'reports')}
                </p>
                <p className="mt-1 text-[12.5px] leading-5 opacity-90">
                  {T('কর্মকর্তার অনুমোদন ছাড়া কোনো SMS বা বার্তা পাঠানো হবে না।', 'Draft only — requires agriculture officer approval before any SMS or notice is sent.')}
                </p>
                <p className="mt-1 font-mono text-[11.5px] opacity-80">
                  upazila: {c.upazilaId} · needsOfficerApproval: {String(c.needsOfficerApproval)} · sampleOnly: {String(c.sampleOnly)}
                </p>
              </div>
            ))
          )}
        </Card>
      </div>

      <Card className="space-y-2 p-5">
        <h2 className="text-[16px] font-bold text-ink">{T('খোলাখুলি সীমাবদ্ধতা', 'Limits to state openly')}</h2>
        <ul className="list-disc space-y-1 pl-5 text-[13.5px] leading-6 text-muted">
          <li>{T('কম দামের NPK প্রোব ল্যাব পরীক্ষার সাথে মেলে না (CGIAR/CUNORI R² 0.00006–0.25); তাই কোনো NPK রিডিং দেখানো হয় না।', 'Low-cost NPK probes do not match lab tests (CGIAR/CUNORI R² 0.00006–0.25); no NPK reading is claimed.')}</li>
          <li>{T('৪৩৩ MHz LoRa বাইরে চালানোর আগে BTRC-র লাইসেন্স নিয়ম যাচাই করতে হবে।', 'No BTRC exemption was found for outdoor 433 MHz LoRa; check with BTRC before transmitting outdoors.')}</li>
          <li>{T('শস্য গুদামের EMC সীমা (FSA-1074) মার্কিন লম্বা-দানার ধানের জন্য — বাংলাদেশি জাতে এখনো যাচাই করা হয়নি।', 'Grain EMC safe-moisture limits (FSA-1074) are for US long-grain rough rice, not yet measured on BD varieties.')}</li>
          <li>{T('বীজের জাত ও বপনের তারিখ সেন্সর মাপতে পারে না; কৃষক অ্যাপে তা নিজে দেন।', 'Seed variety and sowing date cannot be sensed; farmers enter them in the app.')}</li>
        </ul>
      </Card>

      <div className="flex flex-wrap gap-4 text-[14px] font-semibold text-primary-800">
        <Link to="/officer/iot" className="inline-flex min-h-[44px] items-center gap-1.5 hover:underline">
          <ArrowLeft size={15} aria-hidden />{T('মাঠের IoT সেন্সর কনসোল', 'Field IoT sensors console')}
        </Link>
      </div>
    </div>
  );
}
