// "মাঠের মানুষ" — a 3D third-person farm game. Pick one of the seven sample farmers, one per division of Bangladesh,
// hear their story, drop from satellite height onto their own land, and
// farm a season through heat, pests, a storm with a closing safe zone, and a price crash — with Agros's
// warnings on the phone. The 3D world lives in src/game/three; the rules in src/game/sim.js.
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Music, Gauge, Coins, Droplets, ShoppingBasket, Satellite, Smartphone, Volume2, VolumeX, Hand, Sun, Moon, CloudLightning, Bug, TrendingDown, Star, RotateCcw, Users, Sprout, Check, X, ArrowRight, Sparkles, Info, Pause, Play, LogOut, MapPin, ShieldAlert, Footprints, Keyboard, Globe2, Glasses, View, Camera, SlidersHorizontal, Languages } from 'lucide-react';
import { useStore } from '../../store';
import '../../components/game/farmLoad.css';
import { scrollToTop } from '../../components/Motion';
import { num } from '../../engine/dates';
import { bnOf } from '../../engine/text';
import { REGIONS, FARMER_IDS, BD_IDS, QUESTS, SAT_LAYERS, STEP_LABEL } from '../../game/regions';
import { sliderMods, seasonReport, nextTry } from '../../game/agrovision';
import { FERT, buyFertilizer, fertilize, priceTrend } from '../../game/village';
import { SAVE_KEY, saveState, restoreState } from '../../game/savegame';
import GameHelper from '../../components/chakra/GameHelper';
import ChakraLogo from '../../components/chakra/ChakraLogo';
import { JOBS } from '../../game/helper';
import { SETTINGS_KEY, SETTING_RANGES, DEFAULT_SETTINGS, parseSettings, cleanSetting, isDefault } from '../../game/settings';
import { CAREER_KEY, emptyCareer, recordSeason, rankOf, startPerks, ACHIEVEMENTS, UNLOCKS, RANKS } from '../../game/career';
// the Agros station brings the place's NASA records and the rotation engine: loaded when it is first opened
const FieldStation = lazy(() => import('../../components/game/FieldStation'));
import { PLACES } from '../../game/places';
import { createGame, buy, note, answerQuiz, priceOf, dayOf, isNight, clock, quizOf, canMax, target, ripeAt, LEVELS, agriScorecard } from '../../game/sim';
import { createStage, createPreview, portraits, xrModes, lightGraphics, QUALITY_KEY } from '../../game/three/stage';
import { play, setMuted, startAmbience, stopAmbience, setScene, setMusic } from '../../game/sound';
import { GAMES } from '../../data/games';
import usePageMeta from '../../components/usePageMeta';
import OfficePanel from '../../components/game/OfficePanel';

const MUTE_KEY = 'fs360.game.muted';
const MUSIC_KEY = 'fs360.game.music';
const BEST_KEY = 'fs360.game.best';
const readBest = () => { try { return JSON.parse(localStorage.getItem(BEST_KEY) || '{}'); } catch { return {}; } };
export const starsOf = (r) => {
  if (Number.isFinite(r?.scorecard?.stars)) return Math.max(1, Math.min(3, r.scorecard.stars));
  const lost = r?.count.lost ?? 0, hurt = r?.count.hurt ?? 0;
  return lost <= 1 && !hurt ? 3 : lost <= 4 ? 2 : 1;
};
const fill = (s, R) => s.replace('{cur}', R.cur);
// A season in progress, one per farmer (game/savegame.js), kept in this browser.
const readSaves = () => { try { return JSON.parse(localStorage.getItem(SAVE_KEY) || '{}'); } catch { return {}; } };
const writeSave = (who, s) => { try { const all = readSaves(); if (s) all[who] = s; else delete all[who]; localStorage.setItem(SAVE_KEY, JSON.stringify(all)); } catch { /* storage unavailable */ } };
// The career across seasons (game/career.js), kept in this browser.
const readCareer = () => { try { return { ...emptyCareer(), ...JSON.parse(localStorage.getItem(CAREER_KEY) || '{}') }; } catch { return emptyCareer(); } };
function addSeasonToCareer(r, who, country, whatIf) {
  const out = recordSeason(readCareer(), { who, country, stars: starsOf(r), count: r.count, report: r.report, whatIf });
  try { localStorage.setItem(CAREER_KEY, JSON.stringify(out.career)); } catch { /* storage unavailable: the career is shown, not kept */ }
  return out;
}
// The compass strip: a mark every 15°, letters at the eight points (Bangla উ পূ দ প, or N E S W).
const POINTS = { 0: ['উ', 'N'], 45: ['উপূ', 'NE'], 90: ['পূ', 'E'], 135: ['দপূ', 'SE'], 180: ['দ', 'S'], 225: ['দপ', 'SW'], 270: ['প', 'W'], 315: ['উপ', 'NW'] };
const COMPASS = Array.from({ length: 49 }, (_, k) => { const d = -360 + k * 15; return [d, POINTS[((d % 360) + 360) % 360] ?? null]; });

export default function FarmGame() {
  const [searchParams] = useSearchParams();
  const paramWho = searchParams.get('who');
  const validWho = FARMER_IDS.includes(paramWho) ? paramWho : FARMER_IDS[0];
  const [screen, setScreen] = useState(() => (searchParams.get('play') === '1' ? 'play' : 'select')); // select | brief | play | end
  const [who, setWho] = useState(validWho);
  const [result, setResult] = useState(null);
  const [run, setRun] = useState(0);
  const [whatIf, setWhatIf] = useState(null); // { dT, rain } from the station's sliders, or null for the real season
  const [resume, setResume] = useState(false); // continue the saved season instead of starting a new one
  useEffect(() => { scrollToTop(true); }, [screen]);
  useEffect(() => {
    if (paramWho && FARMER_IDS.includes(paramWho)) {
      setWho(paramWho);
      if (searchParams.get('play') === '1') setScreen('play');
    }
  }, [paramWho, searchParams]);
  return (
    <div className="page-shell pb-24 pt-[100px] sm:pt-[112px]" data-no-reveal>
      {screen === 'select' && <SelectScreen who={who} setWho={setWho} onGo={() => { setResume(false); setScreen('brief'); }} onResume={() => { setResume(true); setWhatIf(null); setRun((r) => r + 1); setScreen('play'); }} />}
      {screen === 'brief' && <BriefScreen who={who} onBack={() => setScreen('select')} onDone={() => { setRun((r) => r + 1); setScreen('play'); }} />}
      {screen === 'play' && <GameStage key={run} who={who} resume={resume} whatIf={whatIf} onWhatIf={(w) => { setWhatIf(w); setRun((r) => r + 1); }} onEnd={(r) => { setResult(r); setScreen('end'); }} onRestart={() => setRun((r) => r + 1)} onQuit={() => { setWhatIf(null); setScreen('select'); }} />}
      {screen === 'end' && <EndScreen who={who} r={result} onReplay={() => { setRun((r) => r + 1); setScreen('play'); }} onWhatIf={(w) => { setWhatIf(w); setRun((r) => r + 1); setScreen('play'); }} onPick={() => { setWhatIf(null); setScreen('select'); }} />}
    </div>
  );
}

// A turning 3D figure of the farmer. The rigged model streams in after a stand-in figure, so until it is there (and
// after every switch of farmer) the canvas is softened and a loader names who is getting ready; it then fades in.
function Preview({ id, mood = 'idle', className = '' }) {
  const { T, L } = useStore();
  const ref = useRef(null), pv = useRef(null), turn = useRef(0);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  // wait for one load, but never longer than 9 s: a slow network still gets the stand-in figure
  const settle = (p) => {
    const n = ++turn.current;
    setLoading(true);
    const done = () => { if (n === turn.current) setLoading(false); };
    const t = setTimeout(done, 9000);
    Promise.resolve(p).catch(() => {}).finally(() => { clearTimeout(t); setTimeout(done, 180); });
  };
  useEffect(() => {
    try { pv.current = createPreview(ref.current, REGIONS[id].farmer.look, { world: REGIONS[id].world }); settle(pv.current.ready); } catch { pv.current = null; setFailed(true); setLoading(false); }
    return () => pv.current?.dispose();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (pv.current) settle(pv.current.set(REGIONS[id].farmer.look, REGIONS[id].world));
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { pv.current?.mode(mood); }, [mood]);
  const R = REGIONS[id];
  return (
    <>
      <canvas ref={ref} aria-hidden="true"
        className={`block h-full w-full transition-[opacity,filter,transform] duration-700 ease-out ${loading ? 'scale-[.985] opacity-40 blur-[6px] saturate-50' : 'opacity-100'} ${className}`} />
      {failed && (
        <div className="absolute inset-0 grid place-items-center p-8 text-center text-[14px] text-white/80">
          {T('এই ব্রাউজারে ৩ডি ছবি চলছে না (WebGL নেই); ডানের ছবিতে প্রত্যেক কৃষককে দেখা যাবে।', 'The 3D view needs WebGL, which this browser has turned off; the pictures on the right still show each farmer.')}
        </div>
      )}
      <div role="status" aria-live="polite" className={`pointer-events-none absolute inset-0 grid place-items-center transition-opacity duration-500 ${loading ? 'opacity-100' : 'opacity-0'}`}>
        {loading && (
          <div className="ff-load flex flex-col items-center gap-3 text-center">
            <span className="relative grid h-24 w-24 place-items-center">
              <svg viewBox="0 0 100 100" className="ff-load-ring absolute inset-0 h-full w-full" aria-hidden="true">
                <circle cx="50" cy="50" r="44" fill="none" stroke="rgba(255,255,255,.14)" strokeWidth="5" />
                <circle cx="50" cy="50" r="44" fill="none" stroke="url(#ff-load-g)" strokeWidth="5" strokeLinecap="round" strokeDasharray="70 207" />
                <defs><linearGradient id="ff-load-g" x1="0" x2="1"><stop offset="0" stopColor="#f6c445" /><stop offset="1" stopColor="#7be0a0" /></linearGradient></defs>
              </svg>
              <span className="ff-load-dot absolute inset-3 rounded-full bg-white/10 ring-1 ring-white/20 backdrop-blur-sm" />
              <span className="relative text-[30px] leading-none">{R.flag}</span>
            </span>
            <span className="text-[15px] font-semibold text-white [text-shadow:0_1px_8px_rgba(0,0,0,.6)]">{T(`${L(R.farmer)} তৈরি হচ্ছেন…`, `Getting ${L(R.farmer)} ready…`)}</span>
            <span className="text-[12px] font-medium uppercase tracking-[.16em] text-white/60">{T('৩ডি চরিত্র আসছে', 'Loading the 3D character')}</span>
            <span className="relative h-1 w-40 overflow-hidden rounded-full bg-white/15"><span className="ff-load-bar absolute inset-y-0 w-1/3 rounded-full bg-gradient-to-r from-transparent via-amber-300 to-transparent" /></span>
          </div>
        )}
      </div>
    </>
  );
}
// Head-and-shoulders pictures of the seven farmers, drawn once in the browser and kept in localStorage under a key
// made from their looks, so a later visit shows them at once and a changed look draws them again.
const PORTRAIT_KEY = (() => {
  const txt = JSON.stringify(FARMER_IDS.map((id) => REGIONS[id].farmer.look)); let h = 0;
  for (let i = 0; i < txt.length; i++) h = (h * 31 + txt.charCodeAt(i)) | 0;
  return `agros:farm:portraits:v2:${(h >>> 0).toString(36)}`;
})();
let portraitCache = (() => { try { const v = JSON.parse(localStorage.getItem(PORTRAIT_KEY) || 'null'); return Array.isArray(v) && v.length === FARMER_IDS.length ? v : null; } catch { return null; } })();
function usePortraits() {
  const [pics, setPics] = useState(portraitCache);
  useEffect(() => {
    if (portraitCache) return;
    let alive = true;
    // drawn when the browser is idle, so the picker opens first
    const ric = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 60));
    const t = ric(() => {
      portraits(FARMER_IDS.map((id) => REGIONS[id].farmer.look), 240, 'bust').then((pictures) => {
        portraitCache = pictures;
        try { localStorage.setItem(PORTRAIT_KEY, JSON.stringify(pictures)); } catch { /* storage full: draw again next time */ }
        if (alive) setPics(pictures);
      }).catch(() => { /* no WebGL */ });
    }, { timeout: 1200 });
    return () => { alive = false; (window.cancelIdleCallback ?? clearTimeout)(t); };
  }, []);
  return pics;
}
const TONE = { bangladesh: ['#2e9d5a', '#0f3d26'] };
const stage = (cc) => `radial-gradient(110% 80% at 50% 85%, ${TONE[cc][0]}55, transparent 60%), linear-gradient(180deg, #0f2418 0%, #163a26 55%, ${TONE[cc][1]} 140%)`;

