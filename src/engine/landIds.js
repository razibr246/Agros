// The numbers that name a plot of land in Bangladesh (mouza, JL, dag, khatian, survey) and how each is written. Shared
// by the land application (engine/landApplication.js) and the farmer's sign-up (engine/accounts.js). These check the
// form of a number only: nothing here, or anywhere in the app, matches it to a land record.
const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
export const normDigits = (v) => String(v ?? '').replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d))).trim();

const msg = (bn, en) => ({ bn, en });

export const SURVEY_TYPES = {
  CS: msg('সিএস (ক্যাডাস্ট্রাল সার্ভে)', 'CS (Cadastral Survey)'),
  SA: msg('এসএ (স্টেট অ্যাকুইজিশন)', 'SA (State Acquisition)'),
  RS: msg('আরএস (রিভিশনাল সার্ভে)', 'RS (Revisional Survey)'),
  BRS: msg('বিআরএস (বাংলাদেশ রিভিশনাল সার্ভে)', 'BRS (Bangladesh Revisional Survey)'),
  BDS: msg('বিডিএস (বাংলাদেশ ডিজিটাল সার্ভে)', 'BDS (Bangladesh Digital Survey)'),
};

export const LAND_ID_RULES = {
  mouza: { re: /^[\p{L}\p{M}\s.'-]{2,60}$/u, label: msg('মৌজার নাম', 'Mouza name') },
  jl: { re: /^\d{1,4}$/, label: msg('জে.এল. নম্বর', 'JL number') },
  sheet: { re: /^[\dA-Za-z/-]{1,10}$/, label: msg('শিট নম্বর', 'Sheet number'), optional: true },
  dag: { re: /^\d{1,6}(?:\/\d{1,4})?$/, label: msg('দাগ নম্বর', 'Dag (plot) number') },
  khatian: { re: /^\d{1,6}$/, label: msg('খতিয়ান নম্বর', 'Khatian number') },
};
