import { useEffect, useState } from 'react';
import { useStore } from '../../store';

const PHRASES = {
  // What a farmer or officer gets from the app, each one a feature that exists (plan, Today, triage, the glut step).
  en: [
    'What to sow, and the best week to sow it',
    'Watering days for the next two weeks',
    'A heat warning before Boro flowers',
    'The river against its own record since 1997',
    'Price-drop risk before you harvest',
    'An officer reads every office message before it goes out',
    'Sell as one co-op lot, paid by grade and weight',
  ],
  bn: [
    'কী বুনবেন, কোন সপ্তাহে বুনবেন',
    'আগামী দুই সপ্তাহে কবে সেচ দেবেন',
    'বোরোতে ফুল আসার আগে গরমের সতর্কতা',
    '১৯৯৭ থেকে নদীর নিজের হিসাবের সঙ্গে আজকের প্রবাহ',
    'ফসল তোলার আগে দাম পড়ার ঝুঁকি',
    'অফিসের প্রতিটি বার্তা কৃষি অফিসার পড়ে তবেই যায়',
    'সমিতির এক লটে বিক্রি, গ্রেড ও ওজন অনুযায়ী টাকা',
  ],
};

const BIRD_CSS = `
.htl-bird{display:inline-flex;align-items:center;vertical-align:middle;margin-left:3px;transition:transform .24s cubic-bezier(.34,1.56,.64,1);transform-origin:center}
.htl-bird--back{transform:scaleX(-1)}
.htl-bird-bob{animation:htl-bob .48s ease-in-out infinite}
.htl-bird-bob--rest{animation:htl-rest 1.6s ease-in-out infinite}
.htl-wing{transform-box:fill-box;transform-origin:75% 85%;animation:htl-flap .3s ease-in-out infinite}
.htl-wing--rest{transform-box:fill-box;transform-origin:75% 85%;animation:htl-flap-slow 2.2s ease-in-out infinite}
.htl-wing-back{transform-box:fill-box;transform-origin:75% 85%;animation:htl-flap-back .3s ease-in-out infinite}
.htl-wing-back--rest{animation:none;opacity:.45}
@keyframes htl-bob{0%,100%{transform:translateY(-1.5px) rotate(-4deg)}50%{transform:translateY(1.8px) rotate(3deg)}}
@keyframes htl-rest{0%,100%{transform:translateY(0) rotate(0deg)}50%{transform:translateY(-1px) rotate(-2deg)}}
@keyframes htl-flap{0%,100%{transform:rotate(14deg) scaleY(1)}50%{transform:rotate(-34deg) scaleY(-.68)}}
@keyframes htl-flap-back{0%,100%{transform:rotate(6deg) scaleY(.92)}50%{transform:rotate(-26deg) scaleY(-.6)}}
@keyframes htl-flap-slow{0%,86%,100%{transform:rotate(0deg)}93%{transform:rotate(-18deg)}}
@media (prefers-reduced-motion:reduce){.htl-bird,.htl-bird-bob,.htl-bird-bob--rest,.htl-wing,.htl-wing--rest,.htl-wing-back{animation:none!important;transition:none!important}}
`;

