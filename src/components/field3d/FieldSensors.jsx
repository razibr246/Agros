// Field sensors in Field in 3D: each node's place in the field, its checked readings, and the soil-sampling or drone
// route for this field's boundary. Readings come from engine/sensors.js. Until an office installs nodes and reading
// back is allowed (api/sensors.js), the nodes shown are DEMO nodes from the simulator, labelled so everywhere.
import { useMemo } from 'react';
import { Radio, Download, AlertTriangle, Route } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Note, Tags } from '../ui';
import { QUANTITIES, simulateNode, parseMessage, toValues, checkHistory, nodeSnapshot, spreadPoints, missionPlan } from '../../engine/sensors';
import { num, bnDigits } from '../../engine/dates';

const SHOW = ['vwc', 'soil_t', 'air_t', 'rh', 'rain', 'water_cm', 'ec', 'vwc2', 'soil_t2', 'ph', 'lux', 'wind', 'gust', 'wdir', 'leaf', 'bat'];
const PROBLEM = {
  S1_RANGE: { bn: 'সীমার বাইরে', en: 'out of range' }, S2_STUCK: { bn: 'আটকে আছে', en: 'stuck' }, S3_SPIKE: { bn: 'হঠাৎ লাফ', en: 'sudden jump' },
  S4_STALE: { bn: 'বার্তা আসছে না', en: 'gone quiet' }, S6_REPLAY: { bn: 'পুরোনো বার্তা আবার', en: 'old message resent' }, S7_CLOCK: { bn: 'ভুল সময়', en: 'clock wrong' },
};

/** Demo nodes spread over the field (3 by default), each with 48 h of simulated, checked messages. */
export function useFieldSensors(field, { count = 3, paddy = false, coastal = false } = {}) {
  return useMemo(() => {
    if (!field) return [];
    const now = Date.now();
    return spreadPoints(field, count).map(([x, y], i) => {
      const [lat, lon] = field.toLatLon(x, y);
      const device = { id: `DEMO-${i + 1}`, name: `DEMO-${i + 1}`, demo: true, lat, lon, mountCm: 30 };
      const msgs = simulateNode({ id: device.id, seed: 11 + i, now, paddy, coastal });
      const hist = msgs.map((m) => { const p = parseMessage(m).msg; return { n: p.n, t: p.t, values: toValues(p, device) }; });
      return { id: device.id, x, z: y, snap: nodeSnapshot(device, checkHistory(hist, { now }), { now }) };
    });
  }, [field, count, paddy, coastal]);
}

