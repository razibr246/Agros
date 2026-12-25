// One post on Krishi Chatal. A sample post's photo shows its subject, never its writer, and says so; what to do about a
// crop problem comes from the app's sourced steps (engine/cropSolution.js), never from the post.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Bookmark, Heart, Leaf, MessageCircle, Send, Trash2, Volume2, Square, Truck } from 'lucide-react';
import { useStore } from '../../store';
import { num } from '../../engine/dates';
import { ago, hasPhone, poolRoom } from '../../engine/chatal';
import { solutionFor } from '../../engine/cropSolution';
import { speakNatural, stopSpeaking, ttsSupported } from '../../voice/speech';
import PHOTOS from '../../data/media/chatal_photos.json' with { type: 'json' };
import FarmerAvatar from '../brand/FarmerAvatar';
import { Badge, ProgressBar, Tags } from '../ui';
import { TOPICS, LINKS } from './topics';

const BASE = import.meta.env.BASE_URL || '/';
const ways = (T, to, bn, en) => <Link to={to} className="inline-flex min-h-10 items-center gap-1.5 text-[14px] font-bold text-primary-800 hover:underline">{T(bn, en)}<ArrowRight size={15} /></Link>;

export function Face({ who, name, size = 44 }) {
  const letter = <span className="grid shrink-0 place-items-center rounded-full bg-primary-100 font-bold text-primary-900" style={{ width: size, height: size, fontSize: size * 0.4 }} aria-hidden="true">{[...(name || '?')][0]}</span>;
  return <FarmerAvatar id={who.avatarId} look={who.look} size={size} rounded="rounded-full" fallback={letter} />;
}

function Pool({ post, onPool }) {
  const { T } = useStore();
  const [kg, setKg] = useState('');
  const room = poolRoom(post), mine = post.myKg ?? 0, pct = Math.round(((post.poolCurrentKg ?? 0) / post.poolTargetKg) * 100);
  return (
    <div className="space-y-3 rounded-2xl bg-primary-50/70 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-[14px]">
        <span className="flex items-center gap-2 font-bold text-primary-950"><Truck size={17} />{T(`${num(post.poolTargetKg / 1000, 'bn')} টনের ট্রাক`, `${post.poolTargetKg / 1000}-ton truck`)}</span>
        <span className="text-primary-900">{room ? T(`আর ${num(room, 'bn')} কেজি জায়গা`, `${num(room, 'en')} kg of room left`) : T('ট্রাক ভরে গেছে', 'The truck is full')}</span>
      </div>
      <ProgressBar value={pct} />
      {mine > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[14px] text-primary-950">
          <span className="font-semibold">{T(`আপনার ${num(mine, 'bn')} কেজি যোগ হয়েছে`, `Your ${num(mine, 'en')} kg is on it`)}</span>
          <button type="button" onClick={() => onPool(0)} className="min-h-10 px-2 font-bold text-red-700 hover:underline cursor-pointer">{T('সরিয়ে নিন', 'Take it off')}</button>
        </div>
      ) : room > 0 && (
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (Number(kg) > 0) { onPool(kg); setKg(''); } }}>
          <input type="number" inputMode="numeric" min="1" max={room} value={kg} onChange={(e) => setKg(e.target.value)} required aria-label={T('আপনার মাল কত কেজি', 'Your load in kg')} placeholder={T('কত কেজি?', 'How many kg?')} className="h-11 min-w-0 flex-1 rounded-xl border border-primary-200 bg-white px-3 text-[15px]" />
          <button type="submit" className="min-h-11 rounded-xl bg-primary-700 px-4 text-[14px] font-bold text-white hover:bg-primary-800 cursor-pointer">{T('আমার মাল যোগ করুন', 'Add my load')}</button>
        </form>
      )}
      {ways(T, '/farmer/truck', 'নিজে ট্রাক ভাড়া করুন', 'Book a truck yourself')}
    </div>
  );
}

