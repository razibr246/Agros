import { useEffect, useState } from 'react';
import { Users, ShoppingBag, ShieldCheck, Activity, Database, PhoneCall, MapPin, Lock } from 'lucide-react';
import { useStore } from '../../store';
import { usePostHarvest } from '../../context/PostHarvestContext';
import { UPAZILAS } from '../../data/upazilas';
import { num } from '../../engine/dates';
import { PageHeader, Card, Badge } from '../../components/ui';

export default function OfficerAnalytics() {
  const { s, T, L } = useStore();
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
                : T('বর্তমান মোড: ব্রাউজার ডেমো ডেটা (লাইভ ডাটাবেস সংযোগের জন্য প্রস্তুত)', 'Current Mode: Browser Demo Data (Ready for Live Postgres)')}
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