function DoyelCaret({ deleting, resting }) {
  return (
    <span
      aria-hidden="true"
      className={`htl-bird ${deleting ? 'htl-bird--back' : ''}`}
    >
      <svg
        viewBox="-14 -14 32 24"
        width="22"
        height="17"
        className={`overflow-visible drop-shadow-[0_1px_3px_rgba(13,38,20,0.28)] ${resting ? 'htl-bird-bob--rest' : 'htl-bird-bob'}`}
      >
        {/* Subtle trailing motion glow when actively flying */}
        {!resting && (
          <ellipse cx="-8" cy="1" rx="6" ry="2.2" fill={deleting ? '#e8593a' : '#2f855a'} opacity=".18" />
        )}
        {/* Far wing */}
        <path
          className={resting ? 'htl-wing-back--rest' : 'htl-wing-back'}
          d="M-1 -1 Q-5 -9 -11 -7 Q-7 -2 -1 1 Z"
          fill="#1b4332"
          opacity=".75"
        />
        {/* Doyel body: sleek dark-emerald/charcoal back & crisp white breast */}
        <path
          d="M-10 1.2 Q-6 -2 -1 -1.8 Q4 -2.8 8.5 -1.8 L13.2 -0.6 L8.8 1.2 Q4.5 3.6 -2.5 2.8 Q-7.5 3.2 -12.5 4.8 L-10.2 1.6 Z"
          fill="#0d2614"
        />
        {/* Classic white doyel belly stripe */}
        <path d="M-4 1.6 Q1 3.4 7.5 1.2 Q2 1.8 -4 1.6 Z" fill="#ffffff" />
        {/* Warm golden-coral beak & bright eye */}
        <path d="M9.6 -1.1 L13.6 -0.6 L9.5 0.3 Z" fill="#e8593a" />
        <circle cx="7.4" cy="-1.2" r=".85" fill="#ffffff" />
        <circle cx="7.65" cy="-1.2" r=".48" fill="#0d2614" />
        {/* Near articulated wing with white doyel wing-bar */}
        <path
          className={resting ? 'htl-wing--rest' : 'htl-wing'}
          d="M0 0.4 Q-2.2 -8.2 -10 -10.8 Q-8.4 -4.4 -3.8 -1.2 Q-1.8 0 0 1.3 Z"
          fill="#15382b"
        />
        <path
          className={resting ? 'htl-wing--rest' : 'htl-wing'}
          d="M-1.5 -0.2 Q-4 -4 -7 -5.2"
          fill="none"
          stroke="#ffffff"
          strokeWidth=".95"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}

/**
 * HeroTypedLine: types and erases, one at a time, what Agros tells a farmer or officer, led by a flying doyel bird.
 * Flying forward reveals the text; flying back tucks the text away.
 */
export default function HeroTypedLine() {
  const { s } = useStore();
  const lang = s.lang === 'bn' ? 'bn' : 'en';
  const list = PHRASES[lang];
  const [idx, setIdx] = useState(0);
  const [text, setText] = useState(() => list[0]);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setIdx(0);
    setText(list[0]);
    setDeleting(false);
  }, [lang]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      setText(list[0]);
      return undefined;
    }
    const target = list[idx % list.length];
    let delay = deleting ? 28 : 52;
    if (!deleting && text === target) delay = 2200;
    if (deleting && text === '') delay = 280;

    const t = setTimeout(() => {
      if (!deleting && text === target) {
        setDeleting(true);
      } else if (deleting && text === '') {
        setDeleting(false);
        setIdx((i) => (i + 1) % list.length);
      } else if (deleting) {
        setText(target.slice(0, text.length - 1));
      } else {
        setText(target.slice(0, text.length + 1));
      }
    }, delay);
    return () => clearTimeout(t);
  }, [text, deleting, idx, list]);

  const target = list[idx % list.length];
  const resting = (!deleting && text === target) || (deleting && text === '');

  return (
    <div className="font-macos mt-4 inline-flex max-w-full items-center gap-2.5 rounded-full border border-white/65 bg-white/72 px-3.5 py-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_6px_18px_-8px_rgba(13,38,20,.16)] backdrop-blur-xl">
      <style>{BIRD_CSS}</style>
      <span className="relative flex h-2 w-2 shrink-0">
        <span className="ag-ping absolute inline-flex h-full w-full rounded-full bg-coral-400" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-coral-500" />
      </span>
      <span className="shrink-0 text-[11.5px] font-semibold uppercase tracking-[0.04em] text-coral-600 [text-shadow:0_0_12px_rgba(232,89,58,0.34)]">
        {lang === 'bn' ? 'এগ্রোস জানায়' : 'Agros tells you'}
      </span>
      <span className="inline-flex min-w-0 items-center truncate text-[14.5px] font-medium tracking-[-0.011em] text-primary-950 [text-shadow:0_0_12px_rgba(19,38,27,0.16)] sm:text-[15px]">
        <span className="truncate">{text}</span>
        <DoyelCaret deleting={deleting} resting={resting} />
      </span>
    </div>
  );
}