/** The small label on the node in the 3D view. */
export function SensorChip({ node }) {
  const { s } = useStore();
  const v = node.snap.values;
  const bad = node.snap.problems.length > 0;
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-bold shadow-sm ${bad ? 'bg-amber-500 text-white' : 'bg-sky-700 text-white'}`}>
      <Radio size={12} aria-hidden />{node.id}{v.vwc ? ` · ${num(v.vwc.v, s.lang)}%` : ''}{v.water_cm ? ` · ${num(v.water_cm.v, s.lang)} cm` : ''}
    </span>
  );
}

export function FieldSensorsCard({ field, nodes, show, setShow }) {
  const { T, L, s, activeFieldIot } = useStore();
  const lang = s.lang;
  const age = (sec) => (sec < 3600 ? T(`${bnDigits(Math.round(sec / 60))} মি আগে`, `${Math.round(sec / 60)} min ago`) : T(`${bnDigits(Math.round(sec / 3600))} ঘ আগে`, `${Math.round(sec / 3600)} h ago`));
  const shownNodes = activeFieldIot
    ? [{ id: activeFieldIot.deviceId, snap: activeFieldIot.snap, officerSynced: true }, ...nodes.slice(0, 2)]
    : nodes;
  const route = useMemo(() => (field ? missionPlan(spreadPoints(field, 8), field.toLatLon, { altM: 15 }) : null), [field]);
  const download = () => {
    const blob = new Blob([JSON.stringify(route.plan, null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'agros-field-sampling.plan'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  if (!field) return null;
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="flex items-center gap-2 text-[18px] font-bold"><Radio size={19} className="text-sky-700" aria-hidden />{T('মাঠের সেন্সর', 'Field sensors')}</h2>
        <Tags list={[activeFieldIot && activeFieldIot.sourceMode !== 'stream' ? 'RECORD' : 'DEMO']} />
        <label className="ml-auto inline-flex items-center gap-2 text-[13.5px] font-semibold">
          <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} className="h-4 w-4 accent-sky-700" />
          {T('ছবিতে দেখান', 'Show on the field')}
        </label>
      </div>
      {activeFieldIot ? (
        <Note tone="green" className="mt-2">
          {T(
            `কৃষি অফিসারের যুক্ত IoT নোড (${activeFieldIot.deviceId}) এই জমির সাথে সিঙ্ক করা আছে (${activeFieldIot.sourceMode === 'stream' ? 'DEMO স্ট্রিম' : 'অফিসার টেলিমেট্রি'})।`,
            `Officer-deployed IoT node (${activeFieldIot.deviceId}) is actively synced to this field (${activeFieldIot.sourceMode === 'stream' ? 'DEMO stream' : 'Officer telemetry'}).`,
          )}
        </Note>
      ) : (
        <Note tone="gold" className="mt-2">{T('এই জমিতে এখনো কোনো সেন্সর বসানো হয়নি। নিচের মাপগুলো নমুনা (ডেমো) সেন্সরের, বানানো তথ্য, আসল মাপ নয়।', 'No sensor is installed in this field yet. The readings below are from demo nodes: made-up data, not measurements.')}</Note>
      )}
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        {shownNodes.map((n) => (
          <div key={n.id} className={`rounded-2xl p-3 ring-1 ${n.officerSynced ? 'bg-primary-50/75 ring-primary-200' : 'bg-sky-50/60 ring-sky-100'}`}>
            <div className="flex items-center gap-2 text-[14px] font-bold"><Radio size={14} className={n.officerSynced ? 'text-primary-700' : 'text-sky-700'} aria-hidden />{n.id}
              <span className="ml-auto text-[12px] font-semibold text-muted">{n.snap.ageS != null ? age(n.snap.ageS) : '—'}</span></div>
            <dl className="mt-1.5 grid grid-cols-2 gap-x-2 gap-y-0.5 text-[13px]">
              {SHOW.filter((k) => n.snap.values[k]).map((k) => (
                <div key={k} className="contents"><dt className="text-muted">{L(QUANTITIES[k])}</dt><dd className="text-right font-semibold tabular">{num(n.snap.values[k].v, lang)} {QUANTITIES[k].unit}{k === 'rain' ? T(' (২৪ ঘ)', ' (24 h)') : ''}</dd></div>
              ))}
            </dl>
            {n.snap.problems.length > 0 && (
              <p className="mt-1.5 flex items-start gap-1 text-[12.5px] font-semibold text-amber-800"><AlertTriangle size={13} className="mt-0.5 shrink-0" aria-hidden />
                {n.snap.problems.map((p) => { const [rule, q] = p.split(':'); return `${L(PROBLEM[rule] ?? { bn: rule, en: rule })}${q ? ` (${L(QUANTITIES[q] ?? { bn: q, en: q })})` : ''}`; }).join(', ')}</p>
            )}
            {!n.snap.calibrated && n.snap.values.vwc && <p className="mt-1 text-[12px] text-muted">{T('মাটির আর্দ্রতা সাধারণ হিসাবে; এই মাটিতে মিলিয়ে নেওয়া হয়নি।', 'Soil moisture on the generic calibration, not yet matched to this soil.')}</p>}
          </div>
        ))}
      </div>
      <p className="mt-3 text-[12.5px] text-muted">{T(
        'প্রতিটি সেন্সর বার্তা নিজের চাবিতে সই করে পাঠায়; ভুল সই, পুরোনো বার্তা, সীমার বাইরের, আটকে থাকা বা হঠাৎ লাফানো মাপ বাদ পড়ে। সেন্সরের যন্ত্র ও বসানোর নিয়ম: firmware/agros-field-node।',
        'Each node signs its messages with its own key; a wrong signature, a resent message, and readings out of range, stuck or jumping are left out. The node’s hardware and setup: firmware/agros-field-node.')}</p>
      {route && (
        <div className="mt-4 rounded-2xl bg-primary-50 p-3 ring-1 ring-primary-100">
          <div className="flex flex-wrap items-center gap-2 text-[14px] font-bold"><Route size={16} className="text-primary-700" aria-hidden />{T('মাটির নমুনা নেওয়ার পথ (রোবট বা ড্রোন)', 'Soil-sampling route (robot or drone)')} <Tags list={['RULE']} /></div>
          <p className="mt-1 text-[13px]">{T(
            `এই জমির সীমানার ভেতরে ${bnDigits(route.stops.length)}টি জায়গা, সবচেয়ে কাছেরটা আগে; মোট পথ ${num(route.lengthM, 'bn')} মিটার।`,
            `${route.stops.length} points inside this field's boundary, nearest next; ${num(route.lengthM, 'en')} m in all.`)}</p>
          <button type="button" onClick={download} className="mt-2 inline-flex min-h-10 items-center gap-2 rounded-xl bg-primary-800 px-3.5 text-[13.5px] font-bold text-white hover:bg-primary-900"><Download size={15} aria-hidden />{T('পথের ফাইল (.plan)', 'Route file (.plan)')}</button>
          <p className="mt-1.5 text-[12px] text-muted">{T('QGroundControl-এ খোলা যায়। এটি শুধু পথ; ড্রোন ওড়াতে চালকের নিজের অনুমতি লাগে, ওড়ানোর আগে পথ দেখে নিন।', 'Opens in QGroundControl. It is a route only: flying a drone needs the operator’s own permission; check the route before any flight.')}</p>
        </div>
      )}
    </Card>
  );
}
