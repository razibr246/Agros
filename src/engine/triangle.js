// The Agros Farming Triangle engine: connects Earth Observations (NASA/Sentinel/GloFAS/SoilGrids),
// Farmer Field Loop (actions, constraints/blockers, feedback), and Officer Extension Loop (triage, alerts, replies).
// Inspired by ICRISAT iSAT, CIMMYT GeoFarmer, PxD two-way advisories, RiceMoRe, and Dhamrai user testing.
// Pure functions only — never invents data; tags real vs model vs demo vs farmer-reported cleanly.

export const BLOCKER_CATALOG = {
  tiller:    { id: 'tiller',    bn: 'পাওয়ার টিলার / চাষ যন্ত্রের অভাব', en: 'Power tiller / tractor shortage',    role: 'machinery' },
  pump:      { id: 'pump',      bn: 'সেচ পাম্প / পানির সংকট',          en: 'Irrigation pump / water access',     role: 'water' },
  labour:    { id: 'labour',    bn: 'শ্রমিক পাওয়া যাচ্ছে না',          en: 'Farm labour shortage',               role: 'labour' },
  fertilizer:{ id: 'fertilizer',bn: 'সার / বীজ সংগ্রহে সমস্যা',         en: 'Fertiliser or seed availability',    role: 'input' },
  pest:      { id: 'pest',      bn: 'পোকা / রোগ দ্রুত ছড়াচ্ছে',       en: 'Fast-spreading pest / disease',      role: 'pest' },
  market:    { id: 'market',    bn: 'বাজার দাম / পরিবহন চিন্তা',        en: 'Market price or transport risk',     role: 'market' },
};

export function upsertFeedback(list = [], entry) {
  if (!entry?.farmerId) return list;
  const clean = {
    id: entry.id || `FB-${entry.farmerId}-${entry.blocker || entry.advisoryId || 'check'}`,
    farmerId: entry.farmerId,
    union: entry.union ?? null,
    advisoryId: entry.advisoryId ?? null,
    adopted: entry.adopted ?? null, // 'yes' | 'partial' | 'blocked'
    blocker: entry.blocker && BLOCKER_CATALOG[entry.blocker] ? entry.blocker : null,
    note: entry.note ? String(entry.note).slice(0, 220) : '',
    at: entry.at ?? Date.now(),
  };
  return [clean, ...list.filter((x) => x.id !== clean.id)].slice(0, 200);
}

export function clearFeedback(list = [], id) {
  return list.filter((x) => x.id !== id);
}

// Summarize Farmer-Reported blockers & advisory feedback per union for the Officer Desk.
export function summarizeUnionTriangle({ union, upazilaFarmers = [], requests = [], advisories = [], feedbackLog = [], clusters = [] } = {}) {
  const uid = union?.id;
  const farmerIds = new Set(upazilaFarmers.filter((f) => !uid || f.union === uid).map((f) => f.id));
  const unionReqs = requests.filter((r) => (!uid || r.union === uid));
  const openReqs = unionReqs.filter((r) => r.status === 'open' || r.status === 'need_info');
  const urgentReqs = openReqs.filter((r) => r.priority === 'High');

  const fb = feedbackLog.filter((x) => (!uid || x.union === uid || farmerIds.has(x.farmerId)));
  const byBlocker = {};
  for (const x of fb) {
    if (!x.blocker) continue;
    byBlocker[x.blocker] = (byBlocker[x.blocker] ?? 0) + 1;
  }
  const blockerSummary = Object.entries(byBlocker)
    .map(([id, count]) => ({ ...BLOCKER_CATALOG[id], count }))
    .sort((a, b) => b.count - a.count);

  const adoptedCount = fb.filter((x) => x.adopted === 'yes' || x.adopted === 'partial').length;
  const blockedCount = fb.filter((x) => x.adopted === 'blocked' || !!x.blocker).length;

  const unionAdvs = advisories.filter((a) => (a.to ?? []).some((id) => farmerIds.has(id)));

  return {
    farmersInUnion: farmerIds.size,
    openRequests: openReqs.length,
    urgentRequests: urgentReqs.length,
    hotClusters: clusters.length,
    advisoriesSent: unionAdvs.length,
    adoptedCount,
    blockedCount,
    blockerSummary,
  };
}