function Steps({ problem }) {
  const { T, L } = useStore();
  const sol = solutionFor(problem.crop, problem.id);
  if (!sol) return null;
  return (
    <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 text-[14px] leading-6 text-emerald-950">
      <p className="flex items-center gap-2 font-bold"><Leaf size={16} />{T(`যদি ${sol.name.bn} হয়, এখন যা করবেন`, `If it is ${sol.name.en.toLowerCase()}, do this now`)}</p>
      <ul className="mt-1.5 list-disc space-y-0.5 pl-5">{sol.now.map((x) => <li key={x.id}>{L(x)}</li>)}</ul>
      <p className="mt-2 text-[12.5px] text-emerald-900/80">{T('সূত্র', 'Source')}: <a href={sol.source.url} target="_blank" rel="noopener noreferrer" className="underline">{L(sol.source.name)}</a></p>
      {ways(T, '/farmer/doctor', 'আপনার ফসলের ছবি দিয়ে মিলিয়ে দেখুন', 'Check with a photo of your own crop')}
    </div>
  );
}

export default function PostCard({ post, now, onLike, onSave, onPool, onReply, onRemove }) {
  const { s, T, L } = useStore(), lang = s.lang;
  const [all, setAll] = useState(false);
  const [writing, setWriting] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState(null);
  const [talking, setTalking] = useState(false);
  const topic = TOPICS[post.category] ?? TOPICS.help, name = L(post.authorName), title = L(post.title), body = L(post.body);
  const pic = post.photo ? PHOTOS.photos[post.photo] : null, link = LINKS[post.links];
  const replies = post.replies ?? [], shown = all ? replies : replies.slice(-2);
  const act = 'inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-[14px] font-semibold cursor-pointer transition-colors hover:bg-canvas';
  const talk = () => {
    if (talking) { stopSpeaking(); setTalking(false); return; }
    setTalking(true);
    Promise.resolve(speakNatural([title, body].filter(Boolean).join('। '), lang, { onEnd: () => setTalking(false) })).catch(() => setTalking(false));
  };
  const send = (e) => {
    e.preventDefault();
    if (!draft.trim()) return;
    if (hasPhone(draft)) { setError(T('উত্তরে ফোন নম্বর দেবেন না, সবাই দেখতে পায়।', 'Leave phone numbers out: everyone can see a reply.')); return; }
    onReply(draft.trim()); setDraft(''); setError(null); setAll(true);
  };

  return (
    <article className="surface-card overflow-hidden rounded-[22px]" aria-label={title || body}>
      <div className="space-y-3 p-4 sm:p-5">
        <header className="flex items-start gap-3">
          <Face who={post} name={name} />
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-x-2 text-[15px] font-bold leading-6 text-ink">{name}{post.authorRole === 'officer' && <Badge tone="blue">{T('কৃষি অফিস', 'Agriculture office')}</Badge>}</p>
            <p className="text-[13px] text-muted">{L(post.upazila)}, {ago(post.createdAt, now, lang)}</p>
          </div>
          <Badge tone={topic.tone} className="mt-0.5">{T(topic.bn, topic.en)}</Badge>
        </header>
        {title && <h3 className="text-[18px] font-bold leading-7 text-ink">{title}</h3>}
        {body && <p className="whitespace-pre-line break-words text-[15px] leading-7 text-ink/85">{body}</p>}
        {post.voiceData && <audio controls src={post.voiceData} className="h-11 w-full" />}
        {post.mediaGone && <p className="text-[13px] text-muted">{T('ফোনে জায়গা বাঁচাতে পুরোনো পোস্টের ছবি ও ভয়েস সরানো হয়েছে।', 'Photos and voice notes on older posts were removed to save room on the phone.')}</p>}
      </div>
      {pic && (
        <figure>
          <img src={`${BASE}chatal/${post.photo}.webp`} width={pic.w} height={pic.h} alt={L(pic)} title={`${pic.author}, ${pic.licence}, Wikimedia Commons`} loading="lazy" className="max-h-[440px] w-full bg-canvas object-cover" />
          <figcaption className="px-4 pt-2 text-[12.5px] text-muted sm:px-5">{T(`প্রতীকী ছবি: ${pic.bn}`, `Illustrative photo: ${pic.en.charAt(0).toLowerCase()}${pic.en.slice(1)}`)}</figcaption>
        </figure>
      )}
      {post.photoData && <img src={post.photoData} alt={T(`${name}-এর দেওয়া ছবি`, `Photo from ${name}`)} className="max-h-[520px] w-full bg-canvas object-contain" />}
      <div className="space-y-3 px-4 pb-4 pt-3 sm:px-5 sm:pb-5">
        {post.poolTargetKg > 0 && <Pool post={post} onPool={onPool} />}
        {post.problem && <Steps problem={post.problem} />}
        {link && ways(T, ...link)}
        <div className="-mx-2 flex flex-wrap items-center border-t border-border/70 pt-2 text-muted">
          <button type="button" onClick={onLike} aria-pressed={!!post.liked} aria-label={T(`ভালো লেগেছে, ${num(post.likes, 'bn')}`, `Like, ${post.likes}`)} className={`${act} ${post.liked ? 'text-coral-600' : ''}`}><Heart size={18} fill={post.liked ? 'currentColor' : 'none'} />{num(post.likes, lang)}</button>
          <button type="button" onClick={() => setWriting((v) => !v)} aria-expanded={writing} className={act}><MessageCircle size={18} />{T(replies.length ? `${num(replies.length, 'bn')} উত্তর` : 'উত্তর দিন', replies.length ? `${replies.length} ${replies.length === 1 ? 'reply' : 'replies'}` : 'Reply')}</button>
          {ttsSupported() && (title || body) && <button type="button" onClick={talk} aria-pressed={talking} className={`${act} ${talking ? 'text-primary-800' : ''}`}>{talking ? <Square size={16} /> : <Volume2 size={18} />}{talking ? T('থামান', 'Stop') : T('শুনুন', 'Listen')}</button>}
          <button type="button" onClick={onSave} aria-pressed={!!post.saved} aria-label={T('রেখে দিন', 'Save')} className={`${act} ml-auto ${post.saved ? 'text-primary-800' : ''}`}><Bookmark size={18} fill={post.saved ? 'currentColor' : 'none'} /></button>
          {!post.sample && <button type="button" onClick={onRemove} aria-label={T('পোস্ট মুছুন', 'Delete the post')} className={`${act} hover:text-red-700`}><Trash2 size={17} /></button>}
        </div>
        {replies.length > shown.length && <button type="button" onClick={() => setAll(true)} className="min-h-10 text-[14px] font-bold text-primary-800 hover:underline cursor-pointer">{T(`আগের ${num(replies.length - shown.length, 'bn')}টি উত্তর দেখুন`, `Show ${replies.length - shown.length} earlier`)}</button>}
        {shown.length > 0 && (
          <ul className="space-y-2.5">
            {shown.map((r) => { const who = L(r.authorName); return (
              <li key={r.id} className="flex items-start gap-2.5">
                <Face who={r} name={who} size={32} />
                <div className="min-w-0 rounded-2xl rounded-tl-md bg-canvas px-3.5 py-2.5">
                  <p className="text-[13px] text-muted"><b className="text-ink">{who}</b>{r.authorRole === 'officer' ? T(' (নমুনা অফিস)', ' (sample office)') : ''}{r.createdAt ? `, ${ago(r.createdAt, now, lang)}` : ''}</p>
                  <p className="break-words text-[14.5px] leading-6 text-ink">{L(r.text)}</p>
                </div>
              </li>); })}
          </ul>
        )}
        {writing && (
          <form onSubmit={send}>
            <div className="flex gap-2">
              <input autoFocus value={draft} onChange={(e) => { setDraft(e.target.value); setError(null); }} maxLength={500} aria-label={T('আপনার উত্তর', 'Your reply')} placeholder={T('আপনার উত্তর লিখুন…', 'Write your reply…')} className="h-11 min-w-0 flex-1 rounded-full border border-border bg-white px-4 text-[15px]" />
              <button type="submit" aria-label={T('উত্তর পাঠান', 'Send reply')} className="grid size-11 shrink-0 place-items-center rounded-full bg-primary-700 text-white hover:bg-primary-800 cursor-pointer"><Send size={17} /></button>
            </div>
            {error && <p role="alert" className="mt-1.5 text-[13.5px] font-semibold text-red-700">{error}</p>}
          </form>
        )}
        <Tags list={[post.sample ? 'DEMO' : 'OWN', ...(post.problem ? ['RECORD'] : [])]} />
      </div>
    </article>
  );
}
