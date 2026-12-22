import { useEffect, useState } from 'react';
import { Users, ShoppingBag, ShieldCheck, Activity, Database, PhoneCall, MapPin, Lock, Sliders, Power, FlaskConical, CheckCircle2, XCircle, Play } from 'lucide-react';
import { useStore } from '../../store';
import { usePostHarvest } from '../../context/PostHarvestContext';
import { UPAZILAS } from '../../data/upazilas';
import { num } from '../../engine/dates';
import { AUTONOMY_LEVELS, OPS_SCENARIOS, evaluateEightGuards, injectOpsScenario } from '../../engine/opsCommand';
import { PageHeader, Card, Badge } from '../../components/ui';

export default function OfficerAnalytics() {
  const { s, T, L, toast } = useStore();
  const {
    lots = [],
    orders = [],
    buyers = [],
    farmerProfiles = [],
    posts = [],
    callLogs = [],
    backendMode = 'demo',
  } = usePostHarvest();
  const lang = s.lang;

  const [liveData, setLiveData] = useState(null);
  const [health, setHealth] = useState(null);
  const [autonomy, setAutonomy] = useState('L2');
  const [killSwitch, setKillSwitch] = useState(false);
  const [incidents, setIncidents] = useState(() => [injectOpsScenario('SCN-D', { autonomy: 'L2', killSwitch: false })]);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j && j.service === 'agros-api') setHealth(j);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (backendMode !== 'live') return;
    fetch('/api/analytics')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j && j.counts) setLiveData(j);
      })
      .catch(() => {});
  }, [backendMode]);

  const upazilaList = Object.values(UPAZILAS);
  const totalKg = lots.reduce((sum, l) => sum + (l.quantityKg || 0), 0);
  const totalVolumeTk = orders.reduce((sum, o) => sum + (o.totalTk || 0), 0);

  const counts = liveData?.counts || {
    farmers: farmerProfiles.length,
    buyers: buyers.length,
    officers: upazilaList.length,
    activeLots: lots.filter((l) => l.quantityKg > 0).length,
    totalKg,
    totalOrders: orders.length,
    totalVolumeTk,
  };

  const recentActivity = liveData?.recentActivity || [
    ...orders.map((o) => ({
      seq: o.id,
      entity_type: 'order',
      entity_id: o.id,
      actor_sub: o.buyerName,
      actor_role: 'buyer',
      action: o.escrowStatus === 'released' ? 'escrow_released' : 'place_order',
      chain_sha256: o.otpCode ? `OTP:${o.otpCode}` : 'verified',
      created_at: o.createdAt,
    })),
    ...callLogs.map((c) => ({
      seq: c.id,
      entity_type: 'call',
      entity_id: c.farmerId,
      actor_sub: c.farmerName,
      actor_role: 'buyer',
      action: 'direct_call',
      chain_sha256: c.phone,
      created_at: c.at,
    })),
    ...posts.slice(0, 4).map((p) => ({
      seq: p.id,
      entity_type: 'community',
      entity_id: p.upazilaId,
      actor_sub: L(p.authorName),
      actor_role: p.authorRole,
      action: p.category,
      chain_sha256: `${p.likes} likes`,
      created_at: p.createdAt,
    })),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={T('লাইভ ডাটাবেস ও অ্যাক্টিভিটি মনিটর', 'Live Database & Activity Monitor')}
        title={T('ইউজার, ক্রেতা ও উপজেলা অফিস অ্যানালিটিক্স', 'Users, Buyers & Upazila Office Analytics')}
        subtitle={T(
          'কতজন কৃষক, ক্রেতা ও কৃষি কর্মকর্তা সিস্টেম ব্যবহার করছেন এবং উপজেলা পর্যায়ে কী কী কাজ হচ্ছে তা রিয়েল-টাইমে দেখুন।',
          'Real-time visibility into active farmers, buyers, DAE officers, orders, and SHA-256 audit logs.',
        )}
        tags={[liveData ? 'REAL' : 'DEMO']}
      />

      {/* Live DB Connection Banner */}
      <Card className={`p-4 flex flex-wrap items-center justify-between gap-3 ${liveData ? 'border-emerald-300 bg-emerald-50/70' : 'border-amber-200 bg-amber-50/60'}`}>
        <div className="flex items-center gap-2.5 text-[13.5px]">
          <Database size={18} className={liveData ? 'text-emerald-700' : 'text-amber-700'} />
          <div>
            <div className="font-bold text-ink">
              {liveData
                ? T('সংযুক্ত: লাইভ Neon PostgreSQL + Auth0 + Redis ব্যাকএন্ড', 'Connected: Live Neon PostgreSQL + Auth0 + Redis Backend')
                : T('বর্তমান মোড: লোকাল ব্রাউজার সেশন (ক্লাউড ডাটাবেস সিঙ্ক প্রস্তুত)', 'Current Mode: Local Browser Session (Cloud Postgres Sync Ready)')}
            </div>
            <div className="text-[12px] text-muted">
              {liveData
                ? T('সরাসরি /api/analytics এবং agros_audit_log থেকে লাইভ সংখ্যা দেখানো হচ্ছে।', 'Showing live counts directly from /api/analytics and agros_audit_log.')
                : T('Vercel/Neon-এ DATABASE_URL, AUTH0_DOMAIN, KV_REST_API_URL সেট করে db/postgres/agros_platform.sql রান করলে লাইভ ইউজার ও অ্যাক্টিভিটি এখানে দেখাবে।', 'Set DATABASE_URL, AUTH0_DOMAIN, KV_REST_API_URL and run db/postgres/agros_platform.sql to see live Postgres users here.')}
            </div>
          </div>
        </div>
        <Badge tone={liveData ? 'green' : 'amber'}>{liveData ? 'LIVE DB' : 'DEMO'}</Badge>
      </Card>

      {/* Enterprise Backend Security & Schema Posture (live from /api/health) */}
      {health && (
        <Card className="p-5 bg-white space-y-3 border-emerald-200/80">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-ink text-[15.5px]">
              <ShieldCheck size={17} className="text-emerald-700" />
              {T('এন্টারপ্রাইজ ব্যাকএন্ড ও ডাটাবেস নিরাপত্তা অবস্থা', 'Enterprise Backend & Database Security Posture')}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11.5px] font-mono">
              <Badge tone="green">{health.schemaVersion}</Badge>
              <Badge tone="blue">{num(health.platformDomains ?? 14, lang)} {T('ডোমেইন', 'domains')}</Badge>
              <Badge tone={health.capabilities?.platformLive ? 'green' : 'amber'}>
                {health.capabilities?.platformLive ? 'PLATFORM LIVE' : `RATE STORE: ${String(health.rateStore || 'none').toUpperCase()}`}
              </Badge>
            </div>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ['sha256AuditChain', T('SHA-256 হ্যাশ চেইন অডিট', 'SHA-256 Hash-Chained Audit')],
              ['immutableAuditTriggers', T('অপরিবর্তনীয় অডিট ট্রিগার', 'Immutable DB Triggers')],
              ['doubleEntryLedger', T('ডাবল-এন্ট্রি এসক্রো লেজার', 'Double-Entry Escrow Ledger')],
              ['transactionalOutbox', T('ট্রানজ্যাকশনাল আউটবক্স কিউ', 'Transactional Outbox Queue')],
              ['optimisticLocking', T('অপটিমিস্টিক কনকারেন্সি লক', 'Optimistic Concurrency Lock')],
              ['idempotencyKeys', T('আইডেম্পোটেন্সি কী গার্ড', 'Idempotency Key Guard')],
              ['timingSafeOtp', T('টাইমিং-সেফ OTP যাচাই', 'Timing-Safe CSPRNG OTP')],
              ['otpBruteForceLockout', T('OTP ব্রুট-ফোর্স লকআউট', 'OTP Brute-Force Lockout')],
              ['webhookReplayGuard', T('ওয়েবহুক রিপ্লে সুরক্ষা', 'Webhook Replay Guard')],
              ['compositeKeysetPagination', T('কম্পোজিট কীসেট পেজিনেশন', 'Composite Keyset Pagination')],
              ['sqlTransientRetry', T('SQL অটো-রিট্রাই ব্যাকঅফ', 'Transient SQL Retry Backoff')],
            ].map(([key, label]) => {
              const on = Boolean(health.security?.[key]);
              return (
                <div
                  key={key}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-[12px] font-semibold ${
                    on ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950' : 'border-border bg-canvas text-muted'
                  }`}
                >
                  {on ? <CheckCircle2 size={14} className="text-emerald-700 shrink-0" /> : <XCircle size={14} className="text-muted shrink-0" />}
                  <span className="truncate">{label}</span>
                </div>
              );
            })}
          </div>
          <div className="text-[11.5px] text-muted">
            {T(
              'ডেটা সোর্স: /api/health (লাইভ)। এটি শুধু সিস্টেমের কনফিগারেশন ও গার্ড ফ্ল্যাগ দেখায়, কোনো সিক্রেট কী প্রকাশ করে না।',
              'Source: live /api/health. Reports only boolean readiness and hardening flags — never exposes secrets or connection strings.',
            )}
          </div>
        </Card>
      )}

      {/* Top KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { icon: Users, label: T('নিবন্ধিত কৃষক', 'Farmers'), value: num(counts.farmers, lang), sub: T('জেলা ও উপজেলা প্রোফাইল', 'District & upazila profiles') },
          { icon: ShoppingBag, label: T('সক্রিয় ক্রেতা', 'Buyers'), value: num(counts.buyers, lang), sub: T(`${num(counts.totalOrders, lang)}টি অর্ডার`, `${counts.totalOrders} orders placed`) },
          { icon: ShieldCheck, label: T('উপজেলা কৃষি কর্মকর্তা', 'Upazila Officers'), value: num(counts.officers, lang), sub: T('যাচাইকৃত DAE অফিস', 'Verified DAE offices') },
          { icon: Lock, label: T('মোট এসক্রো লেনদেন', 'Escrow Volume'), value: `৳${num(counts.totalVolumeTk, lang)}`, sub: T(`${num(counts.totalKg, lang)} কেজি লাইভ মজুদ`, `${counts.totalKg} kg live stock`) },
        ].map((k) => (
          <Card key={k.label} className="p-5 bg-white">
            <div className="flex items-center justify-between">
              <span className="text-[12.5px] font-bold text-muted">{k.label}</span>
              <k.icon size={17} className="text-primary-700" />
            </div>
            <div className="mt-2 font-display text-[28px] font-bold text-ink">{k.value}</div>
            <div className="mt-0.5 text-[12px] text-muted">{k.sub}</div>
          </Card>
        ))}
      </div>

      {/* District / Upazila Office Breakdown & Active Buyers */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5 bg-white space-y-3">
          <h2 className="flex items-center gap-2 text-[17px] font-bold text-ink">
            <MapPin size={17} className="text-primary-700" />
            {T('উপজেলা অফিস ও সক্রিয় ফার্ম', 'Upazila Offices & Active Farms')}
          </h2>
          <div className="divide-y divide-border text-[13px]">
            {upazilaList.map((u) => {
              const upzLots = lots.filter((l) => l.upazilaId === u.id && l.quantityKg > 0);
              const upzFarmers = farmerProfiles.filter((p) => p.upazilaId === u.id);
              return (
                <div key={u.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <div className="font-bold text-ink">{L(u.name)}, {L(u.district)}</div>
                    <div className="text-[11.5px] text-muted">{T('অফিসার:', 'Officer:')} {L(u.officer)}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-primary-900">{num(upzFarmers.length, lang)} {T('ফার্ম', 'farms')} · {num(upzLots.length, lang)} {T('লট', 'lots')}</div>
                    <div className="text-[11.5px] text-muted">{num(upzLots.reduce((a, b) => a + b.quantityKg, 0), lang)} kg</div>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="p-5 bg-white space-y-3">
          <h2 className="flex items-center gap-2 text-[17px] font-bold text-ink">
            <Activity size={17} className="text-primary-700" />
            {T('লাইভ অ্যাক্টিভিটি ও অডিট লগ', 'Live Activity & Audit Log')}
          </h2>
          <div className="max-h-80 overflow-y-auto divide-y divide-border text-[12.5px]">
            {recentActivity.map((act, i) => (
              <div key={`${act.seq}-${i}`} className="flex items-center justify-between gap-2 py-2.5">
                <div>
                  <div className="font-bold text-ink">
                    {act.actor_sub} <span className="font-normal text-muted">({act.actor_role})</span>
                  </div>
                  <div className="text-[11.5px] text-primary-800 font-mono">
                    {act.entity_type} · {act.action} · {act.entity_id}
                  </div>
                </div>
                <span className="rounded-full bg-canvas border border-border px-2 py-0.5 font-mono text-[10.5px] text-muted">
                  {String(act.chain_sha256 || '').slice(0, 12)}
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Agent Autonomy (L0-L3), Global Kill Switch & 8 Safety Guards (Cha-Bagan Ops AI Pattern) */}
      <Card className="p-5 bg-white space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <div className="flex items-center gap-2 font-bold text-ink text-[16px]">
            <Sliders size={17} className="text-primary-700" />
            {T('ইনসিডেন্ট কমান্ড · স্বায়ত্তশাসন (L0–L3) ও কিল সুইচ', 'Incident Command · Agent Autonomy (L0–L3) & Kill Switch')}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={autonomy}
              onChange={(e) => {
                setAutonomy(e.target.value);
                toast(`অটোনমি লেভেল ${e.target.value} সেট হয়েছে`, `Agent autonomy set to ${e.target.value}`);
              }}
              className="h-9 rounded-xl border border-border bg-canvas px-3 text-[12.5px] font-bold text-ink"
            >
              {AUTONOMY_LEVELS.map((lvl) => (
                <option key={lvl.id} value={lvl.id}>{L(lvl.label)}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                const next = !killSwitch;
                setKillSwitch(next);
                toast(next ? 'কিল সুইচ চালু: সব স্বয়ংক্রিয় কাজ বন্ধ' : 'কিল সুইচ বন্ধ: এজেন্ট সচল', next ? 'Kill switch ON: autonomous actions halted' : 'Kill switch OFF: agent active');
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[12.5px] font-bold cursor-pointer ${
                killSwitch ? 'bg-rose-600 text-white' : 'border border-border bg-canvas text-ink hover:bg-rose-50'
              }`}
            >
              <Power size={14} />
              {killSwitch ? T('কিল সুইচ: চালু (বন্ধ)', 'Kill Switch: ON') : T('কিল সুইচ', 'Kill Switch')}
            </button>
          </div>
        </div>

        {/* 8 Safety Guards Live Status */}
        {(() => {
          const g = evaluateEightGuards({ autonomy, killSwitch });
          return (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {g.guards.map((item) => (
                <div key={item.id} className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-[12px] font-semibold ${item.pass ? 'border-emerald-200 bg-emerald-50/60 text-emerald-950' : 'border-rose-200 bg-rose-50 text-rose-900'}`}>
                  {item.pass ? <CheckCircle2 size={14} className="text-emerald-700 shrink-0" /> : <XCircle size={14} className="text-rose-600 shrink-0" />}
                  <span className="truncate">{item.label}</span>
                </div>
              ))}
            </div>
          );
        })()}

        {/* Scenario Lab & Incident Queue (Observe -> Attribute -> Decide -> Verify) */}
        <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr] pt-2">
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-[13px] font-bold text-ink">
              <FlaskConical size={15} className="text-primary-700" />
              {T('সিনারিও ল্যাব (টেস্ট ইনজেক্ট করুন)', 'Scenario Lab (Inject Live Scenario)')}
            </div>
            <div className="space-y-1.5">
              {OPS_SCENARIOS.map((scn) => (
                <div key={scn.id} className="flex items-center justify-between gap-2 rounded-xl border border-border bg-canvas px-3 py-2 text-[12.5px]">
                  <div className="min-w-0">
                    <span className="font-mono font-bold text-primary-800 mr-1.5">{scn.code}</span>
                    <span className="font-semibold text-ink">{L(scn.title)}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const inc = injectOpsScenario(scn.id, { autonomy, killSwitch });
                      setIncidents((prev) => [inc, ...prev].slice(0, 6));
                      toast(`${inc.id} ইনজেক্ট হয়েছে (${inc.status})`, `Injected ${inc.id} (${inc.status})`);
                    }}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-primary-700 px-2.5 py-1 text-[11.5px] font-bold text-white hover:bg-primary-800 cursor-pointer"
                  >
                    <Play size={11} /> {T('ইনজেক্ট', 'Inject')}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-[13px] font-bold text-ink">{T('ইনসিডেন্ট কিউ (Observe → Attribute → Decide)', 'Incident Queue (Observe → Attribute → Decide)')}</div>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {incidents.map((inc) => (
                <div key={inc.id} className="rounded-xl border border-border bg-canvas p-3 text-[12px] space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-primary-800">{inc.id} · {inc.severity} · {L(inc.upazila)}</span>
                    <Badge tone={inc.status === 'mitigated' ? 'green' : inc.status === 'halted' ? 'red' : 'amber'}>
                      {inc.status === 'mitigated' ? T('স্বয়ংক্রিয় সমাধান', 'Mitigated (L3)') : inc.status === 'halted' ? T('কিল-সুইচে থামানো', 'Halted') : T('মানুষের অনুমোদন চাই', 'Needs Human')}
                    </Badge>
                  </div>
                  <div className="font-bold text-ink">{L(inc.title)}</div>
                  <div className="text-muted"><b>Observe:</b> {L(inc.observe)}</div>
                  <div className="text-muted"><b>Attribute:</b> {L(inc.attribute)}</div>
                  <div className="text-primary-900"><b>Decide:</b> {L(inc.action)} ({num(inc.guardResult.passedCount, lang)}/{num(inc.guardResult.totalCount, lang)} guards)</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Card>

      {/* Direct SQL Queries Reference for Neon / psql */}
      <Card className="p-5 bg-white space-y-2">
        <div className="flex items-center gap-2 text-[15px] font-bold text-ink">
          <PhoneCall size={16} className="text-primary-700" />
          {T('সরাসরি ডাটাবেস (Neon / psql) থেকে দেখার SQL কুয়েরি', 'Direct PostgreSQL Queries (Neon Console / psql)')}
        </div>
        <pre className="overflow-x-auto rounded-xl bg-canvas p-3.5 font-mono text-[11.5px] text-ink leading-5">
{`-- ১. মোট কৃষক, ক্রেতা ও অফিসার সংখ্যা:
SELECT role, COUNT(*) FROM agros_users GROUP BY role;
SELECT COUNT(*) AS active_officers FROM agros_officers WHERE active = TRUE;

-- ২. জেলা ও উপজেলা ভিত্তিক ইউজার ও অর্ডার:
SELECT district_en, upazila_en, COUNT(*) FROM agros_users GROUP BY 1, 2 ORDER BY 3 DESC;
SELECT id, buyer_name, quantity_kg, total_tk, escrow_status FROM agros_orders ORDER BY created_at DESC LIMIT 20;

-- ৩. সর্বশেষ লাইভ অ্যাক্টিভিটি (Audit Log):
SELECT seq, actor_sub, actor_role, entity_type, action, created_at FROM agros_audit_log ORDER BY seq DESC LIMIT 30;`}
        </pre>
      </Card>
    </div>
  );
}
