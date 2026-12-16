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

/**
 * HeroTypedLine: types and erases, one at a time, what Agros tells a farmer or officer, with a blinking caret.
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

  return (
    <div className="font-macos mt-4 inline-flex max-w-full items-center gap-2.5 rounded-full border border-white/65 bg-white/72 px-3.5 py-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_6px_18px_-8px_rgba(13,38,20,.16)] backdrop-blur-xl">
      <span className="relative flex h-2 w-2 shrink-0">
        <span className="ag-ping absolute inline-flex h-full w-full rounded-full bg-coral-400" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-coral-500" />
      </span>
      <span className="shrink-0 text-[11.5px] font-semibold uppercase tracking-[0.04em] text-coral-600 [text-shadow:0_0_12px_rgba(232,89,58,0.34)]">
        {lang === 'bn' ? 'এগ্রোস জানায়' : 'Agros tells you'}
      </span>
      <span className="min-w-0 truncate text-[14.5px] font-medium tracking-[-0.011em] text-primary-950 [text-shadow:0_0_12px_rgba(19,38,27,0.16)] sm:text-[15px]">
        {text}
        <span aria-hidden="true" className="voice-caret inline-block font-semibold text-coral-500 [text-shadow:0_0_10px_rgba(232,89,58,0.55)]">|</span>
      </span>
    </div>
  );
}
