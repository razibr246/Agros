// What a local officer has checked of the crop rules, in one place, so no two pages say different things. It repeats
// docs/REVIEW_LOG.md and nothing more: change it only when a row is added there.
const REVIEWED = new Set(['boro', 'wheat', 'lentil']);
export const RULE_REVIEW = {
  short: {
    bn: 'ফসলের নিয়মের মধ্যে শুধু বোরো, গম আর মসুরের সীমা একজন উপজেলা কৃষি কর্মকর্তা দেখেছেন (ধামরাই, দলের জানানো)',
    en: 'only the Boro, wheat and lentil limits were checked by an upazila agriculture officer (Dhamrai, team-reported)',
  },
  full: {
    bn: 'বোরো, গম আর মসুরের আবহাওয়ার সীমা ধামরাইয়ের উপজেলা কৃষি কর্মকর্তা ফোনে একে একে দেখেছেন (১২ নভেম্বর ২০২৬, দলের জানানো); অন্য ফসলের সীমা এখনো কেউ দেখেননি।',
    en: 'The Dhamrai Upazila Agriculture Officer went through the weather limits for Boro, wheat and lentil by phone (12 November 2026, as the team reports it); the other crops’ limits are not reviewed yet.',
  },
  none: { bn: 'এই ফসলগুলোর সীমা এখনো কোনো স্থানীয় কর্মকর্তা দেখেননি।', en: 'No local officer has checked the limits for these crops yet.' },
};
/** The sentence that fits one crop: reviewed at Dhamrai, or not yet. */
export const reviewOf = (cropId) => (REVIEWED.has(cropId) ? RULE_REVIEW.full : RULE_REVIEW.none);
