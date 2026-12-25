// Krishi Chatal (কৃষি চাতাল), the farmers' board: ask for help, share a truck, find a machine or hands, pass on news.
// The posts shown are samples (data/chatal_posts.js) with real, credited photos of the subject. What a person writes stays
// on their own device (PostHarvestContext); no server board exists for this page, and the page says so.
import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { useStore } from '../../store';
import { usePostHarvest } from '../../context/PostHarvestContext';
import { useSignedInFarmer } from '../../accounts/useSignedInFarmer';
import { num } from '../../engine/dates';
import { upazilaName } from '../../engine/upazilaIds';
import { CATS, poolRoom, visiblePosts } from '../../engine/chatal';
import { hasAvatar } from '../../components/brand/FarmerAvatar';
import { Button, ProgressBar, Tags } from '../../components/ui';
import Composer from '../../components/chatal/Composer';
import PostCard, { Face } from '../../components/chatal/PostCard';
import { TOPICS } from '../../components/chatal/topics';

const PAGE = 7;
const BASE = import.meta.env.BASE_URL || '/';

export default function KrishiChatal() {
  const { s, T, L, toast, farmer, upazila } = useStore(), lang = s.lang;
  const { posts, addCommunityPost, addCommunityReply, removeCommunityPost, setTruckPoolKg, likePost, savePost } = usePostHarvest();
  const { mine, name } = useSignedInFarmer();
  const [near, setNear] = useState(false);
  const [cat, setCat] = useState('all');
  const [sort, setSort] = useState('new');
  const [q, setQ] = useState('');
  const [count, setCount] = useState(PAGE);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(t); }, []);
  useEffect(() => { setCount(PAGE); }, [near, cat, sort, q]);

  const me = { authorName: mine ? { bn: name, en: name } : farmer.name, authorRole: 'farmer', avatarId: !mine && hasAvatar(farmer.id) ? farmer.id : undefined };
  const list = useMemo(() => visiblePosts(posts, { upazilaId: near ? upazila.id : null, cat, q, sort }), [posts, near, upazila.id, cat, q, sort]);
  const trucks = useMemo(() => visiblePosts(posts, { cat: 'truck-pool' }).filter((p) => poolRoom(p) > 0).slice(0, 4), [posts]);
  const own = posts.some((p) => !p.sample), kept = posts.some((p) => p.saved);
  const chips = [['all', T('সব', 'All')], ...CATS.map((c) => [c, T(TOPICS[c].bn, TOPICS[c].en)]), ...(own ? [['mine', T('আমার পোস্ট', 'My posts')]] : []), ...(kept ? [['saved', T('রেখে দেওয়া', 'Saved')]] : [])];
  const seg = (on) => `min-h-10 rounded-full px-4 text-[14px] font-bold cursor-pointer ${on ? 'bg-primary-700 text-white' : 'text-muted hover:text-ink'}`;
  const reset = () => { setCat('all'); setQ(''); setNear(false); };

  const place = mine?.upazila ? { upazilaId: mine.upazila, upazila: { bn: upazilaName(mine.upazila, 'bn'), en: upazilaName(mine.upazila, 'en') } } : { upazilaId: upazila.id, upazila: { bn: upazila.name.bn, en: upazila.name.en } };
  const post = (p) => { addCommunityPost({ ...p, ...me, ...place }); setNow(Date.now()); reset(); setSort('new'); toast('পোস্ট হয়েছে, এই ফোনে রাখা আছে', 'Posted, and kept on this phone'); };
  const remove = (id) => { if (window.confirm(T('পোস্টটা মুছে ফেলবেন? আর ফেরানো যাবে না।', 'Delete this post? It cannot be brought back.'))) removeCommunityPost(id); };

  return (
    <div className="space-y-5">
      <header className="relative flex min-h-[190px] overflow-hidden rounded-[26px] bg-[#23482b] text-white sm:min-h-[270px]">
        <img src={`${BASE}chatal/cover.webp`} width="960" height="718" alt={T('মাথাল মাথায় হাসিমুখে একজন কৃষক', 'A smiling farmer in a bamboo hat')} title="Ashikul Islam Anik, CC BY-SA 4.0, Wikimedia Commons" className="absolute inset-y-0 right-0 h-full w-[62%] object-cover sm:w-[46%]" style={{ objectPosition: '50% 52%', maskImage: 'linear-gradient(90deg, transparent, #000 42%)', WebkitMaskImage: 'linear-gradient(90deg, transparent, #000 42%)' }} />
        <div className="relative flex w-[60%] flex-col justify-center gap-2 p-5 sm:w-[54%] sm:p-9">
          <h1 className="text-[28px] font-bold leading-tight sm:text-[42px]">{T('কৃষি চাতাল', 'Krishi Chatal')}</h1>
          <p className="text-[14.5px] leading-6 text-white/95 sm:text-[17px] sm:leading-8">{T('প্রশ্ন করুন, একসাথে ট্রাক নিন, যন্ত্র বা কাজের লোক খুঁজুন, ভালো খবর জানান।', 'Ask a question, share a truck, find a machine or hands, pass on good news.')}</p>
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13.5px] leading-6 text-muted">
        <Tags list={['DEMO']} />
        <span>{T('এখানকার মানুষ ও পোস্ট নমুনা, ছবিগুলো বাংলাদেশের আসল মাঠের। আপনি যা লিখবেন তা শুধু এই ফোনে থাকবে।', 'The people and posts here are samples; the photos are of real farming in Bangladesh. What you write stays on this phone only.')}</span>
      </div>

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,700px)_320px] lg:justify-center xl:gap-12">
        <div className="min-w-0 space-y-4">
          <Composer me={L(me.authorName)} avatar={<Face who={me} name={L(me.authorName)} />} onPost={post} />

          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-full border border-border bg-white p-1" role="group" aria-label={T('কোন এলাকা', 'Which area')}>
                <button type="button" aria-pressed={!near} onClick={() => setNear(false)} className={seg(!near)}>{T('সারা দেশ', 'All Bangladesh')}</button>
                <button type="button" aria-pressed={near} onClick={() => setNear(true)} className={seg(near)}>{L(upazila.name)}</button>
              </div>
              <label className="relative order-last min-w-0 basis-full sm:order-none sm:flex-1 sm:basis-0">
                <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
                <input type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label={T('পোস্টে খুঁজুন', 'Search posts')} placeholder={T('ফসল বা জায়গা খুঁজুন', 'Search a crop or place')} className="h-12 w-full rounded-full border border-border bg-white pl-10 pr-4 text-[15px]" />
              </label>
              <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label={T('কোনটা আগে', 'Order')} className="ml-auto h-12 min-w-0 rounded-full border border-border bg-white px-3.5 text-[14px] font-semibold">
                <option value="new">{T('নতুন আগে', 'Newest')}</option>
                <option value="unanswered">{T('উত্তর পায়নি', 'Unanswered')}</option>
                <option value="liked">{T('বেশি পছন্দের', 'Most liked')}</option>
              </select>
            </div>
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
              {chips.map(([id, label]) => (
                <button key={id} type="button" aria-pressed={cat === id} onClick={() => setCat(id)} className={`min-h-10 shrink-0 rounded-full border px-4 text-[14px] font-semibold cursor-pointer ${cat === id ? 'border-primary-700 bg-primary-700 text-white' : 'border-border bg-white text-ink hover:border-primary-300'}`}>{label}</button>
              ))}
            </div>
          </div>

          {list.slice(0, count).map((p) => (
            <PostCard key={p.id} post={p} now={now} onLike={() => likePost(p.id)} onSave={() => savePost(p.id)} onRemove={() => remove(p.id)}
              onPool={(kg) => { setTruckPoolKg(p.id, kg); toast(Number(kg) ? 'আপনার মাল ট্রাকে যোগ হয়েছে' : 'আপনার মাল সরানো হয়েছে', Number(kg) ? 'Your load is on the truck' : 'Your load was taken off'); }}
              onReply={(text) => { addCommunityReply(p.id, { ...me, text: { bn: text, en: text } }); setNow(Date.now()); }} />
          ))}
          {list.length > count && <Button variant="secondary" className="w-full justify-center" onClick={() => setCount((c) => c + PAGE)}>{T(`আরও ${num(list.length - count, 'bn')}টি পোস্ট দেখুন`, `Show ${list.length - count} more posts`)}</Button>}
          {!list.length && (
            <div className="surface-card rounded-[22px] p-8 text-center">
              <p className="text-[16px] font-bold text-ink">{T('এখানে এখনো কোনো পোস্ট নেই', 'No posts here yet')}</p>
              <p className="mt-1 text-[14.5px] text-muted">{T('প্রথম পোস্টটা আপনিই লিখুন, বা সব পোস্ট দেখুন।', 'Write the first one, or go back to all posts.')}</p>
              <Button variant="secondary" className="mt-4" onClick={reset}>{T('সব পোস্ট দেখুন', 'Show all posts')}</Button>
            </div>
          )}
        </div>

        <aside className="hidden space-y-3 lg:sticky lg:top-24 lg:block" aria-label={T('ট্রাকে জায়গা আছে', 'Trucks with room')}>
          <h2 className="text-[16px] font-bold text-ink">{T('ট্রাকে জায়গা আছে', 'Trucks with room')}</h2>
          <ul className="divide-y divide-border">
            {trucks.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => { reset(); setCat('truck-pool'); }} className="block w-full space-y-2 py-3 text-left cursor-pointer hover:text-primary-800">
                  <span className="block text-[14.5px] font-semibold leading-6">{L(p.upazila)}{p.crop ? `, ${lang === 'bn' ? p.crop.bn : p.crop.en.toLowerCase()}` : ''}</span>
                  <ProgressBar value={((p.poolCurrentKg ?? 0) / p.poolTargetKg) * 100} />
                  <span className="block text-[13px] text-muted">{T(`আর ${num(poolRoom(p), 'bn')} কেজি নেওয়া যাবে`, `${num(poolRoom(p), 'en')} kg more fits`)}</span>
                </button>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  );
}
