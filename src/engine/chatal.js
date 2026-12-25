// Krishi Chatal (/farmer/community): the rules of the board, without React. The sample posts live in data/chatal_posts.js;
// what a person writes, likes, saves or joins stays on their own device (PostHarvestContext) and is laid over the samples.
import { SAMPLE_POSTS, PEOPLE } from '../data/chatal_posts.js';
import { UPAZILAS } from '../data/upazilas.js';
import { bnDigits } from './dates.js';

export const CATS = ['help', 'truck-pool', 'work', 'price-pest', 'success'];
export const KEEP_MEDIA = 6;              // photos and voice notes are big; only the newest own posts keep theirs
const HOUR = 36e5;
const at = (now, h) => new Date(now - h * HOUR).toISOString();
const placeOf = Object.fromEntries(Object.values(UPAZILAS).map((u) => [u.id, u.name]));

/** The sample posts as the page shows them, dated back from `now`. */
export function samplePosts(now = Date.now()) {
  return SAMPLE_POSTS.map((p) => {
    const who = PEOPLE[p.by];
    return {
      id: p.id, sample: true, authorName: who.name, look: who.look, authorRole: who.role ?? 'farmer', upazila: placeOf[p.u], upazilaId: p.u,
      category: p.cat, title: p.title, body: p.body, photo: p.photo ?? null, crop: p.crop ?? null, problem: p.problem ?? null, links: p.links ?? null,
      ...(p.pool ? { poolTargetKg: p.pool.target, poolCurrentKg: p.pool.now } : {}),
      replies: p.replies.map((r, i) => ({ id: `${p.id}-r${i}`, sample: true, authorName: PEOPLE[r.by].name, look: PEOPLE[r.by].look, authorRole: PEOPLE[r.by].role ?? 'farmer', text: r.text, createdAt: at(now, r.h) })),
      likes: p.likes, liked: false, saved: false, myKg: 0, createdAt: at(now, p.h),
    };
  });
}

const both = (t) => (typeof t === 'string' ? { bn: t, en: t } : t);   // replies were plain text before 25 Dec 2026
const plain = (r) => ({ ...r, authorName: both(r.authorName), text: both(r.text) });
const ownPost = (p) => /^POST-\d{10,}$/.test(p?.id ?? '');
const ownReply = (r) => /^rep-/.test(r?.id ?? '');

/**
 * Saved state from this device laid over today's samples: the person's own posts, and on a sample post their like, saved
 * mark, kilos and replies. Samples of an older version go; nothing a person wrote on a post that is still here is lost.
 */
export function mergePosts(saved, now = Date.now()) {
  const list = Array.isArray(saved) ? saved.filter(Boolean) : [], by = Object.fromEntries(list.map((p) => [p.id, p]));
  // an older version wrote "officer verified" under every question by itself: never true, so it is dropped
  const own = list.filter(ownPost).map(({ verifiedReply, ...p }) => ({ ...p, replies: (p.replies ?? []).map(plain), likes: p.liked ? 1 : 0 }));
  return [...own, ...samplePosts(now).map((p) => {
    const s = by[p.id];
    if (!s) return p;
    const myKg = Math.max(0, Number(s.myKg) || 0);
    return { ...p, liked: !!s.liked, saved: !!s.saved, likes: p.likes + (s.liked ? 1 : 0), myKg,
      ...(p.poolTargetKg ? { poolCurrentKg: Math.min(p.poolTargetKg, p.poolCurrentKg + myKg) } : {}),
      replies: [...p.replies, ...(s.replies ?? []).filter(ownReply).map(plain)] };
  })];
}

/** What is written to the phone: own posts whole, and of a sample post only what this person did to it. */
export const packPosts = (posts) => posts.flatMap((p) => {
  if (!p.sample) return [p];
  const replies = p.replies.filter(ownReply);
  return p.liked || p.saved || p.myKg || replies.length ? [{ id: p.id, liked: p.liked, saved: p.saved, myKg: p.myKg, replies }] : [];
});

/** One like a person: a second tap takes it back. */
export const toggleLike = (p) => ({ ...p, liked: !p.liked, likes: Math.max(0, p.likes + (p.liked ? -1 : 1)) });

/** Put `kg` of this person's on a shared truck (0 takes it off). Never more than the room that is left. */
export function setPoolKg(p, kg) {
  if (!p.poolTargetKg) return p;
  const others = (p.poolCurrentKg ?? 0) - (p.myKg ?? 0), mine = Math.round(Math.min(p.poolTargetKg - others, Math.max(0, Number(kg) || 0)));
  return { ...p, myKg: mine, poolCurrentKg: others + mine };
}
export const poolRoom = (p) => Math.max(0, (p.poolTargetKg ?? 0) - (p.poolCurrentKg ?? 0));

/** Only the newest own posts keep a photo or voice note, so the phone's small storage never fills up. */
export function trimMedia(posts) {
  let n = 0;
  return posts.map((p) => {
    if (!p.photoData && !p.voiceData) return p;
    n += 1;
    if (n <= KEEP_MEDIA) return p;
    const { photoData, voiceData, ...rest } = p;
    return { ...rest, mediaGone: true };
  });
}

const latin = (t) => String(t ?? '').replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d));
/** A Bangladeshi mobile number anywhere in the text, in either script and however it is spaced. */
export const hasPhone = (t) => /(?:\+?88)?01[3-9]\d{8}/.test(latin(t).replace(/(?<=\d)[\s().-]+(?=\d)/g, ''));

/** Why a post cannot go up yet: 'empty' | 'phone' | null. Any one thing is enough: words, a photo or a voice note. */
export function checkPost({ body = '', photoData = null, voiceData = null }) {
  if (hasPhone(body)) return 'phone';
  return body.trim() || photoData || voiceData ? null : 'empty';
}

const words = (p) => [p.title, p.body, p.crop, p.upazila, p.authorName].flatMap((x) => [x?.bn, x?.en]).filter(Boolean).join(' ').normalize('NFC').toLowerCase();
/** What the feed shows. `cat`: a category, 'all', 'mine' or 'saved'. `sort`: 'new' | 'unanswered' | 'liked'. */
export function visiblePosts(posts, { upazilaId = null, cat = 'all', q = '', sort = 'new' } = {}) {
  const ask = q.normalize('NFC').toLowerCase().trim().split(/\s+/).filter(Boolean);
  const out = posts.filter((p) => (!upazilaId || p.upazilaId === upazilaId)
    && (cat === 'all' || (cat === 'mine' ? !p.sample : cat === 'saved' ? !!p.saved : p.category === cat))
    && ask.every((w) => words(p).includes(w)));
  const newest = (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt);
  if (sort === 'liked') return out.sort((a, b) => b.likes - a.likes || newest(a, b));
  if (sort === 'unanswered') return out.sort((a, b) => (a.replies.length > 0) - (b.replies.length > 0) || newest(a, b));
  return out.sort(newest);
}

/** "৩ ঘণ্টা আগে" / "3 hours ago" */
export function ago(createdAt, now, lang) {
  const m = Math.max(0, Math.floor((now - Date.parse(createdAt)) / 6e4)), bn = lang === 'bn';
  if (!Number.isFinite(m) || m < 1) return bn ? 'এইমাত্র' : 'just now';
  const [v, b, e] = m < 60 ? [m, 'মিনিট', 'minute'] : m < 1440 ? [Math.floor(m / 60), 'ঘণ্টা', 'hour'] : [Math.floor(m / 1440), 'দিন', 'day'];
  return bn ? `${bnDigits(v)} ${b} আগে` : `${v} ${e}${v === 1 ? '' : 's'} ago`;
}
