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
.htl-bird{display:inline-flex;align-items:center;vertical-align:middle;margin-left:5px;transform-origin:center;flex-shrink:0;will-change:transform;backface-visibility:visible}
.htl-bird--fwd{animation:htl-turn-fwd .38s cubic-bezier(.22,1,.36,1) forwards}
.htl-bird--back{animation:htl-turn-back .38s cubic-bezier(.22,1,.36,1) forwards}
@keyframes htl-turn-back{0%{transform:translate3d(0,0,0) rotate(0deg) scaleX(1)}30%{transform:translate3d(4px,-5px,0) rotate(-14deg) scaleX(.32)}60%{transform:translate3d(2px,-6px,0) rotate(10deg) scaleX(-.48)}100%{transform:translate3d(0,0,0) rotate(0deg) scaleX(-1)}}
@keyframes htl-turn-fwd{0%{transform:translate3d(0,0,0) rotate(0deg) scaleX(-1)}30%{transform:translate3d(-4px,-5px,0) rotate(14deg) scaleX(-.32)}60%{transform:translate3d(-2px,-6px,0) rotate(-10deg) scaleX(.48)}100%{transform:translate3d(0,0,0) rotate(0deg) scaleX(1)}}
.htl-text{transition:opacity .32s ease,color .32s ease}
.htl-text--in{opacity:1}
.htl-text--out{opacity:.68}
.htl-bird-bob{animation:htl-bob .46s cubic-bezier(.42,0,.58,1) infinite}
.htl-bird-bob--rest{animation:htl-rest 1.7s ease-in-out infinite}
.htl-wing{transform-box:fill-box;transform-origin:80% 82%;animation:htl-flap .32s cubic-bezier(.37,0,.63,1) infinite}
.htl-wing--rest{transform-box:fill-box;transform-origin:80% 82%;animation:htl-flap .48s cubic-bezier(.37,0,.63,1) infinite}
.htl-wing-back{transform-box:fill-box;transform-origin:80% 82%;animation:htl-flap-back .32s cubic-bezier(.37,0,.63,1) infinite}
.htl-wing-back--rest{transform-box:fill-box;transform-origin:80% 82%;animation:htl-flap-back .48s cubic-bezier(.37,0,.63,1) infinite;opacity:.72}
.htl-tail{transform-box:fill-box;transform-origin:92% 48%;animation:htl-tail-flick .64s ease-in-out infinite}
.htl-tail--rest{transform-box:fill-box;transform-origin:92% 48%;animation:htl-tail-rest 2.4s ease-in-out infinite}
.htl-eye{transform-box:fill-box;transform-origin:center;animation:htl-blink 4.6s ease-in-out infinite}
.htl-puff{animation:htl-puff .65s ease-out infinite}
@keyframes htl-bob{0%,100%{transform:translateY(-1.8px) rotate(-5deg)}50%{transform:translateY(2px) rotate(4deg)}}
@keyframes htl-rest{0%,100%{transform:translateY(0) rotate(0deg)}50%{transform:translateY(-1.2px) rotate(-2.5deg)}}
@keyframes htl-flap{0%,100%{transform:rotate(18deg) scaleY(1)}45%{transform:rotate(-38deg) scaleY(-.72)}70%{transform:rotate(-20deg) scaleY(-.35)}}
@keyframes htl-flap-back{0%,100%{transform:rotate(8deg) scaleY(.9)}45%{transform:rotate(-30deg) scaleY(-.65)}70%{transform:rotate(-14deg) scaleY(-.28)}}
@keyframes htl-flap-slow{0%,84%,100%{transform:rotate(0deg)}92%{transform:rotate(-22deg)}}
@keyframes htl-tail-flick{0%,100%{transform:rotate(-8deg)}50%{transform:rotate(12deg)}}
@keyframes htl-tail-rest{0%,70%,100%{transform:rotate(-4deg)}82%{transform:rotate(14deg)}}
@keyframes htl-blink{0%,92%,100%{transform:scaleY(1)}95%{transform:scaleY(.1)}}
@keyframes htl-puff{0%{opacity:.55;transform:translateX(0) scale(.6)}100%{opacity:0;transform:translateX(-8px) scale(1.4)}}
@media (prefers-reduced-motion:reduce){.htl-bird,.htl-bird-bob,.htl-bird-bob--rest,.htl-wing,.htl-wing--rest,.htl-wing-back,.htl-tail,.htl-tail--rest,.htl-eye,.htl-puff{animation:none!important;transition:none!important}}
`;

function DoyelCaret({ deleting, resting }) {
  return (
    <span
      aria-hidden="true"
      className={`htl-bird ${deleting ? 'htl-bird--back' : 'htl-bird--fwd'}`}
    >
      <svg
        viewBox="-17 -15 36 27"
        width="32"
        height="24"
        className={`overflow-visible drop-shadow-[0_1.5px_3.5px_rgba(13,38,20,0.28)] ${resting ? 'htl-bird-bob--rest' : 'htl-bird-bob'}`}
      >
        <defs>
          <linearGradient id="htl-doyel-back" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#061a12" />
            <stop offset="48%" stopColor="#145339" />
            <stop offset="100%" stopColor="#091f16" />
          </linearGradient>
          <linearGradient id="htl-doyel-wing" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#0a2419" />
            <stop offset="65%" stopColor="#1b4332" />
            <stop offset="100%" stopColor="#071710" />
          </linearGradient>
        </defs>

        {/* Delicate trailing breeze puffs while flying */}
        {!resting && (
          <g>
            <circle className="htl-puff" cx="-10" cy="0.5" r="2.2" fill={deleting ? '#e8593a' : '#2f855a'} opacity=".3" />
            <circle className="htl-puff" style={{ animationDelay: '.28s' }} cx="-12.5" cy="2.5" r="1.5" fill={deleting ? '#f4a261' : '#52b788'} opacity=".25" />
          </g>
        )}

        {/* Cocked expressive doyel tail with white outer feathers */}
        <g className={resting ? 'htl-tail--rest' : 'htl-tail'}>
          <path d="M-8.5 1.2 L-16.5 -1.6 L-15.2 0.8 L-17.2 2.4 L-9 2.6 Z" fill="#0b2016" />
          <path d="M-9.5 1.9 L-16.6 1.8 L-15.6 3.1 L-9 2.8 Z" fill="#f8fafc" opacity=".92" />
        </g>

        {/* Far articulated wing */}
        <path
          className={resting ? 'htl-wing-back--rest' : 'htl-wing-back'}
          d="M-0.5 -1 Q-4 -9.5 -11.5 -8.5 Q-9 -3.2 -4.2 -0.8 Q-2 0 -0.5 0.9 Z"
          fill="#1f4d3a"
          opacity=".78"
        />

        {/* Tucked tiny feet (visible slightly lower when resting) */}
        <path
          d={resting ? 'M-1.5 3.6 L-2.4 5.8 M-2.4 5.8 L-1 6.1 M1.2 3.5 L0.6 5.8 M0.6 5.8 L2 6.1' : 'M-2.2 3.4 L-4.5 4.8 M-0.5 3.5 L-2.5 5'}
          stroke="#4a3728"
          strokeWidth=".85"
          strokeLinecap="round"
          fill="none"
        />

        {/* Streamlined glossy body & rounded head */}
        <path
          d="M-9.8 1.5 Q-6.5 -2.2 -1 -2.2 Q3.5 -3.6 7.8 -2.8 Q10.8 -2.2 11.4 0.1 Q11.8 1.6 9.5 2.4 Q5 4.6 -2.2 3.4 Q-6.8 3.6 -9.8 1.5 Z"
          fill="url(#htl-doyel-back)"
        />
        {/* Iridescent crown/neck sheen */}
        <path d="M1.5 -2.6 Q5 -3.5 8.5 -2.2" fill="none" stroke="#52b788" strokeWidth=".65" opacity=".45" strokeLinecap="round" />

        {/* Signature crisp white doyel belly & breast */}
        <path
          d="M-4.8 1.8 Q0.5 4.7 8.4 2.1 Q9.8 1.6 9.2 0.9 Q4.5 2.2 -1.2 1.8 Q-3.2 1.7 -4.8 1.8 Z"
          fill="#ffffff"
        />

        {/* Delicate slightly curved beak */}
        <path d="M10.4 -1.4 L15.2 -0.5 L10.2 0.35 Z" fill="#1e293b" />
        <path d="M10.5 -1.1 L14.6 -0.5" stroke="#f59e0b" strokeWidth=".35" opacity=".7" />

        {/* Bright blinking eye with white catchlight */}
        <g className="htl-eye">
          <circle cx="8.1" cy="-1.25" r="1.15" fill="#071710" />
          <circle cx="8.45" cy="-1.55" r=".38" fill="#ffffff" />
        </g>

        {/* Near sculpted wing with primary feather notches & white doyel wing-bar */}
        <g className={resting ? 'htl-wing--rest' : 'htl-wing'}>
          <path
            d="M1 0.5 Q-1.5 -8.5 -9.8 -12 Q-11.2 -9 -8.8 -6.6 Q-10.2 -5 -7.5 -3.8 Q-5.5 -1.4 -0.4 1.6 Z"
            fill="url(#htl-doyel-wing)"
          />
          {/* White doyel wing-bar */}
          <path
            d="M-0.8 -0.1 Q-3.8 -3.6 -7.6 -5.5"
            fill="none"
            stroke="#ffffff"
            strokeWidth="1.35"
            strokeLinecap="round"
          />
          <path
            d="M-2.2 0.6 Q-5.2 -1.6 -7.8 -2.8"
            fill="none"
            stroke="#6ee7b7"
            strokeWidth=".55"
            opacity=".72"
            strokeLinecap="round"
          />
        </g>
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
    let delay = deleting ? 20 : 42;
    if (!deleting && text === target) delay = 650;
    if (deleting && text === '') delay = 140;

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
      <span className="shrink-0 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-coral-600 [text-shadow:0_0_12px_rgba(232,89,58,0.34)]">
        {lang === 'bn' ? 'মাঠের বার্তা' : 'Field brief'}
      </span>
      <span className="inline-flex min-w-0 items-center text-[14.5px] font-medium tracking-[-0.011em] text-primary-950 [text-shadow:0_0_12px_rgba(19,38,27,0.16)] sm:text-[15px]">
        <span className={`htl-text truncate ${deleting ? 'htl-text--out' : 'htl-text--in'}`}>{text}</span>
        <DoyelCaret deleting={deleting} resting={resting} />
      </span>
    </div>
  );
}
