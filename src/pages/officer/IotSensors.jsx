// Officer IoT Field Telemetry & Real-Time Field Sync Console (/officer/iot).
// Officers can deploy IoT nodes onto a specific farmer's field or upazila area, fetch live /api/sensors
// telemetry, run a simulated real-time 4s stream (marked DEMO), or push field-calibrated probe updates
// that immediately update the farmer's field moisture, salinity EC, pH, N, and FAO-56 water checks.

import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Radio, Cpu, Activity, Droplets, Thermometer, Waves, RefreshCw, Play, Pause,
  Send, CheckCircle2, AlertTriangle, Trash2, MapPin, Sprout, ArrowUpRight, Sparkles,
} from 'lucide-react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { useStore } from '../../store';
import { UPAZILAS } from '../../data/upazilas';
import { upazilaOfUnion } from '../../data/demo';
import { PageHeader, Card, StatCard, Button, Badge, Tags, Note, Select, Input, Segmented, EmptyState } from '../../components/ui';
import { num, bnDigits, iso, todayDhaka } from '../../engine/dates';
import {
  QUANTITIES,
  defaultDeviceId,
  createFieldIotNode,
  ingestIotPacket,
  stepLiveTelemetry,
  summarizeAreaIot,
  iotWaterAgreement,
} from '../../engine/iotFieldSync';

const PROBLEM_LABELS = {
  S1_RANGE: { bn: 'সীমার বাইরে', en: 'Out of range' },
  S2_STUCK: { bn: 'সেন্সর আটকে আছে', en: 'Stuck reading' },
  S3_SPIKE: { bn: 'হঠাৎ অস্বাভাবিক লাফ', en: 'Sudden spike' },
  S4_STALE: { bn: 'সংযোগ বিচ্ছিন্ন', en: 'Gone quiet' },
  S6_REPLAY: { bn: 'পুরোনো প্যাকেট', en: 'Replay rejected' },
  S7_CLOCK: { bn: 'ঘড়ির সময় ভুল', en: 'Clock skew' },
};

