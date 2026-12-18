import { ArrowRight, Baby, Clock3, CloudSun, Gamepad2, Globe2, Languages, MonitorSmartphone, Play, Sparkles, Swords, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useStore } from '../../store';
import { GAMES, START_HERE } from '../../data/games';
import usePageMeta from '../../components/usePageMeta';
import { GAME_ART } from '../../components/art/GameArt';
import AgroQuizCard from '../../components/shared/AgroQuizCard';

// Each game's icon, colours and a short "what you do" line; its animated cover comes from components/art/GameArt.
const DETAILS = {
  play: {
    icon: Swords, tint: 'from-amber-500 to-orange-700', glow: 'rgba(217,119,6,.45)',
    does: { bn: '৬টি আসল সমস্যা, প্রতিটিতে পুরোনো অভ্যাস না সঠিক টুল: শেষে নিজের ফলন দেখুন।', en: 'Six real problems in one Rabi season: old habit or the right tool, then see your harvest.' },
  },
  farm: {
    icon: Gamepad2, tint: 'from-emerald-500 to-teal-800', glow: 'rgba(16,122,87,.45)',
    does: { bn: 'সাত বিভাগের সাত কৃষকের একজন হয়ে হাঁটুন, চাষ করুন, ঝড় সামলান, হাটে বেচুন।', en: 'Be one of seven farmers, one per division: walk, plant, ride out storms and sell at the haat.' },
  },
  kids: {
    icon: Baby, tint: 'from-sky-500 to-indigo-700', glow: 'rgba(67,56,202,.42)',
    does: { bn: 'ছোট্ট উপগ্রহ তারার সাথে উড়ে মেঘ ধরো, তাপদাহ ঠান্ডা করো, খরা আর বন্যায় একটি পরিবারকে বাঁচাও।', en: 'Fly with Tara, a little satellite: catch rain clouds, cool a heatwave, help a family through drought and flood.' },
  },
};

const FACTS = [
  { icon: Gamepad2, bn: '৩টি খেলা', en: '3 games' },
  { icon: Languages, bn: 'বাংলা ও ইংরেজি', en: 'Bangla & English' },
  { icon: CloudSun, bn: 'আসল নাসা আবহাওয়া', en: 'Real NASA weather' },
  { icon: MonitorSmartphone, bn: 'ব্রাউজারেই চলে, ইনস্টল লাগে না', en: 'Runs in the browser, nothing to install' },
];

const CSS = `
.gm-fan{position:relative;aspect-ratio:5/4}
.gm-shot{position:absolute;overflow:hidden;border-radius:24px;border:4px solid #fff;box-shadow:0 30px 60px -30px rgba(20,45,25,.55);transition:transform .6s cubic-bezier(.2,.8,.2,1),box-shadow .6s}
.gm-shot--a{left:0;top:10%;width:46%;aspect-ratio:4/5;transform:rotate(-7deg);animation:gm-bob 7s ease-in-out infinite}
.gm-shot--b{left:24%;top:0;width:52%;aspect-ratio:4/5;z-index:2;transform:rotate(1.5deg);animation:gm-bob 8s ease-in-out -2s infinite}
.gm-shot--c{right:0;top:12%;width:46%;aspect-ratio:4/5;z-index:1;transform:rotate(8deg);animation:gm-bob 7.5s ease-in-out -4s infinite}
.gm-fan:hover .gm-shot--a{transform:rotate(-11deg) translateX(-6%)}
.gm-fan:hover .gm-shot--c{transform:rotate(12deg) translateX(6%)}
.gm-fan:hover .gm-shot--b{transform:rotate(0) scale(1.03)}
@keyframes gm-bob{0%,100%{translate:0 0}50%{translate:0 -10px}}
.gm-chip{animation:gm-float 6s ease-in-out infinite}
@keyframes gm-float{0%,100%{translate:0 0}50%{translate:0 -6px}}
.gm-shine{background:linear-gradient(115deg,transparent 30%,rgba(255,255,255,.35) 48%,transparent 62%);transform:translateX(-120%);transition:transform 1s ease}
.gm-card:hover .gm-shine{transform:translateX(120%)}
@media (prefers-reduced-motion:reduce){.gm-shot,.gm-chip{animation:none}.gm-shot,.gm-shine{transition:none}}
`;