function SelectScreen({ who, setWho, onGo, onResume }) {
  const { T, L } = useStore();
  usePageMeta(L(GAMES.farm.name), T('ফসলের দিগন্ত: একটি ৩ডি জলবায়ু-স্মার্ট কৃষি খেলা। বাংলাদেশের সাত বিভাগের ৭ জন কৃষকের একজন হয়ে খেলুন; আসল নাসা আবহাওয়ায় বীজ বপন করুন, সেচ দিন, পোকামাকড় ও ঝড় সামলান এবং বাজারে বিক্রি করুন।', GAMES.farm.seo.en));
  const pics = usePortraits();
  const best = readBest();
  const won = FARMER_IDS.filter((id) => best[id]).length;
  const [light, setLight] = useState(lightGraphics); // a weak phone starts on light graphics
  const [previewMood, setPreviewMood] = useState('idle'); // idle | walk
  const setQuality = (v) => { setLight(v); try { localStorage.setItem(QUALITY_KEY, v ? 'light' : 'full'); } catch { /* storage unavailable */ } };
  const R = REGIONS[who], F = R.farmer;
  return (
    <section className="scene-in field-folk-select">
      <div className="flex flex-wrap items-center justify-between gap-3 max-w-3xl">
        <p className="glass-pill inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[13.5px] font-semibold text-primary-800"><Globe2 size={15} />{T('খামারের খেলা · ৭টি নমুনা চরিত্র, সাত বিভাগ', 'The farm game · 7 sample characters, seven divisions')}</p>
      </div>
      <div className="max-w-3xl">
        <h1 className="mt-4 text-[40px] font-semibold leading-[1.12] tracking-[-0.03em] sm:text-[56px]">{L(GAMES.farm.name)} <span className="bg-[linear-gradient(100deg,#1e5c22_0%,#3d8c34_40%,#1d717a_100%)] bg-clip-text text-transparent">3D</span></h1>
        <p className="mt-3 max-w-2xl text-[17px] leading-[1.65] text-ink/70">{T('বাংলাদেশের সাত বিভাগের বাস্তব এলাকার পোশাক, ফসল আর বিপদের অনুপ্রেরণায় তৈরি ৭টি নমুনা কৃষক-চরিত্র। একজনকে বেছে নিন, সিমুলেটেড মাঠে নামুন, আর একটি মৌসুম পার করুন।', 'Seven sample farmer characters inspired by real regions across the seven divisions of Bangladesh. Choose one, land in a simulated field, and play through a season.')}</p>
      </div>
      <div className="mt-7 grid gap-4 lg:grid-cols-[0.85fr_1.15fr]">
        {/* the chosen farmer, standing on their own ground */}
        <div className="field-folk-portrait relative min-h-[500px] overflow-hidden rounded-[30px] text-white shadow-[var(--shadow-lift)] lg:sticky lg:top-24 lg:self-start lg:h-[min(680px,calc(100svh-120px))]" style={{ background: stage(R.country) }}>
          {/* subtle animated radial glow behind the character */}
          <div className="absolute inset-0 pointer-events-none" style={{ background: `radial-gradient(55% 55% at 50% 90%, ${TONE[R.country][0]}55 0%, transparent 70%)`, animation: 'fade-in 1.2s ease both' }} />
          <div className="absolute top-4 right-4 z-10 flex gap-1 rounded-full bg-black/45 p-1 backdrop-blur-md ring-1 ring-white/20">
            {[['idle', T('শান্ত', 'Idle')], ['walk', T('হাঁটা', 'Walk')]].map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={(e) => { e.stopPropagation(); setPreviewMood(m); play('tap'); }}
                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-all cursor-pointer ${previewMood === m ? 'bg-white text-ink shadow-sm' : 'text-white/80 hover:text-white'}`}
                title={T(`চরিত্রের ${label} অঙ্গভঙ্গি দেখুন`, `Preview character in ${label} animation`)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="absolute inset-x-0 bottom-0 top-8"><Preview id={who} mood={previewMood} /></div>
          <div className="pointer-events-none absolute inset-0 z-[1] [background:radial-gradient(70%_45%_at_0%_0%,rgba(0,0,0,.5),rgba(0,0,0,.18)_55%,transparent_100%)]" />
          {/* the name and tags over a soft shadow from the corner: no box edge across the farmer */}
          <div className="relative z-[1] max-w-[62%] p-5 pb-10 [text-shadow:0_1px_8px_rgba(0,0,0,.55)] sm:p-6 sm:pb-12">
            <p className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[.12em] text-white/70"><span className="text-[20px]">{R.flag}</span>{L(R.place)}</p>
            <p className="font-display mt-1 text-[34px] font-bold leading-tight sm:text-[40px]">{L(F)}</p>
            <p className="text-[15px] text-white/75 mt-0.5">{F.local ? `${F.local} · ` : ''}{L(F.trait)}</p>
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="rounded-full bg-emerald-500/30 px-2 py-0.5 font-bold text-emerald-200 ring-1 ring-emerald-400/40">{T('MakeHuman 3D রিগ', 'MakeHuman 3D Rig')}</span>
              <span className="rounded-full bg-white/15 px-2 py-0.5 font-semibold text-white/90">{T(`বয়স ${num(F.age || 40, 'bn')} বছর`, `Age ${F.age || 40}y`)}</span>
              <span className="rounded-full bg-white/15 px-2 py-0.5 font-semibold text-white/90">{T(`গতি ${num(F.speed || 3.8, 'bn', { dp: 1 })} মি/সে`, `Speed ${F.speed || 3.8} m/s`)}</span>
              {F.skill && <span className="rounded-full bg-amber-400/20 px-2 py-0.5 font-semibold text-amber-200 ring-1 ring-amber-300/30">{L(F.skill)}</span>}
            </div>
          </div>
          {/* bottom info strip */}
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/55 to-transparent p-5 pt-20 sm:p-6 sm:pt-24">
            <div className="flex flex-wrap gap-1.5">{F.dress.map((d) => <span key={d.en} className="rounded-full bg-white/15 px-2.5 py-1 text-[12.5px] font-semibold ring-1 ring-white/20 backdrop-blur">{L(d)}</span>)}</div>
            <p className="mt-2.5 flex items-start gap-2 text-[14px] leading-6 text-white/85"><ShieldAlert size={16} className="mt-0.5 shrink-0 text-amber-300" />{L(R.place.hazard)}</p>
          </div>
        </div>
        <div className="flex flex-col gap-2">
          {[[BD_IDS, T('বাংলাদেশ · সাত বিভাগ', 'Bangladesh · seven divisions')]].map(([ids, title]) => (
            <div key={title}>
              <p className="mb-1.5 mt-1 text-[12.5px] font-bold uppercase tracking-[.12em] text-primary-700">{title}</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {ids.map((id) => {
                  const r = REGIONS[id], on = id === who, n = FARMER_IDS.indexOf(id);
                  return (
                    <button key={id} type="button" onClick={() => { setWho(id); play('tap'); }} aria-pressed={on} style={{ '--n': n }}
                      className={`field-folk-choice surface-card cv-auto lift group flex items-center gap-2.5 rounded-[20px] p-2.5 pr-3 text-left transition-all duration-200 active:scale-[0.97] ${on ? 'is-selected ring-2 ring-primary-600 !bg-white shadow-lg' : 'border border-border/70 bg-white/75 hover:bg-white hover:border-primary-300 hover:shadow-sm'}`}>
                      <span className="relative grid h-[82px] w-[68px] shrink-0 place-items-end overflow-hidden rounded-[14px] shadow-sm" style={{ background: stage(r.country) }}>
                        {pics ? <img src={pics[n]} alt="" loading="lazy" decoding="async" className="ff-pic h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-110" /> : <span className="ff-pic-wait relative grid h-full w-full place-items-center overflow-hidden"><span className="relative z-[1] text-[24px] opacity-80">{r.flag}</span></span>}
                        {on && <span className="absolute inset-0 rounded-[14px] ring-2 ring-primary-500" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1 truncate text-[11.5px] font-semibold text-muted"><span>{r.flag}</span>{r.division ? L(r.division) : L(r.place)}</span>
                        <span className="font-display block truncate text-[16px] font-bold leading-tight text-ink group-hover:text-primary-900 transition-colors">{L(r.farmer)}</span>
                        <span className="block truncate text-[12px] font-medium text-primary-700">{L(r.storm)}</span>
                      </span>
                      {best[id] && <span className="flex shrink-0 gap-0.5" aria-label={T(`সেরা ${num(best[id].stars, 'bn')} তারা`, `Best ${best[id].stars} stars`)}>{[0, 1, 2].map((k) => <Star key={k} size={12} className={k < best[id].stars ? 'fill-amber-300 text-amber-500' : 'text-ink/15'} />)}</span>}
                      {on && <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-primary-600 text-white shadow-2xs"><Check size={14} /></span>}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          <div className="mt-3"><CareerPanel /></div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-white/80 px-4 py-3 text-[13.5px]">
            <span className="flex items-center gap-1.5 font-semibold text-ink"><Star size={15} className="fill-amber-300 text-amber-500" />{T(`${num(won, 'bn')}/${num(FARMER_IDS.length, 'bn')} জনের মাঠে মৌসুম জয়`, `Season won on ${won} of ${FARMER_IDS.length} fields`)}</span>
            <button type="button" onClick={() => setQuality(!light)} aria-pressed={light} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 font-semibold text-ink/80 hover:bg-primary-50"><Gauge size={15} />{light ? T('গ্রাফিক্স: হালকা (দুর্বল ফোনে দ্রুত)', 'Graphics: light (fast on weak phones)') : T('গ্রাফিক্স: পূর্ণ', 'Graphics: full')}</button>
          </div>
          {(() => { const sv = readSaves()[who]; return sv && onResume && (
            <button type="button" onClick={() => { play('tap'); onResume(); }} className="mt-3 inline-flex items-center justify-center gap-2 rounded-full border-2 border-primary-600 bg-white px-6 py-3.5 text-[16px] font-semibold text-primary-800 shadow-sm transition hover:bg-primary-50 active:scale-[0.98]">
              <RotateCcw size={18} />{T(`চলতি মৌসুম চালিয়ে যান · মিশন ${num(Math.min(sv.quest + 1, QUESTS.length), 'bn')}/${num(QUESTS.length, 'bn')} · ${REGIONS[who].cur}${num(sv.money, 'bn')}`, `Continue the season · mission ${Math.min(sv.quest + 1, QUESTS.length)}/${QUESTS.length} · ${REGIONS[who].cur}${sv.money}`)}
            </button>
          ); })()}
          {/* on a phone the list of twelve is long: the start button stays in reach at the bottom of the screen */}
          <button type="button" onClick={() => { play('tap'); onGo(); }} className="btn-gloss sticky bottom-3 z-20 mt-3 inline-flex lg:static items-center justify-center gap-2 rounded-full px-7 py-4 text-[17px] font-semibold text-white shadow-lg shadow-primary-950/25 hover:scale-[1.025] active:scale-[0.975] transition-transform duration-200">{T(`${bnOf(F.bn)} মাঠে চলুন`, `To ${F.en}'s field`)}<ArrowRight size={19} /></button>
          <p className="text-center text-[12.5px] text-muted">{T('এঁরা নমুনা মানুষ; জায়গা, ফসল আর বিপদের তথ্য সত্যি।', 'These are sample people; the places, crops and dangers are real.')}</p>
        </div>
      </div>
    </section>
  );
}

function Words({ text, step = 45 }) {
  const words = text.split(' ');
  return words.map((w, k) => <span key={`${text}-${k}`}><span className="word" style={{ '--wd': `${k * step}ms` }}>{w}</span>{k < words.length - 1 ? ' ' : ''}</span>);
}

function BriefScreen({ who, onDone, onBack }) {
  const { T, L, s, dispatch } = useStore();
  const [i, setI] = useState(0);
  const R = REGIONS[who], F = R.farmer;
  const line = L(R.intro[i]).replace('{name}', s.lang === 'bn' ? F.bn : F.en);
  const last = i === R.intro.length - 1;
  return (
    <section className="scene-in mx-auto max-w-5xl">
      <div className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="relative min-h-[400px] overflow-hidden rounded-[30px] shadow-[var(--shadow-lift)]" style={{ background: stage(R.country) }}>
          <div className="absolute inset-0"><Preview id={who} mood="idle" /></div>
          <div className="absolute inset-0 pointer-events-none" style={{ background: 'linear-gradient(to top, rgba(0,0,0,.55) 0%, transparent 50%)' }} />
          <p className="absolute left-5 top-4 flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[.14em] text-white/80"><span className="text-[18px]">{R.flag}</span>{L(R.place.area)}</p>
          <p className="absolute bottom-4 left-5 right-5 text-[22px] font-bold text-white leading-tight drop-shadow-[0_2px_10px_rgba(0,0,0,.5)]">{L(R.farmer)}</p>
        </div>
        <div className="flex flex-col gap-3">
          <div className="glass rounded-[26px] !bg-white/90 p-5 sm:p-6" aria-live="polite">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13px] font-semibold uppercase tracking-wide text-primary-700">{L(F)} · {T(`${num(i + 1, 'bn')}/${num(R.intro.length, 'bn')}`, `${i + 1}/${R.intro.length}`)}</p>
              <button
                type="button"
                onClick={() => dispatch({ type: 'set', patch: { lang: s.lang === 'bn' ? 'en' : 'bn' } })}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-2.5 py-1 text-[12px] font-bold text-ink shadow-xs hover:bg-slate-50 transition cursor-pointer"
                title={s.lang === 'bn' ? 'Switch to English' : 'বাংলায় দেখুন'}
              >
                <Languages size={13} className="text-primary-700" />
                <span>{s.lang === 'bn' ? 'English' : 'বাংলা'}</span>
              </button>
            </div>
            <p key={`${who}${i}`} className="mt-2 min-h-[100px] text-[20px] leading-[1.7] text-ink sm:text-[22px]"><Words text={line} /></p>
            <div className="mt-3 flex gap-1.5">{R.intro.map((_, k) => <span key={k} className={`h-1.5 flex-1 rounded-full transition-all duration-500 ${k <= i ? 'bg-primary-600' : 'bg-black/10'}`} />)}</div>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex gap-3"><button type="button" onClick={onBack} className="text-[14px] font-semibold text-muted hover:text-ink transition-colors">{T('← অন্য কৃষক', '← Another farmer')}</button><button type="button" onClick={onDone} className="text-[14px] font-semibold text-muted hover:text-ink transition-colors">{T('গল্প বাদ দিন', 'Skip story')}</button></div>
              <button type="button" onClick={() => { play('tap'); last ? onDone() : setI(i + 1); }} className="btn-gloss inline-flex items-center gap-2 rounded-full px-6 py-3 text-[16px] font-semibold text-white">
                {last ? T('উপগ্রহ থেকে নামুন!', 'Drop in from orbit!') : T('তারপর?', 'And then?')}<ArrowRight size={18} />
              </button>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="glass rounded-[22px] p-4">
              <p className="flex items-center gap-1.5 text-[13px] font-semibold text-primary-700"><MapPin size={14} />{T('এই মাঠে যা দেখবেন', 'On this land')}</p>
              <ul className="mt-2 space-y-1 text-[14px] text-ink/80">{R.place.local.map((x) => <li key={x.en}>· {L(x)}</li>)}</ul>
            </div>
            <div className="glass rounded-[22px] p-4">
              <p className="flex items-center gap-1.5 text-[13px] font-semibold text-primary-700"><Sprout size={14} />{T('ফসল', 'Crops')}</p>
              <ul className="mt-2 space-y-1 text-[14px] text-ink/80">{Object.values(R.crops).map((c) => <li key={c.en}>· {L(c)} <span className="text-muted">— {R.cur}{num(c.cost, s.lang)} → {R.cur}{num(c.price, s.lang)}</span></li>)}</ul>
              <p className="mt-2 flex items-start gap-1.5 text-[13px] text-red-700"><ShieldAlert size={14} className="mt-0.5 shrink-0" />{L(R.storm)}</p>
            </div>
          </div>
          <div className="glass flex flex-wrap items-center gap-x-4 gap-y-1 rounded-[22px] px-4 py-3 text-[13px] text-ink/75">
            <span className="flex items-center gap-1.5 font-semibold text-ink"><Keyboard size={14} />{T('নিয়ন্ত্রণ', 'Controls')}</span>
            <span>WASD / ↑↓←→ {T('হাঁটা', 'walk')}</span><span>Shift / R {T('ধরে দৌড় / টগল', 'hold to run / toggle')}</span><span>E / F / Space {T('কাজ', 'act')}</span><span>G {T('অভিবাদন', 'greet')}</span><span>T {T('দম নেওয়া (+৩৫%)', 'rest (+35%)')}</span><span>H {T('মাটি পরখ', 'check soil')}</span><span>{T('মাউস টেনে চারপাশ দেখা', 'drag to look')}</span><span>{T('১–৪ বীজ', '1–4 seed')}</span><span>N {T('উপগ্রহ', 'satellite')}</span><span>Esc {T('বিরতি', 'pause')}</span><span>C {T('চক্র এজেন্ট (সহকারী)', 'Chakra Agent (helper)')}</span><span>{T('গেমপ্যাড: A কাজ · B পেছনে · X উপগ্রহ · Y Agros · LB/RB বীজ · Start বিরতি', 'Gamepad: A act · B back · X satellite · Y Agros · LB/RB seed · Start pause')}</span>
          </div>
        </div>
      </div>
    </section>
  );
}

// ---- the game ----
const snapshot = (g) => ({
  money: g.money, can: g.can, canMax: canMax(g), seeds: { ...g.seeds }, sel: g.sel, basketN: Object.values(g.basket).reduce((a, b) => a + b, 0),
  xp: g.xp ?? 0, level: g.level ?? 1, soilHealth: g.soilHealth ?? 50, carbonScore: g.carbonScore ?? 25,
  quest: g.quest, count: { ...g.count }, ev: { heat: g.ev.heat, storm: g.ev.storm, glut: g.ev.glut, zone: g.ev.zone && { ...g.ev.zone }, flood: g.ev.flood }, day: dayOf(g), night: isNight(g), clock: clock(g), perks: { ...g.perks },
  order: g.order && { ...g.order }, fertilizer: { ...(g.fertilizer ?? {}) }, shower: g.ev.shower ?? 0, showerSoon: g.ev.showerSoon ?? 0, surge: g.market?.surge ?? null,
  pests: g.plots.filter((p) => p.pests).length, stamina: g.me.stamina, running: !!g.me.run, down: g.me.down, target: target(g), won: g.won, ripe: ripeAt(g),
  inZone: g.ev.zone ? Math.hypot(g.me.x - g.ev.zone.x, g.me.z - g.ev.zone.z) <= g.ev.zone.r : false,
});

