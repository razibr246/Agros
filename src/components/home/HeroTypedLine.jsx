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
    <div className="mt-4 inline-flex max-w-full items-center gap-2.5 rounded-2xl border border-primary-900/10 bg-white/75 px-3.5 py-2 shadow-[inset_0_1px_0_#fff,0_6px_18px_-10px_rgba(13,38,20,.18)] backdrop-blur-md">
      <span className="relative flex h-2 w-2 shrink-0">
        <span className="ag-ping absolute inline-flex h-full w-full rounded-full bg-coral-400" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-coral-500" />
      </span>
      <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-coral-600 shrink-0">
        {lang === 'bn' ? 'এগ্রোস জানায়' : 'Agros tells you'}
      </span>
      <span className="min-w-0 truncate text-[14px] font-semibold text-primary-950 sm:text-[15px]">
        {text}
        <span aria-hidden="true" className="voice-caret inline-block font-bold text-coral-500">|</span>
      </span>
    </div>
  );
}