export default function Games() {
  const { T, L } = useStore();
  usePageMeta(T('খেলে শিখুন', 'Learn by playing'), T('তিনটি কৃষি-শেখার খেলা: মৌসুমের সিদ্ধান্ত, ৩D খামার আর শিশুদের স্বপ্ন-অভিযান।', 'Three farming games: season decisions, a 3D farm, and a dream adventure for children.'));
  const first = GAMES[START_HERE[0].game];

  return (
    <main id="main" className="page-shell pb-20 pt-[calc(var(--ag-bar-h,0px)+96px)] sm:pt-[calc(var(--ag-bar-h,0px)+112px)]">
      <style>{CSS}</style>

      <header className="grid items-center gap-10 lg:grid-cols-[1.05fr_.95fr] lg:gap-14" data-reveal>
        <div>
          <span className="glass-pill inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[13px] font-semibold text-primary-800"><Globe2 size={16} />{T('খেলে মাঠ শিখুন', 'Learn the field by playing')}</span>
          <h1 className="mt-4 text-[clamp(2.7rem,5.4vw,5.2rem)] font-semibold leading-[1.02] tracking-[-.055em]">{T('খেলে শিখুন', 'Learn the field')}<br /><span className="bg-gradient-to-r from-primary-700 via-emerald-600 to-amber-600 bg-clip-text text-transparent">{T('মাঠের কথা।', 'by playing.')}</span></h1>
          <p className="mt-5 max-w-xl text-[16px] leading-7 text-ink/65 sm:text-[18px] sm:leading-8">{T('তিনটি খেলা, তিনভাবে শেখা: প্রথমে ছোট সিদ্ধান্তের খেলা, তারপর পুরো ৩D খামার, আর শিশুদের জন্য তারার স্বপ্ন-অভিযান।', 'Three games, three ways to learn: start with a short decision game, step into the full 3D farm, or explore Tara’s dream adventure with a child.')}</p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link to={first.to} className="group inline-flex items-center gap-2 rounded-full bg-primary-800 px-6 py-3.5 text-[15px] font-semibold text-white shadow-[0_14px_30px_-14px_rgba(20,70,30,.7)] transition hover:-translate-y-0.5 hover:bg-primary-900 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary-200">
              <Play size={17} className="fill-current" />{T('৫ মিনিটে শুরু করুন', 'Start in 5 minutes')}<ArrowRight size={17} className="transition-transform group-hover:translate-x-1" />
            </Link>
            <Link to={GAMES.farm.to} className="inline-flex items-center gap-2 rounded-full border border-primary-200 bg-white/80 px-5 py-3.5 text-[15px] font-semibold text-primary-900 backdrop-blur transition hover:-translate-y-0.5 hover:border-primary-400 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary-200">
              <Gamepad2 size={17} />{T('৩D খামারে যান', 'Open the 3D farm')}
            </Link>
          </div>
          <ul className="mt-7 flex flex-wrap gap-2" aria-label={T('খেলাগুলোর কথা', 'About the games')}>
            {FACTS.map(({ icon: Icon, bn, en }) => (
              <li key={en} className="inline-flex items-center gap-1.5 rounded-full border border-primary-100 bg-white/70 px-3 py-1.5 text-[12.5px] font-semibold text-ink/70"><Icon size={14} className="text-primary-700" />{T(bn, en)}</li>
            ))}
          </ul>
        </div>

        <div className="gm-fan mx-auto w-full max-w-[560px]" aria-hidden="true">
          {[['play', 'a'], ['farm', 'b'], ['kids', 'c']].map(([id, pos]) => (
            <div key={id} className={`gm-shot gm-shot--${pos}`}>
              {(() => { const Art = GAME_ART[id]; return <Art className="absolute inset-0 h-full w-full" />; })()}
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/5 to-transparent" />
              {pos === 'b' && <span className="absolute bottom-3 left-3 right-3 font-display text-[15px] font-bold leading-tight text-white drop-shadow sm:text-[18px]">{L(GAMES[id].name)}</span>}
            </div>
          ))}
          <span className="gm-chip absolute -left-2 top-[4%] z-10 inline-flex items-center gap-2 rounded-2xl border border-white/70 bg-white/90 px-3.5 py-2 text-[12.5px] font-bold text-ink shadow-xl backdrop-blur"><Sparkles size={15} className="text-amber-500" />{T('নতুনদের সেরা শুরু', 'Best first game')}</span>
          <span className="gm-chip absolute -right-1 bottom-[8%] z-10 inline-flex items-center gap-2 rounded-2xl border border-white/70 bg-white/90 px-3.5 py-2 text-[12.5px] font-bold text-ink shadow-xl backdrop-blur [animation-delay:-3s]"><Users size={15} className="text-primary-700" />{T('৭ বিভাগের ৭ কৃষক', '7 farmers, 7 divisions')}</span>
        </div>
      </header>

      <section className="mt-14 sm:mt-20" aria-labelledby="games-start">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-primary-50 text-primary-800 ring-1 ring-primary-100"><Swords size={20} /></span>
            <div>
              <h2 id="games-start" className="font-display text-[24px] font-bold tracking-tight sm:text-[28px]">{T('কোথা থেকে শুরু করবেন?', 'Where to start?')}</h2>
              <p className="text-[14px] text-ink/60">{T('ক্রমে সাজানো: আগে ছোট খেলা, তারপর বড়টি, আর শেষেরটি শিশুদের জন্য।', 'In order: the short game first, then the long one, and the last is for children.')}</p>
            </div>
          </div>
        </div>

        <ol className="grid gap-5 md:grid-cols-3">
          {START_HERE.map(({ game, why }, i) => {
            const g = GAMES[game], d = DETAILS[game], Icon = d.icon;
            return (
              <li key={game} className="h-full">
                <Link to={g.to} style={{ '--gm-glow': d.glow }} className="gm-card group relative flex h-full flex-col overflow-hidden rounded-[26px] border border-primary-100 bg-white shadow-[0_18px_44px_-32px_rgba(25,65,30,.45)] transition duration-500 hover:-translate-y-1.5 hover:border-transparent hover:shadow-[0_34px_64px_-30px_var(--gm-glow)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary-200">
                  <div className="gm-cover relative aspect-[16/10] overflow-hidden">
                    {(() => { const Art = GAME_ART[game]; return <Art className="absolute inset-0 h-full w-full transition-transform duration-[1100ms] group-hover:scale-[1.05]" />; })()}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/25 via-black/0 to-black/10" />
                    <div className="gm-shine pointer-events-none absolute inset-0" />
                    <span className="absolute left-4 top-4 grid h-9 w-9 place-items-center rounded-full bg-white/95 font-display text-[15px] font-bold text-ink shadow-lg">{T(['১', '২', '৩'][i], String(i + 1))}</span>
                    <span className="absolute right-4 top-4 rounded-full bg-black/45 px-3 py-1 text-[12px] font-semibold text-white backdrop-blur">{L(g.audience)}</span>
                  </div>
                  <div className="relative flex flex-1 flex-col px-5 pb-5 pt-9">
                    <span className={`absolute -top-7 left-5 grid h-14 w-14 place-items-center rounded-[18px] bg-gradient-to-br ${d.tint} text-white shadow-xl ring-4 ring-white transition-transform duration-500 group-hover:rotate-[-6deg] group-hover:scale-105`}><Icon size={24} /></span>
                    <span className="text-[13px] font-semibold text-primary-700">{L(why)}</span>
                    <span className="mt-1 font-display text-[22px] font-bold leading-tight tracking-tight text-ink">{L(g.name)}</span>
                    <span className="mt-1 text-[13px] font-medium text-ink/50">{L(g.kind)}</span>
                    <span className="mt-3 text-[14.5px] leading-6 text-ink/70">{L(d.does)}</span>
                    <span className="mt-auto pt-5"><span className="flex items-center justify-between gap-3 border-t border-primary-50 pt-4">
                      <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink/65"><Clock3 size={14} className="text-primary-700" />{L(g.time)}</span>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-800 px-4 py-2 text-[13.5px] font-semibold text-white transition group-hover:bg-primary-900">{T('খেলুন', 'Play')}<ArrowRight size={15} className="transition-transform group-hover:translate-x-1" /></span>
                    </span></span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ol>

        <div className="mt-10">
          <AgroQuizCard />
        </div>
      </section>
    </main>
  );
}
