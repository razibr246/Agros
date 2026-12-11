import { useMemo, useState } from 'react';
import {
  Users, Mic, Truck, ShieldCheck, ThumbsUp, Send, Sparkles, AlertTriangle, CheckCircle2,
} from 'lucide-react';
import { useStore } from '../../store';
import { usePostHarvest } from '../../context/PostHarvestContext';
import { num } from '../../engine/dates';
import { PageHeader, Card, Badge, Button } from '../../components/ui';
import type { CommunityPost } from '../../types/postHarvest';

export default function KrishiChatal() {
  const { s, T, L, toast, farmer, upazila } = useStore();
  const { posts, addCommunityPost, addCommunityReply, joinTruckPool, likePost } = usePostHarvest();
  const lang = s.lang;

  const [scope, setScope] = useState<'all' | 'mine'>('all');
  const [catFilter, setCatFilter] = useState<'all' | CommunityPost['category']>('all');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const [category, setCategory] = useState<CommunityPost['category']>('truck-pool');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [voiceSec, setVoiceSec] = useState<number | null>(null);

  const visiblePosts = useMemo(
    () =>
      posts.filter((p: CommunityPost) => {
        if (scope === 'mine' && p.upazilaId !== upazila.id) return false;
        if (catFilter !== 'all' && p.category !== catFilter) return false;
        return true;
      }),
    [posts, scope, catFilter, upazila.id],
  );

  const catMeta: Record<CommunityPost['category'], { bn: string; en: string; tone: 'green' | 'amber' | 'red' | 'slate' }> = {
    help: { bn: 'সাহায্য ও প্রশ্ন', en: 'Ask & Help', tone: 'amber' },
    'truck-pool': { bn: 'ট্রাক পুল', en: 'Truck Pool', tone: 'green' },
    'price-pest': { bn: 'দাম ও পোকা সতর্কতা', en: 'Price & Pest Alert', tone: 'red' },
    success: { bn: 'সাফল্যের গল্প', en: 'Success Story', tone: 'slate' },
  };

  const handleSubmit = (e: any) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;
    addCommunityPost({
      authorName: L(farmer.name),
      authorRole: 'farmer',
      upazilaId: upazila.id,
      upazilaEn: upazila.name.en,
      upazilaBn: upazila.name.bn,
      category,
      title: title.trim(),
      body: body.trim(),
      voiceDurationSec: voiceSec || undefined,
      poolTargetKg: category === 'truck-pool' ? 5000 : undefined,
    });
    setTitle('');
    setBody('');
    setVoiceSec(null);
    toast('কৃষি চাতালে পোস্ট প্রকাশিত হয়েছে', 'Posted to Krishi Chatal');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={T('কৃষক ও অফিসার কমিউনিটি · কৃষি চাতাল', 'Farmer & Officer Community · Krishi Chatal')}
        title={T('কৃষি চাতাল — যৌথ ট্রাক পুল ও যাচাইকৃত সাহায্য', 'Krishi Chatal — Shared Truck Pools & Verified Field Help')}
        subtitle={T(
          'উপজেলা বা সারা বাংলাদেশের কৃষকদের সাথে ফসল পরিবহন ভাগ করুন, ফসলের ডাক্তার + SAAO যাচাইকৃত উত্তর পান।',
          'Coordinate pooled trucks across unions, share pest/price alerts, and get Crop Doctor AI + SAAO verified replies.',
        )}
        tags={['DEMO', 'AI']}
      />

      {/* Scope & Category Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-full border border-border bg-white p-1 text-[13px] font-bold">
          <button
            type="button"
            onClick={() => setScope('all')}
            className={`rounded-full px-3.5 py-1.5 cursor-pointer ${scope === 'all' ? 'bg-primary-700 text-white' : 'text-muted'}`}
          >
            {T('সারা বাংলাদেশ', 'All Bangladesh')}
          </button>
          <button
            type="button"
            onClick={() => setScope('mine')}
            className={`rounded-full px-3.5 py-1.5 cursor-pointer ${scope === 'mine' ? 'bg-primary-700 text-white' : 'text-muted'}`}
          >
            {T(`আমার উপজেলা (${upazila.name.bn})`, `My Upazila (${upazila.name.en})`)}
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(['all', 'help', 'truck-pool', 'price-pest', 'success'] as const).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCatFilter(c)}
              className={`rounded-full border px-3 py-1 text-[12.5px] font-semibold cursor-pointer ${
                catFilter === c ? 'border-primary-700 bg-primary-700 text-white' : 'border-border bg-white text-ink'
              }`}
            >
              {c === 'all' ? T('সব', 'All') : lang === 'bn' ? catMeta[c].bn : catMeta[c].en}
            </button>
          ))}
        </div>
      </div>

      {/* Interactive Composer */}
      <Card className="p-5 bg-white">
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-ink flex items-center gap-2">
              <Users size={17} className="text-primary-700" />
              {T('নতুন পোস্ট লিখুন', 'Post to Krishi Chatal')}
            </span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as CommunityPost['category'])}
              className="h-9 rounded-xl border border-border bg-canvas px-3 text-[13px] font-semibold"
            >
              <option value="truck-pool">{T('ট্রাক পুল (Truck Pool)', 'Truck Pool')}</option>
              <option value="help">{T('সাহায্য ও প্রশ্ন (Ask & Help)', 'Ask & Help')}</option>
              <option value="price-pest">{T('দাম ও পোকা সতর্কতা', 'Price & Pest Alert')}</option>
              <option value="success">{T('সাফল্যের গল্প', 'Success Story')}</option>
            </select>
          </div>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={T('শিরোনাম (যেমন: বৃহস্পতিবার গোদাগাড়ীতে ৫ টন ট্রাক পুল)', 'Title (e.g. Thursday 5-ton truck pool from Godagari)')}
            className="h-10 w-full rounded-xl border border-border px-3 text-[14px]"
            required
          />
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={2}
            placeholder={T('বিস্তারিত লিখুন…', 'Share details, weight, crop issue or price tip…')}
            className="w-full rounded-xl border border-border p-3 text-[13.5px]"
            required
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setVoiceSec((v) => (v ? null : 14))}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-bold cursor-pointer ${
                voiceSec ? 'border-emerald-600 bg-emerald-50 text-emerald-900' : 'border-border bg-canvas text-ink'
              }`}
            >
              <Mic size={14} />
              {voiceSec ? T('বাংলা ভয়েস নোট যুক্ত (১৪ সেকেন্ড)', 'Bangla Voice Note Attached (14s)') : T('ভয়েস নোট যুক্ত করুন (ডেমো)', 'Attach Voice Note (Demo)')}
            </button>
            <Button type="submit" className="!py-2 text-[13px]">
              <Send size={14} />{T('পোস্ট করুন', 'Publish Post')}
            </Button>
          </div>
        </form>
      </Card>

      {/* Posts Feed */}
      <div className="space-y-4">
        {visiblePosts.map((post: CommunityPost) => {
          const meta = catMeta[post.category];
          const pct = post.poolTargetKg
            ? Math.min(100, Math.round(((post.poolCurrentKg || 0) / post.poolTargetKg) * 100))
            : 0;
          return (
            <Card key={post.id} className="p-5 bg-white space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted">
                    <span className="font-bold text-ink">{L(post.authorName)}</span>
                    <span>· {L(post.upazila)}</span>
                    {post.voiceDurationSec && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-primary-50 px-2 py-0.5 font-semibold text-primary-800">
                        <Mic size={11} /> {num(post.voiceDurationSec, lang)}s
                      </span>
                    )}
                  </div>
                  <h3 className="mt-1 text-[17px] font-bold text-ink">{L(post.title)}</h3>
                </div>
                <Badge tone={meta.tone}>{lang === 'bn' ? meta.bn : meta.en}</Badge>
              </div>

              <p className="text-[14px] leading-6 text-muted">{L(post.body)}</p>

              {/* Truck Pool Live Progress Bar */}
              {post.category === 'truck-pool' && post.poolTargetKg && (
                <div className="rounded-xl border border-primary-200 bg-primary-50/60 p-3.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] font-bold text-primary-950">
                    <span className="flex items-center gap-1.5">
                      <Truck size={15} className="text-primary-700" />
                      {T(
                        `পুল অগ্রগতি: ${num(post.poolCurrentKg || 0, 'bn')} / ${num(post.poolTargetKg, 'bn')} কেজি (${num(pct, 'bn')}%)`,
                        `Pool Progress: ${post.poolCurrentKg || 0} / ${post.poolTargetKg} kg (${pct}%)`,
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        joinTruckPool(post.id, 200);
                        toast('এই ট্রাক পুলে +২০০ কেজি যুক্ত হয়েছে', 'Joined truck pool (+200 kg)');
                      }}
                      className="rounded-xl bg-primary-700 px-3 py-1.5 text-[12px] font-bold text-white hover:bg-primary-800 cursor-pointer"
                    >
                      {T('ট্রাক পুলে যোগ দিন (+২০০ কেজি)', 'Join This Truck Pool (+200 kg)')}
                    </button>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-white">
                    <div className="h-full bg-primary-600 transition-all" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              )}

              {/* Pinned Verified Answer on Ask & Help */}
              {post.category === 'help' && post.verifiedReply && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-[13px] text-emerald-950 space-y-1">
                  <div className="flex items-center gap-1.5 font-bold">
                    <ShieldCheck size={15} className="text-emerald-700" />
                    {T('ফসলের ডাক্তার এআই + SAAO যাচাইকৃত উত্তর', 'Crop Doctor AI + SAAO Verified')}
                  </div>
                  <p className="leading-5">{L(post.verifiedReply)}</p>
                </div>
              )}

              <div className="flex items-center gap-3 pt-1 text-[12.5px] text-muted">
                <button
                  type="button"
                  onClick={() => {
                    likePost(post.id);
                    toast('পোস্টে সমর্থন জানানো হয়েছে', 'Liked post');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 font-semibold hover:bg-primary-50 cursor-pointer"
                >
                  <ThumbsUp size={13} />{num(post.likes, lang)}
                </button>
                <span>{num((post.replies || []).length, lang)} {(post.replies || []).length === 1 ? T('টি উত্তর', 'reply') : T('টি উত্তর', 'replies')}</span>
              </div>

              {(post.replies || []).length > 0 && (
                <div className="space-y-2 rounded-xl bg-canvas p-3 text-[12.5px]">
                  {post.replies.map((r) => (
                    <div key={r.id} className="rounded-lg border border-border/60 bg-white p-2.5">
                      <div className="text-[11px] font-bold text-primary-800">
                        {r.authorName} · {r.authorRole === 'officer' ? T('কৃষি কর্মকর্তা', 'Officer') : T('কৃষক', 'Farmer')} · {r.at}
                      </div>
                      <div className="mt-0.5 text-ink">{r.text}</div>
                    </div>
                  ))}
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const txt = (replyDrafts[post.id] || '').trim();
                  if (!txt) return;
                  addCommunityReply(post.id, L(farmer.name), 'farmer', txt);
                  setReplyDrafts((p) => ({ ...p, [post.id]: '' }));
                  toast('আপনার উত্তর প্রকাশিত হয়েছে', 'Reply posted');
                }}
                className="flex gap-2 pt-1"
              >
                <input
                  value={replyDrafts[post.id] || ''}
                  onChange={(e) => setReplyDrafts((p) => ({ ...p, [post.id]: e.target.value }))}
                  placeholder={T('উত্তর বা মন্তব্য লিখুন…', 'Write a reply…')}
                  className="h-9 flex-1 rounded-xl border border-border bg-canvas px-3 text-[12.5px]"
                />
                <button type="submit" className="inline-flex items-center gap-1 rounded-xl bg-primary-700 px-3 text-[12px] font-bold text-white cursor-pointer">
                  <Send size={13} /> {T('পাঠান', 'Reply')}
                </button>
              </form>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
