// Team & field proof (/team): the people who made Agros first, then the people who have seen it in the field, each
// group coming out of a blur as it scrolls in. Data and its rules: src/data/team.js (no contact details, no invented
// people; empty places stay empty until someone real joins).
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { BadgeCheck, Ear, FileText, Hammer, Link2, Smartphone, Hand, GraduationCap, Landmark, Leaf, Snowflake, Truck, UserPlus, Users } from 'lucide-react';
import { useStore } from '../../store';
import { TEAM, LETTER, CIRCLES, JOURNEY } from '../../data/team';
import { PROJECT_NAME, PROJECT_TEAM } from '../../config/brand';
import { BotanicalSprig } from '../../components/art/AgrosArt';
import { scrollToEl } from '../../components/Motion';

const base = import.meta.env.BASE_URL || '/';
const src = (p) => `${base}${p}`;
const ICON = { officers: Landmark, faculty: GraduationCap, farmers: Leaf, supply: Snowflake };

// Adds `is-in` once the element is on screen; everything shows at once when motion is reduced.
function useReveal(threshold = 0) {
  const ref = useRef(null);
  const [inView, setIn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (typeof IntersectionObserver === 'undefined' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setIn(true);
      return undefined;
    }
    if (el.getBoundingClientRect().top < window.innerHeight * 1.15) {
      setIn(true);
      return undefined;
    }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setIn(true); io.disconnect(); } }, { threshold, rootMargin: '20% 0px 20% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [threshold]);
  return [ref, inView];
}

function Reveal({ as: Tag = 'div', delay = 0, className = '', children, ...rest }) {
  const [ref, on] = useReveal();
  return (
    <Tag ref={ref} className={`tp-reveal ${on ? 'is-in' : ''} ${className}`} style={{ '--d': `${delay}ms` }} {...rest}>
      {children}
    </Tag>
  );
}

function fmtDate(iso, lang) {
  return new Date(`${iso}T00:00:00`).toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

function LeadSpotlight({ p, L, T }) {
  return (
    <Reveal delay={40} className="mb-5 grid overflow-hidden rounded-[28px] bg-primary-950 shadow-xl ring-1 ring-white/10 lg:grid-cols-[1.35fr_1fr]">
      <div className="group relative overflow-hidden bg-slate-200">
        <img
          src={src(p.photo)}
          alt={p.name ? L(p.name) : T('দলনেতা', 'Team leader')}
          loading="eager"
          decoding="async"
          className="tp-photo aspect-[3/2] h-full w-full object-cover object-[50%_18%]"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-transparent to-primary-950/25 hidden lg:block" />
      </div>
      <div className="flex flex-col justify-center bg-gradient-to-br from-primary-950 via-primary-900 to-primary-950 p-6 sm:p-8 text-white">
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-paddy-300 px-3 py-1 text-[11.5px] font-bold text-primary-950 shadow-xs">
          <BadgeCheck className="size-3.5" />{T('দলনেতা', 'Team leader')}
        </span>
        <h3 className="mt-3 font-display text-[28px] font-bold leading-tight sm:text-[34px]">
          {L(p.name)}
        </h3>
        {p.nameNote && <p className="mt-1.5 text-[13px] leading-5 text-paddy-100/85">{L(p.nameNote)}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          {p.roles.filter((r) => r.en !== 'Team leader').map((r) => (
            <span key={r.en} className="rounded-full bg-white/12 px-3 py-1 text-[12.5px] font-semibold text-white ring-1 ring-white/15 backdrop-blur">
              {L(r)}
            </span>
          ))}
        </div>
      </div>
    </Reveal>
  );
}

function MemberCard({ p, i, L, T }) {
  return (
    <Reveal delay={i * 90} className="group relative overflow-hidden rounded-3xl bg-primary-950 shadow-xl ring-1 ring-white/10">
      <img
        src={src(p.photo)}
        alt={p.name ? L(p.name) : T('দলের সদস্য', 'Team member')}
        loading={i < 2 ? 'eager' : 'lazy'}
        decoding="async"
        className="tp-photo aspect-[4/5] h-full w-full object-cover object-[50%_20%]"
      />
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_top,rgba(5,25,14,0.9)_0%,rgba(5,25,14,0.52)_24%,rgba(5,25,14,0)_46%)]" />
      <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
        <h3 className="font-display text-[19px] font-bold leading-tight text-white drop-shadow-xs">
          {p.name ? L(p.name) : <span className="text-white/85">{T('নাম যুক্ত হবে', 'Name to be added')}</span>}
        </h3>
        {p.place && <p className="mt-0.5 text-[12.5px] font-semibold text-paddy-300 drop-shadow-xs">{L(p.place)}</p>}
        <div className="mt-2 flex flex-wrap gap-1.5">
          {p.roles.map((r) => (
            <span key={r.en} className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11.5px] font-medium text-white backdrop-blur-sm ring-1 ring-white/10">{L(r)}</span>
          ))}
        </div>
      </div>
    </Reveal>
  );
}