export function GameStage({ who, mods: modsIn, whatIf = null, onWhatIf = null, resume = false, onEnd, onRestart, onQuit }) {
  const mods = whatIf ? sliderMods(whatIf.dT, whatIf.rain) : modsIn;
  const { T, L, s, dispatch } = useStore();
  const lang = s.lang;
  const R = REGIONS[who];
  const cv = useRef(null), overlay = useRef(null), mapRef = useRef(null), compassRef = useRef(null), rootRef = useRef(null);
  const gRef = useRef(null), st = useRef(null);
  const kit = useRef(null); // equipment from the career, in free play only
  if (!gRef.current) {
    gRef.current = createGame(who, mods);
    if (resume && !modsIn) restoreState(gRef.current, readSaves()[who]); // the saved season, where it was left
    if (!modsIn) { kit.current = UNLOCKS.filter((u) => startPerks(readCareer()).includes(u.perk)); for (const u of kit.current) gRef.current.perks[u.perk] = true; gRef.current.can = canMax(gRef.current); }
  }
  const g = gRef.current;
  const [hud, setHud] = useState(() => snapshot(g));
  const [panel, setPanel] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [toast, setToast] = useState(null);
  const [intro, setIntro] = useState(true);
  const [paused, setPaused] = useState(false);
  const [broke, setBroke] = useState(false);
  const [banner, setBanner] = useState(null);
  const [placeCard, setPlaceCard] = useState(null);
  const [sat, setSat] = useState(false);
  const [layer, setLayer] = useState('health');
  const [why, setWhy] = useState(false); // the mission's problem and its NASA answer, opened on request
  const [streak, setStreak] = useState(0);
  const [running, setRunning] = useState(false);
  const [failed, setFailed] = useState(false);
  const [modes, setModes] = useState([]); // AR and VR this device can play
  const [xr, setXr] = useState(null);
  const padRef = useRef(null); // gamepad buttons the stage hands to the page (B back, X satellite, Y kiosk, LB/RB seed, Start pause)
  const [prefs, setPrefs] = useState(() => { try { return parseSettings(localStorage.getItem(SETTINGS_KEY)); } catch { return { ...DEFAULT_SETTINGS }; } });
  const [showSettings, setShowSettings] = useState(false);
  const setPref = (k, v) => setPrefs((p) => ({ ...p, [k]: cleanSetting(k, v) }));
  // চক্র এজেন্ট on the phone: open or not, the job it is doing, and the conversation
  const [helperOpen, setHelperOpen] = useState(false);
  const [helperRun, setHelperRun] = useState(null);
  const [helperChat, setHelperChat] = useState([]);
  const say = (m) => setHelperChat((c) => [...c, m].slice(-30));
  const helperEvent = useRef(null);
  helperEvent.current = (e) => {
    if (e.state === 'going') setHelperRun((r) => (r ? { ...r, going: e.step } : r));
    else if (e.state === 'step') { setHelperRun((r) => (r ? { ...r, steps: e.steps } : r)); say({ text: e.line }); }
    else if (e.state === 'replaced') return;
    else {
      setHelperRun(null);
      const text = e.state === 'done' ? (e.log.length ? JOBS[e.id].done : { bn: 'এখন এই কাজের দরকার নেই।', en: 'There is nothing to do for that right now.' })
        : e.state === 'blocked' ? { bn: 'ওখানে পৌঁছাতে পারছি না — পথ আটকে আছে। আপনি একটু কাছে নিয়ে যান।', en: 'I can’t reach it — the way is blocked. Bring me a little closer.' }
        : e.state === 'taken' ? { bn: 'ঠিক আছে, আপনি নিজে চালাচ্ছেন। দরকার হলে ডাকবেন।', en: 'All right, you’re in control. Call me when you need me.' }
        : { bn: 'থামলাম।', en: 'Stopped.' };
      say({ text, ok: e.state === 'done' });
      if (e.state === 'done' && e.log.length) setToast({ text: { bn: `চক্র: ${JOBS[e.id].done.bn}`, en: `Chakra: ${JOBS[e.id].done.en}` }, k: Math.random() });
    }
  };
  const askHelper = (j, approved) => {
    say({ me: true, text: j.title });
    if (!st.current?.runJob(j.id, { approved })) { say({ text: { bn: 'এক মুহূর্ত — মাঠের পথ চিনে নিচ্ছি। আবার বলুন।', en: 'One moment — I’m still learning the paths. Ask again.' } }); return; }
    setHelperRun({ id: j.id, steps: 0 });
    say({ text: j.cost > 0 ? { bn: 'অনুমতির জন্য ধন্যবাদ। দোকান থেকে বীজ কিনে বুনে দিচ্ছি।', en: 'Thanks for the OK. I’ll buy the seed and sow it.' } : { bn: 'ঠিক আছে, করে দিচ্ছি। হাঁটলেই আপনি নিয়ন্ত্রণ ফিরে পাবেন।', en: 'On it. Move at any time to take back control.' } });
  };
  const [photo, setPhoto] = useState(false); // photo mode: the season holds still, the HUD goes, the player frames a picture
  const [flash, setFlash] = useState(0);
  const [idle, setIdle] = useState(false); // desktop: the cursor hides after 1.5 s without moving
  const [muted, setMute] = useState(() => { try { return localStorage.getItem(MUTE_KEY) === '1'; } catch { return false; } });
  const [music, setMusicOn] = useState(() => { try { return localStorage.getItem(MUSIC_KEY) !== '0'; } catch { return true; } });
  useEffect(() => { setMusic(music); try { localStorage.setItem(MUSIC_KEY, music ? '1' : '0'); } catch { /* storage unavailable */ } }, [music]);
  useEffect(() => { setMuted(muted); try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch { /* storage unavailable */ } }, [muted]);
  const endRef = useRef(onEnd); endRef.current = onEnd;
  const ended = useRef(false); // a season ends once, however many times the win reaches the page
  const touch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
  if (import.meta.env.DEV) window.__fsGame = { g, buy, answerQuiz, stage: () => st.current };

  // full screen while playing: no page scroll behind
  useEffect(() => { const o = document.documentElement.style.overflow; document.documentElement.style.overflow = 'hidden'; return () => { document.documentElement.style.overflow = o; }; }, []);

  useEffect(() => {
    let stage;
    try {
      stage = createStage({
        canvas: cv.current, overlay: overlay.current, minimap: mapRef.current, compass: compassRef.current, g, lang,
        onEvent: (e) => {
          if (e.type === 'sound') play(e.s, e);
          else if (e.type === 'toast') setToast({ text: e.text, k: Math.random() });
          else if (e.type === 'fx' && (e.kind === 'harvest' || e.kind === 'coin')) setStreak((n) => n + 1);
          else if (e.type === 'hurt') setStreak(0);
          else if (e.type === 'alert') { const id = Math.random(); setAlerts((a) => [{ ...e, id }, ...a].slice(0, 4)); setTimeout(() => setAlerts((a) => a.filter((x) => x.id !== id)), 9000); }
          else if (e.type === 'open') { setPanel(e.panel); g.paused = true; }
          else if (e.type === 'introDone') { setIntro(false); if (kit.current?.length) setToast({ text: { bn: `সঙ্গে আছে: ${kit.current.map((u) => u.title.bn).join(' · ')}`, en: `Your kit: ${kit.current.map((u) => u.title.en).join(' · ')}` }, k: Math.random() }); }
          else if (e.type === 'xr') setXr(e.mode);
          else if (e.type === 'lang') dispatch({ type: 'set', patch: { lang: e.lang } }); // the language button in VR
          else if (e.type === 'pad') padRef.current?.(e.action);
          else if (e.type === 'helper') helperEvent.current?.(e);
          else if (e.type === 'quest') setBanner({ kind: 'quest', i: e.index, k: Math.random() });
          else if (e.type === 'questDone') setBanner({ kind: 'done', i: e.index, k: Math.random() });
          else if (e.type === 'hurt') setBanner({ kind: 'hurt', fine: e.fine, k: Math.random() });
          else if (e.type === 'safe') setBanner({ kind: 'safe', k: Math.random() });
          else if (e.type === 'place') setPlaceCard({ p: e.place, n: e.n, total: e.total, k: Math.random() });
          else if (e.type === 'win' && !ended.current) { ended.current = true; if (!modsIn) writeSave(who, null); setBanner({ kind: 'win', k: Math.random() }); setTimeout(() => { const r = { count: { ...g.count }, answers: [...g.answers], day: dayOf(g), money: g.money, seen: [...g.seen], report: seasonReport(g), scorecard: agriScorecard(g), xp: g.xp ?? 0, level: g.level ?? 1, prevBest: readBest()[who] ?? null }; r.career = addSeasonToCareer(r, who, R.country, whatIf); endRef.current(r); }, 4200); }
          else if (e.type === 'broke') setBroke(true);
        },
      });
      st.current = stage;
    } catch { setFailed(true); return undefined; }
    startAmbience();
    let tick = 0;
    const iv = setInterval(() => {
      setHud(snapshot(g));
      if (!modsIn && tick % 40 === 0 && g.t > 3) writeSave(who, g.won ? null : saveState(g));
      if (++tick % 5 === 0) setScene({ day: !isNight(g), storm: g.ev.storm > 0 ? 1 : g.ev.shower > 0 ? 0.5 : g.ev.zone ? Math.min(0.6, 1 - g.ev.zone.left / g.ev.zone.total) : 0, heat: g.ev.heat > 0 ? 1 : 0, wind: g.ev.storm > 0 ? 2.4 : 0.8 });
    }, 110);
    return () => { clearInterval(iv); stage.dispose(); stopAmbience(); };
  }, [g]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { st.current?.setLang(lang); }, [lang]);
  useEffect(() => { st.current?.setPrefs(prefs); try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(prefs)); } catch { /* storage unavailable */ } }, [prefs]);
  useEffect(() => { if (!paused) setShowSettings(false); }, [paused]);
  useEffect(() => { setWhy(false); }, [hud.quest]);
  // in development, ?xremu=quest3 stands Meta's WebXR emulator in for a headset (game/three/xremu.js; never in the build)
  useEffect(() => { let on = true; (import.meta.env.DEV ? import('../../game/three/xremu.js').then((m) => m.maybeEmulate()).catch(() => {}) : Promise.resolve()).then(() => xrModes()).then((m) => on && setModes(m)); return () => { on = false; }; }, []);
  const goXR = (mode) => st.current?.enterXR(mode, rootRef.current).catch(() => setToast({ text: { bn: 'এই যন্ত্রে AR/VR চালু করা গেল না', en: 'AR/VR could not start on this device' }, k: Math.random() }));
  const xrBtns = (size) => modes.map((m) => <RoundBtn key={m} onClick={() => goXR(m)} label={m === 'ar' ? T('AR: ঘরের মেঝেতে বা টেবিলে খামার', 'AR: the farm on your table') : T('VR: হেডসেটে নিজের মাঠে দাঁড়ান', 'VR: stand in the field in a headset')}>{m === 'ar' ? <View size={size} /> : <Glasses size={size} />}</RoundBtn>);
  useEffect(() => { const hold = paused || !!panel || photo; st.current?.setPaused(hold); g.paused = hold; }, [paused, panel, photo, g]);
  useEffect(() => {
    const modal = rootRef.current?.querySelector('[role="dialog"][aria-modal="true"], [role="alertdialog"][aria-modal="true"]');
    if (!modal) return undefined;
    const previous = document.activeElement;
    const focusable = () => [...modal.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled])')];
    (focusable()[0] ?? modal).focus({ preventScroll: true });
    const trapTab = (e) => {
      if (e.key !== 'Tab') return;
      const items = focusable(), first = items[0], last = items.at(-1);
      if (!first) { e.preventDefault(); modal.focus(); }
      else if (e.shiftKey && (document.activeElement === first || !modal.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !modal.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
    };
    modal.addEventListener('keydown', trapTab);
    return () => {
      modal.removeEventListener('keydown', trapTab);
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, [paused, panel, broke]);
  useEffect(() => { if (!toast) return undefined; const t = setTimeout(() => setToast(null), 2600); return () => clearTimeout(t); }, [toast]);
  useEffect(() => { if (!placeCard) return undefined; const t = setTimeout(() => setPlaceCard(null), 4600); return () => clearTimeout(t); }, [placeCard]);
  useEffect(() => { st.current?.setHush(!!banner); }, [banner]);
  useEffect(() => { if (!banner || banner.kind === 'win') return undefined; const t = setTimeout(() => setBanner(null), banner.kind === 'quest' ? 3200 : 2600); return () => clearTimeout(t); }, [banner]);

  const closePanel = useCallback(() => { setPanel(null); g.paused = false; play('tap'); }, [g]);
  // keys the stage does not own: pause, seeds, satellite
  useEffect(() => {
    const down = (e) => {
      if (photo) { if (e.code === 'Escape' || e.code === 'KeyP') setPhoto(false); else if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); shoot(); } return; }
      if (e.code === 'Escape') { if (broke) return; if (panel && panel !== 'quiz') closePanel(); else if (!panel) setPaused((p) => !p); return; }
      if (e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (panel || paused) return;
      if (/^Digit[1-4]$/.test(e.code)) { g.sel = Object.keys(R.crops)[+e.code.slice(5) - 1]; play('tap'); }
      else if (e.code === 'KeyN') setSat(st.current?.toggleSat() ?? false);
      else if (e.code === 'KeyP') setPhoto(true);
      else if (e.code === 'KeyC') setHelperOpen((o) => !o);
      else if (e.code === 'KeyR') setRunning((r) => { st.current?.setRun(!r); return !r; });
      else if (e.code === 'KeyG') { st.current?.emote?.('greet'); }
      else if (e.code === 'KeyT') { st.current?.emote?.('wipe'); }
      else if (e.code === 'KeyH') { st.current?.emote?.('soilcheck'); }
    };
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  }, [g, panel, paused, broke, closePanel, R, photo]); // eslint-disable-line react-hooks/exhaustive-deps
  // the picture: the canvas as it is, with the place, the farmer and the day written in the corner
  const shoot = async () => {
    const blob = await st.current?.snap(); if (!blob) return;
    play('tap'); setFlash(Math.random());
    try {
      const img = await createImageBitmap(blob), c = document.createElement('canvas');
      c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
      const u = c.height / 720, pad = 22 * u;
      const grad = x.createLinearGradient(0, c.height - 120 * u, 0, c.height); grad.addColorStop(0, 'rgba(0,0,0,0)'); grad.addColorStop(1, 'rgba(0,0,0,.55)');
      x.fillStyle = grad; x.fillRect(0, c.height - 120 * u, c.width, 120 * u);
      x.fillStyle = '#fff'; x.textBaseline = 'alphabetic';
      x.font = `700 ${26 * u}px "Inter Variable", "Kohinoor Bangla", "Noto Sans Bengali Variable", system-ui, sans-serif`;
      x.fillText(`${L(R.farmer)} · ${L(R.place)}`, pad, c.height - pad - 26 * u);
      x.font = `500 ${16 * u}px "Inter Variable", "Kohinoor Bangla", "Noto Sans Bengali Variable", system-ui, sans-serif`; x.fillStyle = 'rgba(255,255,255,.8)';
      x.fillText(`${L(GAMES.farm.name)} · ${T(`দিন ${num(dayOf(g), 'bn')}`, `Day ${dayOf(g)}`)} · Agros`, pad, c.height - pad);
      const out = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.92));
      if (!out) throw new Error('Blob creation failed');
      const name = `agrovision-${(R.farmer.en || 'farm').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-day${dayOf(g)}.jpg`;
      const file = typeof File === 'function' ? new File([out], name, { type: 'image/jpeg' }) : null;
      if (touch && file && navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: L(GAMES.farm.name) }).catch(() => {}); return; }
      const a = document.createElement('a'); a.href = URL.createObjectURL(out); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      setToast({ text: { bn: 'ছবি সেভ হয়েছে', en: 'Photo saved' }, k: Math.random() });
    } catch { setToast({ text: { bn: 'ছবি সেভ করা গেল না', en: 'The photo could not be saved' }, k: Math.random() }); }
  };
  padRef.current = (a) => {
    if (broke) return;
    if (photo) { if (a === 'back' || a === 'pause') setPhoto(false); else if (a === 'kiosk' || a === 'sat') shoot(); return; }
    if (a === 'back') { if (panel && panel !== 'quiz') closePanel(); else if (paused) setPaused(false); return; }
    if (a === 'pause') { if (!panel) setPaused((p) => !p); return; }
    if (panel || paused) return;
    if (a === 'sat') setSat(st.current?.toggleSat() ?? false);
    else if (a === 'kiosk') { note(g, 'advised'); setPanel('kiosk'); g.paused = true; play('tap'); }
    else if (a === 'prev' || a === 'next') { const ks = Object.keys(R.crops), i = ks.indexOf(g.sel); g.sel = ks[(i + (a === 'next' ? 1 : ks.length - 1)) % ks.length]; play('tap'); }
  };
  useEffect(() => {
    if (touch) return undefined;
    let t;
    const move = () => { setIdle(false); clearTimeout(t); t = setTimeout(() => setIdle(true), 1500); };
    window.addEventListener('mousemove', move);
    window.addEventListener('mousedown', move);
    return () => { clearTimeout(t); window.removeEventListener('mousemove', move); window.removeEventListener('mousedown', move); };
  }, [touch]);

  const q = QUESTS[hud.quest];
  const levelInfo = LEVELS.find((x) => x.level === hud.level) ?? LEVELS[0];
  const nextLevel = LEVELS.find((x) => x.level > hud.level);
  const levelProgress = nextLevel ? Math.max(0, Math.min(100, ((hud.xp - levelInfo.xpReq) / (nextLevel.xpReq - levelInfo.xpReq)) * 100)) : 100;
  // the step of the mission still to do (a mission can need two: look at the data, then act on it)
  const qNeed = q?.need && (Object.entries(q.need).find(([k, v]) => (hud.count[k] ?? 0) < v) ?? Object.entries(q.need).slice(-1)[0]);
  const zone = hud.ev.zone;
  const tg = hud.target;
  const prompt = promptText(tg, R, T, L, hud);
  const [h, m] = hud.clock;
  const fmtClock = lang === 'bn' ? `${num(h % 12 || 12, 'bn')}:${num(String(m).padStart(2, '0'), 'bn')} ${h < 12 ? 'সকাল' : h < 17 ? 'দুপুর' : h < 19 ? 'বিকেল' : 'রাত'}` : `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
  const money = `${R.cur}${num(hud.money, lang)}`;

  if (failed) return (
    <div className="glass mx-auto max-w-lg rounded-[26px] p-6 text-center">
      <p className="font-display text-[22px] font-semibold">{T('এই ব্রাউজারে 3D চলছে না', '3D does not run in this browser')}</p>
      <p className="mt-2 text-[15px] text-ink/70">{T('WebGL চালু আছে এমন ব্রাউজারে (Chrome, Edge, Safari, Firefox) আবার চেষ্টা করুন।', 'Try again in a browser with WebGL turned on (Chrome, Edge, Safari, Firefox).')}</p>
      <button type="button" onClick={onQuit} className="btn-gloss mt-4 rounded-full px-5 py-2.5 font-semibold text-white">{T('ফিরে যান', 'Go back')}</button>
    </div>
  );

  return (
    <div ref={rootRef} className={`g3 fixed inset-0 z-[3000] select-none overflow-hidden text-white ${idle && !panel && !paused && !broke ? 'cursor-none' : ''} ${photo ? 'g3-photo-on' : ''} ${xr === 'ar' ? 'bg-transparent' : 'bg-[#0d1a12]'}`} style={{ '--g3-text': prefs.text }}>
      {/* in AR this whole layer is the dom-overlay over the camera; the canvas's last flat frame must not cover it */}
      <canvas ref={cv} className={`g3-unzoom absolute inset-0 h-full w-full touch-none ${xr === 'ar' ? 'invisible' : ''}`} aria-label={T(`${R.farmer.bn}-এর মাঠ — ত্রিমাত্রিক খেলা`, `${R.farmer.en}’s field — 3D game`)} />
      <div ref={overlay} className="g3-unzoom pointer-events-none absolute inset-0 overflow-hidden" />
      {/* vignettes for heat, storm, rain and ripe harvest ready */}
      <div className={`pointer-events-none absolute inset-0 transition-opacity duration-700 ${hud.ev.heat > 0 ? 'opacity-100' : 'opacity-0'}`} style={{ background: 'radial-gradient(120% 90% at 50% 50%, transparent 55%, rgba(255,120,30,.35))' }} />
      <div className={`pointer-events-none absolute inset-0 transition-opacity duration-300 ${hud.down > 0 ? 'opacity-100' : 'opacity-0'}`} style={{ background: 'radial-gradient(100% 80% at 50% 50%, rgba(120,0,0,.1), rgba(150,0,0,.55))' }} />
      <div className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${tg?.what === 'harvest' ? 'opacity-100' : 'opacity-0'}`} style={{ background: 'radial-gradient(120% 90% at 50% 50%, transparent 62%, rgba(245,158,11,.22))' }} />
      <div className={`pointer-events-none absolute inset-0 transition-opacity duration-700 ${hud.ev.rain > 0 ? 'opacity-100' : 'opacity-0'}`} style={{ background: 'radial-gradient(120% 90% at 50% 50%, transparent 68%, rgba(56,189,248,.18))' }} />

      {/* top left: the farmer, the day, the money */}
      <div className={`g3-hud absolute left-3 top-3 flex max-w-[calc(58vw-22px)] items-center gap-2.5 rounded-2xl py-1.5 pl-1.5 pr-3.5 transition-opacity sm:max-w-none ${intro ? 'opacity-0' : ''}`}>
        <span className="grid h-11 w-11 place-items-center rounded-xl text-[22px]" style={{ background: stage(R.country) }}>{R.flag}</span>
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-[14.5px] font-semibold">{L(R.farmer)}</span>
          <span className="flex items-center gap-1.5 truncate text-[12px] text-white/70">{hud.night ? <Moon size={12} /> : <Sun size={12} />}{T(`দিন ${num(hud.day, 'bn')}`, `Day ${hud.day}`)}<span className="hidden sm:inline"> · {fmtClock}</span>{whatIf && <b className="font-semibold text-sky-200">· {T(`যদি: +${num(whatIf.dT, 'bn', { dp: 1 })}°, বৃষ্টি ${whatIf.rain > 0 ? '+' : whatIf.rain < 0 ? '−' : ''}${num(Math.abs(whatIf.rain), 'bn')}%`, `What if: +${whatIf.dT}°, rain ${whatIf.rain > 0 ? '+' : whatIf.rain < 0 ? '−' : ''}${Math.abs(whatIf.rain)}%`)}</b>}<b className="font-semibold text-amber-200 sm:hidden">· {money}</b></span>
        </span>
        <span className="ml-1 hidden border-l border-white/15 pl-3 leading-tight sm:block"><span className="block text-[11px] font-semibold uppercase tracking-wider text-white/55">{T('টাকা', 'Cash')}</span><span className="font-display flex items-center gap-1 text-[17px] font-semibold tabular text-amber-200"><Coins size={14} />{money}</span></span>
        <span className="ml-1 hidden border-l border-white/15 pl-3 leading-tight md:block"><span className="block text-[11px] font-semibold uppercase tracking-wider text-white/55">{T('লেভেল', 'Level')} {num(hud.level ?? 1, lang)}</span><span className="font-display flex items-center gap-1 text-[15px] font-semibold tabular text-paddy-300"><Sprout size={13} />{T(`মাটি ${num(hud.soilHealth ?? 50, lang)}%`, `Soil ${hud.soilHealth ?? 50}%`)}</span></span>
      </div>

      {/* top centre: the compass strip */}
      <div className={`absolute left-1/2 top-3 hidden -translate-x-1/2 transition-opacity ${prefs.text > 1 ? '2xl:block' : 'md:block'} ${intro ? 'opacity-0' : ''}`}>
        <div ref={compassRef} className="g3-compass" aria-hidden="true">
          {COMPASS.map(([d, t]) => <span key={d} className={t ? 'g3-cl' : 'g3-ct'} style={{ '--d': d }}>{t ? t[lang === 'bn' ? 0 : 1] : ''}</span>)}
          <span className="g3-compass-pin" />
        </div>
      </div>

      {/* a headset's browser: play the whole game in VR */}
      {modes.includes('vr') && !xr && !intro && <PlayVR T={T} onPlay={() => goXR('vr')} />}

      {/* top right: minimap, the zone timer, Agros alerts */}
      <div className={`absolute right-3 top-3 flex flex-col items-end gap-2 transition-opacity sm:w-[200px] ${touch ? 'w-[min(32vw,150px)]' : 'w-[min(42vw,184px)]'} ${intro ? 'opacity-0' : ''}`}>
        <div className="g3-hud relative w-full overflow-hidden rounded-2xl p-1">
          <canvas ref={mapRef} width={360} height={360} className="block aspect-square w-full cursor-pointer rounded-xl" aria-label={T('মানচিত্র: যেখানে চাপবেন, কৃষক রাস্তা ধরে সেখানে হাঁটবেন', 'Map: tap a place and the farmer walks there along the paths')} title={T('মানচিত্রে চাপুন, কৃষক সেখানে হাঁটবেন', 'Tap the map to walk there')} />
          <span className="absolute left-2 top-1.5 text-[10px] font-bold text-white/80">{T('উ', 'N')}↑</span>
        </div>
        <div className="g3-hud flex w-full items-center justify-between gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold text-white/90">
          <span className="flex items-center gap-1 truncate">
            {hud.shower > 0 ? <CloudLightning size={12} className="text-sky-300" /> : hud.ev?.heat > 0 ? <Sun size={12} className="text-amber-300" /> : <Sprout size={12} className="text-emerald-300" />}
            {hud.shower > 0 ? T('বৃষ্টি', 'Rain') : hud.ev?.heat > 0 ? T('তাপ', 'Heat') : hud.night ? T('রাত', 'Night') : T('স্বাভাবিক', 'Clear')}
          </span>
          <span className="text-white/60 tabular">
            {T(`পোকা ${num(hud.pests ?? 0, 'bn')}`, `Pests ${hud.pests ?? 0}`)}
          </span>
        </div>
        {/* on a touch screen the round buttons sit under the map, clear of the mission card and the joystick */}
        {touch && !intro && (
          <div className="flex flex-col gap-1.5">
            <RoundBtn wide onClick={() => dispatch({ type: 'set', patch: { lang: lang === 'bn' ? 'en' : 'bn' } })} label={lang === 'bn' ? 'Switch to English' : 'বাংলায় দেখুন'}><span className="text-[11.5px] font-bold">{lang === 'bn' ? 'English' : 'বাংলা'}</span></RoundBtn>
            <RoundBtn onClick={() => setPaused(true)} label={T('বিরতি', 'Pause')}><Pause size={17} /></RoundBtn>
            <RoundBtn onClick={() => setSat(st.current?.toggleSat() ?? false)} on={sat} label={T('উপগ্রহ', 'Satellite')}><Satellite size={17} /></RoundBtn>
            <RoundBtn onClick={() => { note(g, 'advised'); setPanel('kiosk'); g.paused = true; }} label="Agros"><Smartphone size={17} /></RoundBtn>
            <RoundBtn onClick={() => setHelperOpen((o) => !o)} on={helperOpen || !!helperRun} label={T('চক্র এজেন্ট', 'Chakra Agent')}><ChakraLogo size={21} spin={!!helperRun} /></RoundBtn>
            <RoundBtn onClick={() => setPhoto(true)} label={T('ছবি তোলা', 'Photo mode')}><Camera size={17} /></RoundBtn>
            {xrBtns(17)}
          </div>
        )}
        {zone && zone.left > 0 && (
          <div className={`g3-hud w-full rounded-xl px-2.5 py-1.5 text-center ${zone.left < 30 ? 'g3-zone-urgent' : zone.left < 60 ? 'ring-2 ring-red-400/80' : 'ring-1 ring-sky-300/60'}`}>
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-sky-200">{L(R.storm)}</p>
            <p className="font-display text-[22px] font-bold tabular">{num(Math.floor(zone.left / 60), lang)}:{num(String(Math.ceil(zone.left % 60) % 60).padStart(2, '0'), lang)}</p>
            <p className="text-[11px] text-white/75">{hud.inZone ? T('নিরাপদ বৃত্তে আছেন ✓', 'Inside the safe circle ✓') : T('নিরাপদ বৃত্তে যান!', 'Get inside the safe circle!')}</p>
          </div>
        )}
        <div className="pointer-events-none flex w-[min(78vw,300px)] flex-col gap-1.5">
          {alerts.map((a) => (
            <div key={a.id} role="status" aria-live={a.tone === 'hot' ? 'assertive' : 'polite'} className={`alert-in g3-hud rounded-xl px-3 py-2 ${a.tone === 'hot' ? 'ring-1 ring-red-400/70' : a.tone === 'ok' ? 'ring-1 ring-emerald-300/60' : 'ring-1 ring-amber-300/60'}`}>
              <p className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-emerald-300"><Smartphone size={11} />Agros</p>
              <p className="text-[13.5px] font-semibold leading-snug">{L(a.title)}</p>
              <p className="text-[12px] leading-5 text-white/75">{L(a.body)}</p>
            </div>
          ))}
        </div>
      </div>

      {/* left: the mission */}
      {q && !intro && (
        <div key={hud.quest} role="region" aria-label={T('বর্তমান মিশন', 'Current mission')} className="g3-hud g3-mission-card outcome-in absolute left-3 top-[76px] w-[min(calc(58vw-22px),290px)] rounded-2xl px-3.5 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10.5px] font-bold uppercase tracking-[.14em] text-amber-200">{T(`মিশন ${num(hud.quest + 1, 'bn')}/${num(QUESTS.length, 'bn')}`, `Mission ${hud.quest + 1}/${QUESTS.length}`)}</p>
            <div className="flex items-center gap-1.5">
              {streak >= 2 && <span className="rounded-full bg-amber-400/90 px-1.5 py-0.5 text-[10px] font-extrabold text-primary-950">🔥 ×{num(streak, lang)}</span>}
              <span className="shrink-0 text-[10.5px] font-semibold text-lime-200" title={L(levelInfo.title)}>{T('স্তর', 'LV')} {num(hud.level, lang)} · {num(hud.xp, lang)} XP</span>
            </div>
          </div>
          <div role="progressbar" aria-label={nextLevel ? T('পরের স্তরের অগ্রগতি', 'Progress to next level') : T('সর্বোচ্চ স্তর অর্জিত', 'Maximum level reached')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(levelProgress)} className="mt-1 h-1 overflow-hidden rounded-full bg-white/15">
            <span className="block h-full rounded-full bg-gradient-to-r from-lime-400 to-amber-300 transition-[width]" style={{ width: `${levelProgress}%` }} />
          </div>
          <div className="mt-1.5 grid grid-cols-2 gap-x-2 text-[10px]" title={T('দুটিই খেলার সূচক, বাস্তব মাটির পরিমাপ নয়।', 'Both are game indexes, not field measurements.')}>
            {[[T('মাটি-সূচক', 'Soil index'), hud.soilHealth], [T('কার্বন চর্চা', 'Carbon practice'), hud.carbonScore]].map(([label, value]) => <div key={label}>
              <div className="mb-0.5 flex items-center justify-between gap-1 text-white/70"><span className="truncate">{label}</span><span className="shrink-0 tabular">{num(value, lang)}</span></div>
              <div role="progressbar" aria-label={`${label} · ${T('খেলার সূচক, বাস্তব পরিমাপ নয়', 'game index, not a field measurement')}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value} className="h-1 overflow-hidden rounded-full bg-white/15"><span className="block h-full rounded-full bg-emerald-300" style={{ width: `${value}%` }} /></div>
            </div>)}
          </div>
          <p className="mt-0.5 text-[14.5px] font-semibold leading-snug">{fill(L(q), R)}</p>
          {/* the steps, each ticked when done (a tick and the words, not only a colour) */}
          {q.need && Object.keys(q.need).length > 1 && (
            <ul className="mt-1.5 space-y-0.5 text-[12.5px]">
              {Object.entries(q.need).map(([k, v]) => {
                const done = (hud.count[k] ?? 0) >= v; return (
                  <li key={k} className={`flex items-center gap-1.5 ${done ? 'text-emerald-200' : 'text-white/85'}`}>
                    <span className={`grid h-4 w-4 shrink-0 place-items-center rounded-full ring-1 ${done ? 'bg-emerald-500 ring-emerald-300' : 'ring-white/40'}`}>{done && <Check size={11} />}</span>
                    <span className={done ? 'line-through decoration-white/40' : ''}>{L(STEP_LABEL[k])}{v > 1 ? ` · ${num(Math.min(hud.count[k] ?? 0, v), lang)}/${num(v, lang)}` : ''}</span><span className="sr-only">{done ? T(' (হয়েছে)', ' (done)') : ''}</span>
                  </li>
                );
              })}
            </ul>
          )}
          <button type="button" onClick={() => { if (st.current?.walkToGoal()) play('tap'); }} className="mr-1.5 mt-1.5 inline-flex items-center gap-1 rounded-full bg-amber-300/90 px-2.5 py-1 text-[11.5px] font-bold text-primary-950 ring-1 ring-amber-200 hover:bg-amber-200"><Footprints size={12} />{T('রাস্তা ধরে হাঁটুন', 'Walk me there')}</button>
          {q.how && <button type="button" onClick={() => setWhy((x) => !x)} aria-expanded={why} className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11.5px] font-semibold text-emerald-200 ring-1 ring-white/15 hover:bg-white/15"><Satellite size={12} />{why ? T('লুকান', 'Hide') : T('কেন? নাসা কী দেখায়', 'Why? What NASA shows')}</button>}
          {why && <div className="mt-1.5 space-y-1 text-[12px] leading-snug">{q.problem && <p className="text-white/75">{L(q.problem)}</p>}<p className="text-emerald-200">{L(q.how)}</p></div>}
          {qNeed && (Object.keys(q.need).length === 1 || qNeed[1] > 1) && <div className="mt-1.5 flex items-center gap-2"><span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/15"><span className="block h-full rounded-full bg-amber-300 transition-[width] duration-500" style={{ width: `${Math.min(1, hud.count[qNeed[0]] / qNeed[1]) * 100}%` }} /></span><span className="text-[12px] font-semibold tabular text-white/80">{num(Math.min(hud.count[qNeed[0]], qNeed[1]), lang)}/{num(qNeed[1], lang)}</span></div>}
          <div className="mt-1.5 flex flex-wrap gap-1">
            {hud.ev.heat > 0 && <Chip icon={Sun} cls="bg-orange-500/90" text={T('তাপপ্রবাহ', 'Heatwave')} />}
            {hud.showerSoon > 0 && <Chip icon={CloudLightning} cls="bg-sky-600/90" text={T(`বৃষ্টি আসছে · ${num(Math.ceil(hud.showerSoon), 'bn')} সে.`, `Rain in ${Math.ceil(hud.showerSoon)} s`)} />}
            {hud.shower > 0 && <Chip icon={Droplets} cls="bg-sky-500/90" text={T('বৃষ্টি: জমি ভিজছে', 'Raining: plots watered')} />}
            {hud.order && <Chip icon={ShoppingBasket} cls={hud.order.left < 25 ? 'bg-red-600/90' : 'bg-amber-600/90'} text={T(`অর্ডার: ${num(hud.order.n, 'bn')} ${R.crops[hud.order.crop].bn} · +${R.cur}${num(hud.order.bonus, 'bn')} · ${num(Math.ceil(hud.order.left), 'bn')} সে.`, `Order: ${hud.order.n} ${R.crops[hud.order.crop].en} · +${R.cur}${hud.order.bonus} · ${Math.ceil(hud.order.left)} s`)} />}
            {hud.ev.storm > 0 && <Chip icon={CloudLightning} cls="bg-slate-600/90" text={L(R.storm)} />}
            {hud.pests > 0 && <Chip icon={Bug} cls="bg-red-600/90" text={T(`${num(hud.pests, 'bn')} জমিতে ${R.pestWord.bn}`, `${R.pestWord.en} on ${hud.pests}`)} />}
            {hud.ev.glut > 0 && <Chip icon={TrendingDown} cls="bg-rose-700/90" text={T(`${R.crops[R.glut].bn}র দাম পড়েছে`, `${R.crops[R.glut].en} price down`)} />}
          </div>
        </div>
      )}

      {/* a named place of the village, as the farmer walks into it */}
      {placeCard && (
        <div key={placeCard.k} className="g3-place pointer-events-none absolute inset-x-0 bottom-[244px] flex justify-center px-4 md:bottom-auto md:top-[64px]">
          <div className="text-center">
            <p className="flex items-center justify-center gap-1.5 text-[11px] font-bold uppercase tracking-[.22em] text-amber-200"><MapPin size={12} />{L(R.place)}</p>
            <p className="font-display mt-0.5 text-[24px] font-extrabold leading-tight sm:text-[32px]">{L(placeCard.p.name)}</p>
            <p className="mt-0.5 text-[11.5px] font-semibold text-white/70">{T(`চেনা জায়গা ${num(placeCard.n, 'bn')}/${num(placeCard.total, 'bn')}`, `Places found ${placeCard.n}/${placeCard.total}`)}</p>
          </div>
        </div>
      )}

      {/* centre banners: new mission, mission done, caught in the storm, safe, the win */}
      {banner && (
        <div key={banner.k} role="status" aria-live="polite" className="pointer-events-none absolute inset-x-0 top-[24%] flex justify-center px-4">
          <div className="g3-banner text-center">
            {banner.kind === 'quest' && <><p className="text-[12px] font-bold uppercase tracking-[.3em] text-amber-200">{T('নতুন মিশন', 'New mission')}</p><p className="font-display mt-1 text-[26px] font-bold sm:text-[34px]">{fill(L(QUESTS[banner.i]), R)}</p>{QUESTS[banner.i].how && <p className="mx-auto mt-2 max-w-xl text-[15px] font-medium text-emerald-100">{L(QUESTS[banner.i].how)}</p>}</>}
            {banner.kind === 'done' && <p className="font-display text-[30px] font-bold text-emerald-300 sm:text-[40px]">✓ {T('মিশন সম্পন্ন', 'Mission complete')}</p>}
            {banner.kind === 'hurt' && <><p className="font-display text-[30px] font-bold text-red-300 sm:text-[40px]">{T('খোলা জায়গায় আটকে গেলেন!', 'Caught out in the open!')}</p><p className="mt-1 text-[15px] text-white/85">{T(`চিকিৎসায় খরচ ${R.cur}${num(banner.fine, 'bn')} · পরের বার আগেই নিরাপদ বৃত্তে`, `Treatment cost ${R.cur}${banner.fine} · next time, reach the safe circle sooner`)}</p></>}
            {banner.kind === 'safe' && <p className="font-display text-[30px] font-bold text-sky-200 sm:text-[40px]">{T('আপনি নিরাপদ!', 'You are safe!')}</p>}
            {banner.kind === 'win' && <><p className="text-[13px] font-bold uppercase tracking-[.32em] text-amber-200">{T('মৌসুম জয়', 'Season won')}</p><p className="font-display g3-win mt-1 text-[34px] font-extrabold leading-tight sm:text-[52px]">{T(`জয় জয়! আজ রাতে ${R.dinner.bn}!`, `Winner winner, ${R.dinner.en} dinner!`)}</p></>}
          </div>
        </div>
      )}

      {/* bottom: the prompt, the stamina bar, and the inventory */}
      {!intro && (
        <div className="absolute inset-x-0 bottom-3 flex flex-col items-center gap-2 px-3">
          {tg?.kind === 'plot' && tg.p && (
            <div className="g3-hud mb-0.5 flex max-w-[92vw] flex-wrap items-center justify-center gap-2 rounded-2xl bg-black/65 px-3 py-1 text-[11.5px] text-white/90 shadow-md backdrop-blur-md">
              <span className="font-semibold text-amber-200">
                {tg.p.crop ? L(tg.crop) : T('ফাঁকা জমি', 'Empty Plot')}
              </span>
              {tg.p.crop ? (
                <>
                  <span className="flex items-center gap-1"><Sprout size={12} className="text-emerald-400" />{T('বৃদ্ধি', 'Growth')}: <b className="text-white">{num(Math.round(tg.p.g * 100), lang)}%</b></span>
                  <span className="flex items-center gap-1"><Droplets size={12} className={tg.p.moist > 0.4 ? 'text-sky-300' : 'text-amber-400'} />{T('আর্দ্রতা', 'Moist')}: <b className="text-white">{num(Math.round(tg.p.moist * 100), lang)}%</b></span>
                  <span className="flex items-center gap-1">{T('উর্বরতা', 'Fertility')}: <b className="text-white">{num(Math.round(((tg.p.fert ?? 0) / 0.6) * 100), lang)}%</b></span>
                  {tg.p.mulch && <span className="rounded bg-emerald-500/80 px-1 text-[9.5px] font-bold text-white">{T('মালচ', 'Mulch')}</span>}
                  {tg.p.pests > 0 && <span className="rounded bg-red-500/90 px-1 text-[9.5px] font-bold text-white animate-pulse">{T('পোকা', 'Pest')}</span>}
                  {tg.p.g >= ripeAt(g) && <span className="rounded bg-amber-400 px-1 text-[9.5px] font-bold text-primary-950 animate-pulse">{T('পাকা ফসল', 'Ripe')}</span>}
                </>
              ) : (
                <>
                  <span className="flex items-center gap-1">{T('মাটির উর্বরতা', 'Soil Fertility')}: <b className="text-white">{num(Math.round(((tg.p.fert ?? 0) / 0.6) * 100), lang)}%</b></span>
                  {tg.p.last && R.crops[tg.p.last] && <span className="text-white/70">{T('আগের ফসল', 'Last')}: <b className="text-white/90">{L(R.crops[tg.p.last])}</b></span>}
                </>
              )}
            </div>
          )}
          {prompt && !touch && (
            <button
              type="button"
              onClick={() => st.current?.act()}
              className="g3-hud group flex items-center gap-2 rounded-full px-4 py-2 text-[14px] font-semibold shadow-lg backdrop-blur-xl transition-all duration-200 hover:scale-105 active:scale-95 cursor-pointer ring-1 ring-white/30 hover:ring-amber-300"
              title={T('ক্লিক করুন বা [E] চাপুন', 'Click or press [E]')}
            >
              <kbd className="grid h-6 min-w-6 place-items-center rounded-md bg-white px-1.5 text-[12px] font-bold text-ink shadow-2xs transition-transform duration-200 group-hover:scale-110">E</kbd>
              <span>{prompt}</span>
            </button>
          )}
          <div className="flex items-center gap-2">
            <Footprints size={12} className={hud.running ? 'text-amber-300 animate-pulse' : 'text-white/60'} />
            <div className={`h-2 w-[min(60vw,320px)] overflow-hidden rounded-full bg-white/20 p-0.5 shadow-inner ${hud.stamina < 0.2 ? 'g3-stamina-low ring-1 ring-red-400' : ''}`} title={T('দম (Shift দিয়ে দৌড়)', 'Stamina (Shift to run)')}>
              <span className="block h-full rounded-full bg-gradient-to-r from-emerald-400 via-lime-300 to-amber-300 transition-[width] duration-150 shadow-sm" style={{ width: `${hud.stamina * 100}%` }} />
            </div>
            <span className="text-[10px] font-bold tracking-wider uppercase text-white/70 tabular">
              {hud.stamina > 0.05 && hud.running ? (lang === 'bn' ? 'দৌড়' : 'Run') : (lang === 'bn' ? 'হাঁটা' : 'Walk')}
            </span>
          </div>
          <div className="flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1 text-[11.5px] shadow-lg backdrop-blur-md ring-1 ring-white/20">
            <button
              type="button"
              onClick={() => st.current?.emote?.('greet')}
              className="flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold text-white/90 hover:bg-white/20 transition-all active:scale-95 cursor-pointer"
              title={T('অভিবাদন / সালাম [G]', 'Greet / Wave [G]')}
            >
              <span>👋</span>
              <span className="hidden sm:inline">{T('অভিবাদন', 'Greet')}</span>
              <kbd className="hidden sm:inline-block rounded bg-white/20 px-1 text-[9.5px]">G</kbd>
            </button>
            <span className="h-3 w-px bg-white/20" />
            <button
              type="button"
              onClick={() => st.current?.emote?.('wipe')}
              className="flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold text-white/90 hover:bg-white/20 transition-all active:scale-95 cursor-pointer"
              title={T('ঘাম মোছা ও দম নেওয়া (+৩৫% শক্তি) [T]', 'Wipe Brow & Rest (+35% Stamina) [T]')}
            >
              <span>💧</span>
              <span className="hidden sm:inline">{T('দম নেওয়া', 'Rest')}</span>
              <kbd className="hidden sm:inline-block rounded bg-white/20 px-1 text-[9.5px]">T</kbd>
            </button>
            <span className="h-3 w-px bg-white/20" />
            <button
              type="button"
              onClick={() => st.current?.emote?.('soilcheck')}
              className="flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold text-white/90 hover:bg-white/20 transition-all active:scale-95 cursor-pointer"
              title={T('মাটি পরীক্ষা [H]', 'Check Soil [H]')}
            >
              <span>🌱</span>
              <span className="hidden sm:inline">{T('মাটি পরখ', 'Check Soil')}</span>
              <kbd className="hidden sm:inline-block rounded bg-white/20 px-1 text-[9.5px]">H</kbd>
            </button>
          </div>
          <div className={`g3-hud g3-inventory flex max-w-full items-stretch gap-1.5 overflow-x-auto overscroll-x-contain rounded-2xl p-2 shadow-2xl backdrop-blur-2xl ${touch ? 'mb-[150px] sm:mb-0' : ''}`}>
            {Object.entries(R.crops).map(([k, c], n) => (
              <button key={k} type="button" onClick={() => { g.sel = k; play('tap'); }} aria-pressed={hud.sel === k} title={`${L(c)} (${num(n + 1, lang)})`}
                className={`relative flex min-w-[50px] shrink-0 flex-col items-center rounded-xl px-1.5 pb-1.5 pt-2 text-[11px] font-semibold transition-all duration-200 sm:min-w-[76px] sm:px-2.5 ${hud.sel === k ? 'scale-105 bg-white/95 text-ink shadow-[0_0_0_2px_#ffd24a,0_8px_20px_rgba(255,210,74,0.35)]' : 'bg-white/[.08] text-white/90 hover:bg-white/20 active:scale-95'}`}>
                <span className="absolute left-1.5 top-0.5 text-[9.5px] font-bold opacity-60">{num(n + 1, lang)}</span>
                {c.soil && <span className="absolute right-1 top-0.5 rounded bg-emerald-400/90 px-1 text-[8.5px] font-bold leading-[13px] text-emerald-950">{T('ডাল', 'Pulse')}</span>}
                {tg?.kind === 'plot' && tg.what === 'plant' && tg.last === k && <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-red-600 px-1.5 text-[9.5px] font-bold leading-4 text-white shadow">{T('আগে এটাই ছিল', 'Grown here last')}</span>}
                <Sprout size={17} className={hud.sel === k ? 'text-primary-700' : 'text-lime-200'} />
                <span className="mt-0.5 max-w-[56px] truncate font-medium sm:max-w-[64px]">{L(c)}</span>
                <span className="font-display text-[13.5px] font-bold tabular">×{num(hud.seeds[k], lang)}</span>
              </button>
            ))}
            <span className="mx-0.5 w-px bg-white/20" />
            {Object.entries(FERT).map(([k, f]) => (
              <button key={k} type="button" onClick={() => { const t = target(g); fertilize(g, k, t?.kind === 'plot' ? t.p : null); }} title={`${L(f.name)}: ${L(f.why)}`} aria-label={`${L(f.name)} × ${num(hud.fertilizer[k] ?? 0, lang)}`}
                className={`flex min-w-[40px] shrink-0 flex-col items-center justify-center rounded-xl px-1.5 text-[11px] font-semibold transition sm:min-w-[58px] ${k === 'urea' ? 'bg-sky-400/15' : 'bg-amber-700/30'} hover:bg-white/20 active:scale-95`}>
                <span aria-hidden="true">{k === 'urea' ? '⚗️' : '🍂'}</span><span className="hidden max-w-[56px] truncate sm:block">{k === 'urea' ? T('ইউরিয়া', 'Urea') : T('কম্পোস্ট', 'Compost')}</span><span className="font-display text-[13px] font-bold tabular">×{num(hud.fertilizer[k] ?? 0, lang)}</span>
              </button>
            ))}
            <span className="mx-0.5 w-px bg-white/20" />
            <div className="flex min-w-[52px] shrink-0 flex-col items-center justify-center rounded-xl bg-white/[.08] px-1.5 text-[11px] font-semibold sm:min-w-[62px] sm:px-2" title={T('বালতির পানি', 'Water can')}>
              <Droplets size={16} className="text-sky-300" /><span className="font-display text-[13px] font-bold tabular">{num(hud.can, lang)}/{num(hud.canMax, lang)}</span>
              <span className="mt-1 h-1.5 w-11 overflow-hidden rounded-full bg-white/20"><span className="block h-full rounded-full bg-gradient-to-r from-sky-400 to-sky-200 transition-[width]" style={{ width: `${(hud.can / hud.canMax) * 100}%` }} /></span>
            </div>
            <div className="flex min-w-[46px] shrink-0 flex-col items-center justify-center rounded-xl bg-white/[.08] px-1.5 text-[11px] font-semibold sm:min-w-[58px] sm:px-2" title={T('ঝুড়ি', 'Basket')}>
              <ShoppingBasket size={16} className="text-amber-200" /><span className="font-display text-[13px] font-bold tabular">{num(hud.basketN, lang)}</span>
            </div>
          </div>
        </div>
      )}

      {/* touch controls: joystick left, action and run right */}
      {touch && !intro && <TouchControls stage={st} prompt={prompt} running={running} setRunning={setRunning} />}

      <div className={`absolute bottom-3 right-3 hidden flex-col gap-1.5 sm:flex ${intro ? 'opacity-0' : ''} ${touch ? '!hidden' : ''}`}>
        {xrBtns(18)}
        <RoundBtn wide onClick={() => dispatch({ type: 'set', patch: { lang: lang === 'bn' ? 'en' : 'bn' } })} label={lang === 'bn' ? 'Switch to English' : 'বাংলায় দেখুন'}><span className="text-[11.5px] font-bold">{lang === 'bn' ? 'English' : 'বাংলা'}</span></RoundBtn>
        <RoundBtn onClick={() => setSat(st.current?.toggleSat() ?? false)} on={sat} label={T('উপগ্রহের চোখ (N)', 'Satellite view (N)')}><Satellite size={18} /></RoundBtn>
        <RoundBtn onClick={() => { note(g, 'advised'); setPanel('kiosk'); g.paused = true; }} label="Agros"><Smartphone size={18} /></RoundBtn>
        <RoundBtn onClick={() => setMute(!muted)} label={muted ? T('শব্দ চালু', 'Sound on') : T('শব্দ বন্ধ', 'Sound off')}>{muted ? <VolumeX size={18} /> : <Volume2 size={18} />}</RoundBtn>
        <RoundBtn onClick={() => setMusicOn(!music)} on={music} label={music ? T('সুর বন্ধ', 'Music off') : T('সুর চালু', 'Music on')}><Music size={18} /></RoundBtn>
        <RoundBtn onClick={() => setHelperOpen((o) => !o)} on={helperOpen || !!helperRun} label={T('চক্র এজেন্ট — সহকারী (C)', 'Chakra Agent — helper (C)')}><ChakraLogo size={22} spin={!!helperRun} /></RoundBtn>
        <RoundBtn onClick={() => setPhoto(true)} label={T('ছবি তোলা (P)', 'Photo mode (P)')}><Camera size={18} /></RoundBtn>
        <RoundBtn onClick={() => setPaused(true)} label={T('বিরতি (Esc)', 'Pause (Esc)')}><Pause size={18} /></RoundBtn>
      </div>
      {sat && !intro && (() => {
        const ly = SAT_LAYERS.find((x) => x.id === layer) ?? SAT_LAYERS[0];
        return (
          <div className={`absolute left-1/2 flex w-[min(94vw,620px)] -translate-x-1/2 flex-col items-center gap-1.5 ${touch ? 'bottom-[262px] sm:bottom-[132px]' : 'bottom-[132px]'}`}>
            <div className="flex flex-wrap justify-center gap-1">
              {SAT_LAYERS.map((x) => (
                <button
                  key={x.id}
                  type="button"
                  onClick={() => { setLayer(x.id); st.current?.setLayer(x.id); play('tap'); }}
                  aria-pressed={layer === x.id}
                  className={`g3-hud rounded-full px-3 py-1 text-[12px] font-semibold transition ${layer === x.id ? '!bg-emerald-500/90 text-white shadow-md' : 'hover:bg-white/20'}`}
                >
                  {L(x)}
                </button>
              ))}
            </div>
            <div className="g3-hud flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-full px-3.5 py-1.5 text-[12px] font-semibold">
              <Satellite size={13} className="text-emerald-300 animate-pulse" />
              <span className="text-white/60 font-mono text-[11px]">{ly.sat}</span>
              {ly.legend.map(([c, bn, en]) => (
                <span key={c} className="inline-flex items-center gap-1">
                  <i className="h-2.5 w-2.5 rounded-full ring-1 ring-white/30" style={{ background: c }} />
                  {T(bn, en)}
                </span>
              ))}
            </div>
            <p className="g3-hud rounded-full px-3.5 py-1 text-center text-[11px] leading-5 text-white/75">
              {T('রঙগুলো খেলার সিমুলেশন, এই মাঠের বাস্তব উপগ্রহ মাপ নয়।', 'Colours are simulated for play, not satellite measurements of this field.')}
            </p>
          </div>
        );
      })()}

      {toast && <div key={toast.k} className="g3-toast hint-in g3-hud absolute bottom-[150px] left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-4 py-2 text-[13.5px] font-medium">{L(toast.text)}</div>}

      {/* চক্র এজেন্ট: the phone, or a slim line while it works with the phone put away */}
      {helperOpen && !intro && !photo && <GameHelper g={g} stage={st} R={R} T={T} L={L} lang={lang} tick={hud} run={helperRun} chat={helperChat} onAsk={askHelper} onClose={() => setHelperOpen(false)} />}
      {!helperOpen && helperRun && !photo && (
        <div className="pointer-events-auto absolute left-1/2 top-[58px] z-20 flex -translate-x-1/2 items-center gap-2 rounded-full g3-hud py-1.5 pl-2 pr-1.5 text-[12.5px]">
          <ChakraLogo size={22} spin />
          <button type="button" onClick={() => setHelperOpen(true)} className="max-w-[52vw] truncate">{T('চক্র কাজ করছে', 'Chakra is working')}: {L(JOBS[helperRun.id].title)}</button>
          <button type="button" onClick={() => st.current?.stopJob()} className="rounded-full bg-white/15 px-2.5 py-1 font-semibold hover:bg-white/25">{T('থামো', 'Stop')}</button>
        </div>
      )}

      {/* photo mode: only the picture and this bar */}
      {photo && (
        <div className="g3-photo-bar absolute inset-x-0 bottom-0 flex flex-col items-center gap-2 px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-10">
          <p className="g3-hud rounded-full px-3 py-1 text-[12.5px] text-white/80">{touch ? T('আঙুলে টেনে ঘোরান, দুই আঙুলে জুম', 'Drag to turn, pinch to zoom') : T('মাউস টেনে ঘোরান, চাকায় জুম · Enter ছবি · Esc ফেরা', 'Drag to turn, wheel to zoom · Enter shoots · Esc returns')}</p>
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setPhoto(false)} className="g3-hud grid h-11 w-11 place-items-center rounded-full" aria-label={T('খেলায় ফিরুন', 'Back to the game')}><X size={18} /></button>
            <button type="button" onClick={shoot} className="grid h-16 w-16 place-items-center rounded-full border-4 border-white/90 bg-white/20 shadow-2xl transition-transform hover:scale-105 active:scale-95" aria-label={T('ছবি তুলুন', 'Take the photo')}><span className="h-11 w-11 rounded-full bg-white" /></button>
            <span className="h-11 w-11" aria-hidden="true" />
          </div>
        </div>
      )}
      {flash ? <div key={flash} className="g3-flash pointer-events-none absolute inset-0 bg-white" onAnimationEnd={() => setFlash(0)} /> : null}

      {/* the drop from orbit */}
      {intro && (
        <div className="g3-intro absolute inset-0 flex flex-col items-center justify-between p-6">
          <div className="g3-drop mt-[13vh] text-center">
            <p className="flex items-center justify-center gap-2 text-[12px] font-bold uppercase tracking-[.38em] text-emerald-300"><Satellite size={14} className="animate-pulse" />{T('Agros উপগ্রহ থেকে নামছেন', 'Dropping in from the Agros satellite')}</p>
            <p className="font-display mt-2 text-[36px] font-extrabold leading-tight drop-shadow-[0_4px_22px_rgba(0,0,0,.55)] sm:text-[54px]">{R.flag} {L(R.place)}</p>
            <p className="mt-1 text-[16px] font-semibold text-white/85">{L(R.place.area)}</p>
            <p className="mt-2 flex items-center justify-center gap-1.5 text-[12px] text-white/50"><MapPin size={11} />{L(R.farmer)} · {L(R.farmer.trait)}</p>
          </div>
          <IntroTip L={L} T={T} />
          <button type="button" onClick={() => st.current?.skipIntro()} className="g3-hud rounded-full px-5 py-2 text-[14px] font-semibold hover:scale-105 transition-transform">{T('এড়িয়ে যান', 'Skip')} →</button>
        </div>
      )}

      {panel === 'office' && <OfficePanel g={g} R={R} T={T} L={L} onClose={closePanel} onDone={() => { play('coin'); setHud(snapshot(g)); }} />}
      {panel && panel !== 'office' && <Panel kind={panel} g={g} hud={hud} R={R} onClose={closePanel} onWhatIf={onWhatIf} onQuizDone={(ok) => { answerQuiz(g, ok); setPanel(null); }} />}
      {paused && !panel && (
        <div className="absolute inset-0 grid place-items-center bg-black/55 p-4 backdrop-blur-sm">
          <div role="dialog" aria-modal="true" aria-labelledby="game-pause-title" tabIndex={-1} className="g3-panel max-h-full w-full max-w-sm overflow-y-auto overscroll-contain rounded-[26px] p-6 text-center">
            <p id="game-pause-title" className="font-display text-[26px] font-bold">{T('বিরতি', 'Paused')}</p>
            <div className="mt-3 flex items-center justify-center gap-3 rounded-2xl bg-white/10 p-3 text-left ring-1 ring-white/15">
              <span className="grid h-12 w-12 place-items-center rounded-xl text-[24px]" style={{ background: stage(R.country) }}>{R.flag}</span>
              <div className="min-w-0 flex-1">
                <p className="font-display text-[15px] font-bold leading-tight truncate">{L(R.farmer)}</p>
                <p className="text-[12px] text-emerald-300 font-medium truncate">{L(R.farmer.trait)}</p>
                <p className="text-[11px] text-white/60">⚡ {T(`গতি ${num(R.farmer.speed, 'bn')} · দৌড় ${num(R.farmer.run, 'bn')} m/s`, `Speed ${R.farmer.speed} · Run ${R.farmer.run} m/s`)}</p>
              </div>
            </div>
            <div className="mt-4 flex flex-col gap-2">
              <button type="button" onClick={() => setPaused(false)} className="btn-gloss inline-flex items-center justify-center gap-2 rounded-full px-5 py-3 font-semibold text-white cursor-pointer"><Play size={17} />{T('চালিয়ে যান', 'Resume')}</button>
              <button
                type="button"
                onClick={() => dispatch({ type: 'set', patch: { lang: lang === 'bn' ? 'en' : 'bn' } })}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-white/10 px-5 py-3 font-semibold ring-1 ring-white/15 hover:bg-white/15 text-white cursor-pointer"
              >
                <Languages size={16} />
                {lang === 'bn' ? 'English' : 'বাংলা'}
              </button>
              <button type="button" onClick={onRestart} className="inline-flex items-center justify-center gap-2 rounded-full bg-white/10 px-5 py-3 font-semibold ring-1 ring-white/15 hover:bg-white/15 cursor-pointer"><RotateCcw size={16} />{T('আবার শুরু', 'Restart')}</button>
              <button type="button" onClick={() => setMute(!muted)} className="inline-flex items-center justify-center gap-2 rounded-full bg-white/10 px-5 py-3 font-semibold ring-1 ring-white/15 hover:bg-white/15 cursor-pointer">{muted ? <VolumeX size={16} /> : <Volume2 size={16} />}{muted ? T('শব্দ চালু করুন', 'Turn sound on') : T('শব্দ বন্ধ করুন', 'Turn sound off')}</button>
              <button type="button" onClick={() => setMusicOn(!music)} aria-pressed={music} className="inline-flex items-center justify-center gap-2 rounded-full bg-white/10 px-5 py-3 font-semibold ring-1 ring-white/15 hover:bg-white/15 cursor-pointer"><Music size={16} />{music ? T('সুর বন্ধ করুন', 'Turn music off') : T('সুর চালু করুন', 'Turn music on')}</button>
              <button type="button" onClick={() => setShowSettings((v) => !v)} aria-expanded={showSettings} aria-controls="game-settings" className="inline-flex items-center justify-center gap-2 rounded-full bg-white/10 px-5 py-3 font-semibold ring-1 ring-white/15 hover:bg-white/15 cursor-pointer"><SlidersHorizontal size={16} />{T('সেটিংস', 'Settings')}</button>
              {showSettings && <GameSettings id="game-settings" prefs={prefs} setPref={setPref} reset={() => setPrefs({ ...DEFAULT_SETTINGS })} T={T} lang={lang} dispatch={dispatch} />}
              <button type="button" onClick={onQuit} className="inline-flex items-center justify-center gap-2 rounded-full px-5 py-3 font-semibold text-white/70 hover:text-white cursor-pointer"><LogOut size={16} />{T('খেলা ছেড়ে বের হন', 'Quit the game')}</button>
            </div>
            <p className="mt-4 text-[12.5px] leading-5 text-white/60">{touch ? T('বাঁয়ের চাকা দিয়ে হাঁটুন, ডানে টেনে চারপাশ দেখুন, দুই আঙুলে জুম।', 'Walk with the left stick, drag on the right to look, pinch to zoom.') : T('WASD হাঁটা · Shift ধরে দৌড় / R টগল · E/F/Space কাজ · মাউস টেনে দেখা · চাকা জুম · 1–4 বীজ · N উপগ্রহ', 'WASD walk · hold Shift / press R to run · E/F/Space act · drag to look · wheel zoom · 1–4 seed · N satellite')}</p>
          </div>
        </div>
      )}
      {broke && (
        <div className="absolute inset-0 grid place-items-center bg-black/55 p-4 backdrop-blur-sm">
          <div role="alertdialog" aria-modal="true" aria-labelledby="game-broke-title" tabIndex={-1} className="g3-panel max-w-sm rounded-[24px] p-6 text-center">
            <p id="game-broke-title" className="font-display text-[22px] font-semibold">{T('টাকা আর বীজ — দুটোই শেষ', 'Out of money and seed')}</p>
            <p className="mt-2 text-[15px] text-white/75">{T('খরচের আগে হিসাব — এটাই Agros-এর মূল কথা। আবার চেষ্টা করুন!', 'Plan before you spend — that is the heart of Agros. Try again!')}</p>
            <button type="button" onClick={onRestart} className="btn-gloss mt-4 inline-flex items-center gap-2 rounded-full px-5 py-2.5 font-semibold text-white"><RotateCcw size={16} />{T('আবার শুরু', 'Restart')}</button>
          </div>
        </div>
      )}
    </div>
  );
}

function promptText(tg, R, T, L, hud) {
  if (!tg) return null;
  if (tg.kind === 'station') return { shed: T('বীজ কিনুন', 'Buy seed'), water: T('বালতি ভরুন', 'Fill the can'), market: hud.basketN ? T('ফসল বিক্রি করুন', 'Sell the crop') : T('ঝুড়ি খালি', 'Basket empty'), kiosk: T('Agros খুলুন', 'Open Agros') }[tg.id] + ` · ${L(R.names[tg.id])}`;
  const c = tg.crop ? L(tg.crop) : '';
  return {
    spray: R.pestWord.en === 'wild boar' ? T('শূকর তাড়ান', 'Chase off the boar') : T('ব্যবস্থা নিন', 'Treat the plot'), clear: T('মরা গাছ সরান', 'Clear the dead plants'),
    plant: T(`${c} বুনুন`, `Sow ${c}`) + (tg.rot === 'repeat' ? T(' · আবার একই ফসল: পোকা জমবে', ' · same crop again: pests build up') : tg.rot === 'rotate' ? T(' · ফসল বদল ✓', ' · crop rotated ✓') : ''), noseed: T('বীজ নেই — দোকানে যান', 'No seed — go to the shop'), harvest: T(`${c} তুলুন`, `Harvest the ${c}`),
    nowater: T('বালতি খালি — পানি আনুন', 'Can empty — fetch water'), wet: T(`${c} বাড়ছে · মাটি ভেজা`, `${c} growing · soil wet`), water: T(`${c}-এ পানি দিন`, `Water the ${c}`),
  }[tg.what];
}

function Chip({ icon: Icon, cls, text }) {
  return <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-semibold text-white ${cls}`}><Icon size={12} className="animate-pulse" />{text}</span>;
}
// The VR door, shown when the browser can open an immersive VR session (a Quest, or a PC headset), with the controls.
function PlayVR({ T, onPlay }) {
  const [help, setHelp] = useState(false);
  return (
    <div className="absolute left-1/2 top-[64px] z-10 flex w-[min(92vw,420px)] -translate-x-1/2 flex-col items-center gap-1.5">
      <div className="flex items-center gap-1.5">
        <button type="button" onClick={onPlay} className="btn-gloss inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-[15px] font-semibold text-white shadow-lg"><Glasses size={18} />{T('VR-তে খেলুন', 'Play in VR')}</button>
        <button type="button" onClick={() => setHelp((h) => !h)} aria-expanded={help} className="g3-hud rounded-full px-3 py-2 text-[13px] font-semibold">{T('নিয়ম', 'Controls')}</button>
      </div>
      {help && (
        <div className="g3-hud rounded-2xl px-4 py-3 text-[12.5px] leading-5 text-white/85">
          <p>{T('আপনিই কৃষক: ঘরে হাঁটলে কৃষকও হাঁটে।', 'You are the farmer: walk in your room and the farmer walks.')}</p>
          <p>{T('বাঁ স্টিক: হাঁটা (গ্রিপ ধরে দৌড়) · ডান স্টিক: পাশে ঠেললে ঘোরা, সামনে ঠেলে ছাড়লে লাফ (টেলিপোর্ট)', 'Left stick: walk (hold grip to run) · Right stick: sideways turns, push forward and release to teleport')}</p>
          <p>{T('জমি, দোকান, পাম্প, হাট বা মানুষের দিকে তাক করে ট্রিগার: কাজ · A: যেখানে দাঁড়িয়ে সেখানে কাজ · B: বন্ধ', 'Point at a plot, the shop, the pump, the market or a person and pull the trigger to act · A: act where you stand · B: close')}</p>
          <p>{T('X: মেনু (দৃষ্টি, আরাম, বীজ, উপগ্রহ, চক্র এজেন্ট) · Y: পরের বীজ · বাঁ কবজির দিকে তাকান: টাকা, সময়, পানি, মিশন', 'X: menu (view, comfort, seed, satellite, Chakra Agent) · Y: next seed · look at your left wrist: money, time, water, mission')}</p>
        </div>
      )}
    </div>
  );
}

function RoundBtn({ children, onClick, label, on, wide }) {
  return <button type="button" onClick={onClick} aria-label={label} title={label} aria-pressed={on} className={`g3-hud grid h-11 ${wide ? 'min-w-11 px-3 whitespace-nowrap' : 'w-11'} place-items-center rounded-full transition active:scale-90 ${on ? '!bg-emerald-500/90' : 'hover:!bg-white/20'}`}>{children}</button>;
}

// A thumb stick on the left half; the action and run buttons on the right, like a mobile shooter.
// the pause menu's settings: camera turn speed, invert up/down, view width and HUD text size, kept on this device
function GameSettings({ id, prefs, setPref, reset, T, lang, dispatch }) {
  const row = (k, label, fmt) => {
    const r = SETTING_RANGES[k];
    return (
      <label className="block">
        <span className="flex justify-between text-[13px]"><span>{label}</span><b className="tabular text-emerald-200">{fmt(prefs[k])}</b></span>
        <input type="range" min={r.min} max={r.max} step={r.step} value={prefs[k]} onChange={(e) => setPref(k, e.target.value)} className="mt-1 w-full accent-emerald-400" />
      </label>
    );
  };
  const x = (v) => `${num(v, lang, { dp: 1 })}×`;
  return (
    <div id={id} className="space-y-3 rounded-2xl bg-white/10 p-4 text-left ring-1 ring-white/15">
      {dispatch && (
        <div className="flex items-center justify-between text-[13px]">
          <span>{T('ভাষা', 'Language')}</span>
          <button
            type="button"
            onClick={() => dispatch({ type: 'set', patch: { lang: lang === 'bn' ? 'en' : 'bn' } })}
            className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 font-bold text-emerald-200 ring-1 ring-emerald-400/40 hover:bg-emerald-500/30 transition cursor-pointer"
          >
            <Languages size={13} />
            <span>{lang === 'bn' ? 'English' : 'বাংলা'}</span>
          </button>
        </div>
      )}
      {row('look', T('ক্যামেরা ঘোরার গতি', 'Camera turn speed'), x)}
      {row('fov', T('দৃষ্টির প্রস্থ', 'Field of view'), (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${num(Math.abs(v), lang)}°`)}
      {row('text', T('লেখার আকার', 'Text size'), x)}
      <label className="flex items-center justify-between text-[13px]">
        <span>{T('উপর-নিচ উল্টো দেখা', 'Invert look up/down')}</span>
        <input type="checkbox" checked={prefs.invertY} onChange={(e) => setPref('invertY', e.target.checked)} className="h-4 w-4 accent-emerald-400" />
      </label>
      <label className="flex items-center justify-between text-[13px]">
        <span>{T('দ্রুত হাঁটা (Shift দিলে দৌড়)', 'Fast walk (Shift still runs)')}</span>
        <input type="checkbox" checked={!!prefs.fastWalk} onChange={(e) => setPref('fastWalk', e.target.checked)} className="h-4 w-4 accent-emerald-400" />
      </label>
      <button type="button" onClick={reset} disabled={isDefault(prefs)} className="text-[12.5px] font-semibold text-white/70 underline-offset-2 hover:text-white hover:underline disabled:opacity-40 disabled:no-underline">{T('আগের মতো করুন', 'Reset to defaults')}</button>
    </div>
  );
}

// while the camera drops from orbit, one mission tip at a time (the idea of a loading screen's rotating tips)
function IntroTip({ L, T }) {
  const tips = QUESTS.filter((x) => x.how);
  const [i, setI] = useState(() => Math.floor(Math.random() * tips.length));
  useEffect(() => { const t = setInterval(() => setI((n) => (n + 1) % tips.length), 2800); return () => clearInterval(t); }, [tips.length]);
  if (!tips.length) return null;
  return (
    <p key={i} aria-live="polite" className="g3-tip mx-auto max-w-[min(92vw,520px)] text-center text-[13px] leading-5 text-white/75">
      <span className="mr-1.5 font-bold uppercase tracking-wider text-emerald-300">{T('টিপ', 'Tip')}</span>{L(tips[i].how)}
    </p>
  );
}

function TouchControls({ stage, prompt, running, setRunning }) {
  const { T } = useStore();
  const base = useRef(null), knob = useRef(null), id = useRef(null);
  const move = (e) => {
    if (id.current !== e.pointerId) return;
    const r = base.current.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let dx = (e.clientX - cx) / (r.width / 2), dy = (e.clientY - cy) / (r.height / 2); const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
    knob.current.style.transform = `translate(${dx * 36}px, ${dy * 36}px)`;
    const magnitude = Math.hypot(dx, dy), dead = 0.1;
    const strength = magnitude <= dead ? 0 : (magnitude - dead) / (1 - dead);
    stage.current?.setJoy(magnitude ? (dx / magnitude) * strength : 0, magnitude ? (-dy / magnitude) * strength : 0);
  };
  const end = (e) => { if (id.current !== e.pointerId) return; id.current = null; knob.current.style.transform = ''; stage.current?.setJoy(0, 0); };
  const hasPrompt = !!prompt;
  return (
    <>
      <div ref={base} className="g3-stick g3-joystick absolute bottom-6 left-6 grid h-[126px] w-[126px] place-items-center rounded-full touch-none select-none"
        onPointerDown={(e) => { id.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); move(e); }} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
        <span className="g3-stick-pip n" />
        <span className="g3-stick-pip s" />
        <span className="g3-stick-pip w" />
        <span className="g3-stick-pip e" />
        <span ref={knob} className="pointer-events-none relative grid h-[56px] w-[56px] place-items-center rounded-full bg-gradient-to-b from-white/95 to-white/70 shadow-lg transition-transform duration-75">
          <span className="h-4 w-4 rounded-full border border-black/15 bg-white/40" />
        </span>
      </div>
      <div className="g3-touch-actions absolute bottom-6 right-5 flex items-end gap-3 select-none">
        <button type="button" onClick={() => { if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(8); setRunning((r) => { stage.current?.setRun(!r); return !r; }); }} aria-pressed={running}
          className={`g3-hud relative grid h-14 w-14 place-items-center rounded-full transition-transform active:scale-90 ${running ? '!bg-emerald-500/90 shadow-[0_0_16px_rgba(34,197,94,0.6)]' : ''}`} aria-label={T('দৌড়', 'Run')}>
          <Footprints size={22} className={running ? 'animate-bounce' : ''} />
          {running && <span className="absolute -top-1 -right-1 flex h-3 w-3"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span><span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span></span>}
        </button>
        <button type="button" onClick={() => { if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(12); stage.current?.act(); }}
          className={`g3-act grid h-[88px] w-[88px] place-items-center rounded-full text-center transition-all ${hasPrompt ? 'has-prompt' : ''}`} aria-label={prompt ?? T('কাজ', 'Act')}>
          <span className="flex flex-col items-center gap-0.5 px-1 text-[10.5px] font-bold leading-tight">
            {prompt?.includes('তুলুন') || prompt?.includes('Harvest') ? <Sprout size={26} /> :
              prompt?.includes('পানি') || prompt?.includes('Water') ? <Droplets size={26} /> :
                prompt?.includes('বিক্রি') || prompt?.includes('Sell') ? <Coins size={26} /> :
                  prompt?.includes('Agros') ? <Smartphone size={26} /> :
                    <Hand size={26} />}
            {prompt ? prompt.split(' · ')[0] : T('কাজ', 'Act')}
          </span>
        </button>
      </div>
    </>
  );
}

function Panel({ kind, g, hud, R, onClose, onQuizDone, onWhatIf }) {
  const { T, L, s } = useStore();
  const lang = s.lang;
  const [pick, setPick] = useState(null);
  const Q = quizOf(g);
  const next = QUESTS[g.quest];
  return (
    <div className="absolute inset-0 grid place-items-center overflow-y-auto bg-black/45 p-3 backdrop-blur-[3px]">
      <div role="dialog" aria-modal="true" aria-label={kind === 'shop' ? L(R.names.shed) : kind === 'kiosk' ? `Agros · ${L(R.names.kiosk)}` : T('Agros-এর প্রশ্ন', 'Agros question')} tabIndex={-1} className={`outcome-in g3-panel w-full rounded-[26px] p-5 sm:p-6 ${kind === 'kiosk' ? 'max-w-3xl' : 'max-w-xl'}`}>
        {kind === 'shop' && (<>
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div className="flex items-center gap-3">
              <span className="grid h-11 w-11 place-items-center rounded-2xl bg-amber-400/20 text-[22px] ring-1 ring-amber-400/40">🏪</span>
              <div>
                <div className="flex items-center gap-2">
                  <p className="font-display text-[21px] font-semibold">{L(R.names.shed)}</p>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[11px] font-semibold text-emerald-300 ring-1 ring-emerald-500/30">✓ {T('অনুমোদিত ডিলার', 'Certified Dealer')}</span>
                </div>
                <p className="text-[12.5px] font-medium text-emerald-300">
                  {T('দোকানদার রফিক ভাই: "আসসালামু আলাইকুম! খাঁটি বীজ আর সার মজুত আছে — কোনটা লাগবে?"', 'Shopkeeper Rafiq: "Greetings! Fresh certified seeds & fertilisers in stock — what do you need?"')}
                </p>
              </div>
            </div>
            <div className="text-right">
              <span className="text-[11.5px] uppercase tracking-wider text-white/50">{T('হাতে নগদ', 'Cash in hand')}</span>
              <p className="text-[17px] font-bold tabular text-amber-300">{R.cur}{num(hud.money, lang)}</p>
            </div>
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {Object.entries(R.crops).map(([k, c]) => (
              <div key={k} className="rounded-2xl bg-white/[.07] p-3 ring-1 ring-white/10">
                <div className="flex items-center justify-between">
                  <p className="flex items-center gap-2 text-[16px] font-semibold"><Sprout size={17} className="text-lime-300" />{L(c)}</p>
                  <div className="flex flex-wrap gap-1">
                    {c.soil && <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-200">🌱 {T('লিগিউম', 'N₂-fixing')}</span>}
                    {c.thirst <= 1 && <span className="rounded-full bg-sky-500/20 px-2 py-0.5 text-[10.5px] font-semibold text-sky-200">💧 {T('স্বল্প পানি', 'Low water')}</span>}
                    {hud.surge === k && <span className="rounded-full bg-rose-500/20 px-2 py-0.5 text-[10.5px] font-semibold text-rose-200 animate-pulse">🔥 {T('উচ্চ চাহিদা', 'Surge')}</span>}
                  </div>
                </div>
                <p className="mt-1 text-[12.5px] leading-5 text-white/65">{T(`বীজ ${R.cur}${num(c.cost, 'bn')} · বিক্রি ${R.cur}${num(priceOf(g, k), 'bn')} · পাকে ~${num(c.grow, 'bn')} সে.`, `Seed ${R.cur}${c.cost} · sells ${R.cur}${priceOf(g, k)} · ripens ~${c.grow}s`)}</p>
                <p className="flex items-center gap-0.5 text-[12.5px] text-white/65">{T('পানি', 'Water')}: {Array.from({ length: Math.max(1, Math.round(c.thirst * 2)) }, (_, i) => <Droplets key={i} size={12} className="text-sky-300" />)}{c.soil ? T(' · মাটি উর্বর করে', ' · enriches soil') : ''}{k === R.glut ? T(' · দাম ওঠানামা করে', ' · price swings') : ''}</p>
                <div className="mt-2 flex gap-1.5">{[3, 6].map((n) => <button key={n} type="button" disabled={hud.money < c.cost * n} onClick={() => buy(g, k, n)} className="rounded-full bg-emerald-500 px-3 py-1.5 text-[13px] font-semibold text-white disabled:opacity-35">{T(`${num(n, 'bn')}টি · ${R.cur}${num(c.cost * n, 'bn')}`, `${n} · ${R.cur}${c.cost * n}`)}</button>)}</div>
              </div>
            ))}
          </div>
          <p className="mt-4 text-[13px] font-bold uppercase tracking-wide text-white/60">{T('সার: একটা বেছে নিন', 'Fertiliser: choose one')}</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {Object.entries(FERT).map(([k, f]) => (
              <div key={k} className="rounded-2xl bg-white/[.07] p-3 ring-1 ring-white/10">
                <p className="text-[16px] font-semibold">{k === 'urea' ? '⚗️ ' : '🍂 '}{L(f.name)} <span className="text-[13px] font-medium text-amber-200">{R.cur}{num(f.cost, lang)}</span></p>
                <p className="mt-1 text-[12.5px] leading-5 text-white/70">{L(f.why)}</p>
                <div className="mt-2 flex gap-1.5">{[1, 3].map((n) => <button key={n} type="button" disabled={hud.money < f.cost * n} onClick={() => buyFertilizer(g, k, n)} className="rounded-full bg-emerald-500 px-3 py-1.5 text-[13px] font-semibold text-white disabled:opacity-35">{T(`${num(n, 'bn')}টি · ${R.cur}${num(f.cost * n, 'bn')}`, `${n} · ${R.cur}${f.cost * n}`)}</button>)}</div>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[12px] text-white/55">{T('মাঠে বেড়ে ওঠা ফসলের ওপর দাঁড়িয়ে নিচের সারের বোতাম চাপুন। দাম আর প্রভাব খেলার নিয়ম, আসল দাম নয়।', 'Stand on a growing crop and tap the fertiliser button below. Prices and effects are game rules, not real prices.')}</p>
          <button type="button" onClick={onClose} className="btn-gloss mt-4 inline-flex items-center gap-2 rounded-full px-5 py-2.5 font-semibold text-white">{T('মাঠে ফিরি', 'Back to the field')}<ArrowRight size={16} /></button>
        </>)}
        {kind === 'kiosk' && (<>
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div className="flex items-center gap-3">
              <span className="grid h-11 w-11 place-items-center rounded-2xl bg-sky-400/20 text-[22px] ring-1 ring-sky-400/40">🏛️</span>
              <div>
                <div className="flex items-center gap-2">
                  <p className="font-display text-[21px] font-semibold">Agros · {L(R.names.kiosk)}</p>
                  <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/20 px-2 py-0.5 text-[11px] font-semibold text-sky-300 ring-1 ring-sky-500/30">🏛️ {T('উপসহকারী কৃষি কর্মকর্তা', 'SAAO Officer')}</span>
                </div>
                <p className="text-[12.5px] font-medium text-sky-300">
                  {T('উপসহকারী কৃষি কর্মকর্তা: "স্বাগতম! নাসা উপগ্রহ ও আবহাওয়ার লাইভ রেকর্ড দেখে পরামর্শ নিন।"', 'Extension Officer: "Welcome! Get advice from NASA satellite records & live ground forecasts."')}
                </p>
              </div>
            </div>
          </div>
          <Suspense fallback={<p className="mt-3 text-[14px] text-white/70">{T('খুলছে…', 'Opening…')}</p>}>
            <div className="mt-3"><FieldStation g={g} hud={hud} R={R} onWhatIf={onWhatIf && ((w) => { onClose(); onWhatIf(w); })}>
              <div className="mt-3 rounded-2xl bg-white/[.07] p-3 ring-1 ring-white/10">
                <p className="text-[13px] font-semibold text-white/60">{T('এখনকার আবহাওয়া', 'Weather now')}</p>
                <p className="text-[15.5px] font-semibold">{hud.ev.heat > 0 ? T('তাপপ্রবাহ — ঘন ঘন পানি দিন', 'Heatwave — water often') : hud.ev.storm > 0 ? L(R.storm) : hud.ev.zone ? T(`${R.storm.bn} আসছে — নিরাপদ বৃত্তে যান`, `${R.storm.en} coming — get to the safe circle`) : T('স্বাভাবিক, পরিষ্কার আকাশ', 'Normal, clear sky')}</p>
              </div>
              <div className="mt-2 rounded-2xl bg-white/[.07] p-3 ring-1 ring-white/10">
                <p className="text-[13px] font-semibold text-white/60">{T('আজকের বাজারদর', "Today's prices")}</p>
                <div className="mt-1 grid grid-cols-2 gap-x-4 gap-y-1 text-[14.5px]">{Object.keys(R.crops).map((k) => <span key={k} className="flex justify-between"><span>{L(R.crops[k])}</span><b className={hud.ev.glut > 0 && k === R.glut ? 'text-red-300' : hud.surge === k ? 'text-amber-200' : ''}>{R.cur}{num(priceOf(g, k), lang)} {(() => { const d = priceTrend(g, k); return d > 0 ? <span title={T('আগের হাটের চেয়ে বেশি', 'Up since the last market day')}>▲</span> : d < 0 ? <span title={T('আগের হাটের চেয়ে কম', 'Down since the last market day')}>▼</span> : null; })()}{hud.surge === k ? T(' চাহিদা', ' demand') : ''}</b></span>)}</div>
              </div>
              {next && <p className="mt-2 flex items-start gap-2 rounded-2xl bg-emerald-400/10 p-3 text-[14px] leading-6 text-emerald-100"><Info size={16} className="mt-1 shrink-0" />{fill(L(next), R)}</p>}
              {Object.keys(hud.perks).length > 0 && <p className="mt-2 text-[13.5px] text-white/65">{T('আপনার অর্জন', 'Earned')}: {Object.values(R.quiz).filter((x) => hud.perks[x.perk]).map((x) => L(x.perkText)).join(' · ')}</p>}
            </FieldStation></div>
          </Suspense>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link to={R.account ?? '/farmer'} className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2.5 font-semibold ring-1 ring-white/15">{T(`${R.farmer.bn}-এর আসল অ্যাকাউন্ট`, `${R.farmer.en}’s real account`)}<ArrowRight size={15} /></Link>
            <button type="button" onClick={onClose} className="btn-gloss inline-flex items-center gap-2 rounded-full px-5 py-2.5 font-semibold text-white">{T('মাঠে ফিরি', 'Back to the field')}</button>
          </div>
        </>)}
        {kind === 'quiz' && Q && (<>
          <p className="flex items-center gap-1.5 text-[12.5px] font-bold uppercase tracking-wider text-emerald-300"><Smartphone size={14} />{T('Agros-এর প্রশ্ন', 'A question from Agros')}</p>
          <p className="font-display mt-2 text-[20px] font-semibold leading-snug tracking-[-0.015em]"><Words text={L(Q.q)} step={30} /></p>
          <div className="mt-4 space-y-2">
            {Q.options.map((o, k) => {
              const chosen = pick === k, show = pick !== null;
              return (
                <button key={k} type="button" disabled={show} onClick={() => { setPick(k); play(o.ok ? 'good' : 'bad'); }} style={{ '--n': k }}
                  className={`tool-deal flex w-full items-center gap-3 rounded-2xl p-3.5 text-left text-[15px] font-medium ring-1 transition ${show && o.ok ? 'bg-emerald-400/20 ring-emerald-300' : chosen ? 'tool-shake bg-red-500/20 ring-red-300' : 'bg-white/[.07] ring-white/10 hover:bg-white/[.12]'}`}>
                  <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-[13px] font-bold ${show && o.ok ? 'bg-emerald-500 text-white' : chosen ? 'bg-red-600 text-white' : 'bg-white/10'}`}>{show && o.ok ? <Check size={15} /> : chosen ? <X size={15} /> : num(k + 1, lang)}</span>{L(o)}
                </button>
              );
            })}
          </div>
          {pick !== null && (
            <div className="outcome-in mt-4">
              <p className="text-[14.5px] leading-6 text-white/80">{L(Q.why)}</p>
              {Q.options[pick].ok && <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-3 py-1 text-[13px] font-semibold text-white"><Sparkles size={14} />{L(Q.perkText)}</p>}
              <div><button type="button" onClick={() => onQuizDone(!!Q.options[pick].ok)} className="btn-gloss mt-4 inline-flex items-center gap-2 rounded-full px-5 py-2.5 font-semibold text-white">{T('মাঠে ফিরি', 'Back to the field')}<ArrowRight size={16} /></button></div>
            </div>
          )}
        </>)}
      </div>
    </div>
  );
}