export default function IotSensors() {
  const {
    s, dispatch, T, L, toast, farmers, parcels, officerUpazila, upazilaFarmers, water,
  } = useStore();
  const navigate = useNavigate();
  const lang = s.lang;
  const iotNodes = s.iotNodes ?? {};
  const todayIso = iso(todayDhaka());

  const [scope, setScope] = useState('field'); // 'field' | 'area'
  const [selectedFarmerId, setSelectedFarmerId] = useState(() => upazilaFarmers[0]?.id ?? farmers[0]?.id ?? 'RAHIM');
  const [streaming, setStreaming] = useState(false);
  const [fetchingApi, setFetchingApi] = useState(false);
  const [apiNotice, setApiNotice] = useState(null);
  const [syncSoil, setSyncSoil] = useState(true);

  const areaFarmers = useMemo(() => {
    const list = upazilaFarmers.length ? upazilaFarmers : farmers;
    return list;
  }, [upazilaFarmers, farmers]);

  // Keep selectedFarmerId valid if officer switches upazila
  const activeFarmer = useMemo(
    () => areaFarmers.find((f) => f.id === selectedFarmerId) ?? areaFarmers[0] ?? farmers[0],
    [areaFarmers, selectedFarmerId, farmers],
  );

  const farmerParcels = useMemo(
    () => parcels.filter((p) => p.owner === activeFarmer?.id),
    [parcels, activeFarmer?.id],
  );

  const [selectedFieldId, setSelectedFieldId] = useState('');
  const targetFieldId = useMemo(() => {
    if (farmerParcels.some((p) => p.id === selectedFieldId)) return selectedFieldId;
    return farmerParcels[0]?.id ?? activeFarmer?.id ?? '';
  }, [farmerParcels, selectedFieldId, activeFarmer?.id]);

  const targetParcel = useMemo(
    () => farmerParcels.find((p) => p.id === targetFieldId) ?? null,
    [farmerParcels, targetFieldId],
  );

  const targetUpazilaId = useMemo(() => {
    if (activeFarmer?.union) return upazilaOfUnion(activeFarmer.union).id;
    return officerUpazila.id;
  }, [activeFarmer?.union, officerUpazila.id]);

  const deployedNode = iotNodes[targetFieldId] ?? null;

  // Device config draft when deploying a new node
  const [deviceDraft, setDeviceDraft] = useState(() => defaultDeviceId(officerUpazila.id, targetFieldId));
  useEffect(() => {
    setDeviceDraft(deployedNode?.deviceId ?? defaultDeviceId(targetUpazilaId, targetFieldId));
  }, [targetFieldId, targetUpazilaId, deployedNode?.deviceId]);

  const [paddyMode, setPaddyMode] = useState(true);
  const [coastalMode, setCoastalMode] = useState(targetUpazilaId === 'dacope');
  const [mountCm, setMountCm] = useState(30);

  useEffect(() => {
    setCoastalMode(targetUpazilaId === 'dacope' || targetUpazilaId === 'sitakunda' || targetUpazilaId === 'bakerganj');
  }, [targetUpazilaId]);

  // Live probe push form initialized from current node reading (or defaults)
  const latestV = deployedNode?.snap?.values ?? {};
  const [probe, setProbe] = useState({
    vwcPct: '31.5',
    soil_t: '26.8',
    air_t: '30.2',
    rh: '76',
    ec: '0.65',
    ph: '6.3',
    n_pct: '0.14',
    waterCm: '4.5',
  });

  useEffect(() => {
    if (!deployedNode) return;
    const v = deployedNode.snap?.values ?? {};
    setProbe((prev) => ({
      vwcPct: v.vwc?.v != null ? String(Math.round(v.vwc.v * 10) / 10) : prev.vwcPct,
      soil_t: v.soil_t?.v != null ? String(v.soil_t.v) : prev.soil_t,
      air_t: v.air_t?.v != null ? String(v.air_t.v) : prev.air_t,
      rh: v.rh?.v != null ? String(v.rh.v) : prev.rh,
      ec: v.ec?.v != null ? String(v.ec.v) : prev.ec,
      ph: deployedNode.ph != null ? String(deployedNode.ph) : prev.ph,
      n_pct: deployedNode.n_pct != null ? String(deployedNode.n_pct) : prev.n_pct,
      waterCm: v.water_cm?.v != null ? String(v.water_cm.v) : prev.waterCm,
    }));
  }, [deployedNode?.fieldId, deployedNode?.lastSyncAt]); // eslint-disable-line react-hooks/exhaustive-deps

  // Area summary across all deployed IoT nodes in officer's upazila
  const areaSummary = useMemo(
    () => summarizeAreaIot(iotNodes, officerUpazila.id),
    [iotNodes, officerUpazila.id],
  );

  // Real-time 4-second live stream interval (updates active field OR all nodes in area)
  useEffect(() => {
    if (!streaming) return undefined;
    const timer = setInterval(() => {
      const targets = scope === 'area' && areaSummary.nodes.length > 0
        ? areaSummary.nodes
        : deployedNode ? [deployedNode] : [];
      const now = Date.now();
      for (const n of targets) {
        const nextNode = stepLiveTelemetry({ node: n, now });
        if (nextNode) dispatch({ type: 'pushIotReading', node: nextNode, syncSoil, todayIso });
      }
    }, 4000);
    return () => clearInterval(timer);
  }, [streaming, scope, areaSummary.nodes, deployedNode, dispatch, syncSoil, todayIso]);

  const installNode = () => {
    const cleanId = deviceDraft.trim().replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32) || defaultDeviceId(targetUpazilaId, targetFieldId);
    const node = createFieldIotNode({
      fieldId: targetFieldId,
      farmerId: activeFarmer.id,
      farmerName: L(activeFarmer.name),
      upazilaId: targetUpazilaId,
      union: activeFarmer.union,
      lat: targetParcel?.lat ?? activeFarmer.lat,
      lon: targetParcel?.lon ?? activeFarmer.lon,
      deviceId: cleanId,
      sourceMode: 'stream',
      mountCm: Number(mountCm) || 30,
      paddy: paddyMode,
      coastal: coastalMode,
    });
    dispatch({ type: 'deployIotNode', node, syncSoil, todayIso });
    setApiNotice(null);
    toast(
      `${cleanId} সেন্সর নোড "${targetParcel ? L(targetParcel.name) : L(activeFarmer.name)}" জমিতে বসানো হয়েছে`,
      `IoT Node ${cleanId} deployed to ${targetParcel ? L(targetParcel.name) : L(activeFarmer.name)}'s field`,
    );
  };

  const deployAreaWave = () => {
    const targets = areaFarmers.slice(0, 6);
    const now = Date.now();
    let count = 0;
    targets.forEach((f, idx) => {
      const fp = parcels.find((p) => p.owner === f.id);
      const fid = fp?.id ?? f.id;
      if (iotNodes[fid]) return;
      const uId = upazilaOfUnion(f.union).id;
      const node = createFieldIotNode({
        fieldId: fid,
        farmerId: f.id,
        farmerName: L(f.name),
        upazilaId: uId,
        union: f.union,
        lat: fp?.lat ?? f.lat,
        lon: fp?.lon ?? f.lon,
        deviceId: defaultDeviceId(uId, fid),
        paddy: (fp?.last_crop ?? f.last_crop ?? '').includes('aman') || (fp?.last_crop ?? f.last_crop ?? '').includes('boro'),
        coastal: uId === 'dacope' || uId === 'sitakunda' || uId === 'bakerganj',
        now: now - idx * 1000,
      });
      dispatch({ type: 'deployIotNode', node, syncSoil: true, todayIso });
      count += 1;
    });
    toast(
      count ? `${bnDigits(count)}টি জমিতে এলাকার IoT সেন্সর চালু করা হয়েছে` : 'এলাকার নির্বাচিত জমিগুলোতে আগেই IoT চালু আছে',
      count ? `Deployed IoT telemetry to ${count} area fields` : 'Selected area fields already have IoT nodes',
    );
  };

  const pushProbeUpdate = (e) => {
    e.preventDefault();
    if (!deployedNode) return;
    const updated = ingestIotPacket({
      node: deployedNode,
      sourceMode: 'manual',
      now: Date.now(),
      packet: {
        vwcPct: Number(probe.vwcPct),
        soil_t: Number(probe.soil_t),
        air_t: Number(probe.air_t),
        rh: Number(probe.rh),
        ec: Number(probe.ec),
        ph: Number(probe.ph),
        n_pct: Number(probe.n_pct),
        ...(deployedNode.paddy ? { waterCm: Number(probe.waterCm) } : {}),
      },
    });
    dispatch({ type: 'pushIotReading', node: updated, syncSoil, todayIso });
    toast(
      syncSoil
        ? 'জমির রিয়েল-টাইম IoT ডেটা ও মাটির রিপোর্ট আপডেট হয়েছে'
        : 'জমির রিয়েল-টাইম IoT ডেটা আপডেট হয়েছে',
      syncSoil
        ? 'Real-time IoT reading & farmer field soil profile updated'
        : 'Real-time IoT reading pushed to field',
    );
  };

  const pullLiveApi = async () => {
    if (!deployedNode) return;
    setFetchingApi(true);
    setApiNotice(null);
    try {
      const res = await fetch(`/api/sensors?device=${encodeURIComponent(deployedNode.deviceId)}&limit=48`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setApiNotice({
          tone: 'amber',
          text: data?.error || T(`সার্ভার স্ট্যাটাস ${res.status}: লাইভ /api/sensors রিডব্যাক কেবল লোকাল/অথেনটিকেটেড সার্ভারে সক্রিয়।`, `HTTP ${res.status}: /api/sensors readback requires local dev server or authenticated officer backend.`),
        });
      } else if (!Array.isArray(data.messages) || data.messages.length === 0) {
        setApiNotice({
          tone: 'info',
          text: T(
            `সার্ভার চালু আছে, তবে ${deployedNode.deviceId} থেকে এখনো কোনো হার্ডওয়্যার প্যাকেট POST হয়নি। নিচের ফর্ম বা লাইভ স্ট্রিম দিয়ে ডেটা পাঠান।`,
            `Connected to /api/sensors, but no hardware packet posted yet for ${deployedNode.deviceId}. Use the field probe push or live stream below.`,
          ),
        });
      } else {
        let cur = deployedNode;
        for (const msg of data.messages) {
          cur = ingestIotPacket({ node: cur, packet: msg, sourceMode: 'api', now: (msg.at ?? msg.t) * 1000 });
        }
        dispatch({ type: 'pushIotReading', node: cur, syncSoil, todayIso });
        setApiNotice({
          tone: 'green',
          text: T(`${bnDigits(data.messages.length)}টি হার্ডওয়্যার প্যাকেট সিঙ্ক হয়েছে।`, `Synced ${data.messages.length} hardware packet(s) from /api/sensors.`),
        });
      }
    } catch {
      setApiNotice({
        tone: 'amber',
        text: T('অফলাইন বা নেটওয়ার্ক সংযোগ নেই — সংরক্ষিত লোকাল IoT ডেটা দেখাচ্ছে।', 'Offline or server unreachable — displaying persisted field IoT state.'),
      });
    } finally {
      setFetchingApi(false);
    }
  };

  const openFarmerField = () => {
    if (!activeFarmer) return;
    dispatch({ type: 'chooseFarmer', id: activeFarmer.id });
    if (targetParcel) dispatch({ type: 'useParcel', id: activeFarmer.id, parcel: targetParcel });
    navigate('/farmer/farm');
  };

  const chartData = useMemo(() => {
    if (!deployedNode?.rawHistory?.length) return [];
    const pickNum = (val) => (typeof val === 'number' && Number.isFinite(val) ? val : val?.v);
    return deployedNode.rawHistory.slice(-24).map((h, i) => {
      const dt = new Date(h.t * 1000);
      const label = `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
      const vwc = pickNum(h.values?.vwc);
      const soilT = pickNum(h.values?.soil_t);
      const ec = pickNum(h.values?.ec);
      return {
        idx: i + 1,
        time: label,
        vwc: vwc != null ? Math.round(vwc * 10) / 10 : null,
        soil_t: soilT != null ? Math.round(soilT * 10) / 10 : null,
        ec: ec != null ? Math.round(ec * 100) / 100 : null,
      };
    });
  }, [deployedNode?.rawHistory]);

  const waterCheck = useMemo(
    () => (deployedNode ? iotWaterAgreement(deployedNode, water) : null),
    [deployedNode, water],
  );

  const sourceTag = !deployedNode
    ? 'RULE'
    : deployedNode.sourceMode === 'api'
      ? 'IOT · LIVE API'
      : deployedNode.sourceMode === 'manual'
        ? 'IOT · OFFICER PROBE'
        : 'IOT STREAM · DEMO';

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={T('মাঠের রিয়েল-টাইম IoT টেলিমেট্রি', 'Real-Time Field IoT Telemetry')}
        title={T('অফিসার IoT সেন্সর ও জমি সিঙ্ক', 'Officer IoT Field Hub & Live Sync')}
        subtitle={T(
          'নির্দিষ্ট কৃষকের জমি বা পুরো এলাকায় ESP32/LoRa IoT নোড বসান, রিয়েল-টাইম ডেটা নিন এবং তা সরাসরি জমির মাটি, লবণাক্ততা ও পানির হিসাবে আপডেট করুন।',
          'Deploy ESP32/LoRa IoT field nodes onto any farmer’s plot or upazila area, stream or push live sensor telemetry, and sync it straight into that field’s soil and water model.',
        )}
        tags={['REAL', 'RULE', deployedNode?.sourceMode === 'stream' ? 'DEMO' : 'RECORD']}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Segmented
              value={scope}
              onChange={setScope}
              options={[
                { value: 'field', label: T('নির্দিষ্ট জমি', 'Specific Field') },
                { value: 'area', label: T('উপজেলা এলাকা', 'Upazila Area') },
              ]}
            />
            <Button
              variant={streaming ? 'secondary' : 'primary'}
              onClick={() => setStreaming((x) => !x)}
              disabled={!deployedNode && areaSummary.count === 0}
            >
              {streaming ? <Pause size={16} /> : <Play size={16} />}
              {streaming ? T('লাইভ স্ট্রিম থামান', 'Pause Live Stream') : T('৪-সেকেন্ড লাইভ স্ট্রিম চালু', 'Start 4s Live Stream')}
            </Button>
          </div>
        }
      />

      {/* Upazila / Area Live Telemetry Summary Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon={Radio}
          tone="sky"
          label={T(`${L(officerUpazila.name)} সক্রিয় নোড`, `${L(officerUpazila.name)} active nodes`)}
          value={num(areaSummary.count, lang)}
          note={areaSummary.flaggedCount > 0 ? T(`${bnDigits(areaSummary.flaggedCount)}টিতে সেন্সর সতর্কতা`, `${areaSummary.flaggedCount} flagged alert(s)`) : T('সব নোড যাচাইকৃত (S1–S7)', 'All nodes passed S1–S7 checks')}
        />
        <StatCard
          icon={Droplets}
          tone="green"
          label={T('এলাকার গড় মাটির আর্দ্রতা', 'Area mean soil moisture')}
          value={areaSummary.meanVwcPct != null ? `${num(areaSummary.meanVwcPct, lang, { dp: 1 })}%` : '—'}
          note={T('ক্যাপাসিটিভ ভলিউমেট্রিক VWC', 'Capacitive volumetric VWC')}
        />
        <StatCard
          icon={Waves}
          tone="amber"
          label={T('এলাকার গড় লবণাক্ততা (EC)', 'Area mean salinity (EC)')}
          value={areaSummary.meanEcDsm != null ? `${num(areaSummary.meanEcDsm, lang, { dp: 2 })} dS/m` : '—'}
          note={T('মাটির প্রোফাইলে সরাসরি সিঙ্ক হয়', 'Syncs straight to field soil EC')}
        />
        <StatCard
          icon={Thermometer}
          tone="clay"
          label={T('গড় মাটির তাপমাত্রা', 'Mean soil temp')}
          value={areaSummary.meanSoilTempC != null ? `${num(areaSummary.meanSoilTempC, lang, { dp: 1 })}°C` : '—'}
          note={areaSummary.lastSyncAt ? `${T('সর্বশেষ সিঙ্ক', 'Last sync')}: ${new Date(areaSummary.lastSyncAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}` : T('এখনো নোড বসানো হয়নি', 'No nodes synced yet')}
        />
      </div>

      {/* Area-Wide Deployment Matrix when in 'area' scope (or quick picker) */}
      {scope === 'area' && (
        <Card className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-[19px] font-bold">
                <MapPin size={18} className="text-primary-600" />
                {T(`${L(officerUpazila.name)} উপজেলার জমি ও IoT নেটওয়ার্ক`, `${L(officerUpazila.name)} Area Fields & IoT Coverage`)}
              </h2>
              <p className="mt-0.5 text-[13.5px] text-muted">
                {T('কোনো জমিতে ক্লিক করলে সেটি নিচের লাইভ কন্ট্রোল প্যানেলে খুলে যাবে।', 'Select any farmer field below to configure, stream, or push probe updates.')}
              </p>
            </div>
            <Button variant="secondary" onClick={deployAreaWave}>
              <Sparkles size={15} />{T('এলাকার ৬টি জমিতে একসাথে IoT বসান', 'Deploy IoT to 6 Area Fields')}
            </Button>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-[13.5px]">
              <thead>
                <tr className="border-b border-border text-muted">
                  <th className="py-2 pr-3">{T('কৃষক ও জমি', 'Farmer & Field')}</th>
                  <th className="py-2 px-3">{T('ইউনিয়ন', 'Union')}</th>
                  <th className="py-2 px-3">{T('ডিভাইস আইডি', 'Device ID')}</th>
                  <th className="py-2 px-3">{T('আর্দ্রতা (VWC)', 'Moisture')}</th>
                  <th className="py-2 px-3">{T('লবণাক্ততা (EC)', 'Salinity')}</th>
                  <th className="py-2 pl-3 text-right">{T('অবস্থা', 'Status')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {areaFarmers.slice(0, 12).map((f) => {
                  const fp = parcels.find((p) => p.owner === f.id);
                  const fid = fp?.id ?? f.id;
                  const node = iotNodes[fid];
                  const nv = node?.snap?.values ?? {};
                  return (
                    <tr
                      key={f.id}
                      onClick={() => { setSelectedFarmerId(f.id); setSelectedFieldId(fid); setScope('field'); }}
                      className="cursor-pointer transition hover:bg-primary-50/70"
                    >
                      <td className="py-2.5 pr-3 font-semibold text-ink">
                        {L(f.name)}
                        <span className="ml-1.5 text-[12px] font-normal text-muted">({fp ? L(fp.name) : fid})</span>
                      </td>
                      <td className="py-2.5 px-3 text-muted">{f.union}</td>
                      <td className="py-2.5 px-3 font-mono text-[12.5px]">{node ? node.deviceId : '—'}</td>
                      <td className="py-2.5 px-3 font-semibold tabular">{nv.vwc?.v != null ? `${num(nv.vwc.v, lang, { dp: 1 })}%` : '—'}</td>
                      <td className="py-2.5 px-3 font-semibold tabular">{nv.ec?.v != null ? `${num(nv.ec.v, lang, { dp: 2 })} dS/m` : '—'}</td>
                      <td className="py-2.5 pl-3 text-right">
                        {node ? (
                          <Badge tone={node.snap?.problems?.length ? 'amber' : 'green'}>
                            {node.snap?.problems?.length ? T('সতর্কতা', 'Alert') : T('সচল', 'Active')}
                          </Badge>
                        ) : (
                          <span className="text-[12px] text-muted">{T('বসানো হয়নি', 'Not deployed')}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Specific Farmer + Specific Field Selector */}
      <Card className="p-5">
        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <label className="block text-[12.5px] font-semibold text-muted">{T('উপজেলা / এলাকা নির্বাচন', 'Area / Upazila')}</label>
            <Select
              className="mt-1"
              value={officerUpazila.id}
              onChange={(e) => dispatch({ type: 'set', patch: { officerUpazila: e.target.value } })}
            >
              {Object.values(UPAZILAS).map((u) => (
                <option key={u.id} value={u.id}>{L(u.name)} ({L(u.district)})</option>
              ))}
            </Select>
          </div>
          <div>
            <label className="block text-[12.5px] font-semibold text-muted">{T('কৃষক নির্বাচন করুন', 'Select Farmer')}</label>
            <Select
              className="mt-1"
              value={activeFarmer?.id ?? ''}
              onChange={(e) => { setSelectedFarmerId(e.target.value); setSelectedFieldId(''); }}
            >
              {areaFarmers.map((f) => (
                <option key={f.id} value={f.id}>
                  {L(f.name)} — {f.union} ({iotNodes[parcels.find((p) => p.owner === f.id)?.id ?? f.id] ? 'IoT ON' : 'No IoT'})
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="block text-[12.5px] font-semibold text-muted">{T('নির্দিষ্ট জমি (Field)', 'Specific Field (Parcel)')}</label>
            <Select
              className="mt-1"
              value={targetFieldId}
              onChange={(e) => setSelectedFieldId(e.target.value)}
            >
              {farmerParcels.length ? (
                farmerParcels.map((p) => (
                  <option key={p.id} value={p.id}>
                    {L(p.name)} · {num(p.area_dec, lang)} {T('শতক', 'dec')} ({p.id})
                  </option>
                ))
              ) : (
                <option value={activeFarmer?.id ?? ''}>{L(activeFarmer?.name)} — {T('প্রধান জমি', 'Primary field')}</option>
              )}
            </Select>
          </div>
        </div>
      </Card>

      {/* Main Split: Left = Deploy / Live Probe Push, Right = Live Telemetry & Charts */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Column: Node Deployment & Direct Probe Control */}
        <div className="space-y-5 lg:col-span-5">
          <Card className="p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-[18px] font-bold">
                <Cpu size={18} className="text-sky-700" />
                {deployedNode ? T('জমিতে যুক্ত IoT নোড', 'Deployed Field Node') : T('নতুন IoT নোড বসান', 'Install IoT Node on Field')}
              </h2>
              {deployedNode && (
                <Badge tone="green">{deployedNode.deviceId}</Badge>
              )}
            </div>

            <div className="mt-3 space-y-3">
              <div>
                <label className="block text-[12.5px] font-semibold text-muted">{T('ESP32 / LoRa ডিভাইস আইডি', 'ESP32 / LoRa Device ID')}</label>
                <Input
                  className="mt-1 font-mono"
                  value={deviceDraft}
                  onChange={(e) => setDeviceDraft(e.target.value)}
                  placeholder="AGR-GOD-F1"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12.5px] font-semibold text-muted">{T('পানি সেন্সর উচ্চতা (সেমি)', 'Ultrasonic mount (cm)')}</label>
                  <Input
                    type="number"
                    min={10}
                    max={80}
                    className="mt-1"
                    value={mountCm}
                    onChange={(e) => setMountCm(e.target.value)}
                  />
                </div>
                <div className="flex flex-col justify-end gap-1.5 text-[13px] font-medium">
                  <label className="inline-flex items-center gap-2">
                    <input type="checkbox" checked={paddyMode} onChange={(e) => setPaddyMode(e.target.checked)} className="accent-primary-600" />
                    {T('ধান / AWD পানির মাপ', 'Paddy AWD depth')}
                  </label>
                  <label className="inline-flex items-center gap-2">
                    <input type="checkbox" checked={coastalMode} onChange={(e) => setCoastalMode(e.target.checked)} className="accent-sky-600" />
                    {T('লবণাক্ততা EC প্রোব', 'Salinity EC probe')}
                  </label>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <Button onClick={installNode} className="flex-1">
                  <Radio size={15} />
                  {deployedNode ? T('নোড পুনঃবসানো / রিসেট', 'Re-deploy / Reset Node') : T('এই জমিতে IoT চালু করুন', 'Install IoT on This Field')}
                </Button>
                {deployedNode && (
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setStreaming(false);
                      dispatch({ type: 'removeIotNode', fieldId: targetFieldId });
                      toast('জমি থেকে IoT নোড সরানো হয়েছে', 'IoT node removed from field');
                    }}
                    title={T('নোড সরান', 'Remove node')}
                  >
                    <Trash2 size={15} />
                  </Button>
                )}
              </div>

              {deployedNode && (
                <div className="flex flex-wrap gap-2 border-t border-border pt-3">
                  <Button variant="secondary" onClick={pullLiveApi} loading={fetchingApi} className="flex-1">
                    <RefreshCw size={14} />{T('/api/sensors থেকে লাইভ টানুন', 'Pull Live /api/sensors')}
                  </Button>
                  <Button variant="ghost" onClick={openFarmerField}>
                    <ArrowUpRight size={15} />{T('কৃষকের জমিতে দেখুন', 'Open Farmer Field')}
                  </Button>
                </div>
              )}

              {apiNotice && <Note tone={apiNotice.tone}>{apiNotice.text}</Note>}
            </div>
          </Card>

          {/* Officer Direct Real-Time Probe Push onto Specific Field */}
          {deployedNode && (
            <Card className="p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-[18px] font-bold">
                  <Send size={17} className="text-primary-600" />
                  {T('জমিতে রিয়েল-টাইম ডেটা পাঠান ও সিঙ্ক করুন', 'Push Live Field Data & Sync')}
                </h2>
              </div>
              <p className="mt-1 text-[13px] text-muted">
                {T('নতুন মাপ দিলে সরাসরি এই কৃষকের জমির মাটি, লবণাক্ততা এবং সেচের সিদ্ধান্ত সাথে সাথে আপডেট হবে।', 'Submitting updates this specific farmer’s field telemetry, salinity EC, pH, and irrigation plan immediately.')}
              </p>

              <form onSubmit={pushProbeUpdate} className="mt-3 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[12px] font-semibold text-muted">{T('মাটির আর্দ্রতা (%)', 'Soil moisture (VWC %)')}</label>
                    <Input type="number" step="0.1" min={5} max={48} value={probe.vwcPct} onChange={(e) => setProbe({ ...probe, vwcPct: e.target.value })} className="mt-1" />
                  </div>
                  <div>
                    <label className="block text-[12px] font-semibold text-muted">{T('লবণাক্ততা (EC dS/m)', 'Salinity (EC dS/m)')}</label>
                    <Input type="number" step="0.05" min={0} max={25} value={probe.ec} onChange={(e) => setProbe({ ...probe, ec: e.target.value })} className="mt-1" />
                  </div>
                  <div>
                    <label className="block text-[12px] font-semibold text-muted">{T('মাটির তাপমাত্রা (°C)', 'Soil temp (°C)')}</label>
                    <Input type="number" step="0.1" min={0} max={55} value={probe.soil_t} onChange={(e) => setProbe({ ...probe, soil_t: e.target.value })} className="mt-1" />
                  </div>
                  <div>
                    <label className="block text-[12px] font-semibold text-muted">{T('মাটির pH', 'Soil pH')}</label>
                    <Input type="number" step="0.1" min={3.5} max={9.5} value={probe.ph} onChange={(e) => setProbe({ ...probe, ph: e.target.value })} className="mt-1" />
                  </div>
                  <div>
                    <label className="block text-[12px] font-semibold text-muted">{T('বাতাসের তাপ (°C)', 'Air temp (°C)')}</label>
                    <Input type="number" step="0.1" min={0} max={48} value={probe.air_t} onChange={(e) => setProbe({ ...probe, air_t: e.target.value })} className="mt-1" />
                  </div>
                  <div>
                    <label className="block text-[12px] font-semibold text-muted">{T('আর্দ্রতা / পানি (সেমি)', 'RH % / AWD water cm')}</label>
                    <div className="mt-1 grid grid-cols-2 gap-1.5">
                      <Input type="number" min={10} max={100} value={probe.rh} onChange={(e) => setProbe({ ...probe, rh: e.target.value })} title="RH %" />
                      <Input type="number" step="0.5" min={0} max={40} value={probe.waterCm} onChange={(e) => setProbe({ ...probe, waterCm: e.target.value })} title="Water cm" />
                    </div>
                  </div>
                </div>

                <label className="flex items-start gap-2 rounded-xl bg-primary-50/70 p-2.5 text-[13px] font-medium text-primary-950">
                  <input type="checkbox" checked={syncSoil} onChange={(e) => setSyncSoil(e.target.checked)} className="mt-0.5 accent-primary-600" />
                  <span>{T('অটোমেটিক এই জমির মাটির pH/EC রিপোর্ট ও সেচের হিসাবে সিঙ্ক করুন', 'Auto-sync measured EC/pH & moisture into farmer’s field profile')}</span>
                </label>

                <Button type="submit" className="w-full">
                  <CheckCircle2 size={16} />{T('জমিতে রিয়েল-টাইম ডেটা আপডেট করুন', 'Push & Update Specific Field')}
                </Button>
              </form>
            </Card>
          )}
        </div>

        {/* Right Column: Live Field Telemetry Cards & Trend Chart */}
        <div className="space-y-5 lg:col-span-7">
          {!deployedNode ? (
            <EmptyState
              icon={Radio}
              title={T('এই জমিতে এখনো IoT সেন্সর বসানো নেই', 'No IoT Sensor Installed on This Field Yet')}
              text={T(
                `"${targetParcel ? L(targetParcel.name) : L(activeFarmer?.name)}" জমিতে রিয়েল-টাইম ডেটা পেতে বাম পাশের প্যানেল থেকে "এই জমিতে IoT চালু করুন" চাপুন।`,
                `Click "Install IoT on This Field" on the left to attach live telemetry to ${targetParcel ? L(targetParcel.name) : L(activeFarmer?.name)}'s field.`,
              )}
              action={<Button onClick={installNode}><Radio size={15} />{T('এখনই IoT বসান', 'Deploy IoT Node Now')}</Button>}
            />
          ) : (
            <>
              <Card className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="flex items-center gap-2 text-[20px] font-bold">
                        <Activity size={19} className={streaming ? 'animate-pulse text-emerald-600' : 'text-primary-600'} />
                        {targetParcel ? L(targetParcel.name) : L(activeFarmer?.name)}
                      </h2>
                      <Badge tone={deployedNode.sourceMode === 'stream' ? 'amber' : 'green'}>
                        {sourceTag}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-[13px] text-muted">
                      {L(activeFarmer?.name)} · {activeFarmer?.union} · {T('প্যাকেট সংখ্যা', 'Packets')}: {num(deployedNode.rawHistory?.length ?? 0, lang)} · {T('ব্যাটারি', 'Battery')}: {latestV.bat?.v != null ? `${num(latestV.bat.v, lang, { dp: 2 })}V` : '—'}
                    </p>
                  </div>
                  <Tags list={[deployedNode.sourceMode === 'stream' ? 'DEMO' : 'RECORD']} />
                </div>

                {/* Live Reading Tiles */}
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {[
                    { k: 'vwc', val: latestV.vwc?.v, dp: 1, tone: 'bg-primary-50 text-primary-900' },
                    { k: 'ec', val: latestV.ec?.v, dp: 2, tone: 'bg-amber-50 text-amber-950' },
                    { k: 'soil_t', val: latestV.soil_t?.v, dp: 1, tone: 'bg-clay-50 text-clay-900' },
                    { k: 'air_t', val: latestV.air_t?.v, dp: 1, tone: 'bg-sky-50 text-sky-900' },
                    { k: 'rh', val: latestV.rh?.v, dp: 0, tone: 'bg-sky-50 text-sky-900' },
                    { k: 'water_cm', val: latestV.water_cm?.v, dp: 1, tone: 'bg-emerald-50 text-emerald-950' },
                  ].map(({ k, val, dp, tone }) => (
                    <div key={k} className={`rounded-2xl p-3.5 ring-1 ring-black/5 ${tone}`}>
                      <div className="text-[12px] font-semibold opacity-75">{L(QUANTITIES[k])}</div>
                      <div className="mt-1 font-display text-[22px] font-bold tabular">
                        {val != null ? `${num(val, lang, { dp })} ${QUANTITIES[k].unit}` : '—'}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Integrity Flags (S1-S7) */}
                {deployedNode.snap?.problems?.length > 0 && (
                  <Note tone="amber" className="mt-4">
                    <div className="flex items-start gap-2">
                      <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                      <div>
                        <strong>{T('সেন্সর সতর্কতা (অস্বাভাবিক বা পুরোনো মাপ বাদ দেয়া হয়েছে):', 'Sensor Alert (anomalous packets flagged by S1–S7):')}</strong>{' '}
                        {deployedNode.snap.problems.map((p) => {
                          const [rule, qty] = p.split(':');
                          return `${L(PROBLEM_LABELS[rule] ?? { bn: rule, en: rule })}${qty ? ` (${L(QUANTITIES[qty] ?? { bn: qty, en: qty })})` : ''}`;
                        }).join(', ')}
                      </div>
                    </div>
                  </Note>
                )}

                {/* Model vs Sensor FAO-56 Agreement Check */}
                {waterCheck && (
                  <Note tone={waterCheck.agree ? 'green' : 'gold'} className="mt-3">
                    <div className="flex items-start gap-2">
                      <Sprout size={16} className="mt-0.5 shrink-0" />
                      <div>
                        <strong>{T('FAO-56 পানির হিসাবের সাথে তুলনা:', 'FAO-56 Water Balance Cross-Check:')}</strong> {L(waterCheck.text)}
                      </div>
                    </div>
                  </Note>
                )}
              </Card>

              {/* Time Series Chart */}
              <Card className="p-5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[16.5px] font-bold">{T('সাম্প্রতিক IoT রিডিং ধারা (আর্দ্রতা % ও মাটির তাপ °C)', 'Recent IoT Telemetry Stream (Moisture % & Soil Temp °C)')}</h3>
                  {streaming && <Badge tone="green" dot>{T('লাইভ', 'LIVE')}</Badge>}
                </div>
                <div className="mt-4 h-[240px] w-full">
                  <ResponsiveContainer width="100%" height={240}>
                    <AreaChart data={chartData} margin={{ top: 10, right: 14, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="iotVwcFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#2f6e2f" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="#2f6e2f" stopOpacity={0.02} />
                        </linearGradient>
                        <linearGradient id="iotTempFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#d08f26" stopOpacity={0.28} />
                          <stop offset="95%" stopColor="#d08f26" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e5ece1" />
                      <XAxis dataKey="time" tick={{ fontSize: 11 }} />
                      <YAxis width={42} domain={[0, 'auto']} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Area type="monotone" dataKey="vwc" name={T('আর্দ্রতা (%)', 'Moisture (%)')} stroke="#2f6e2f" strokeWidth={2.2} fill="url(#iotVwcFill)" dot={{ r: 3.5, fill: '#2f6e2f', strokeWidth: 1.5, stroke: '#fff' }} connectNulls isAnimationActive={false} />
                      <Area type="monotone" dataKey="soil_t" name={T('মাটির তাপ (°C)', 'Soil temp (°C)')} stroke="#d08f26" strokeWidth={2.2} fill="url(#iotTempFill)" dot={{ r: 3.5, fill: '#d08f26', strokeWidth: 1.5, stroke: '#fff' }} connectNulls isAnimationActive={false} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
