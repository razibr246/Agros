import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { SAMPLE_POSTS, PEOPLE } from '../data/chatal_posts.js';
import { samplePosts, mergePosts, packPosts, toggleLike, setPoolKg, poolRoom, trimMedia, hasPhone, checkPost, visiblePosts, ago, CATS, KEEP_MEDIA } from './chatal.js';
import { solutionFor } from './cropSolution.js';

const NOW = Date.parse('2026-12-25T06:00:00Z');
const PHOTOS = JSON.parse(readFileSync(new URL('../data/media/chatal_photos.json', import.meta.url), 'utf8')).photos;
const own = (i, more = {}) => ({ id: `POST-${1766600000000 + i}`, authorName: { bn: 'ক', en: 'A' }, title: { bn: '', en: '' }, body: { bn: 'x', en: 'x' }, upazilaId: 'dhamrai', upazila: { bn: 'ধামরাই', en: 'Dhamrai' }, category: 'help', replies: [], likes: 0, createdAt: new Date(NOW + i).toISOString(), ...more });

test('sample posts: complete in both languages, a real place, a credited photo, sourced steps for a problem', () => {
  const posts = samplePosts(NOW);
  assert.ok(posts.length >= 18);
  assert.equal(new Set(posts.map((p) => p.id)).size, posts.length);
  assert.equal(new Set(posts.map((p) => p.upazilaId)).size, 7, 'every upazila has a voice');
  for (const p of posts) {
    assert.ok(p.upazila?.bn && CATS.includes(p.category) && p.sample, p.id);
    for (const t of [p.title, p.body, p.authorName, ...p.replies.map((r) => r.text)]) assert.ok(t.bn && t.en && /[ঀ-৿]/.test(t.bn) && !/[ঀ-৿]/.test(t.en), p.id);
    if (p.photo) { assert.ok(PHOTOS[p.photo]?.licence && PHOTOS[p.photo].page, p.photo); assert.ok(existsSync(new URL(`../../public/chatal/${p.photo}.webp`, import.meta.url)), p.photo); }
    if (p.problem) assert.ok(solutionFor(p.problem.crop, p.problem.id)?.now.length, `${p.id}: no sourced steps`);
    for (const r of p.replies) assert.ok(Date.parse(r.createdAt) > Date.parse(p.createdAt), `${p.id}: a reply before its post`);
  }
  assert.equal(SAMPLE_POSTS.filter((p) => p.photo === 'cover').length, 0, 'the cover shows a face, so it never stands beside a sample name');
  const used = SAMPLE_POSTS.map((p) => p.photo).filter(Boolean);
  assert.equal(new Set(used).size, used.length, 'no photo is used twice');
});

test('sample posts never give a phone number, a price, a dose or a claim that someone checked them', () => {
  const all = [...SAMPLE_POSTS.flatMap((p) => [p.title, p.body, ...p.replies.map((r) => r.text)]), ...Object.values(PEOPLE).map((p) => p.name)].flatMap((t) => [t.bn, t.en]);
  for (const t of all) {
    assert.ok(!hasPhone(t), t);
    assert.doesNotMatch(t, /টাকা|৳|\bTk\b|BDT|মিলি|গ্রাম\/|\bml\b|g\/l|ছত্রাকনাশক|কীটনাশক|fungicide|insecticide|copper|যাচাইকৃত|verified|SHA-256|bKash/i, t);
  }
});

