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
.htl-bird{display:inline-flex;align-items:center;vertical-align:middle;margin-left:6px;transform-origin:center;flex-shrink:0;will-change:transform;backface-visibility:visible}
.htl-bird--fwd{animation:htl-turn-fwd .62s cubic-bezier(.37,0,.2,1) forwards}
.htl-bird--back{animation:htl-turn-back .62s cubic-bezier(.37,0,.2,1) forwards}
@keyframes htl-turn-back{0%{transform:translate3d(0,0,0) rotate(0deg) scaleX(1)}32%{transform:translate3d(3px,-3.5px,0) rotate(-9deg) scaleX(.35)}68%{transform:translate3d(1.5px,-4px,0) rotate(6deg) scaleX(-.52)}100%{transform:translate3d(0,0,0) rotate(0deg) scaleX(-1)}}
@keyframes htl-turn-fwd{0%{transform:translate3d(0,0,0) rotate(0deg) scaleX(-1)}32%{transform:translate3d(-3px,-3.5px,0) rotate(9deg) scaleX(-.35)}68%{transform:translate3d(-1.5px,-4px,0) rotate(-6deg) scaleX(.52)}100%{transform:translate3d(0,0,0) rotate(0deg) scaleX(1)}}
.htl-text{transition:opacity .48s cubic-bezier(.4,0,.2,1),color .48s ease}
.htl-text--in{opacity:1}
.htl-text--out{opacity:.78}
.htl-bird-bob{animation:htl-bob 1.45s cubic-bezier(.45,0,.55,1) infinite}
.htl-bird-bob--rest{animation:htl-rest 2.4s ease-in-out infinite}
.htl-doyel{width:52px;height:26px;position:relative;display:block}
.htl-doyel i{position:absolute;left:-6px;top:-22px;width:64px;height:62.6px;background-size:2400% 100%;filter:drop-shadow(0 1.5px 2.5px rgba(13,38,20,.24));animation:htl-beat .52s steps(24) infinite}
.htl-doyel--rest i{animation-duration:.72s}
@keyframes htl-beat{from{background-position:0 0}to{background-position:104.3478% 0}}
@keyframes htl-bob{0%,100%{transform:translateY(-1.5px) rotate(-2.4deg)}50%{transform:translateY(1.5px) rotate(2.1deg)}}
@keyframes htl-rest{0%,100%{transform:translateY(0) rotate(0deg)}50%{transform:translateY(-1.4px) rotate(-1.8deg)}}
@media (prefers-reduced-motion:reduce){.htl-bird,.htl-bird-bob,.htl-bird-bob--rest,.htl-doyel i{animation:none!important;transition:none!important}}
`;

// The doyel (দোয়েল) is a 3D bird built feather by feather and rendered to one wing beat of 24 frames in a row:
// scripts/build/doyel.py, `npm run paddy:crew -- --only doyelfly`. The one in the footer landscape is the same bird.
const BEAT = `url("${import.meta.env.BASE_URL}art/paddy/doyel-beat.webp")`;

function DoyelCaret({ deleting, resting }) {
  return (
    <span aria-hidden="true" className={`htl-bird ${deleting ? 'htl-bird--back' : 'htl-bird--fwd'}`}>
      <span className={resting ? 'htl-bird-bob--rest' : 'htl-bird-bob'}>
        <span className={`htl-doyel ${resting ? 'htl-doyel--rest' : ''}`}><i style={{ backgroundImage: BEAT }} /></span>
      </span>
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
    const len = target.length || 1;
    const progress = text.length / len;
    // Gentle ease-in/out pacing: calmer at take-off and landing, steady moderate cruise in the middle.
    const edgeSlow = progress < 0.14 || progress > 0.86 ? 1.28 : 1;
    const lastCh = deleting ? target[text.length] : text[text.length - 1];
    const punctPause = lastCh === ',' || lastCh === '—' || lastCh === ':' ? 85 : 0;
    let delay = Math.round((deleting ? 40 : 66) * edgeSlow) + punctPause;
    if (!deleting && text === target) delay = 1650;
    if (deleting && text === '') delay = 520;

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