// Build complete 3-vertex Agros Triangle snapshot for either Farmer or Officer views.
export function computeTriangleState({
  farmer,
  union,
  hazards,
  thermal,
  plan,
  landConfirmed = false,
  confirmedPlan = null,
  myAdvisories = [],
  unreadAdvisories = 0,
  actionLog = [],
  feedbackLog = [],
  requests = [],
  advisories = [],
  hotspots = [],
  liveWeather = false,
  savedFrom = null,
  soil = null,
} = {}) {
  const activeHazards = hazards?.hazards ?? [];
  const highHazards = activeHazards.filter((h) => h.severity === 'high').length;
  const myFeedback = feedbackLog.filter((x) => x.farmerId === farmer?.id);
  const myBlockers = myFeedback.filter((x) => x.blocker);
  const myActions = actionLog.filter((a) => !a.farmerId || a.farmerId === farmer?.id);
  const myOpenReqs = requests.filter((r) => r.farmerId === farmer?.id && (r.status === 'open' || r.status === 'need_info'));

  // Space & Weather vertex readiness (real satellite + live/saved weather + soil test)
  const spaceSignals = [
    liveWeather || !!savedFrom,
    !!soil?.tested || soil?.scope === 'field',
    !!thermal,
  ].filter(Boolean).length;

  // Farmer vertex loop completion
  const farmerLoopSteps = [
    landConfirmed,
    !!confirmedPlan || !!plan?.first,
    myActions.length > 0 || myFeedback.length > 0,
  ].filter(Boolean).length;

  // Officer vertex closure across union
  const unionSummary = summarizeUnionTriangle({
    union,
    upazilaFarmers: union?.farmers ?? [],
    requests,
    advisories,
    feedbackLog,
    clusters: hotspots.filter((h) => h.members.some((m) => m.union === union?.id)),
  });

  const nextForFarmer = !landConfirmed
    ? { to: '/farmer/farm', bn: 'মানচিত্রে জমির সীমানা নিশ্চিত করুন', en: 'Confirm your field boundary on the map' }
    : unreadAdvisories > 0
      ? { to: '/farmer/help', bn: 'কর্মকর্তার নতুন বার্তা পড়ুন ও অবস্থা জানান', en: 'Read officer advisory & confirm status' }
      : highHazards > 0
        ? { to: '/farmer/today', bn: 'জরুরি আবহাওয়া/সেচ পরামর্শ দেখে নিন', en: 'Check urgent field risk & today’s job' }
        : { to: '/farmer/today', bn: 'GDD পর্যায় ও সার-সেচের সূচি দেখুন', en: 'Check thermal stage & split fertilizer schedule' };

  const nextForOfficer = unionSummary.urgentRequests > 0
    ? { to: '/officer/requests', bn: 'জরুরি কৃষক অনুরোধগুলোর উত্তর দিন', en: 'Reply to urgent farmer requests first' }
    : unionSummary.hotClusters > 0
      ? { to: '/officer/alerts', bn: 'এলাকার একই সমস্যায় দলগত বার্তা পাঠান', en: 'Broadcast alert to hotspot cluster' }
      : unionSummary.blockedCount > 0
        ? { to: '/officer/triage', bn: 'কৃষকের টিলার/পাম্প/সার বাধা দেখুন', en: 'Review farmer field blockers in triage' }
        : { to: '/officer/triage', bn: 'ইউনিয়নের ঝুঁকি র‍্যাংকিং ও এসএমএস যাচাই করুন', en: 'Review union hazard triage & SMS drafts' };

  return {
    space: {
      readyCount: spaceSignals,
      live: liveWeather,
      offlineCopy: !!savedFrom,
      soilTested: !!soil?.tested,
      thermalShiftDays: thermal?.shiftDays ?? 0,
      thermalPct: thermal?.pct ?? 0,
      hazardsCount: activeHazards.length,
      highHazards,
    },
    farmerLoop: {
      stepCount: farmerLoopSteps,
      landConfirmed,
      planConfirmed: !!confirmedPlan,
      actionsCount: myActions.length,
      advisoriesCount: myAdvisories.length,
      unreadAdvisories,
      openRequests: myOpenReqs.length,
      blockers: myBlockers,
      adopted: myFeedback.some((x) => x.adopted === 'yes'),
    },
    officerLoop: unionSummary,
    nextForFarmer,
    nextForOfficer,
  };
}