// What this season added to the career: the XP and why, the rank, equipment unlocked, achievements earned.
function CareerCard({ out }) {
  const { T, L, s } = useStore();
  const lang = s.lang;
  const { xp, rankAfter, rankBefore, unlocked, newAchievements, career } = out;
  const up = rankAfter.index > rankBefore.index;
  return (
    <div className="outcome-in mt-5 rounded-[24px] border border-primary-200 bg-white/85 p-5 shadow-sm">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-[12px] font-bold uppercase tracking-[.16em] text-primary-700">{T('আপনার কৃষক-জীবন', 'Your farming career')}</p>
          <p className="font-display mt-0.5 text-[24px] font-bold text-ink">{up ? T('নতুন পদ! ', 'Promoted! ') : ''}{L(rankAfter.rank.title)}</p>
        </div>
        <p className="font-display text-[28px] font-bold tabular text-primary-700">+{num(xp.total, lang)} XP</p>
      </div>
      <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-primary-100" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(rankAfter.progress * 100)} aria-label={T('পরের পদের দিকে', 'Towards the next rank')}>
        <span className="block h-full rounded-full bg-gradient-to-r from-primary-500 to-paddy-400" style={{ width: `${Math.round(rankAfter.progress * 100)}%` }} />
      </div>
      <p className="mt-1 text-[12.5px] text-ink/60">{rankAfter.next ? T(`মোট ${num(career.xp, 'bn')} XP · পরের পদ "${rankAfter.next.title.bn}" ${num(rankAfter.next.xp, 'bn')} XP-তে`, `${career.xp} XP in all · next rank "${rankAfter.next.title.en}" at ${rankAfter.next.xp} XP`) : T('সর্বোচ্চ পদ!', 'The highest rank!')}</p>
      <ul className="mt-3 flex flex-wrap gap-1.5">{xp.parts.map((p) => <li key={p.label.en} className={`rounded-full px-2.5 py-1 text-[12.5px] font-semibold ${p.xp < 0 ? 'bg-red-50 text-red-700' : 'bg-primary-50 text-primary-800'}`}>{L(p.label)} {p.xp > 0 ? '+' : '−'}{num(Math.abs(p.xp), lang)}</li>)}</ul>
      {unlocked.length > 0 && <div className="mt-3 rounded-2xl bg-paddy-50 p-3 text-[14px]"><p className="font-semibold text-ink">{T('নতুন সরঞ্জাম, পরের মৌসুম থেকে:', 'New equipment, from next season:')}</p>{unlocked.map((u) => <p key={u.perk} className="mt-0.5 text-ink/80">🧰 <b>{L(u.title)}</b>: {L(u.what)}</p>)}</div>}
      {newAchievements.length > 0 && (
        <div className="mt-3">
          <p className="text-[13px] font-semibold text-ink">{T('নতুন অর্জন', 'Achievements earned')}</p>
          <ul className="mt-1.5 grid gap-2 sm:grid-cols-2">{newAchievements.map((a) => <li key={a.id} className="star-pop flex items-center gap-2.5 rounded-2xl bg-amber-50 p-2.5 ring-1 ring-amber-200"><span className="text-[24px]" aria-hidden="true">{a.icon}</span><span><b className="block text-[14px] text-ink">{L(a.title)}</b><span className="text-[12.5px] text-ink/65">{L(a.what)}</span></span></li>)}</ul>
        </div>
      )}
    </div>
  );
}

