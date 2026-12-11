import { ArrowRight, Baby, Clock3, Gamepad2, Globe2, Swords } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useStore } from '../../store';
import { GAMES, START_HERE } from '../../data/games';
import usePageMeta from '../../components/usePageMeta';

const DETAILS = {
  play: {
    icon: Swords,
    tint: 'from-amber-500 to-orange-700',
  },
  farm: {
    icon: Gamepad2,
    tint: 'from-emerald-500 to-teal-800',
  },
  kids: {
    icon: Baby,
    tint: 'from-sky-500 to-indigo-700',
  },
};

export default function Games() {
  const { T, L } = useStore();
  usePageMeta(T('খেলে শিখুন', 'Learn by playing'), T('তিনটি কৃষি-শেখার খেলা: মৌসুমের সিদ্ধান্ত, ৩D খামার আর শিশুদের স্বপ্ন-অভিযান।', 'Three farming games: season decisions, a 3D farm, and a dream adventure for children.'));

  return (
    <main id="main" className="page-shell pb-16 pt-[calc(var(--ag-bar-h,0px)+96px)] sm:pt-[calc(var(--ag-bar-h,0px)+112px)]">
      <header className="max-w-4xl" data-reveal>
        <span className="glass-pill inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[13px] font-semibold text-primary-800"><Globe2 size={16} />{T('খেলে মাঠ শিখুন', 'Learn the field by playing')}</span>
        <h1 className="mt-4 max-w-4xl text-[clamp(2.8rem,5.2vw,5rem)] font-semibold leading-[1.02] tracking-[-.055em]">{T('খেলে শিখুন', 'Learn the field')}<br /><span className="text-primary-700">{T('মাঠের কথা।', 'by playing.')}</span></h1>
        <p className="mt-4 max-w-2xl text-[16px] leading-7 text-ink/65 sm:text-[18px] sm:leading-7">{T('তিনটি খেলা, তিনভাবে শেখা: প্রথমে ছোট সিদ্ধান্তের খেলা, তারপর পুরো ৩D খামার, আর শিশুদের জন্য তারার স্বপ্ন-অভিযান।', 'Three games, three ways to learn: start with a short decision game, step into the full 3D farm, or explore Tara’s dream adventure with a child.')}</p>
      </header>

      <section className="mt-8 rounded-[26px] border border-primary-100 bg-white/85 p-3 shadow-[0_18px_50px_-34px_rgba(25,65,30,.3)] backdrop-blur-xl sm:mt-10 sm:p-5" aria-labelledby="games-start">
        <div className="mb-4 flex items-center gap-3 px-1 sm:px-2"><span className="grid h-9 w-9 place-items-center rounded-xl bg-primary-50 text-primary-800"><Swords size={18} /></span><h2 id="games-start" className="text-[20px] font-bold tracking-tight sm:text-[22px]">{T('কোথা থেকে শুরু করবেন?', 'Where to start?')}</h2></div>
        <div className="grid gap-3 lg:grid-cols-3">
          {START_HERE.map(({ game, why }) => {
            const g = GAMES[game], d = DETAILS[game], Icon = d.icon;
            return (
              <Link key={game} to={g.to} className="group flex min-h-[142px] items-center gap-3 rounded-[20px] border border-primary-100 bg-gradient-to-br from-[#f8faf6] to-white p-4 transition duration-300 hover:-translate-y-1 hover:border-primary-300 hover:shadow-[0_20px_42px_-28px_rgba(28,80,35,.4)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary-200 sm:p-5">
                <span className={`grid h-14 w-14 shrink-0 place-items-center rounded-[17px] bg-gradient-to-br ${d.tint} text-white shadow-lg shadow-primary-950/10 transition-transform group-hover:rotate-[-4deg] group-hover:scale-105`}><Icon size={24} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-semibold leading-5 text-ink/60">{L(why)}</span>
                  <span className="mt-1 block font-display text-[19px] font-bold leading-tight tracking-tight text-ink sm:text-[21px]">{L(g.name)}</span>
                  <span className="mt-2 inline-flex items-center gap-1.5 text-[13px] font-semibold text-primary-800"><Clock3 size={14} />{L(g.time)}</span>
                </span>
                <ArrowRight size={19} className="shrink-0 text-primary-700 transition-transform group-hover:translate-x-1" />
                <span className="sr-only">{T('খেলা খুলুন', 'Open game')}</span>
              </Link>
            );
          })}
        </div>

      </section>
    </main>
  );
}