function OpenSlot({ i, T, kind }) {
  const Icon = kind === 'supply' ? (i % 2 ? Truck : Snowflake) : UserPlus;
  return (
    <Reveal delay={200 + i * 90} className="tp-slot flex min-h-[132px] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line bg-white/50 p-4 text-center">
      <span className="grid size-11 place-items-center rounded-full bg-canvas text-muted"><Icon className="size-5" /></span>
      <span className="text-[12.5px] font-semibold text-muted">{T('খালি জায়গা', 'Open place')}</span>
      <span className="text-[11.5px] text-muted/80">{T('শীঘ্রই যুক্ত হবে', 'Joining soon')}</span>
    </Reveal>
  );
}

function Circle({ c, idx, L, T }) {
  const Icon = ICON[c.id] || Users;
  const isPortraitPhoto = c.photo?.aspect === '3/4';
  return (
    <Reveal as="section" className="tp-circle scroll-mt-24 rounded-[28px] border border-line bg-white/80 p-5 shadow-sm backdrop-blur sm:p-7" id={`circle-${c.id}`}>
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-primary-800 text-paddy-300"><Icon className="size-5" /></span>
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-primary-700">{T(`ধাপ ${idx + 2}`, `Circle ${idx + 2}`)}</p>
          <h2 className="font-display text-[22px] font-bold text-ink">{L(c.title)}</h2>
          <p className="mt-1 text-[14px] leading-6 text-muted">{L(c.blurb)}</p>
        </div>
      </div>

      {c.photos && (
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {c.photos.map((ph, i) => (
            <Reveal as="figure" key={ph.src} delay={100 + i * 90} className="group overflow-hidden rounded-2xl bg-canvas ring-1 ring-border/70">
              <div className="overflow-hidden"><img src={src(ph.src)} alt={L(ph.caption)} loading="lazy" decoding="async" className="tp-photo aspect-[4/5] w-full object-cover object-[50%_18%]" /></div>
              <figcaption className="px-3 py-2 text-[11.5px] leading-4 text-muted">{L(ph.caption)}</figcaption>
            </Reveal>
          ))}
        </div>
      )}
      {(c.photo || c.people.length > 0) && (
      <div className={`mt-5 grid items-start gap-5 ${c.photo ? (isPortraitPhoto ? 'lg:grid-cols-[0.85fr_1.15fr]' : 'lg:grid-cols-[1.25fr_1fr]') : ''}`}>
        {c.photo && (
          <figure className={`group overflow-hidden rounded-2xl bg-canvas ring-1 ring-border/70 ${isPortraitPhoto ? 'mx-auto w-full max-w-[420px] lg:max-w-none' : ''}`}>
            <img src={src(c.photo.src)} alt={L(c.photo.caption)} loading="lazy" decoding="async"
              className={`tp-photo w-full object-cover ${isPortraitPhoto ? 'aspect-[3/4] object-[50%_20%]' : 'aspect-[4/3] object-[50%_25%]'}`} />
            <figcaption className="px-3.5 py-2.5 text-[12.5px] text-muted">{L(c.photo.caption)}</figcaption>
          </figure>
        )}
        {c.people.length > 0 && (
        <div className={`grid content-start gap-3 sm:grid-cols-2 ${c.photo ? 'lg:grid-cols-1' : 'lg:grid-cols-2'}`}>
          {c.people.map((p, i) => (
            <Reveal key={p.id} delay={120 + i * 90} className="rounded-2xl bg-gradient-to-br from-primary-50 to-paddy-50 p-4 ring-1 ring-primary-100">
              <p className="flex items-center gap-1.5 font-display text-[17px] font-bold text-ink"><BadgeCheck className="size-4 text-primary-700" />{L(p.name)}</p>
              {p.roles.map((r) => <p key={r.en} className="mt-0.5 text-[13px] leading-5 text-muted">{L(r)}</p>)}
              {p.source && <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-primary-800 ring-1 ring-primary-100"><FileText className="size-3" />{L(p.source)}</p>}
            </Reveal>
          ))}
          {c.stamp && (
            <Reveal as="figure" delay={210} className="group overflow-hidden rounded-2xl bg-white ring-1 ring-border/80 shadow-xs">
              <div className="overflow-hidden bg-[#f7f7f3] p-2">
                <img src={src(c.stamp.src)} alt={L(c.stamp.caption)} loading="lazy" decoding="async" className="tp-photo mx-auto max-h-[260px] w-full rounded-xl object-contain" />
              </div>
              <figcaption className="border-t border-border/60 bg-canvas/70 px-3.5 py-2 text-[12px] font-medium text-muted">{L(c.stamp.caption)}</figcaption>
            </Reveal>
          )}
        </div>
        )}
      </div>
      )}
    </Reveal>
  );
}

export default function TeamProof() {
  const { T, L, s } = useStore();
  const lang = s?.lang || 'bn';
  const signers = LETTER.signedBy.map((id) => TEAM.find((p) => p.id === id)).filter(Boolean);
  return (
    <div className="tp-page pb-16">
      <style>{`
        .tp-reveal{opacity:0;transform:translateY(12px);transition:opacity .38s cubic-bezier(.2,.7,.2,1) var(--d,0ms),transform .38s cubic-bezier(.2,.7,.2,1) var(--d,0ms)}
        .tp-reveal.is-in{opacity:1;transform:none}
        .tp-photo{transition:transform 1.2s cubic-bezier(.2,.7,.2,1)}
        .group:hover .tp-photo{transform:scale(1.045)}
        .tp-slot{animation:tpPulse 3.2s ease-in-out infinite}
        @keyframes tpPulse{0%,100%{border-color:var(--color-line,#e5e7eb)}50%{border-color:rgba(22,101,52,.35)}}
        .tp-hero-glow{animation:tpGlow 9s ease-in-out infinite alternate}
        @keyframes tpGlow{from{transform:translate(-6%,-4%) scale(1)}to{transform:translate(6%,4%) scale(1.15)}}
        @media (prefers-reduced-motion: reduce){.tp-reveal{opacity:1;filter:none;transform:none;transition:none}.tp-slot,.tp-hero-glow{animation:none}.tp-photo{transition:none}}
      `}</style>

      <header
        className="relative overflow-hidden bg-gradient-to-br from-primary-950 via-primary-800 to-primary-700 px-5 pb-16 pt-32 text-white sm:pt-36"
        style={{ background: 'linear-gradient(135deg, #072611 0%, #134d1e 58%, #166534 100%)', color: '#FFFFFF' }}
      >
        <div className="tp-hero-glow pointer-events-none absolute -right-24 -top-24 size-[420px] rounded-full bg-paddy-300/25 blur-3xl" />
        <div className="relative mx-auto max-w-5xl">
          <Reveal as="p" className="text-[12px] font-bold uppercase tracking-[0.2em] text-paddy-300">{T('দল ও মাঠের প্রমাণ', 'Team & field proof')}</Reveal>
          <Reveal as="h1" delay={80} className="mt-3 max-w-3xl font-display text-[34px] font-bold leading-[1.1] sm:text-[48px]">
            {T(`যাঁরা ${PROJECT_NAME} বানিয়েছেন, আর যাঁরা মাঠে দেখেছেন`, `The people who built ${PROJECT_NAME}, and the people who have seen it in the field`)}
          </Reveal>
          <Reveal as="p" delay={160} className="mt-4 max-w-2xl text-[15px] leading-7 text-white/80">
            {T('প্রথমে দল। তারপর ধাপে ধাপে কৃষি অফিস, শিক্ষক, কৃষক আর সরবরাহ শৃঙ্খলের মানুষ। যাঁরা এখনো যুক্ত হননি, তাঁদের জায়গা খালি রাখা আছে; কোনো নাম বানানো হয়নি।',
              'The team first. Then, circle by circle, the agriculture office, faculty, farmers and the people of the supply chain. Places for those who have not joined yet are kept empty; no name is made up.')}
          </Reveal>
          <Reveal delay={240} className="mt-6 flex flex-wrap gap-2 text-[12.5px] font-semibold">
            {[['team', T('দল', 'Team')], ['journey', T('যেভাবে কাজ করেছি', 'How we worked')], ...CIRCLES.map((c) => [`circle-${c.id}`, L(c.title)])].map(([id, label]) => (
              <button key={id} type="button" onClick={() => scrollToEl(document.getElementById(id))}
                className="rounded-full bg-white/10 px-3 py-1.5 ring-1 ring-white/15 transition hover:bg-white/20">{label}</button>
            ))}
          </Reveal>
        </div>
      </header>

      <div className="mx-auto -mt-8 max-w-5xl px-4 sm:px-5">
        <section id="team" className="scroll-mt-24">
          <Reveal className="relative mb-4 flex items-end justify-between gap-3 overflow-hidden rounded-2xl bg-white/90 px-4 py-3 shadow-sm ring-1 ring-line backdrop-blur">
            <BotanicalSprig className="pointer-events-none absolute -right-4 -top-3 h-20 w-28 opacity-45" tone="green" />
            <div className="relative z-10">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-primary-700">{T('ধাপ ১', 'Circle 1')}</p>
              <h2 className="font-display text-[22px] font-bold text-ink">{T('দল', 'The team')} · <span className="text-primary-800">{PROJECT_TEAM}</span></h2>
            </div>
            <span className="text-[13px] font-semibold text-muted">{T(`${TEAM.length.toLocaleString('bn-BD')} জন`, `${TEAM.length} people`)}</span>
          </Reveal>
          {TEAM.filter((p) => p.lead).map((p) => <LeadSpotlight key={p.id} p={p} L={L} T={T} />)}
          <div className="flex flex-wrap justify-center gap-4">
            {TEAM.filter((p) => !p.lead).map((p, i) => (
              <div key={p.id} className="w-full sm:w-[calc((100%-1rem)/2)] lg:w-[calc((100%-2rem)/3)]">
                <MemberCard p={p} i={i} L={L} T={T} />
              </div>
            ))}
          </div>
          {TEAM.filter((p) => p.note).map((p) => (
            <Reveal key={`${p.id}-note`} delay={140} className="mt-4 rounded-2xl border border-primary-200/80 bg-white/90 p-4 shadow-sm backdrop-blur sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-display text-[16px] font-bold text-ink">{L(p.name)}{p.place ? <span className="ml-2 text-[13px] font-semibold text-primary-700">· {L(p.place)}</span> : null}</p>
                <span className="rounded-full bg-primary-50 px-2.5 py-0.5 text-[11px] font-bold text-primary-800 ring-1 ring-primary-200/70">
                  {T('এনআরবি ও বৈশ্বিক বিস্তার', 'NRB & GLOBAL SCALE')}
                </span>
              </div>
              <p className="mt-1.5 text-[13.5px] leading-6 text-muted">{L(p.note)}</p>
            </Reveal>
          ))}
        </section>

        <section className="mt-12" id="journey">
          <Reveal className="mb-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-primary-700">{T('যেভাবে কাজ করেছি', 'How we worked')}</p>
            <h2 className="font-display text-[22px] font-bold text-ink">{T('আগে মাঠ, তারপর কোড', 'The field first, then the code')}</h2>
          </Reveal>
          <ol className="tp-journey relative grid gap-3 sm:grid-cols-5">
            {JOURNEY.map((j, i) => {
              const Icon = [Ear, Link2, Hammer, Smartphone, Hand][i] || Users;
              return (
                <Reveal as="li" key={j.id} delay={i * 130} className="relative rounded-2xl border border-line bg-white/85 p-4 shadow-sm backdrop-blur">
                  <span className="flex items-center gap-2">
                    <span className="grid size-9 place-items-center rounded-xl bg-primary-800 text-paddy-300"><Icon className="size-4" /></span>
                    <span className="font-display text-[22px] font-bold text-primary-300">{(i + 1).toLocaleString(lang === 'bn' ? 'bn-BD' : 'en')}</span>
                  </span>
                  <p className="mt-2 font-display text-[15.5px] font-bold text-ink">{L(j.title)}</p>
                  <p className="mt-1 text-[13px] leading-5 text-muted">{L(j.text)}</p>
                </Reveal>
              );
            })}
          </ol>
          <p className="mt-2 text-[11.5px] text-muted">{T('দলের নিজের বিবরণ; মাপা গবেষণা নয়।', 'The team’s own account, not a measured study.')}</p>
        </section>

        <Reveal as="section" className="mt-10 rounded-[28px] bg-primary-950 p-5 text-white shadow-xl sm:p-7">
          <div className="flex items-start gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-paddy-300 text-primary-950"><FileText className="size-5" /></span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-paddy-300">{T('লিখিত প্রমাণ', 'On paper')}</p>
              <h2 className="font-display text-[20px] font-bold leading-snug">{L(LETTER.subject)}</h2>
              <p className="mt-1 text-[13.5px] text-white/75">{T('প্রাপক', 'To')}: {L(LETTER.to)}</p>
            </div>
          </div>
          <ol className="mt-5 grid gap-3 sm:grid-cols-3">
            {[
              [LETTER.recommended, T('হাতে লেখা “সুপারিশকৃত”', 'Marked “Recommended” by hand')],
              [LETTER.date, T('চিঠির তারিখ', 'Letter dated')],
              [LETTER.received, T('অফিসে গৃহীত (সিল)', 'Received at the office (stamp)')],
            ].map(([d, label], i) => (
              <Reveal as="li" key={label} delay={120 + i * 120} className="rounded-2xl bg-white/8 p-4 ring-1 ring-white/10">
                <p className="text-[12px] font-semibold text-paddy-300">{label}</p>
                <p className="mt-1 font-display text-[17px] font-bold">{fmtDate(d, lang)}</p>
              </Reveal>
            ))}
          </ol>
          <p className="mt-4 text-[13px] text-white/80">{T('স্বাক্ষর', 'Signed by')}: {signers.map((p) => L(p.name)).join(' · ')}</p>
          <p className="mt-2 text-[12px] leading-5 text-white/60">
            {L(LETTER.promise)} {T('তাই চিঠির ছবি, ফোন নম্বর, ইমেইল আর স্বাক্ষর এই পাতায় দেখানো হয় না।', 'So the letter’s image, phone numbers, emails and signatures are not shown on this page.')}
          </p>
        </Reveal>

        <div className="mt-10 grid gap-8">
          {CIRCLES.map((c, i) => <Circle key={c.id} c={c} idx={i} L={L} T={T} />)}
        </div>

        <Reveal className="mt-10 rounded-[28px] border border-line bg-gradient-to-br from-paddy-50 to-primary-50 p-6 text-center">
          <h2 className="font-display text-[20px] font-bold text-ink">{T('আপনিও যুক্ত হতে চান?', 'Want to be part of it?')}</h2>
          <p className="mx-auto mt-1 max-w-xl text-[14px] leading-6 text-muted">{T('কৃষক, হিমাগার মালিক বা ট্রাক মালিক হিসেবে অ্যাকাউন্ট খুলুন। আপনার অনুমতি ছাড়া এখানে আপনার নাম আসবে না।', 'Open an account as a farmer, cold storage owner or truck owner. Your name will not appear here without your permission.')}</p>
          <Link to="/join" className="mt-4 inline-flex items-center gap-2 rounded-full bg-primary-800 px-5 py-2.5 text-[14px] font-bold text-white shadow hover:bg-primary-700"><UserPlus className="size-4" />{T('অ্যাকাউন্ট খুলুন', 'Create an account')}</Link>
        </Reveal>
      </div>
    </div>
  );
}