// The career on the farmer picker: rank and XP, every achievement (earned or still to earn), and the equipment ladder.
function CareerPanel() {
  const { T, L, s } = useStore();
  const lang = s.lang;
  const [c] = useState(readCareer);
  const rk = rankOf(c.xp), earned = ACHIEVEMENTS.filter((a) => c.achievements[a.id]).length;
  return (
    <details className="rounded-2xl border border-border bg-white/80 px-4 py-3 text-[13.5px]">
      <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 font-semibold text-ink">
        <span>🏅 {L(rk.rank.title)} · {num(c.xp, lang)} XP</span>
        <span className="text-primary-700">{T(`${num(earned, 'bn')}/${num(ACHIEVEMENTS.length, 'bn')} অর্জন · ${num(c.seasons, 'bn')} মৌসুম`, `${earned}/${ACHIEVEMENTS.length} achievements · ${c.seasons} seasons`)}</span>
      </summary>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-primary-100"><span className="block h-full rounded-full bg-gradient-to-r from-primary-500 to-paddy-400" style={{ width: `${Math.round(rk.progress * 100)}%` }} /></div>
      <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
        {ACHIEVEMENTS.map((a) => { const got = !!c.achievements[a.id]; return (
          <li key={a.id} className={`flex items-center gap-2 rounded-xl p-2 ${got ? 'bg-amber-50 ring-1 ring-amber-200' : 'bg-ink/[.03]'}`}>
            <span className={`text-[20px] ${got ? '' : 'opacity-35 grayscale'}`} aria-hidden="true">{a.icon}</span>
            <span className="min-w-0"><b className="block text-[13px] text-ink">{L(a.title)} <span className="font-medium text-ink/50">{got ? T('· অর্জিত', '· earned') : T('· বাকি', '· to earn')}</span></b><span className="text-[12px] text-ink/60">{L(a.what)}</span></span>
          </li>
        ); })}
      </ul>
      <p className="mt-3 font-semibold text-ink">{T('পদ অনুযায়ী সরঞ্জাম', 'Equipment by rank')}</p>
      <ul className="mt-1 space-y-1">{UNLOCKS.map((u) => { const got = rk.index >= u.rank; return <li key={u.perk} className={got ? 'text-ink' : 'text-ink/50'}>{got ? '🧰' : '🔒'} <b>{L(RANKS[u.rank].title)}</b>: {L(u.title)} ({L(u.what)})</li>; })}</ul>
    </details>
  );
}

