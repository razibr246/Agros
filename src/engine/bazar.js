// বাজার · Bazar: the open crop board that links farmers, buyers and the upazila office. Pure and tested (bazar.test.js);
// the server (api/_bazar.js) runs every check here before it writes.
//
// A post is a crop a farmer or co-op has to sell: crop, kilograms, asking price, when it is ready, one photo, a note.
// A buyer (an account the office has checked) makes an offer: price, kilograms, a message. Only the post's owner
// accepts or declines; accepting takes the kilograms off what is left, and the post closes when nothing is left.
// The office reads every post and offer in its upazila. Nothing is invented: the board is only what people posted.

export const POST_ROLES = ['farmer', 'coop'];
export const OFFER_ROLES = ['buyer', 'coop'];
export const UNITS = { kg: 1, maund: 37.3242 }; // 1 maund (মণ) = 40 seer ≈ 37.32 kg (standard conversion)
export const LIMITS = { photoChars: 160_000, note: 400, crop: 40, message: 300, openPostsPerOwner: 30, openOffersPerBuyer: 50 };

const clean = (v, n) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const PHOTO = /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/;
const DAY = 864e5;

// Returns { ok, value } or { ok: false, errors: [...] }.
export function validatePost(input = {}, { now = new Date() } = {}) {
  const errors = [];
  const crop = clean(input.crop, LIMITS.crop);
  const unit = UNITS[input.unit] ? input.unit : 'kg';
  const qtyKg = Math.round(Number(input.qty) * UNITS[unit]);
  const priceBdtPerKg = Math.round((Number(input.price) / UNITS[unit]) * 100) / 100;
  const readyOn = input.readyOn ? String(input.readyOn).slice(0, 10) : null;
  const photo = input.photo ? String(input.photo) : null;
  if (crop.length < 2) errors.push('crop');
  if (!(qtyKg >= 1 && qtyKg <= 5_000_000)) errors.push('qty');
  if (!(priceBdtPerKg > 0 && priceBdtPerKg <= 100_000)) errors.push('price');
  if (readyOn && (!/^\d{4}-\d{2}-\d{2}$/.test(readyOn) || Date.parse(readyOn) < now.getTime() - DAY || Date.parse(readyOn) > now.getTime() + 180 * DAY)) errors.push('readyOn');
  if (photo && (photo.length > LIMITS.photoChars || !PHOTO.test(photo))) errors.push('photo');
  if (errors.length) return { ok: false, errors };
  return { ok: true, value: { crop, qtyKg, priceBdtPerKg, readyOn, photo, note: clean(input.note, LIMITS.note) } };
}

export function validateOffer(post, input = {}) {
  const errors = [];
  const qtyKg = Math.round(Number(input.qtyKg));
  const priceBdtPerKg = Math.round(Number(input.priceBdtPerKg) * 100) / 100;
  if (!post || post.status !== 'open') errors.push('post');
  if (!(qtyKg >= 1) || (post && qtyKg > post.leftKg)) errors.push('qtyKg');
  if (!(priceBdtPerKg > 0 && priceBdtPerKg <= 100_000)) errors.push('priceBdtPerKg');
  if (errors.length) return { ok: false, errors };
  return { ok: true, value: { qtyKg, priceBdtPerKg, message: clean(input.message, LIMITS.message) } };
}

export const canPost = (acct) => !!acct && acct.status === 'active' && POST_ROLES.includes(acct.role);
export const canOffer = (acct, post) => !!acct && acct.status === 'active' && OFFER_ROLES.includes(acct.role) && !!post && post.ownerId !== acct.id;
// The office sees its upazila; an admin sees everything.
export const officeSees = (acct, upazila) => !!acct && (acct.role === 'admin' || (acct.role === 'officer' && acct.upazila === upazila));

// The owner answers an offer. accept: the kilograms come off the post; the post is sold when none is left, and any
// pending offer asking for more than is left is declined with the reason. decline: nothing else changes.
// The buyer may withdraw their own pending offer.
export function answerOffer(post, offers, offerId, decision, { by, at }) {
  const o = offers.find((x) => x.id === offerId);
  if (!o) throw new Error('no such offer');
  if (o.status !== 'pending') throw new Error(`the offer is already ${o.status}`);
  if (decision === 'withdraw') {
    if (by !== o.buyerId) throw new Error('only the buyer withdraws an offer');
    return { post, offers: offers.map((x) => (x.id === offerId ? { ...x, status: 'withdrawn', answeredAt: at } : x)) };
  }
  if (by !== post.ownerId) throw new Error('only the seller answers an offer');
  if (decision === 'decline') return { post, offers: offers.map((x) => (x.id === offerId ? { ...x, status: 'declined', answeredAt: at } : x)) };
  if (decision !== 'accept') throw new Error('unknown decision');
  if (post.status !== 'open') throw new Error('the post is not open');
  if (o.qtyKg > post.leftKg) throw new Error('more than is left');
  const leftKg = post.leftKg - o.qtyKg;
  const next = { ...post, leftKg, status: leftKg === 0 ? 'sold' : 'open', updatedAt: at };
  const out = offers.map((x) => {
    if (x.id === offerId) return { ...x, status: 'accepted', answeredAt: at };
    if (x.status === 'pending' && x.qtyKg > leftKg) return { ...x, status: 'declined', answeredAt: at, note: leftKg === 0 ? 'sold out' : 'more than is left' };
    return x;
  });
  return { post: next, offers: out };
}

// What a person has not seen yet: offers on their posts that arrived, and answers to their offers, after `since`.
export function unseen({ myPosts = [], offersOnMine = [], myOffers = [] }, since) {
  const t = since ? Date.parse(since) : 0;
  const after = (iso) => Date.parse(iso) > t;
  return {
    newOffers: offersOnMine.filter((o) => o.status === 'pending' && after(o.createdAt)).length,
    answers: myOffers.filter((o) => o.answeredAt && after(o.answeredAt)).length,
    sold: myPosts.filter((p) => p.status === 'sold' && after(p.updatedAt)).length,
  };
}
