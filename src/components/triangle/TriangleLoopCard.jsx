// Interactive Agros Farming Triangle card connecting Space/Earth Obs <-> Farmer Field <-> Officer Desk.
// Every figure carries its provenance (MODEL / RULE / DEMO) and lets the farmer report real constraints
// (power tiller, pump/water, labour, fertilizer, pest, market) that surface live on the Officer Desk.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Satellite, Sprout, ShieldCheck, CheckCircle2, AlertTriangle,
  ArrowRight, Triangle, Activity, Send, Wrench, Droplets, Users, Leaf, Coins,
} from 'lucide-react';
import { useStore } from '../../store';
import { Card, Tags, Badge } from '../ui';
import { BLOCKER_CATALOG } from '../../engine/triangle';
import { num, bnDigits } from '../../engine/dates';

const BLOCKER_ICON = {
  tiller: Wrench,
  pump: Droplets,
  labour: Users,
  fertilizer: Sprout,
  pest: Leaf,
  market: Coins,
};

export default function TriangleLoopCard({ role = 'farmer', className = '' }) {
  const { s, T, L, toast, triangle, submitFeedback, farmer, union, officerUpazila } = useStore();
  const lang = s.lang;
  const [note, setNote] = useState('');
  const [showNote, setShowNote] = useState(false);

  if (!triangle) return null;

  const { space, farmerLoop, officerLoop, nextForFarmer, nextForOfficer } = triangle;
  const activeBlockers = new Set(farmerLoop.blockers.map((b) => b.blocker));
  const isOfficer = role === 'officer';

  const toggleBlocker = (blockerId) => {
    const currently = activeBlockers.has(blockerId);
    submitFeedback({
      id: `FB-${farmer.id}-${blockerId}`,
      farmerId: farmer.id,
      union: farmer.union,
      blocker: currently ? null : blockerId,
      adopted: currently ? 'yes' : 'blocked',
      note: note.trim(),
    });
    toast(
      currently
        ? `${L(BLOCKER_CATALOG[blockerId])} — সমাধান চিহ্নিত (ডেমো)`
        : `${L(BLOCKER_CATALOG[blockerId])} — কৃষি কর্মকর্তার ডেস্কে পাঠানো হয়েছে (ডেমো)`,
      currently
        ? `${L(BLOCKER_CATALOG[blockerId])} marked resolved (demo)`
        : `${L(BLOCKER_CATALOG[blockerId])} flagged to officer desk (demo)`
    );
  };

  const confirmOnTrack = () => {
    submitFeedback({
      id: `FB-${farmer.id}-ontrack`,
      farmerId: farmer.id,
      union: farmer.union,
      adopted: 'yes',
      blocker: null,
      note: note.trim() || T('পরামর্শ অনুযায়ী কাজ চলছে', 'Following current field plan'),
    });
    setShowNote(false);
    setNote('');
    toast('আপনার মাঠের অবস্থা সংরক্ষিত হয়েছে (ডেমো)', 'Field status updated (demo)');
  };

  const shiftLabel = space.thermalShiftDays >= 2
    ? T(`+${bnDigits(space.thermalShiftDays)} দিন আগানো (GDD)`, `+${space.thermalShiftDays}d ahead (GDD)`)
    : space.thermalShiftDays <= -2
      ? T(`${bnDigits(space.thermalShiftDays)} দিন ধীর (GDD)`, `${space.thermalShiftDays}d slower (GDD)`)
      : T('স্বাভাবিক গতি (GDD)', 'Normal thermal pace');

  return (
    <Card className={`relative overflow-hidden border border-border/90 bg-white p-5 sm:p-6 shadow-sm ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-primary-50 px-2.5 py-0.5 text-[11.5px] font-bold uppercase tracking-wider text-primary-800">
            <Triangle size={12} className="text-primary-700" />
            {T('এগ্রোস ফার্মিং ট্রায়াঙ্গেল · ত্রিমুখী সমন্বয়', 'Agros Farming Triangle · Closed-Loop Sync')}
          </div>
          <h2 className="mt-1.5 text-[20px] font-bold leading-snug text-ink">
            {isOfficer
              ? T(`${L(union?.meta)} — স্যাটেলাইট, কৃষক ও অফিসারের লাইভ সংযোগ`, `${L(union?.meta)} — Satellite, Farmer & Officer Sync`)
              : T('স্যাটেলাইট তথ্য, আপনার জমি এবং কৃষি অফিসের ত্রিমুখী সমন্বয়', 'Space Data, Your Field & Officer Support — Connected')}
          </h2>
          <p className="mt-0.5 text-[13.5px] text-muted">
            {isOfficer
              ? T(`${officerUpazila.name.bn} উপজেলার আবহাওয়া ও কৃষকের মাঠের বাস্তব বাধা এক নজরে।`, `Union climate hazards aligned with farmer field actions and reported constraints in ${officerUpazila.name.en}.`)
              : T('মাঠের যেকোনো সমস্যা বা যন্ত্র/পানির সংকট এক ট্যাপে জানালে কর্মকর্তার ট্রিয়াজ তালিকায় চলে যায়।', 'Any blocker you tap here surfaces directly on your officer’s triage queue.')}
          </p>
        </div>
        <Tags list={['MODEL', 'RULE', 'DEMO']} />
      </div>

      {/* Three Connected Vertices */}
      <div className="mt-4 grid gap-3 md:grid-cols-3">
        {/* Vertex 1: Earth Obs & Thermal Climate */}
        <div className="rounded-2xl border border-sky-200/80 bg-gradient-to-br from-sky-50/80 to-white p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-sky-900">
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-sky-100 text-sky-700"><Satellite size={15} /></span>
              {T('১. নাসা ও আবহাওয়া', '1. Space & Weather')}
            </span>
            <Badge tone={space.highHazards > 0 ? 'red' : space.live ? 'green' : 'slate'}>
              {space.highHazards > 0
                ? T(`${num(space.highHazards, 'bn')} জরুরি ঝুঁকি`, `${space.highHazards} high hazard`)
                : space.offlineCopy
                  ? T('সংরক্ষিত কপি', 'Saved copy')
                  : space.live
                    ? T('লাইভ', 'Live')
                    : T('বেসলাইন', 'Baseline')}
            </Badge>
          </div>
          <div className="mt-3 space-y-1 text-[13px] text-ink/85">
            <div className="flex items-center justify-between">
              <span className="text-muted">{T('তাপীয় পর্যায়', 'Thermal pace')}</span>
              <span className="font-semibold text-sky-900">{shiftLabel}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted">{T('মাটির তথ্য', 'Soil basis')}</span>
              <span className="font-semibold">{space.soilTested ? T('কৃষকের নিজস্ব টেস্ট', 'Soil test saved') : T('SoilGrids + SRDI', 'SoilGrids + SRDI')}</span>
            </div>
          </div>
        </div>

        {/* Vertex 2: Farmer Field Loop */}
        <div className="rounded-2xl border border-primary-200/80 bg-gradient-to-br from-primary-50/75 to-white p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-primary-900">
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-primary-100 text-primary-700"><Sprout size={15} /></span>
              {T('২. কৃষকের মাঠ', '2. Farmer Field')}
            </span>
            <Badge tone={farmerLoop.blockers.length > 0 ? 'amber' : farmerLoop.adopted ? 'green' : 'slate'}>
              {farmerLoop.blockers.length > 0
                ? T(`${num(farmerLoop.blockers.length, 'bn')}টি বাধা`, `${farmerLoop.blockers.length} blocker`)
                : farmerLoop.adopted
                  ? T('কাজ চলছে', 'On track')
                  : T(`${num(farmerLoop.stepCount, 'bn')}/৩ ধাপ`, `${farmerLoop.stepCount}/3 steps`)}
            </Badge>
          </div>
          <div className="mt-3 space-y-1 text-[13px] text-ink/85">
            <div className="flex items-center justify-between">
              <span className="text-muted">{T('জমির মাপ ও পরিকল্পনা', 'Boundary & plan')}</span>
              <span className="font-semibold">{farmerLoop.planConfirmed ? T('নিশ্চিত করা', 'Confirmed') : farmerLoop.landConfirmed ? T('জমি যুক্ত', 'Field marked') : T('বাকি আছে', 'Pending')}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted">{T('সম্পন্ন কাজ', 'Logged actions')}</span>
              <span className="font-semibold tabular">{num(farmerLoop.actionsCount, lang)}</span>
            </div>
          </div>
        </div>

        {/* Vertex 3: Officer Extension Desk */}
        <div className="rounded-2xl border border-paddy-200/90 bg-gradient-to-br from-paddy-50/75 to-white p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-paddy-900">
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-paddy-100 text-paddy-700"><ShieldCheck size={15} /></span>
              {T('৩. কৃষি অফিসার ডেস্ক', '3. Officer Desk')}
            </span>
            <Badge tone={officerLoop.urgentRequests > 0 || officerLoop.hotClusters > 0 ? 'red' : 'green'}>
              {officerLoop.urgentRequests > 0
                ? T(`${num(officerLoop.urgentRequests, 'bn')} জরুরি`, `${officerLoop.urgentRequests} urgent`)
                : T(`${num(officerLoop.advisoriesSent, 'bn')} পরামর্শ`, `${officerLoop.advisoriesSent} sent`)}
            </Badge>
          </div>
          <div className="mt-3 space-y-1 text-[13px] text-ink/85">
            <div className="flex items-center justify-between">
              <span className="text-muted">{T('খোলা অনুরোধ ও গুচ্ছ', 'Requests / clusters')}</span>
              <span className="font-semibold tabular">{num(officerLoop.openRequests, lang)} / {num(officerLoop.hotClusters, lang)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted">{T('মাঠের বাধা রিপোর্ট', 'Blockers reported')}</span>
              <span className="font-semibold tabular">{num(officerLoop.blockedCount, lang)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Role-Specific Interactive Feedback / Dispatch Strip */}
      {!isOfficer ? (
        <div className="mt-4 rounded-2xl border border-border/80 bg-canvas/85 p-3.5 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[13.5px] font-bold text-ink flex items-center gap-1.5">
              <Activity size={15} className="text-primary-700" />
              {T('কৃষি কর্মকর্তাকে মাঠের বাস্তব অবস্থা বা বাধা জানান (কৃষক-জানানো):', 'Tell your officer what is blocking you or confirm status:')}
            </div>
            <button
              type="button"
              onClick={confirmOnTrack}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-primary-700 px-3.5 py-1 text-[12.5px] font-bold text-white shadow-2xs transition hover:bg-primary-800 cursor-pointer"
            >
              <CheckCircle2 size={14} />
              {T('সব ঠিক আছে, কাজ চলছে', 'All good · Following plan')}
            </button>
          </div>

          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {Object.values(BLOCKER_CATALOG).map((b) => {
              const Icon = BLOCKER_ICON[b.id] || AlertTriangle;
              const on = activeBlockers.has(b.id);
              return (
                <button
                  key={b.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleBlocker(b.id)}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3 py-1 text-[12.5px] font-semibold transition cursor-pointer ${
                    on
                      ? 'border-amber-500 bg-amber-100 text-amber-950 shadow-2xs'
                      : 'border-border bg-white text-ink/80 hover:border-primary-400 hover:bg-primary-50/60'
                  }`}
                >
                  <Icon size={13} className={on ? 'text-amber-700' : 'text-muted'} />
                  {L(b)}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setShowNote((v) => !v)}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-full border border-dashed border-border px-3 py-1 text-[12.5px] font-semibold text-muted hover:text-ink cursor-pointer"
            >
              {showNote ? T('নোট বন্ধ করুন', 'Hide note') : T('+ বিস্তারিত লিখুন', '+ Add short note')}
            </button>
          </div>

          {showNote && (
            <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={T('যেমন: কুল্লা ব্লকে টিলার পাওয়া যাচ্ছে না', 'e.g., Need power tiller by Thursday')}
                className="h-10 flex-1 rounded-xl border border-border bg-white px-3 text-[13.5px] outline-none focus:border-primary-500"
              />
              <button
                type="button"
                onClick={confirmOnTrack}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-ink px-4 text-[13px] font-bold text-white cursor-pointer hover:bg-primary-900"
              >
                <Send size={13} />
                {T('পাঠান', 'Save update')}
              </button>
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2.5 text-[13px]">
            <span className="text-muted">{T('পরবর্তী সমন্বিত ধাপ:', 'Next triangle step:')}</span>
            <Link to={nextForFarmer.to} className="inline-flex items-center gap-1 font-bold text-primary-700 hover:underline">
              {L(nextForFarmer)} <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      ) : (
        <div className="mt-4 rounded-2xl border border-border/80 bg-canvas/85 p-3.5 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[13.5px] font-bold text-ink">
              {officerLoop.blockerSummary.length > 0
                ? T('কৃষকদের জানানো মাঠের বাধা (সর্বশেষ লগ):', 'Active field constraints reported by farmers:')
                : T('ইউনিয়নের কৃষকদের কাছ থেকে এখনো নতুন যন্ত্র/পানি বাধার রিপোর্ট নেই।', 'No active farmer resource blockers logged in this union yet.')}
            </div>
            <Link to={nextForOfficer.to} className="inline-flex items-center gap-1 rounded-full bg-primary-700 px-3.5 py-1.5 text-[12.5px] font-bold text-white hover:bg-primary-800">
              {L(nextForOfficer)} <ArrowRight size={14} />
            </Link>
          </div>
          {officerLoop.blockerSummary.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-2">
              {officerLoop.blockerSummary.map((b) => (
                <span key={b.id} className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-[12.5px] font-bold text-amber-950">
                  <AlertTriangle size={13} className="text-amber-700" />
                  {L(b)} · {num(b.count, lang)}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