test('saved state is laid over the samples: own posts and marks stay, old samples and the false "verified" line go', () => {
  const [p] = samplePosts(NOW);
  const saved = [own(1, { verifiedReply: { bn: 'যাচাইকৃত', en: 'verified' } }), { id: 'POST-POOL-01', likes: 18 },
    { ...p, title: { bn: 'পুরোনো', en: 'old' }, liked: true, saved: true, myKg: 200, replies: [...p.replies, { id: 'rep-1', authorName: 'ক', text: 'আমি আছি' }] }];
  const out = mergePosts(saved, NOW), q = out.find((x) => x.id === p.id);
  assert.equal(out.length, samplePosts(NOW).length + 1);
  assert.equal(out[0].verifiedReply, undefined);
  assert.deepEqual(q.replies.at(-1).text, { bn: 'আমি আছি', en: 'আমি আছি' }, 'a reply saved as plain text still shows');
  assert.ok(!out.some((x) => x.id === 'POST-POOL-01'));
  assert.deepEqual([q.title, q.likes, q.saved, q.poolCurrentKg, q.replies.length], [p.title, p.likes + 1, true, p.poolCurrentKg + 200, p.replies.length + 1]);
  assert.deepEqual(mergePosts(packPosts(out), NOW), out, 'saving and loading changes nothing');
  assert.equal(packPosts(samplePosts(NOW)).length, 0, 'an untouched sample takes no room on the phone');
  assert.equal(JSON.stringify(packPosts(mergePosts(packPosts(out), NOW + 9e6))), JSON.stringify(packPosts(out)), 'two open tabs do not keep rewriting each other');
  assert.equal(mergePosts('broken', NOW).length, samplePosts(NOW).length);
});

test('one like a person, and a truck never takes more than its room', () => {
  const p = samplePosts(NOW).find((x) => x.poolTargetKg);
  assert.equal(toggleLike(toggleLike(p)).likes, p.likes);
  const room = poolRoom(p), a = setPoolKg(p, 300);
  assert.equal(a.poolCurrentKg, p.poolCurrentKg + 300);
  assert.equal(setPoolKg(a, 500).poolCurrentKg, p.poolCurrentKg + 500, 'a new weight replaces the old one');
  assert.equal(setPoolKg(p, 1e6).myKg, room);
  assert.equal(setPoolKg(a, 0).poolCurrentKg, p.poolCurrentKg);
  assert.equal(setPoolKg(p, 'abc').myKg, 0);
});

test('a phone number is caught in either script; words, a photo or a voice note is enough to post', () => {
  for (const t of ['01712345678', '০১৭১২-৩৪৫৬৭৮', '+88 01712 345 678', 'কল দিন ০১৯ ১২ ৩৪ ৫৬ ৭৮']) assert.ok(hasPhone(t), t);
  for (const t of ['৫০০০ কেজি', '2026-12-25', '01234']) assert.ok(!hasPhone(t), t);
  assert.equal(checkPost({ body: '  ' }), 'empty');
  assert.equal(checkPost({ photoData: 'data:' }), null);
  assert.equal(checkPost({ body: '০১৭১২৩৪৫৬৭৮' }), 'phone');
});

test('the feed: place, topic, search, order; and only the newest own posts keep their media', () => {
  const posts = [own(1), ...samplePosts(NOW)];
  assert.ok(visiblePosts(posts, { upazilaId: 'dacope' }).every((p) => p.upazilaId === 'dacope'));
  assert.deepEqual(visiblePosts(posts, { cat: 'mine' }).map((p) => p.id), [own(1).id]);
  assert.ok(visiblePosts(posts, { q: 'আলু গঙ্গাচড়া' }).length >= 1);
  assert.ok(visiblePosts(posts, { q: 'potato' }).length >= 2);
  const liked = visiblePosts(posts, { sort: 'liked' }); assert.ok(liked[0].likes >= liked[1].likes);
  assert.equal(visiblePosts(posts, { sort: 'unanswered' })[0].replies.length, 0);
  const many = trimMedia(Array.from({ length: KEEP_MEDIA + 2 }, (_, i) => own(i, { photoData: 'data:x' })));
  assert.equal(many.filter((p) => p.photoData).length, KEEP_MEDIA);
  assert.ok(many.at(-1).mediaGone);
  assert.equal(ago(new Date(NOW - 3 * 36e5).toISOString(), NOW, 'bn'), '৩ ঘণ্টা আগে');
  assert.equal(ago(new Date(NOW - 864e5).toISOString(), NOW, 'en'), '1 day ago');
  assert.equal(ago(new Date(NOW + 5000).toISOString(), NOW, 'en'), 'just now');
});