function EndScreen({ who, r, onReplay, onPick, onWhatIf }) {
  const { T, L, s, dispatch } = useStore();
  const lang = s.lang;
  const R = REGIONS[who];
  const lost = r?.count.lost ?? 0, hurt = r?.count.hurt ?? 0;
  const stars = starsOf(r);
  const prev = r?.prevBest ?? null; // the best before this season (read when it was won), to beat next time
  const seasonLevel = LEVELS.find((x) => x.level === (r?.level ?? 1)) ?? LEVELS[0];
  const correctAnswers = r?.answers?.filter((a) => a.ok).length ?? 0;
  const totalAnswers = r?.answers?.length ?? 0;
  const seasonScore = r?.scorecard?.overall ?? 0;
  const earned = r?.count.earned ?? 0;
  const betterThanPrev = (old) => stars > old.stars || (stars === old.stars && (
    seasonScore > (old.score ?? -1) ||
    (seasonScore === (old.score ?? -1) && (correctAnswers > (old.correct ?? -1) || (correctAnswers === (old.correct ?? -1) && earned > (old.earned ?? 0))))
  ));
  const newBest = !prev || betterThanPrev(prev);
  const scorecard = r?.scorecard;
  const scoreRows = scorecard ? [
    [T('ফসলচক্র', 'Crop rotation'), scorecard.rotScore],
    [T('পানি-তথ্যের ব্যবহার', 'Water data use'), scorecard.waterScore],
    [T('ফসলের বৈচিত্র্য', 'Crop diversity'), scorecard.diversityScore],
    [T('মোট বিক্রি', 'Gross sales'), scorecard.econScore],
  ] : [];
  const tries = r?.report ? nextTry(r.report, R) : [];
  const c = r?.count ?? {};
  const badges = [
    { icon: Satellite, earned: c.satViews > 0 && c.advised > 0, name: T('Agros খোঁজারু', 'Agros scout'), why: T('উপগ্রহ আর কিয়স্ক—দুটোই দেখুন', 'Check both the satellite view and the kiosk') },
    { icon: Droplets, earned: c.waterLayer > 0 && c.watered >= 3, name: T('পানি-সচেতন', 'Water wise'), why: T('পানির চাপ দেখে অন্তত ৩টি চারা সেচ দিন', 'Use the water stress view, then water 3 seedlings') },
    { icon: Sprout, earned: (r?.report?.rotated ?? 0) > 0 && (r?.report?.legumes ?? 0) > 0, name: T('মাটি গড়ি', 'Soil builder'), why: T('ফসল বদলান এবং একটি ডাল ফসল তুলুন', 'Rotate a crop and harvest a pulse') },
    { icon: Star, earned: totalAnswers > 0 && correctAnswers === totalAnswers, name: T('জ্ঞানী চাষি', 'Knowledge grower'), why: T('সব কৃষি প্রশ্নের সঠিক উত্তর দিন', 'Answer every farm question correctly') },
  ];
  useEffect(() => {
    play('levelUp');
    const b = readBest(), was = b[who];
    if (!was || betterThanPrev(was)) { b[who] = { stars, score: seasonScore, correct: correctAnswers, total: totalAnswers, earned }; try { localStorage.setItem(BEST_KEY, JSON.stringify(b)); } catch { /* storage unavailable */ } }
  }, [who, stars, seasonScore, correctAnswers, totalAnswers, earned]);
  const quizzes = QUESTS.map((q) => q.quiz && R.quiz[q.quiz] && { id: q.id, Q: R.quiz[q.quiz] }).filter(Boolean);
  return (
    <section className="scene-in mx-auto max-w-4xl">
      <div className="relative overflow-hidden rounded-[30px] text-white shadow-[var(--shadow-lift)]" style={{ background: stage(R.country) }}>
        {/* decorative ambient overlay */}
        <div className="absolute inset-0 pointer-events-none" style={{ background: 'linear-gradient(180deg, rgba(0,0,0,.2) 0%, transparent 40%, rgba(0,0,0,.5) 100%)' }} />
        <div className="relative grid items-center sm:grid-cols-[0.8fr_1.2fr]">
          <div className="h-[320px] sm:h-[360px]"><Preview id={who} mood="idle" /></div>
          <div className="p-6 text-center sm:text-left">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex justify-center gap-2 sm:justify-start" role="img" aria-label={T(`${num(stars, 'bn')}/৩ তারা`, `${stars} of 3 stars`)}>{[0, 1, 2].map((k) => <Star key={k} size={44} className={`star-pop ${k < stars ? 'fill-amber-300 text-amber-300' : 'text-white/20'}`} style={{ animationDelay: `${220 + k * 240}ms` }} />)}</div>
              <button
                type="button"
                onClick={() => dispatch({ type: 'set', patch: { lang: lang === 'bn' ? 'en' : 'bn' } })}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3.5 py-1.5 text-[12.5px] font-bold text-white shadow-sm ring-1 ring-white/30 backdrop-blur-md transition hover:bg-white/30 active:scale-95 cursor-pointer"
                title={lang === 'bn' ? 'Switch to English' : 'বাংলায় দেখুন'}
              >
                <Languages size={15} />
                <span>{lang === 'bn' ? 'English' : 'বাংলা'}</span>
              </button>
            </div>
            <p className="mt-3 text-[12px] font-bold uppercase tracking-[.3em] text-amber-200">{T('মৌসুম জয়', 'Season won')}</p>
            <h1 className="font-display mt-1 text-[32px] font-extrabold leading-tight sm:text-[42px]"><Words text={T(`জয় জয়! আজ রাতে ${R.dinner.bn}!`, `Winner winner, ${R.dinner.en} dinner!`)} /></h1>
            <p className="mt-2 text-[16px] text-white/80">{L(R.lines.win)} — {L(R.farmer)}</p>
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[13px] font-semibold text-lime-100"><Sparkles size={14} />{L(seasonLevel.title)} · {T(`স্তর ${num(seasonLevel.level, 'bn')} · ${num(r?.xp ?? 0, 'bn')} XP`, `Level ${seasonLevel.level} · ${r?.xp ?? 0} XP`)}</p>
            <p className="mt-3 text-[13px] leading-5 text-white/70">{T('৩ তারা: কৌশল স্কোর ৮০ বা বেশি · ২ তারা: ৫৫–৭৯ · ১ তারা: ৫৫-এর কম', '3 stars: strategy score 80 or higher · 2 stars: 55–79 · 1 star: below 55')}</p>
            <p className="mt-1.5 text-[13.5px] font-semibold text-amber-200">{newBest ? T('নতুন সেরা!', 'New best!') : T(`আগের সেরা: ${num(prev.stars, 'bn')} তারা · স্কোর ${num(prev.score ?? 0, 'bn')} · প্রশ্নে ${num(prev.correct ?? 0, 'bn')}/${num(prev.total ?? 0, 'bn')} · বিক্রি ${R.cur}${num(prev.earned ?? 0, 'bn')}`, `Best: ${prev.stars} stars · score ${prev.score ?? 0} · ${prev.correct ?? 0}/${prev.total ?? 0} quiz answers · sales ${R.cur}${prev.earned ?? 0}`)}</p>
          </div>
        </div>
      </div>
      {r?.career && <CareerCard out={r.career} />}
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[[Coins, T('মোট বিক্রি', 'Sold'), `${R.cur}${num(r?.count.earned ?? 0, lang)}`], [ShoppingBasket, T('ফসল তোলা', 'Harvested'), num(r?.count.harvested ?? 0, lang)], [Sprout, T('হারানো গাছ', 'Plants lost'), num(lost, lang)], [Sun, T('দিন লেগেছে', 'Days'), num(r?.day ?? 1, lang)], [Check, T('প্রশ্নের সঠিক উত্তর', 'Correct quiz answers'), `${num(correctAnswers, lang)}/${num(totalAnswers, lang)}`]].map(([Icon, l, v], k) => (
          <div key={l} className="outcome-in glass rounded-[22px] p-4 text-center" style={{ animationDelay: `${700 + k * 110}ms` }}><Icon size={20} className="mx-auto text-primary-700" /><p className="font-display mt-1.5 text-[24px] font-semibold tabular">{v}</p><p className="text-[13px] text-muted">{l}</p></div>
        ))}
      </div>
      {scorecard && <section className="glass mt-5 rounded-[24px] p-5" aria-labelledby="season-score-title">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><h2 id="season-score-title" className="font-display text-[19px] font-semibold">{T('মৌসুমের কৌশল স্কোর', 'Season strategy score')}</h2><p className="mt-1 text-[12.5px] text-muted">{T(`${L(R.farmer)}-এর খেলার ফল`, `${R.farmer.en}’s game results`)}</p></div>
          <p className="font-display text-[30px] font-bold leading-none text-primary-800 tabular">{num(scorecard.overall, lang)}<span className="text-[15px] font-semibold text-muted">/{num(100, lang)}</span></p>
        </div>
        <div className="mt-4 grid gap-x-5 gap-y-3 sm:grid-cols-2">
          {scoreRows.map(([label, value]) => <div key={label}>
            <div className="mb-1 flex items-center justify-between gap-2 text-[13px]"><span className="font-semibold text-ink/80">{label}</span><span className="tabular text-muted">{num(value, lang)}/{num(100, lang)}</span></div>
            <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value} className="h-2 overflow-hidden rounded-full bg-primary-100"><span className="block h-full rounded-full bg-gradient-to-r from-primary-600 to-paddy-500" style={{ width: `${value}%` }} /></div>
          </div>)}
        </div>
        {scorecard.takeaways?.length > 0 && <ul className="mt-4 space-y-2">{scorecard.takeaways.map((tip, i) => <li key={i} className="flex gap-2 text-[13.5px] leading-6 text-ink/75"><Sprout size={15} className="mt-1 shrink-0 text-primary-600" />{L(tip)}</li>)}</ul>}
        <p className="mt-3 rounded-2xl bg-paddy-50 px-3.5 py-2.5 text-[12px] leading-5 text-ink/65">{T('এই স্কোর খেলার নিয়ম থেকে তৈরি শেখার সহায়ক; এটি বৈজ্ঞানিক ফলন-অনুমান বা বাস্তব কৃষি পরামর্শ নয়।', 'This score is a learning aid from game rules; it is not a scientific yield estimate or real-world farm advice.')}</p>
      </section>}
      <section className="glass mt-5 rounded-[24px] p-5" aria-label={T('শেখার পদক', 'Learning badges')}>
        <h2 className="font-display text-[19px] font-semibold">{T('শেখার পদক', 'Learning badges')}</h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {badges.map(({ icon: Icon, earned: got, name, why }) => <div key={name} className={`flex items-start gap-3 rounded-2xl p-3 ring-1 ${got ? 'bg-emerald-50 ring-emerald-200' : 'bg-white/45 ring-border/60 opacity-70'}`}>
            <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${got ? 'bg-emerald-600 text-white' : 'bg-black/5 text-muted'}`}>{got ? <Icon size={18} /> : <X size={16} />}</span>
            <span className="min-w-0"><b className="block text-[14px] text-ink">{name}</b><span className="block text-[12.5px] leading-5 text-muted">{why}</span></span>
            <span className="ml-auto shrink-0 text-[11px] font-semibold text-primary-700">{got ? T('অর্জিত', 'Earned') : T('বাকি', 'Locked')}</span>
          </div>)}
        </div>
      </section>
      <div className="mt-5 rounded-[24px] border border-emerald-200 bg-emerald-50/70 p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-display text-[18px] font-bold text-emerald-950">{T('বাস্তব জমির ফসল সরাসরি বিক্রি করুন', 'Bridge to Real Seed-to-Sale OS')}</p>
          <p className="text-[13px] text-emerald-900/80">{T('খেলার কৌশল এখন আসল উপজেলা পরিকল্পনা ও ক্রেতা বাজারে ব্যবহার করুন।', 'Take your harvest strategy into the live Agros Planner and Direct Buyer Market.')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/farmer/harvest" className="rounded-full bg-emerald-700 px-4 py-2 text-[13px] font-bold text-white hover:bg-emerald-800">{T('আসল ফসল পরিকল্পনা', 'Real Harvest Planner')}</Link>
          <Link to="/market" className="rounded-full border border-emerald-400 bg-white px-4 py-2 text-[13px] font-bold text-emerald-900 hover:bg-emerald-50">{T('ক্রেতা বাজার', 'Direct Buyer Market')}</Link>
        </div>
      </div>
      {tries.length > 0 && (
        <div className="mt-5 rounded-[24px] border border-paddy-300/70 bg-paddy-50 p-5">
          <p className="font-display text-[19px] font-semibold text-primary-950">{T('পরের মৌসুমে চেষ্টা করুন', 'Next season, try this')}</p>
          <ul className="mt-3 grid gap-2.5 sm:grid-cols-3">
            {tries.map((x) => (
              <li key={x.id} className="flex flex-col rounded-2xl bg-white/80 p-3.5">
                <p className="text-[15px] font-semibold text-ink">{L(x.title)}</p>
                <p className="mt-1 flex-1 text-[13.5px] leading-6 text-ink/70">{L(x.why)}</p>
                <button type="button" onClick={() => (x.whatIf && onWhatIf ? onWhatIf(x.whatIf) : onReplay())} className="btn-gloss mt-3 inline-flex items-center justify-center gap-2 self-start rounded-full px-4 py-2 text-[14px] font-semibold text-white">{x.whatIf ? <Sun size={15} /> : <RotateCcw size={15} />}{x.whatIf ? T('গরম মৌসুমে খেলুন', 'Play it hotter') : T('এই কৌশলে আবার খেলুন', 'Try this strategy')}</button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {r?.report && (
        <div className="glass mt-5 rounded-[24px] p-5">
          <p className="font-display text-[19px] font-semibold">{T('এই মৌসুমে আপনার ফসলচক্র', 'Your rotation this season')}</p>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[[T('ফসল বদল', 'Crops rotated'), num(r.report.rotated, lang)], [T('একই ফসল আবার', 'Same crop again'), num(r.report.repeats, lang)], [T('ডাল তোলা', 'Legumes harvested'), num(r.report.legumes, lang)], [T('মাটি উর্বর হলো', 'Plots enriched'), `${num(r.report.enriched, lang)}/${num(r.report.plots, lang)}`]].map(([l, v]) => (
              <div key={l} className="rounded-2xl bg-primary-50 p-3 text-center"><p className="font-display text-[22px] font-semibold tabular">{v}</p><p className="text-[12.5px] text-ink/65">{l}</p></div>
            ))}
          </div>
          <ul className="mt-3 space-y-1.5 text-[14.5px] leading-6 text-ink/80">{r.report.tips.map((t, k) => <li key={k} className="flex gap-2"><Sprout size={16} className="mt-1 shrink-0 text-primary-600" />{L(t)}</li>)}</ul>
          <p className="mt-3 rounded-2xl bg-paddy-50 p-3 text-[13.5px] leading-6 text-ink/75">{T('খেলার জমি ছোট আর মৌসুম ছোট। আসল জমির ফসলচক্র দশ বছরের নাসা আবহাওয়ায় দেখতে খেলার ভেতরের Agros কিয়স্কে যান, আর বোনার আগে কৃষি কর্মকর্তার সঙ্গে কথা বলুন।', 'The game’s field and season are short. To see rotations for the real land over ten years of NASA weather, open the Agros kiosk in the game, and talk to an agriculture officer before sowing.')}</p>
        </div>
      )}
      <div className="glass mt-5 rounded-[24px] p-5">
        <p className="font-display text-[19px] font-semibold">{T(`${bnOf(R.farmer.bn)} মাঠ থেকে যা শিখলেন`, `What ${R.farmer.en}’s field taught`)}</p>
        <ul className="mt-3 space-y-3">
          {quizzes.map(({ id, Q }, k) => {
            const a = r?.answers.find((x) => x.id === id);
            return (
              <li key={id} className="outcome-in flex gap-3" style={{ animationDelay: `${1100 + k * 100}ms` }}>
                {a?.ok ? <Check size={18} className="mt-1 shrink-0 text-primary-600" /> : <X size={18} className="mt-1 shrink-0 text-red-500" />}
                <span className="text-[14.5px] leading-6"><b>{L(Q.options.find((o) => o.ok))}</b> — <span className="text-ink/70">{L(Q.why)}</span></span>
              </li>
            );
          })}
        </ul>
      </div>
      {PLACES[who] && (
        <div className="glass mt-5 rounded-[24px] p-5">
          <p className="font-display text-[19px] font-semibold">{T(`${L(R.place)} — যেসব জায়গা চিনলেন`, `${L(R.place)} — the places you found`)}</p>
          <ul className="mt-3 grid gap-2.5 sm:grid-cols-2">
            {PLACES[who].places.map((p) => {
              const found = r?.seen?.includes(p.id);
              return (
                <li key={p.id} className={`rounded-2xl border border-line/70 p-3 ${found ? 'bg-white/60' : 'opacity-60'}`}>
                  <p className="flex items-center gap-1.5 text-[14.5px] font-semibold"><MapPin size={14} className={found ? 'text-primary-700' : 'text-muted'} />{found ? L(p.name) : T('অচেনা জায়গা', 'Not found yet')}</p>
                  <p className="mt-1 text-[13px] leading-5 text-muted">{found ? `“${L(p.line)}”` : T('পরের বার গ্রামটা আরেকটু ঘুরে দেখুন।', 'Walk a little further round the village next time.')}</p>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <button type="button" onClick={onReplay} className="btn-gloss inline-flex items-center gap-2 rounded-full px-6 py-3 font-semibold text-white"><RotateCcw size={17} />{T('আবার খেলুন', 'Play again')}</button>
        <button type="button" onClick={onPick} className="glass-pill inline-flex items-center gap-2 rounded-full px-6 py-3 font-semibold"><Users size={17} />{T('অন্য কৃষক বেছে নিন', 'Pick another farmer')}</button>
        <Link to={R.account ?? '/farmer'} className="glass-pill inline-flex items-center gap-2 rounded-full px-6 py-3 font-semibold"><Sprout size={17} />{T(`${R.farmer.bn}-এর আসল অ্যাকাউন্ট`, `${R.farmer.en}’s real account`)}</Link>
      </div>
    </section>
  );
}
