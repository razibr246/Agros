import { useMemo, useState } from 'react';
import {
  Search, ShieldCheck, Lock, Unlock, Download, Printer, Share2,
  ArrowUp, ArrowDown, Plus, Trash2, CheckCircle2, Clock, Sparkles,
  Server, Database, Cpu, Layers, Activity, Users, GitBranch,
} from 'lucide-react';
import { useStore } from '../../store';
import { usePostHarvest } from '../../context/PostHarvestContext';
import { num } from '../../engine/dates';
import {
  createDefaultDocsConfig,
  loadDocsConfig,
  saveDocsConfig,
  isDocsAccessible,
  reorderSections,
  exportDocsMarkdown,
} from '../../engine/liveDocs';

const TECH_STACK = [
  { layer: { en: 'Frontend & Offline PWA', bn: 'ফ্রন্টএন্ড ও অফলাইন PWA' }, items: 'React 19, Vite 6, Tailwind CSS v4, HashRouter, Leaflet + MapLibre GL, Three.js, Recharts, Service Worker' },
  { layer: { en: 'Pure Deterministic Engines', bn: 'ডিটারমিনিস্টিক ইঞ্জিন' }, items: 'FAO-56 Water Balance, Q10 Cold-Chain Decay, ICBM Soil Carbon, Geodesic WGS84 Boundaries, replyCheck / checkBrief' },
  { layer: { en: 'Multi-Agent Orchestration', bn: 'মাল্টি-এজেন্ট অর্কেস্ট্রেশন' }, items: 'LangGraph (@langchain/langgraph), LangChain Deep Agents, Google ADK (@google/adk), Mastra (@mastra/core), Chakra Council' },
  { layer: { en: 'RAG, Vector DB & Local ML', bn: 'RAG, ভেক্টর ডিবি ও লোকাল ML' }, items: 'Neon Postgres + pgvector (vector(384) HNSW + GIN), Xenova/multilingual-e5-small (int8), Ollama (Gemma 4 E4B GGUF), ONNX Runtime, WebLLM' },
  { layer: { en: 'MCP & Automation', bn: 'MCP ও অটোমেশন' }, items: 'agros-mcp (10 tools, Streamable HTTP & stdio), agros-field-ops-mcp (6 tools, 3 resources, 2 prompts), n8n Bridge, Zapier Catch Hooks' },
];

const API_ENDPOINTS = [
  { method: 'POST', path: '/api/agent', auth: 'Rate-limited (Upstash)', desc: { en: 'Chakra Agent multi-model council + LangGraph replyCheck verification loop', bn: 'চক্র এজেন্ট মাল্টি-মডেল কাউন্সিল + LangGraph ভেরিফিকেশন লুপ' } },
  { method: 'POST', path: '/api/brief', auth: 'Officer Approval Gate', desc: { en: 'Deep Agents Weekly Upazila Brief with [f:<id>] fact citations (needsApproval: true)', bn: 'ডিপ এজেন্টস সাপ্তাহিক উপজেলা ব্রিফ ও তথ্য সাইটেশন' } },
  { method: 'POST', path: '/api/mcp', auth: 'Stateless JSON-RPC 2.0', desc: { en: 'Agros MCP 2025-06-18 Streamable HTTP server (10 read-only agronomy & market tools)', bn: 'অ্যাগ্রোস MCP 2025-06-18 সার্ভার (১০টি রিড-অনলি টুল)' } },
  { method: 'POST', path: '/api/doctor', auth: 'Rate-limited (Upstash)', desc: { en: 'Crop Doctor multimodal leaf/pest diagnosis paired with on-device ONNX models', bn: 'ক্রপ ডক্টর রোগ ও পোকা শনাক্তকরণ এন্ডপয়েন্ট' } },
  { method: 'POST', path: '/api/sensors', auth: 'Role-gated', desc: { en: 'Officer IoT soil moisture, EC, pH, and temperature live telemetry ingestion', bn: 'অফিসার IoT সেন্সর লাইভ ডেটা সিঙ্ক' } },
  { method: 'ALL', path: '/api/platform', auth: 'Auth0 RS256 + Audit Log', desc: { en: '14 platform domains (users, market, community, escrow, analytics, bazar, health, n8n, zapier, sensors, srdi, agents) with immutable SHA-256 audit log & double-entry ledger', bn: '১৪টি প্ল্যাটফর্ম ডোমেইন রাউটার, SHA-256 অডিট লগ ও ডাবল-এন্ট্রি লেজার' } },
];

function resizePhotoToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const size = 160;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function MemberAvatar({ member }) {
  const initials = (member.name || 'AG')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
  if (member.photo) {
    const src = member.photo.startsWith('data:') || member.photo.startsWith('http')
      ? member.photo
      : `./${member.photo.replace(/^\/+/, '')}`;
    return (
      <img
        src={src}
        alt={member.name}
        className="h-16 w-16 shrink-0 rounded-2xl border border-emerald-200 object-cover shadow-sm"
      />
    );
  }
  return (
    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-emerald-200 bg-emerald-50 text-[18px] font-bold text-emerald-800">
      {initials}
    </div>
  );
}

export default function Docs() {
  const { s, T, L, upazila, farmer } = useStore();
  const bn = s.lang === 'bn';
  const postHarvest = usePostHarvest();

  const [config, setConfig] = useState(() => loadDocsConfig());
  const [query, setQuery] = useState('');
  const [adminOpen, setAdminOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [newMember, setNewMember] = useState({ name: '', role: '', email: '', photo: '' });

  const access = useMemo(() => isDocsAccessible(config.access), [config.access]);

  const liveMetrics = useMemo(() => ({
    upazila: upazila?.en ?? 'Godagari',
    upazilaBn: upazila?.bn ?? 'গোদাগাড়ী',
    farmerName: farmer?.name?.[s.lang] ?? farmer?.name?.en ?? 'Sample Farmer',
    lotsCount: postHarvest?.lots?.length ?? 0,
    ordersCount: postHarvest?.orders?.length ?? 0,
    transfersCount: postHarvest?.transfers?.length ?? 0,
    postsCount: postHarvest?.posts?.length ?? 0,
  }), [upazila, farmer, s.lang, postHarvest]);

  const q = query.trim().toLowerCase();
  const visiblePitch = useMemo(() => {
    if (!q) return config.pitchSections;
    return config.pitchSections.filter((sec) => (
      (sec.title?.en ?? '').toLowerCase().includes(q)
      || (sec.title?.bn ?? '').toLowerCase().includes(q)
      || (sec.body?.en ?? '').toLowerCase().includes(q)
      || (sec.body?.bn ?? '').toLowerCase().includes(q)
    ));
  }, [config.pitchSections, q]);

  const updateAndSave = (updater) => {
    setConfig((prev) => {
      const draft = typeof updater === 'function' ? updater(prev) : updater;
      return saveDocsConfig(draft);
    });
  };

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizePhotoToDataUrl(file);
      setNewMember((m) => ({ ...m, photo: dataUrl }));
    } catch {
      /* ignore invalid image */
    }
  };

  const addTeamMember = (e) => {
    e.preventDefault();
    if (!newMember.name.trim() || !newMember.role.trim()) return;
    updateAndSave((prev) => ({
      ...prev,
      teamMembers: [
        ...prev.teamMembers,
        {
          id: `member_${Date.now()}`,
          name: newMember.name.trim(),
          nameBn: newMember.name.trim(),
          role: newMember.role.trim(),
          roleBn: newMember.role.trim(),
          email: newMember.email.trim(),
          photo: newMember.photo,
        },
      ],
    }));
    setNewMember({ name: '', role: '', email: '', photo: '' });
  };

  const handleExportMd = () => {
    const md = exportDocsMarkdown(config, liveMetrics);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `agros-live-docs-v${config.version}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* ignore clipboard restriction */
    }
  };

  if (!access.allowed && !adminOpen) {
    return (
      <div className="page-shell pt-24 pb-16 sm:pt-28">
        <div className="mx-auto max-w-xl rounded-3xl border border-amber-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
            <Lock className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-[24px] font-bold text-slate-900">
            {T('ডকুমেন্টেশন এই মুহূর্তে উপলব্ধ নয়', 'Documentation Currently Unavailable (403)')}
          </h1>
          <p className="mt-2 text-[14px] text-slate-600">
            {access.reason === 'disabled-by-admin'
              ? T('অ্যাডমিন /docs পেজটির পাবলিক অ্যাক্সেস সাময়িকভাবে বন্ধ রেখেছেন।', 'An administrator has currently toggled public access to /docs OFF.')
              : T(`নির্ধারিত সময়সূচী: ${config.access.startAt} থেকে ${config.access.endAt}`, `Scheduled availability window: ${config.access.startAt} to ${config.access.endAt}`)}
          </p>
          <button
            type="button"
            onClick={() => setAdminOpen(true)}
            className="btn-gloss mt-6 inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-[14px] font-semibold text-white"
          >
            <Unlock className="h-4 w-4" />
            {T('অ্যাডমিন প্যানেল খুলুন', 'Open Admin Access Panel')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="page-shell pt-24 pb-12 sm:pt-28">
      {/* Top Header & Actions */}
      <div className="rounded-3xl border border-emerald-200/80 bg-gradient-to-br from-emerald-950 via-emerald-900 to-slate-900 p-6 text-white shadow-lg sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-[12px] font-semibold text-emerald-200">
              <Activity className="h-3.5 w-3.5" />
              {T(`লাইভ ডকুমেন্টেশন · v${num(config.version)} · সিঙ্কড`, `LIVE DOCS · v${config.version} · Synced with App State`)}
            </div>
            <h1 className="mt-3 text-[26px] font-bold tracking-tight sm:text-[34px]">
              {T('অ্যাগ্রোস (Agros) — লাইভ পিচ ডেক ও টেকনিক্যাল আর্কিটেকচার', 'Agros — Live YC Pitch Deck & Technical System Docs')}
            </h1>
            <p className="mt-1.5 max-w-3xl text-[14px] text-emerald-100/85">
              {T('জাজ, বিনিয়োগকারী ও ইঞ্জিনিয়ারদের জন্য সিঙ্গেল সোর্স অব ট্রুথ: বিজনেস পিচ, লাইভ সিস্টেম মেট্রিক্স, আর্কিটেকচার ডায়াগ্রাম, API ও RAG/MCP স্পেসিফিকেশন।', 'Single source of truth for judges, investors, and engineers: YC-style pitch deck, live app telemetry, architecture diagrams, APIs, and Multi-Agent/RAG/MCP specs.')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={handleExportMd} className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-white/20">
              <Download className="h-4 w-4" />
              {T('Markdown', 'Markdown')}
            </button>
            <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-white/20">
              <Printer className="h-4 w-4" />
              {T('PDF প্রিন্ট', 'Print / PDF')}
            </button>
            <button type="button" onClick={handleShare} className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-white/20">
              <Share2 className="h-4 w-4" />
              {copied ? T('কপি হয়েছে!', 'Copied!') : T('শেয়ার লিংক', 'Share')}
            </button>
            <button
              type="button"
              onClick={() => setAdminOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-[13px] font-bold text-slate-950 hover:bg-amber-300"
            >
              {adminOpen ? <CheckCircle2 className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
              {adminOpen ? T('অ্যাডমিন বন্ধ করুন', 'Close Admin') : T('অ্যাডমিন এডিট ও সিডিউল', 'Admin & Schedule')}
            </button>
          </div>
        </div>

        {/* Live Data Sync Strip */}
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
          {[
            { label: T('সক্রিয় উপজেলা', 'Active Upazila'), value: bn ? liveMetrics.upazilaBn : liveMetrics.upazila },
            { label: T('হার্ভেস্ট লট', 'Live Harvest Lots'), value: num(liveMetrics.lotsCount) },
            { label: T('ক্রেতা অর্ডার', 'Buyer Orders'), value: num(liveMetrics.ordersCount) },
            { label: T('এক্সচেঞ্জ ট্রান্সফার', 'Exchange Transfers'), value: num(liveMetrics.transfersCount) },
            { label: T('কৃষি চাতাল পোস্ট', 'Community Posts'), value: num(liveMetrics.postsCount) },
          ].map((m) => (
            <div key={m.label} className="rounded-2xl border border-white/15 bg-white/10 px-3.5 py-2.5">
              <div className="text-[11px] font-medium text-emerald-200/80">{m.label}</div>
              <div className="mt-0.5 text-[17px] font-bold text-white">{m.value}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Admin Control Panel */}
      {adminOpen && (
        <section className="mt-6 rounded-3xl border-2 border-amber-300 bg-amber-50/60 p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[18px] font-bold text-slate-900">
                {T('অ্যাডমিন কন্ট্রোল, ভিজিবিলিটি সিডিউলিং ও লাইভ এডিটর', 'Admin Access Control, Scheduling & Live Editor')}
              </h2>
              <p className="text-[13px] text-slate-600">
                {T('পরিবর্তনগুলো সাথে সাথে /docs-এ প্রতিফলিত হয় এবং অফলাইন-ফার্স্ট localStorage-এ সেভ থাকে।', 'Changes reflect immediately on /docs and persist offline-first in localStorage.')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => updateAndSave(createDefaultDocsConfig())}
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-[12px] font-semibold text-slate-700 hover:bg-slate-50"
            >
              {T('ডিফল্ট রিসেট', 'Reset Defaults')}
            </button>
          </div>

          {/* Visibility & Schedule */}
          <div className="mt-4 grid gap-4 rounded-2xl border border-amber-200 bg-white p-4 sm:grid-cols-3">
            <div>
              <label className="block text-[12px] font-bold text-slate-700">{T('ভিজিবিলিটি মোড', 'Visibility Mode')}</label>
              <select
                value={config.access.mode}
                onChange={(e) => updateAndSave((prev) => ({ ...prev, access: { ...prev.access, mode: e.target.value } }))}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-[13px] font-semibold"
              >
                <option value="on">{T('ON — সবার জন্য উন্মুক্ত', 'ON — Publicly Accessible')}</option>
                <option value="scheduled">{T('Scheduled — নির্দিষ্ট সময়সূচী', 'Scheduled — Date/Time Window')}</option>
                <option value="off">{T('OFF — বন্ধ (403 Not Available)', 'OFF — Disabled (403)')}</option>
              </select>
            </div>
            <div>
              <label className="block text-[12px] font-bold text-slate-700">{T('শুরুর তারিখ ও সময়', 'Start Date & Time')}</label>
              <input
                type="datetime-local"
                value={config.access.startAt}
                onChange={(e) => updateAndSave((prev) => ({ ...prev, access: { ...prev.access, startAt: e.target.value } }))}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-[13px]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-bold text-slate-700">{T('শেষের তারিখ ও সময়', 'End Date & Time')}</label>
              <input
                type="datetime-local"
                value={config.access.endAt}
                onChange={(e) => updateAndSave((prev) => ({ ...prev, access: { ...prev.access, endAt: e.target.value } }))}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-[13px]"
              />
            </div>
          </div>

          {/* Team Member Adder */}
          <form onSubmit={addTeamMember} className="mt-4 rounded-2xl border border-amber-200 bg-white p-4">
            <h3 className="text-[14px] font-bold text-slate-900">{T('টিম মেম্বার যোগ করুন (অটো-রিসাইজড ছবি সহ)', 'Add Team Member (Auto-Resized 160x160 Photo)')}</h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-4">
              <input
                type="text"
                placeholder={T('পুরো নাম', 'Full Name')}
                value={newMember.name}
                onChange={(e) => setNewMember((m) => ({ ...m, name: e.target.value }))}
                className="rounded-xl border border-slate-300 px-3 py-2 text-[13px]"
              />
              <input
                type="text"
                placeholder={T('অ্যাপে ভূমিকা (Role)', 'Role in Application')}
                value={newMember.role}
                onChange={(e) => setNewMember((m) => ({ ...m, role: e.target.value }))}
                className="rounded-xl border border-slate-300 px-3 py-2 text-[13px]"
              />
              <input
                type="email"
                placeholder={T('ইমেইল (ঐচ্ছিক)', 'Email Address')}
                value={newMember.email}
                onChange={(e) => setNewMember((m) => ({ ...m, email: e.target.value }))}
                className="rounded-xl border border-slate-300 px-3 py-2 text-[13px]"
              />
              <div className="flex items-center gap-2">
                <input type="file" accept="image/*" onChange={handlePhotoUpload} className="w-full text-[12px]" />
                <button type="submit" className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-emerald-700 px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-emerald-800">
                  <Plus className="h-4 w-4" />
                  {T('যোগ', 'Add')}
                </button>
              </div>
            </div>
          </form>
        </section>
      )}

      {/* Search & Main Grid */}
      <div className="mt-6 grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
        {/* Sticky Jump Nav */}
        <aside className="min-w-0 space-y-3 lg:sticky lg:top-24 lg:self-start">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={T('ডকস খুঁজুন…', 'Search docs & pitch…')}
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-[13px] shadow-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <nav className="rounded-2xl border border-slate-200 bg-white p-3 text-[13px] shadow-sm">
            <div className="mb-2 px-2 text-[11px] font-bold text-slate-500">{T('সেকশন নেভিগেশন', 'Quick Jump')}</div>
            {[
              { id: 'pitch-deck', label: T('YC পিচ ডেক (১২টি অংশ)', 'YC Pitch Deck (12)') },
              { id: 'feature-matrix', label: T('লাইভ ফিচার ম্যাট্রিক্স', 'Feature Matrix') },
              { id: 'architecture', label: T('আর্কিটেকচার ও ডেটা ফ্লো', 'Architecture & Data Flow') },
              { id: 'tech-stack', label: T('টেক স্ট্যাক ও AI/RAG', 'Tech Stack & AI/RAG') },
              { id: 'api-docs', label: T('API ও MCP ডকুমেন্টেশন', 'API & MCP Docs') },
              { id: 'analytics', label: T('অ্যানালিটিক্স ও KPI', 'Analytics & KPIs') },
              { id: 'team-grid', label: T('টিম ও অবদানকারী', 'Team & Contributors') },
              { id: 'roadmap', label: T('রোডম্যাপ ও সিকিউরিটি', 'Roadmap & Security') },
            ].map((item) => (
              <a
                key={item.id}
                href={`#docs-${item.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  document.getElementById(`docs-${item.id}`)?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="block rounded-lg px-2.5 py-1.5 font-medium text-slate-700 hover:bg-emerald-50 hover:text-emerald-800"
              >
                {item.label}
              </a>
            ))}
          </nav>
        </aside>

        {/* Main Content */}
        <div className="min-w-0 space-y-8">
          {/* A. YC-Style Pitch Deck */}
          <section id="docs-pitch-deck" className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-[20px] font-bold text-slate-900">
                <Sparkles className="h-5 w-5 text-emerald-700" />
                {T('YC-স্টাইল লাইভ পিচ ডেক', 'YC-Style Live Pitch Deck')}
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-[12px] font-semibold text-emerald-800">
                <Clock className="h-3.5 w-3.5" />
                {T('২-মিনিট রিড', '2-min executive read')}
              </span>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {visiblePitch.map((sec, idx) => (
                <article key={sec.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-emerald-300">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-[16px] font-bold text-slate-900">
                      {num(idx + 1)}. {L(sec.title)}
                    </h3>
                    {adminOpen && (
                      <div className="flex items-center gap-1">
                        <button type="button" onClick={() => updateAndSave((prev) => ({ ...prev, pitchSections: reorderSections(prev.pitchSections, idx, 'up') }))} className="rounded border border-slate-200 p-1 hover:bg-slate-100" aria-label="Move up">
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button type="button" onClick={() => updateAndSave((prev) => ({ ...prev, pitchSections: reorderSections(prev.pitchSections, idx, 'down') }))} className="rounded border border-slate-200 p-1 hover:bg-slate-100" aria-label="Move down">
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                  {adminOpen ? (
                    <textarea
                      rows={4}
                      value={bn ? sec.body.bn : sec.body.en}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateAndSave((prev) => ({
                          ...prev,
                          pitchSections: prev.pitchSections.map((item) => (
                            item.id === sec.id
                              ? { ...item, body: { ...item.body, [bn ? 'bn' : 'en']: val } }
                              : item
                          )),
                        }));
                      }}
                      className="mt-2 w-full rounded-xl border border-slate-300 p-2.5 text-[13px] text-slate-800"
                    />
                  ) : (
                    <p className="mt-2 text-[14px] leading-relaxed text-slate-600">{L(sec.body)}</p>
                  )}
                </article>
              ))}
            </div>
          </section>

          {/* B. Live Feature Matrix */}
          <section id="docs-feature-matrix" className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-[20px] font-bold text-slate-900">
              {T('লাইভ ফিচার ম্যাট্রিক্স', 'Live-Synced Feature Matrix')}
            </h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {[
                { name: T('রোপণ রাডার ও FAO-56 সেচ', 'Ropon Radar & FAO-56 Irrigation'), status: 'LIVE', metric: bn ? liveMetrics.upazilaBn : liveMetrics.upazila },
                { name: T('সরাসরি ক্রেতা বাজার ও এস্ক্রো', 'Direct Buyer Market & Escrow'), status: 'LIVE', metric: `${num(liveMetrics.lotsCount)} ${T('লট', 'lots')}` },
                { name: T('উপজেলা এক্সচেঞ্জ ও কোল্ড-চেইন', 'Upazila Exchange & Q10 Cold-Chain'), status: 'LIVE', metric: `${num(liveMetrics.transfersCount)} ${T('ট্রান্সফার', 'transfers')}` },
                { name: T('কৃষি চাতাল ও ট্রাক পুল', 'Krishi Chatal & Truck Pooling'), status: 'LIVE', metric: `${num(liveMetrics.postsCount)} ${T('পোস্ট', 'posts')}` },
                { name: T('মাল্টি-এজেন্ট (ADK/Mastra/LangGraph)', 'Multi-Agent (ADK/Mastra/LangGraph)'), status: 'LIVE', metric: 'MCP 2025-06-18' },
                { name: T('৬৪-জেলা রিয়েল-টাইম IoT সিঙ্ক', '64-District Live IoT Telemetry'), status: 'BETA', metric: T('অফিসার স্যুইট', 'Officer Suite') },
              ].map((feat) => (
                <div key={feat.name} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${feat.status === 'LIVE' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                      {feat.status}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500">{feat.metric}</span>
                  </div>
                  <div className="mt-2 text-[14px] font-bold text-slate-900">{feat.name}</div>
                </div>
              ))}
            </div>
          </section>

          {/* C. Architecture & Data Flow Diagrams */}
          <section id="docs-architecture" className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="flex items-center gap-2 text-[20px] font-bold text-slate-900">
              <Layers className="h-5 w-5 text-emerald-700" />
              {T('সিস্টেম আর্কিটেকচার ও ডেটা ফ্লো', 'System Architecture & Data Flow')}
            </h2>
            <div className="mt-4 grid gap-4 md:grid-cols-4">
              {[
                { step: '1. UI & Offline PWA', detail: 'React 19 · Farmer / Officer / Buyer · localStorage + SW · ONNX / WebLLM', icon: Cpu },
                { step: '2. Deterministic Engines', detail: 'FAO-56 · Q10 Decay · WGS84 · Contextual RAG · replyCheck Guardrails', icon: GitBranch },
                { step: '3. Multi-Agent & MCP', detail: 'LangGraph · Deep Agents · Google ADK · Mastra · agros-mcp · n8n / Zapier', icon: Server },
                { step: '4. Data & Vector DB', detail: 'NASA POWER / GloFAS / SRDI · Neon Postgres pgvector (HNSW) · SHA-256 Logs', icon: Database },
              ].map((node) => {
                const Icon = node.icon;
                return (
                  <div key={node.step} className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
                    <Icon className="h-5 w-5 text-emerald-800" />
                    <div className="mt-2 text-[14px] font-bold text-slate-900">{node.step}</div>
                    <div className="mt-1 text-[12px] leading-relaxed text-slate-600">{node.detail}</div>
                  </div>
                );
              })}
            </div>

            {/* Inline SVG Data-Flow Pipeline */}
            <div className="mt-5 overflow-x-auto rounded-2xl border border-slate-200 bg-slate-950 p-4 text-white">
              <div className="mb-2 text-[11px] font-bold text-emerald-300">
                {T('এন্ড-টু-এন্ড ডেটা ফ্লো (Input → Processing → AI → Output → Feedback)', 'End-to-End Data Flow (Input -> Processing -> AI/Guardrails -> Output -> Feedback)')}
              </div>
              <svg viewBox="0 0 980 100" className="h-24 w-full min-w-[740px]" role="img" aria-label="Agros Data Flow Diagram">
                {[
                  { x: 10, title: '1. Field & Satellite Input', sub: 'NASA · GloFAS · IoT · Photos' },
                  { x: 206, title: '2. Deterministic Engine', sub: 'FAO-56 · Q10 · Contextual RAG' },
                  { x: 402, title: '3. Multi-Agent + Safety', sub: 'ADK · Mastra · LangGraph · Check' },
                  { x: 598, title: '4. Seed-to-Sale Output', sub: '3-Tier Delivery · Escrow · QR' },
                  { x: 794, title: '5. Officer & Farmer Loop', sub: 'Chatal · Call Notes · Audit Log' },
                ].map((b, i) => (
                  <g key={b.title}>
                    <rect x={b.x} y="14" width="176" height="72" rx="12" fill="#064e3b" stroke="#34d399" strokeWidth="1.5" />
                    <text x={b.x + 88} y="42" textAnchor="middle" fill="#ffffff" fontSize="10.5" fontWeight="700">{b.title}</text>
                    <text x={b.x + 88} y="62" textAnchor="middle" fill="#a7f3d0" fontSize="9">{b.sub}</text>
                    {i < 4 && (
                      <path d={`M ${b.x + 178} 50 L ${b.x + 202} 50`} stroke="#fbbf24" strokeWidth="2.5" markerEnd="url(#arrow)" />
                    )}
                  </g>
                ))}
                <defs>
                  <marker id="arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
                    <path d="M0,0 L6,3 L0,6 Z" fill="#fbbf24" />
                  </marker>
                </defs>
              </svg>
            </div>
          </section>

          {/* C. Tech Stack & AI/RAG */}
          <section id="docs-tech-stack" className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-[20px] font-bold text-slate-900">
              {T('টেকনোলজি স্ট্যাক ও এআই/RAG স্তর', 'Technology Stack & AI / RAG Layer')}
            </h2>
            <div className="mt-4 space-y-3">
              {TECH_STACK.map((row) => (
                <div key={row.layer.en} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                  <div className="text-[14px] font-bold text-emerald-900">{L(row.layer)}</div>
                  <div className="mt-1 text-[13px] text-slate-700">{row.items}</div>
                </div>
              ))}
            </div>
          </section>

          {/* D. API & MCP Documentation */}
          <section id="docs-api-docs" className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-[20px] font-bold text-slate-900">
              {T('API ও MCP এন্ডপয়েন্ট ডকুমেন্টেশন', 'API & MCP Endpoint Documentation')}
            </h2>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3">Method</th>
                    <th className="py-2 pr-3">Endpoint</th>
                    <th className="py-2 pr-3">Auth / Policy</th>
                    <th className="py-2">Description</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {API_ENDPOINTS.map((ep) => (
                    <tr key={ep.path}>
                      <td className="py-2.5 pr-3 font-mono font-bold text-emerald-800">{ep.method}</td>
                      <td className="py-2.5 pr-3 font-mono text-slate-900">{ep.path}</td>
                      <td className="py-2.5 pr-3 text-slate-600">{ep.auth}</td>
                      <td className="py-2.5 text-slate-700">{L(ep.desc)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* E. Live Analytics & KPIs */}
          <section id="docs-analytics" className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-[20px] font-bold text-slate-900">
              {T('সিস্টেম অ্যানালিটিক্স ও KPI', 'System Analytics & KPIs')}
            </h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-4">
              {[
                { kpi: T('কৃষকের প্রাপ্য অংশ', 'Farmer Price Share'), val: '82%', sub: T('প্রচলিত ৪৬%-এর বিপরীতে', 'vs. 46% middleman baseline') },
                { kpi: T('ভৌগোলিক কভারেজ', 'National Geo Coverage'), val: '495 + 12', sub: T('উপজেলা ও সিটি কর্পোরেশন', 'Upazilas & City Corps') },
                { kpi: T('অটোমেটেড টেস্ট কভারেজ', 'Automated Test Suites'), val: '63', sub: T('১,৩৮০+ টেস্ট কেস', '1,380+ deterministic cases') },
                { kpi: T('MCP এন্ডপয়েন্ট', 'MCP Endpoints Built'), val: '21', sub: T('২টি সার্ভার (stdio + HTTP)', 'agros-mcp + field-ops-mcp') },
              ].map((item) => (
                <div key={item.kpi} className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4">
                  <div className="text-[11px] font-bold text-emerald-900">{item.kpi}</div>
                  <div className="mt-1 text-[22px] font-extrabold text-slate-900">{item.val}</div>
                  <div className="mt-0.5 text-[11px] text-slate-600">{item.sub}</div>
                </div>
              ))}
            </div>
          </section>

          {/* F. Team Section */}
          <section id="docs-team-grid" className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-[20px] font-bold text-slate-900">
                <Users className="h-5 w-5 text-emerald-700" />
                {config.teamName} — {T('টিম ও অবদানকারী', 'Team & Contributors')}
              </h2>
              <span className="text-[12px] font-semibold text-slate-500">
                {num(config.teamMembers.length)} {T('জন সদস্য', 'members')}
              </span>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {config.teamMembers.map((m) => (
                <div key={m.id} className="flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                  <MemberAvatar member={m} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[15px] font-bold text-slate-900">{bn ? (m.nameBn || m.name) : m.name}</div>
                    <div className="truncate text-[12px] font-medium text-emerald-800">{bn ? (m.roleBn || m.role) : m.role}</div>
                    {m.email && <div className="truncate text-[11px] text-slate-500">{m.email}</div>}
                  </div>
                  {adminOpen && (
                    <button
                      type="button"
                      onClick={() => updateAndSave((prev) => ({
                        ...prev,
                        teamMembers: prev.teamMembers.filter((x) => x.id !== m.id),
                      }))}
                      className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                      aria-label="Remove member"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* F. Roadmap, Security & Changelog */}
          <section id="docs-roadmap" className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="text-[17px] font-bold text-slate-900">{T('সিকিউরিটি ও প্রাইভেসি', 'Security, Guardrails & Privacy')}</h3>
              <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[13px] text-slate-600">
                <li>Auth0 RS256 verification + SHA-256 hash-chained `agros_audit_log` (`api/_platform.js`)</li>
                <li>Upstash Redis fail-closed rate limiting (`api/_rateLimit.js`)</li>
                <li>Deterministic `replyCheck` & `checkBrief` blocking ungrounded spray doses or citations</li>
                <li>Promptfoo OWASP ASI01–ASI10 red-team suite (`npm run eval:redteam`)</li>
              </ul>
            </div>
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="text-[17px] font-bold text-slate-900">{T('রোডম্যাপ ও চেঞ্জলগ', 'Product Roadmap & Changelog')}</h3>
              <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[13px] text-slate-600">
                <li><strong>v3.4 (Current):</strong> Seed-to-Sale OS, Q10 Cold-Chain, Google ADK + Mastra, Contextual/pgvector RAG, Live `/docs`</li>
                <li><strong>Short-Term:</strong> Live Neon Postgres migration across all 64 districts & UDC co-op onboarding</li>
                <li><strong>Mid-Term:</strong> Export-grade NRB diaspora corridor & automated cold-storage IoT telemetry</li>
              </ul>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
