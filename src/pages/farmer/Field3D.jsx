// Field in 3D (মাঠ ত্রিমাত্রিক, /farmer/field3d): the farmer's own field, drawn from its boundary as a block of soil, in
// two modes. "Your field's year" plays twelve months on the land: this season's crop (the season decision), the
// rotation's next crop and T. Aman from the upazila's radar transplanting day, growing, flowering, ripening and cut,
// with rice standing in water. "Planting planner" sets row and plant spacing and shows how many hills or plants fit the
// net area. Idea from SeedWise (Apache-2.0), rebuilt on this app's engines (engine/field3d.js); the scene is
// components/field3d/fieldScene.js. Depth is drawn larger than life and says so; plants are thinned for drawing and say so.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Box, Map as MapIcon, Plus, Minus, RotateCcw, Play, Pause, Sparkles, Sprout, CalendarRange, Ruler, Layers, Eye, Sun, Moon, Sunrise, Sunset, Wheat } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Note, PageHeader, Tags } from '../../components/ui';
import CitedPassages from '../../components/farmer/CitedPassages';
import { boundaryOf } from '../../engine/landgeom';
import { stageName, monthlyRainNormal, rainIntensity, fieldInMetres, plantingLayout, yearBands, whatIfBands, CUT_FROM, CUT_TO, yearWindow, stageAt, plantLook, kindOfCrop, dayOfBand, bandDays, PLANT_KINDS, DEFAULT_BUND_M, sunPosition, atBdHour, sunDay, directionName, shadowRatio } from '../../engine/field3d';
import { HARVEST_AFTER } from '../../engine/outlook';
import '../../components/field3d/field3d.css';
import { useFieldSensors, SensorChip, FieldSensorsCard } from '../../components/field3d/FieldSensors';
import { MONTHS_EN, MONTHS_BN, num, bnDigits, fmtDate, DAY } from '../../engine/dates';

const BAND_COLOR = { now: '#3f8f2f', next: '#d29a2b', aman: '#2f7fa8' };
const SOURCE = {
  decision: { tag: 'RULE', bn: 'এই মৌসুমের সিদ্ধান্ত', en: 'This season’s decision' },
  rotation: { tag: 'RULE', bn: 'পরের ফসল (ঘূর্ণন)', en: 'Next crop (rotation)' },
  radar: { tag: 'SAT', bn: 'আমন: রাডারে দেখা রোপণের দিন', en: 'Aman: transplanting day seen by radar' },
  calendar: { tag: 'RULE', bn: 'আমন: সাধারণ ক্যালেন্ডার', en: 'Aman: usual calendar' },
  whatif: { tag: 'RULE', bn: 'যদি এটা লাগাতেন (শুধু দেখা; আপনার পরিকল্পনা বদলায়নি)', en: 'What if you sowed this (a preview; your plan is unchanged)' },
};
const KIND_ORDER = ['rice', 'wheat', 'potato', 'mustard', 'pulse'];
const LOOK_OF_KIND = { rice: 'rice', wheat: 'grain', potato: 'leafy', mustard: 'flower', pulse: 'pulse' };
const plantScaleOf = (layout) => Math.max(1.5, Math.min(10, layout.stride * 0.9));

function useReduced() {
  const [r] = useState(() => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  return r;
}

// The viewer: the canvas host, the HTML labels drawn over it and the view buttons.
function Viewer({ field, soil, sceneRef, anchors, renderLabel, legend, spacingHud, children }) {
  const { T } = useStore();
  const host = useRef(null);
  const labelEls = useRef({});
  const reduced = useReduced();
  const [view, setView] = useState('3d');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!host.current) return undefined;
    let sc;
    try { sc = (window.__fieldScene = null, sceneRef.current = null, null); } catch { /* */ }
    let cancelled = false;
    import('../../components/field3d/fieldScene').then(({ createFieldScene }) => {
      if (cancelled || !host.current) return;
      try {
        sc = createFieldScene(host.current, { field, soil, reduced, bundM: DEFAULT_BUND_M });
      } catch (e) { setFailed(true); return; }
      sceneRef.current = sc;
      sc.onFrame((pts) => {
        const W = host.current?.clientWidth ?? 0, H = host.current?.clientHeight ?? 0;
        const placed = [];
        for (const p of pts) {
          const el = labelEls.current[p.id];
          if (!el) continue;
          const w = el.offsetWidth || 64, h = el.offsetHeight || 28, left = el.dataset.align === 'left';
          // keep every label inside the frame with 16px margin and clear of top/bottom HUDs
          const minY = 12 + h / 2 + (left ? 0 : 48);
          const maxY = H - h / 2 - 48;
          const x = left ? Math.max(16, Math.min(p.x + 14, W - w - 16)) : Math.max(16 + w / 2, Math.min(p.x, W - w / 2 - 16));
          let y = Math.max(minY, Math.min(p.y, maxY));
          if (!p.hidden && w > 0 && h > 0) {
            const x1 = left ? x : x - w / 2, x2 = left ? x + w : x + w / 2;
            for (const b of placed) {
              if (x1 < b.x2 + 6 && x2 + 6 > b.x1 && y - h / 2 < b.y2 + 4 && y + h / 2 + 4 > b.y1) {
                const down = b.y2 + h / 2 + 6;
                const up = b.y1 - h / 2 - 6;
                y = down <= maxY ? down : up >= minY ? up : y;
              }
            }
            placed.push({ x1, y1: y - h / 2, x2, y2: y + h / 2 });
          }
          el.style.transform = left ? `translate(${x}px, ${y}px) translate(0, -50%)` : `translate(${x}px, ${y}px) translate(-50%, -50%)`;
          el.style.opacity = p.hidden ? '0' : '1';
        }
      });
      window.dispatchEvent(new CustomEvent('field3d-ready'));
    }).catch(() => setFailed(true));
    return () => { cancelled = true; sc?.destroy(); sceneRef.current = null; };
  }, [field, soil, reduced, sceneRef]);
  useEffect(() => { sceneRef.current?.setAnchors(anchors); }, [anchors, sceneRef]);
  useEffect(() => {
    const on = () => sceneRef.current?.setAnchors(anchors);
    window.addEventListener('field3d-ready', on);
    return () => window.removeEventListener('field3d-ready', on);
  }, [anchors, sceneRef]);
  const go = (v) => { setView(v); sceneRef.current?.setView(v); };
  const btn = 'grid h-10 w-10 place-items-center rounded-xl bg-white/90 text-ink shadow-sm ring-1 ring-black/5 backdrop-blur transition hover:bg-white';
  return (
    <div className="relative overflow-hidden rounded-[22px] bg-[radial-gradient(110%_85%_at_50%_10%,#f8fbf5_0%,#e4efe0_52%,#cddcc6_100%)] ring-1 ring-primary-900/10 shadow-[0_18px_48px_-20px_rgba(13,38,20,0.22)]">
      <div ref={host} className="h-[min(62vh,560px)] min-h-[340px] w-full" />
      {failed && <div className="absolute inset-0 grid place-items-center p-6 text-center text-[14.5px] text-muted">{T('এই ফোন বা ব্রাউজারে ত্রিমাত্রিক ছবি চালু হয়নি (WebGL বন্ধ)।', 'This phone or browser could not start the 3D view (WebGL is off).')}</div>}
      <div className="pointer-events-none absolute inset-0">
        {anchors.map((a) => (
          <div key={a.id} ref={(el) => { labelEls.current[a.id] = el; }} data-align={a.kind === 'layers' ? 'left' : 'center'} className="absolute left-0 top-0 opacity-0 transition-opacity duration-300">{renderLabel(a)}</div>
        ))}
      </div>
      <div className="absolute left-3 top-3 flex gap-1 rounded-2xl bg-white/85 p-1 shadow-sm ring-1 ring-black/5 backdrop-blur">
        {[['3d', Box, '৩ডি', '3D'], ['top', MapIcon, 'উপর থেকে', 'Top'], ['eye', Eye, 'আলে দাঁড়িয়ে', 'From the bund']].map(([v, Icon, bn, en]) => (
          <button key={v} type="button" onClick={() => go(v)} aria-pressed={view === v}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl px-3 text-[13.5px] font-bold transition ${view === v ? 'bg-primary-800 text-white' : 'text-ink hover:bg-primary-50'}`}><Icon size={15} aria-hidden />{T(bn, en)}</button>
        ))}
      </div>
      <div className="absolute right-3 top-3 flex flex-col gap-1.5">
        <button type="button" className={btn} onClick={() => sceneRef.current?.zoom(1)} aria-label={T('কাছে', 'Zoom in')}><Plus size={17} /></button>
        <button type="button" className={btn} onClick={() => sceneRef.current?.zoom(-1)} aria-label={T('দূরে', 'Zoom out')}><Minus size={17} /></button>
        <button type="button" className={btn} onClick={() => sceneRef.current?.reset()} aria-label={T('আগের জায়গায়', 'Reset view')}><RotateCcw size={16} /></button>
        <button type="button" className={btn} onClick={() => sceneRef.current?.replay()} aria-label={T('গাছ আবার গজাক', 'Grow again')}><Sparkles size={16} /></button>
      </div>
      {view !== 'top' && legend}
      {spacingHud}
      {children}
    </div>
  );
}

const Chip = ({ children, tone = 'dark' }) => (
  <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-bold backdrop-blur-md ${tone === 'dark' ? 'bg-primary-950/90 text-mint-300 ring-1 ring-white/20 shadow-lg' : tone === 'soil' ? 'bg-[#5b3a26] text-white shadow-sm' : tone === 'deep' ? 'bg-[#3f5e8c] text-white shadow-sm' : 'bg-white/92 text-ink ring-1 ring-primary-900/12 shadow-[0_6px_18px_-6px_rgba(11,31,20,0.28)]'}`}>{children}</span>
);

export default function Field3D({ embed = false, initialMode = 'year' }) {
  const { s, T, L, farmer, activeParcel, soil, chosen, rotation, clim, decision } = useStore();
  const rainNormal = useMemo(() => monthlyRainNormal(clim), [clim]);
  const lang = s.lang;
  const boundary = useMemo(() => boundaryOf(activeParcel), [activeParcel]);
  const field = useMemo(() => fieldInMetres(boundary), [boundary]);
  const sceneRef = useRef(null);
  const [mode, setMode] = useState(initialMode);
  // Field sensors (DEMO nodes until real ones report; components/field3d/FieldSensors.jsx).
  const [showSensors, setShowSensors] = useState(false);
  const sensorNodes = useFieldSensors(field, { paddy: chosen?.crop?.id === 'boro' || chosen?.crop?.id === 'aman' });

  // ---- year ----
  // Other crops the season decision ranked can be previewed on the same field ("what if"); the farmer's plan stays.
  const others = useMemo(() => (decision?.options ?? []).filter((o) => o.crop.id !== chosen?.crop?.id && o.t0 && o.hw), [decision, chosen]);
  const [peek, setPeek] = useState(null);
  const peekOption = others.find((o) => o.crop.id === peek) ?? null;
  const bands = useMemo(() => (peekOption ? whatIfBands({ option: peekOption, rotation, harvestAfter: HARVEST_AFTER }) : yearBands({ chosen, rotation, harvestAfter: HARVEST_AFTER })), [peekOption, chosen, rotation]);
  const win = useMemo(() => yearWindow(bands), [bands]);
  const openDay = useMemo(() => {
    if (!bands.length) return 0;
    const now = Date.now();
    if (bands.some((b) => now >= b.start + 20 * DAY && now <= b.end)) return now;
    return bands[0].start + Math.round((bands[0].end - bands[0].start) * 0.5);
  }, [bands]);
  const [t, setT] = useState(openDay);
  useEffect(() => { setT(openDay); }, [openDay]);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing || !win) return undefined;
    let raf, last = performance.now();
    const step = (now) => {
      const dt = now - last;
      if (dt > 60) {
        last = now;
        setT((x) => {
          // The year runs at 16 days a second, but slows right down while a crop is being cut so the harvest can be seen.
          const st = stageAt(bands, x), cutting = st.band && st.progress >= CUT_FROM - 0.01 && st.progress <= CUT_TO + 0.005;
          const n = x + (Math.min(dt, 120) / 1000) * (cutting ? 1.2 : 16) * DAY; // a slow frame must not skip the harvest
          if (n >= win.to) { setPlaying(false); return win.to - DAY; } return n;
        });
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, win, bands]);
  const stage = useMemo(() => (bands.length ? stageAt(bands, t) : null), [bands, t]);

  // ---- planner ----
  const defaultKind = kindOfCrop(chosen?.crop?.id);
  const [kind, setKind] = useState(defaultKind);
  const [rowCm, setRowCm] = useState(PLANT_KINDS[defaultKind].rowCm);
  const [plantCm, setPlantCm] = useState(PLANT_KINDS[defaultKind].plantCm);
  const [usable, setUsable] = useState(100);
  const [bundM, setBundM] = useState(DEFAULT_BUND_M);
  const pickKind = (k) => { setKind(k); setRowCm(PLANT_KINDS[k].rowCm); setPlantCm(PLANT_KINDS[k].plantCm); };
  const planLayout = useMemo(() => (field ? plantingLayout(field, { rowCm, plantCm, bundM, usablePct: usable }) : null), [field, rowCm, plantCm, bundM, usable]);

  // The crop the year shows now, laid out at its own spacing.
  const yearKind = stage?.band ? kindOfCrop(stage.band.crop.id) : stage?.nextBand ? kindOfCrop(stage.nextBand.crop.id) : null;
  const lastBand = useMemo(() => [...bands].reverse().find((b) => b.end < t), [bands, t]);
  const stubbleKind = !stage?.band && stage?.stubble && lastBand ? kindOfCrop(lastBand.crop.id) : null;
  const drawKind = mode === 'plan' ? kind : stage?.band ? yearKind : stubbleKind;
  const drawLook = mode === 'plan' ? LOOK_OF_KIND[kind] : stage?.band ? stage.look : stubbleKind ? plantLook(lastBand.crop.id) : null;
  const drawLayout = useMemo(() => {
    if (!field || !drawKind) return null;
    if (mode === 'plan') return planLayout;
    const k = PLANT_KINDS[drawKind];
    return plantingLayout(field, { rowCm: k.rowCm, plantCm: k.plantCm, bundM: DEFAULT_BUND_M });
  }, [field, drawKind, mode, planLayout]);

  const [ready, setReady] = useState(0);
  useEffect(() => { const on = () => setReady((n) => n + 1); window.addEventListener('field3d-ready', on); return () => window.removeEventListener('field3d-ready', on); }, []);
  useEffect(() => {
    const sc = sceneRef.current;
    if (!sc) return;
    if (!drawLayout || !drawLook) sc.setPlants([], null);
    else sc.setPlants(drawLayout.positions, drawLook, plantScaleOf(drawLayout), drawLayout.angle);
  }, [drawLayout, drawLook, ready]);
  useEffect(() => {
    const sc = sceneRef.current;
    if (!sc) return;
    if (mode === 'plan') sc.setStage({ canopy: 0.82, ripe: 0, flower: drawLook === 'flower' ? 0.85 : 0, water: kind === 'rice' ? 0.7 : 0, prep: 0, stubble: 0, look: drawLook });
    else if (stage) sc.setStage(stage);
    const month = new Date(mode === 'plan' ? Date.now() : t).getUTCMonth();
    sc.setSeason?.(month, mode === 'plan' ? 0 : rainIntensity(rainNormal?.[month]?.mm));
  }, [mode, stage, drawLook, kind, ready, t, rainNormal]);

  // ---- the sun: where it really is over this field on the day shown, at the hour chosen ----
  const lat = activeParcel?.lat ?? farmer?.lat ?? 23.8, lon = activeParcel?.lon ?? farmer?.lon ?? 90.4;
  const dayMs = mode === 'plan' ? Date.now() : t;
  const [hour, setHour] = useState(() => { const h = new Date(Date.now() + 6 * 3600000).getUTCHours(); return h >= 7 && h <= 16 ? h : 10; });
  const sunAt = useMemo(() => sunPosition(lat, lon, atBdHour(dayMs, hour)), [lat, lon, dayMs, hour]);
  const daylight = useMemo(() => sunDay(lat, lon, dayMs), [lat, lon, Math.floor(dayMs / DAY)]); // eslint-disable-line react-hooks/exhaustive-deps
  const [dayPlay, setDayPlay] = useState(false);
  useEffect(() => {
    if (!dayPlay) return undefined;
    let raf, last = performance.now();
    const step = (now) => {
      const dt = (now - last) / 1000; last = now;
      setHour((h) => { const n = h + dt * 1.2; if (n >= (daylight.set ?? 18) + 0.6) { setDayPlay(false); return (daylight.set ?? 18) + 0.6; } return n; });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [dayPlay, daylight]);
  useEffect(() => { sceneRef.current?.setSun?.(sunAt); }, [sunAt, ready]);

  // Labels: the longest edges and any sensor nodes (spacing sits in its own HUD pill so it never collides with an edge label).
  const anchors = useMemo(() => {
    if (!field) return [];
    const out = [...field.edges].map((e, i) => ({ ...e, i })).sort((a, b) => b.len - a.len).slice(0, 3)
      .map((e) => ({ id: `edge${e.i}`, kind: 'edge', x: (e.a[0] + e.b[0]) / 2, z: (e.a[1] + e.b[1]) / 2, y: 0.5, len: e.len }));
    if (showSensors) for (const n of sensorNodes) out.push({ id: `sensor-${n.id}`, kind: 'sensor', x: n.x, z: n.z, y: 1.4, node: n });
    return out;
  }, [field, showSensors, sensorNodes]);
  const renderLabel = (a) => {
    if (a.kind === 'edge') return <Chip tone="light">{num(a.len, lang, { dp: 1 })} {T('মি', 'm')}</Chip>;
    return <SensorChip node={a.node} />;
  };
  const spacingHud = mode === 'plan' && planLayout?.positions.length ? (
    <div className="pointer-events-none absolute left-3 top-[62px] z-10">
      <Chip>↔ {num(rowCm, lang)} {T('সেমি', 'cm')} · ↕ {num(plantCm, lang)} {T('সেমি', 'cm')}</Chip>
    </div>
  ) : null;
  // The soil layers' key sits in a corner of the viewer, so it never covers the field.
  const legend = (() => {
    const rows = [['top', T('উপরের মাটি', 'Topsoil'), '0–15', '#6b4428'], ['root', T('শিকড়ের স্তর', 'Root zone'), '15–60', '#8a5f3a'], ['deep', T('গভীর মাটি', 'Deep soil'), '60–120', '#3f5e8c']];
    return (
      <div className="pointer-events-none absolute bottom-11 right-3 hidden flex-col gap-1 rounded-2xl bg-white/85 p-1.5 shadow-sm ring-1 ring-black/5 backdrop-blur sm:flex">
        {rows.map(([k, name, cm, c]) => <span key={k} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[11.5px] font-bold text-white" style={{ background: c }}>{name} · {T(bnDigits(cm), cm)} {T('সেমি', 'cm')}</span>)}
      </div>
    );
  })();

  if (!field) {
    if (embed) return null;
    return (
      <div className="space-y-5">
        <PageHeader eyebrow={T('আপনার জমি', 'Your field')} title={T('মাঠ ত্রিমাত্রিক', 'Field in 3D')} />
        <Note tone="gold">{T('এই জমির সীমানা এখনো নেই, তাই ত্রিমাত্রিক মাঠ আঁকা যাচ্ছে না (শুধু মাপ দিয়ে জমি আঁকা হয় না)।', 'This field has no boundary yet, so it cannot be drawn in 3D (a field is never drawn from its size alone).')}{' '}
          <Link className="font-semibold underline" to="/farmer/farm">{T('আমার জমিতে সীমানা দিন', 'Add the boundary on My field')}</Link></Note>
      </div>
    );
  }

  const months = lang === 'bn' ? MONTHS_BN : MONTHS_EN;
  const sample = activeParcel?.boundary?.source === 'sample';
  const net = planLayout ? planLayout.netM2 : 0;
  const pct = win ? ((t - win.from) / (win.to - win.from)) * 100 : 0;
  const stName = stageName(stage);
  const monthNow = new Date(t).getUTCMonth();
  const rainNow = rainNormal?.[monthNow]?.mm;
  const maxRain = rainNormal ? Math.max(...rainNormal.map((r) => r?.mm ?? 0)) : 0;
  const nowLabel = stage?.band
    ? T(`${months[new Date(t).getUTCMonth()]} · ${stage.band.crop.name.bn} · ${bnDigits(bandDays(stage.band))} দিনের ${bnDigits(dayOfBand(stage.band, t))}তম দিন`, `${MONTHS_EN[new Date(t).getUTCMonth()]} · ${stage.band.crop.name.en} · day ${dayOfBand(stage.band, t)} of ${bandDays(stage.band)}`)
    : stage?.prep > 0.05 ? T(`${months[new Date(t).getUTCMonth()]} · জমি তৈরি`, `${MONTHS_EN[new Date(t).getUTCMonth()]} · preparing the land`)
      : T(`${months[new Date(t).getUTCMonth()]} · জমি খালি`, `${MONTHS_EN[new Date(t).getUTCMonth()]} · land empty`);

  // "Watch the harvest": the current (or next) crop, a few days before cutting starts, then play.
  const harvestBand = stage?.band ?? stage?.nextBand ?? bands[0];
  const watchHarvest = () => {
    if (!harvestBand) return;
    setT(harvestBand.start + (harvestBand.end - harvestBand.start) * (CUT_FROM - 0.015));
    setPlaying(true);
  };

  return (
    <div className="space-y-5">
      {!embed && <PageHeader eyebrow={T('আপনার জমি', 'Your field')} title={T('মাঠ ত্রিমাত্রিক', 'Field in 3D')}
        subtitle={T('আপনার জমির নিজের সীমানা থেকে আঁকা। পুরো বছরে কোন ফসল কখন মাঠে থাকবে দেখুন, অথবা সারির ফাঁক ঠিক করে দেখুন কতগুলো চারা ধরবে।', 'Drawn from your field’s own boundary. Watch which crop is on the land through the year, or set the spacing and see how many plants fit.')}
        tags={['RULE', 'MODEL', 'SAT']} />}

      {embed ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-[17px] font-bold"><Box size={18} className="text-primary-700" aria-hidden />{mode === 'plan' ? T('আপনার জমি, ত্রিমাত্রিক: কতগুলো চারা ধরবে', 'Your field in 3D: how many plants fit') : T('আপনার জমির বছর, ত্রিমাত্রিক', 'Your field’s year in 3D')}</h3>
          <Link to="/farmer/field3d" className="text-[14px] font-semibold text-primary-800 underline">{T('বড় করে খুলুন', 'Open full size')}</Link>
        </div>
      ) : <div className="flex flex-wrap gap-2" role="tablist">
        {[['year', CalendarRange, 'জমির পুরো বছর', 'Your field’s year'], ['plan', Ruler, 'চারা লাগানোর হিসাব', 'Planting planner']].map(([m, Icon, bn, en]) => (
          <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => { setMode(m); setPlaying(false); }}
            className={`inline-flex min-h-11 items-center gap-2 rounded-2xl px-4 text-[15px] font-bold ring-1 transition ${mode === m ? 'bg-primary-800 text-white ring-primary-800' : 'bg-white text-ink ring-line hover:bg-primary-50'}`}><Icon size={17} aria-hidden />{T(bn, en)}</button>
        ))}
      </div>}

      <div className={embed ? 'grid gap-4' : 'grid gap-5 xl:grid-cols-[1.6fr_1fr]'}>
        <div className="space-y-3">
          <Viewer field={field} soil={soil} sceneRef={sceneRef} anchors={anchors} renderLabel={renderLabel} legend={legend} spacingHud={spacingHud}>
            {mode === 'year' && stage && (
              <div className="pointer-events-none absolute left-1/2 top-[60px] hidden -translate-x-1/2 sm:block">
                <div key={`${stage.band?.key ?? 'none'}-${stName.id}`} className="f3d-chip flex items-center gap-2 rounded-2xl bg-primary-950/85 px-3.5 py-2 text-white shadow-lg backdrop-blur">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: stage.band ? BAND_COLOR[stage.band.key] : '#a08a63' }} />
                  <span className="text-[13.5px] font-bold">{stage.band ? L(stage.band.crop.name) : T('জমি', 'Land')}</span>
                  <span className="text-[13px] text-white/80">· {L(stName)}</span>
                  {stage.band && <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11.5px] font-bold tabular">{T(`দিন ${bnDigits(dayOfBand(stage.band, t))}/${bnDigits(bandDays(stage.band))}`, `day ${dayOfBand(stage.band, t)}/${bandDays(stage.band)}`)}</span>}
                </div>
              </div>
            )}
            <div className="pointer-events-none absolute inset-x-3 bottom-3 flex flex-wrap items-end justify-between gap-2">
              <div className="flex flex-wrap gap-1.5 text-[11.5px]">
                {sample && <span className="rounded-full bg-amber-100 px-2 py-0.5 font-bold text-amber-900">{T('নমুনা সীমানা (ডেমো)', 'Sample boundary (demo)')}</span>}
                <span className="rounded-full bg-white/90 px-2 py-0.5 font-semibold text-muted ring-1 ring-line">{T(`গভীরতা ${bnDigits(Math.round(sceneRef.current?.exag ?? 6))} গুণ বড় করে আঁকা`, `Depth drawn ×${Math.round(sceneRef.current?.exag ?? 6)} for reading`)}</span>
                {drawLayout && drawLayout.stride > 1 && <span className="rounded-full bg-white/90 px-2 py-0.5 font-semibold text-muted ring-1 ring-line">{T(`প্রতি ${bnDigits(drawLayout.stride)}টি সারি ও গাছের একটি আঁকা`, `One in ${drawLayout.stride} rows and plants drawn`)}</span>}
              </div>
              {/* BrandMotion 3D-inspired synchronized lighting & atmosphere swatch pill */}
              <div className="pointer-events-auto hidden shrink-0 items-center gap-1 rounded-full bg-primary-950/75 p-1 text-[11px] font-semibold text-white shadow-lg ring-1 ring-white/20 backdrop-blur-md sm:flex" role="group" aria-label={T('আলোর ধরন', 'Atmosphere presets')}>
                {[
                  { id: 'dawn', h: 6.5, color: '#f48fb1', bn: 'ভোর', en: 'Dawn' },
                  { id: 'noon', h: 12.5, color: '#4ddb99', bn: 'দুপুর', en: 'Noon' },
                  { id: 'gold', h: 17.25, color: '#edc067', bn: 'সোনালি', en: 'Golden' },
                  { id: 'dusk', h: 18.25, color: '#649bff', bn: 'সন্ধ্যা', en: 'Dusk' },
                ].map((p) => {
                  const active = Math.abs(hour - p.h) < 0.75;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => { setDayPlay(false); setHour(p.h); }}
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 transition cursor-pointer ${active ? 'bg-white text-primary-950 shadow-xs' : 'text-white/85 hover:bg-white/15'}`}
                    >
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p.color }} />
                      <span>{T(p.bn, p.en)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </Viewer>

          <SunCard hour={hour} setHour={(h) => { setDayPlay(false); setHour(h); }} sunAt={sunAt} daylight={daylight} dayMs={dayMs} playing={dayPlay}
            onPlay={() => { if (!dayPlay && hour >= (daylight.set ?? 18)) setHour(Math.max(4, (daylight.rise ?? 6) - 0.5)); setDayPlay((p) => !p); }} />

          {mode === 'year' && win && (
            <Card className="p-4">
              <div className="flex items-center gap-3">
                <button type="button" onClick={() => { if (t >= win.to - 2 * DAY) setT(win.from); setPlaying((p) => !p); }}
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-primary-800 text-white shadow-sm transition hover:bg-primary-900" aria-label={playing ? T('থামান', 'Pause') : T('চালান', 'Play the year')}>
                  {playing ? <Pause size={18} /> : <Play size={18} />}
                </button>
                <button type="button" onClick={watchHarvest} className="hidden h-11 shrink-0 items-center gap-1.5 rounded-2xl bg-amber-100 px-3 text-[13.5px] font-bold text-amber-900 ring-1 ring-amber-300 transition hover:bg-amber-200 sm:inline-flex">
                  <Wheat size={16} aria-hidden />{T('ফসল কাটা দেখুন', 'Watch the harvest')}
                </button>
                <div className="min-w-0 flex-1">
                  <div className="relative h-3 overflow-hidden rounded-full bg-[#eef2ea]">
                    {bands.map((b) => {
                      const l = Math.max(0, ((b.start - win.from) / (win.to - win.from)) * 100), r = Math.min(100, ((b.end - win.from) / (win.to - win.from)) * 100);
                      return r > l ? <span key={b.key} className="absolute inset-y-0 rounded-full" style={{ left: `${l}%`, width: `${r - l}%`, background: BAND_COLOR[b.key], opacity: 0.85 }} /> : null;
                    })}
                    <span className="absolute inset-y-0 w-0.5 bg-ink" style={{ left: `${pct}%` }} />
                  </div>
                  <input type="range" min={win.from} max={win.to - DAY} step={DAY} value={t} onChange={(e) => { setPlaying(false); setT(Number(e.target.value)); }}
                    aria-label={T('বছরের দিন', 'Day of the year')} className="mt-1 w-full accent-primary-800" />
                  <div className="mt-1 grid grid-cols-12 gap-1">
                    {win.months.map((m) => {
                      const mi = new Date(m).getUTCMonth(), r = rainNormal?.[mi]?.mm, on = mi === monthNow;
                      return (
                        <button key={m} type="button" onClick={() => { setPlaying(false); setT(m + 14 * DAY); }} title={r != null ? T(`সাধারণ বৃষ্টি ${bnDigits(Math.round(r))} মিমি`, `Usual rain ${Math.round(r)} mm`) : undefined}
                          className={`group flex flex-col items-center gap-0.5 rounded-lg py-1 transition ${on ? 'bg-primary-50' : 'hover:bg-primary-50/60'}`}>
                          <span className="flex h-7 w-full items-end justify-center">
                            {r != null && maxRain > 0 && <span className="w-2.5 rounded-t-sm bg-sky-400/80 transition-all group-hover:bg-sky-500" style={{ height: `${Math.max(2, (r / maxRain) * 28)}px` }} />}
                          </span>
                          <span className={`text-[11px] font-semibold ${on ? 'text-primary-800' : 'text-muted'}`}>{(lang === 'bn' ? MONTHS_BN : MONTHS_EN)[mi].slice(0, 3)}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                <p className="text-[14.5px] font-bold" aria-live="polite">{nowLabel}</p>
                {rainNow != null && <span className="inline-flex items-center gap-1.5 text-[13px] text-muted">{T(`এ মাসে সাধারণত ${bnDigits(Math.round(rainNow))} মিমি বৃষ্টি`, `Usually ${Math.round(rainNow)} mm of rain this month`)}<Tags list={['MODEL']} /></span>}
              </div>
              <p className="mt-1 text-[12px] text-muted">{T('নীল দাগ: প্রতি মাসের সাধারণ বৃষ্টি, নাসা POWER ২০০১–২০২৫-এর গড়; মাঠে পড়া বৃষ্টিও সেই মাপে। এটি পূর্বাভাস নয়।', 'Blue bars: each month’s usual rain, the NASA POWER 2001–2025 average; the rain on the field follows it. Not a forecast.')}</p>
            </Card>
          )}
        </div>

        <div className="space-y-4">
          {mode === 'year' ? (
            <>
              <Card className="p-5">
                <h2 className="flex items-center gap-2 text-[17px] font-bold"><Sprout size={18} className="text-primary-700" aria-hidden />{T('এই জমির বছর', 'This field’s year')}</h2>
                {others.length > 0 && (
                  <div className="mt-3">
                    <p className="text-[13px] font-semibold text-muted">{T('অন্য ফসলে জমিটা কেমন দেখাত:', 'See the year with another crop:')}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {[null, ...others.map((o) => o.crop.id)].map((id) => {
                        const crop = id ? others.find((o) => o.crop.id === id).crop : chosen?.crop;
                        const on = peek === id;
                        return (
                          <button key={id ?? 'mine'} type="button" aria-pressed={on} onClick={() => { setPeek(id); setPlaying(false); }}
                            className={`min-h-9 rounded-full px-3 text-[13px] font-bold ring-1 transition ${on ? 'bg-primary-800 text-white ring-primary-800' : 'bg-white text-ink ring-line hover:bg-primary-50'}`}>
                            {id ? L(crop.name) : T(`আমার: ${crop?.name?.bn ?? ''}`, `Mine: ${crop?.name?.en ?? ''}`)}
                          </button>
                        );
                      })}
                    </div>
                    {peekOption && <Note tone="gold">{T('শুধু দেখার জন্য: এই ফসলের নিজের বোনার দিন আর কাটার সময় দিয়ে আঁকা। আপনার পরিকল্পনা বদলায়নি; বদলাতে চাইলে মৌসুমের সিদ্ধান্তে যান।', 'A preview only: drawn with this crop’s own sowing day and harvest window. Your plan has not changed; to change it, use the season decision.')}</Note>}
                  </div>
                )}
                <ol className="mt-3 space-y-2.5">
                  {bands.map((b) => (
                    <li key={b.key}>
                      <button type="button" onClick={() => { setPlaying(false); setT(b.start + Math.round((b.end - b.start) * 0.55)); }}
                        className={`w-full rounded-xl px-3 py-2.5 text-left ring-1 transition ${stage?.band?.key === b.key ? 'bg-primary-50 ring-primary-300' : 'bg-white ring-line hover:bg-primary-50/60'}`}>
                        <span className="flex items-center gap-2"><span className="h-3 w-3 rounded-full" style={{ background: BAND_COLOR[b.key] }} /><b className="text-[15px]">{L(b.crop.name)}</b><Tags list={[SOURCE[b.source].tag]} /></span>
                        <span className="mt-0.5 block text-[13px] text-muted">{fmtDate(b.start, lang)} – {fmtDate(b.end, lang)} · {T(SOURCE[b.source].bn, SOURCE[b.source].en)}</span>
                      </button>
                    </li>
                  ))}
                </ol>
                {!peekOption && !rotation?.best && <p className="mt-2 text-[13px] text-muted">{T('এই মৌসুমের পরে আমনের আগে কোনো ফসল সময়ে ধরে না।', 'No crop fits between this season and Aman.')}</p>}
                <p className="mt-3 text-[12.5px] text-muted">{T('আমন কাটা ধরা হয়েছে রোপণের ৯৫–১২০ দিন পরে (মাঝামাঝি দেখানো)।', 'Aman is taken as cut 95–120 days after transplanting (the middle is shown).')}</p>
              </Card>
              <Card className="p-5">
                <h2 className="flex items-center gap-2 text-[17px] font-bold"><Layers size={18} className="text-primary-700" aria-hidden />{T('মাটির স্তর', 'Soil layers')}</h2>
                <p className="mt-2 text-[14.5px]">{T('বুনট', 'Texture')}: <b>{soil?.texture ?? '–'}</b>{soil?.ph != null && <> · pH <b>{num(soil.ph, lang, { dp: 1 })}</b></>}{soil?.om_pct != null && <> · {T('জৈব পদার্থ', 'organic matter')} <b>{num(soil.om_pct, lang, { dp: 1 })}%</b></>}</p>
                <div className="mt-2"><Tags list={[soil?.tested ? 'RECORD' : 'MODEL']} /></div>
                <p className="mt-2 text-[12.5px] text-muted">{soil?.tested ? T('আপনার মাটি পরীক্ষার ফল।', 'From your own soil test.') : T('SoilGrids-এর হিসাব, মাটি পরীক্ষা নয়। স্তরের রং শুধু বুনট বোঝায়।', 'SoilGrids estimate, not a soil test. Layer colours only show the texture.')}</p>
              </Card>
            </>
          ) : (
            <Card className="p-5">
              <h2 className="flex items-center gap-2 text-[17px] font-bold"><Ruler size={18} className="text-primary-700" aria-hidden />{T('চারা লাগানোর হিসাব', 'Planting settings')}</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {KIND_ORDER.map((k) => (
                  <button key={k} type="button" onClick={() => pickKind(k)} aria-pressed={kind === k}
                    className={`min-h-10 rounded-xl px-3 text-[14px] font-semibold ring-1 transition ${kind === k ? 'bg-primary-800 text-white ring-primary-800' : 'bg-white ring-line hover:bg-primary-50'}`}>{T(PLANT_KINDS[k].bn, PLANT_KINDS[k].en)}</button>
                ))}
              </div>
              {[
                [T('সারি থেকে সারি', 'Row to row'), rowCm, setRowCm, 10, 90, 1, T('সেমি', 'cm')],
                [T('সারিতে গাছ থেকে গাছ', 'Plant to plant in a row'), plantCm, setPlantCm, 3, 60, 1, T('সেমি', 'cm')],
                [T('চাষের জমি', 'Land planted'), usable, setUsable, 40, 100, 1, '%'],
                [T('আইল', 'Bund'), bundM, setBundM, 0.1, 1, 0.05, T('মি', 'm')],
              ].map(([label, v, set, min, max, step, unit]) => (
                <label key={label} className="mt-4 block">
                  <span className="flex items-baseline justify-between text-[14px] font-semibold"><span>{label}</span><span className="tabular text-primary-800">{num(v, lang, { dp: step < 1 ? 2 : 0 })} {unit}</span></span>
                  <input type="range" min={min} max={max} step={step} value={v} onChange={(e) => set(Number(e.target.value))} className="mt-1 w-full accent-primary-800" />
                </label>
              ))}
              {planLayout && (
                <div className="mt-4 grid grid-cols-2 gap-3 rounded-2xl bg-primary-50 p-4 ring-1 ring-primary-200">
                  <div><div className="text-[12.5px] font-semibold text-muted">{T(`মোট ${PLANT_KINDS[kind].unit.bn}`, `${PLANT_KINDS[kind].unit.en[0].toUpperCase()}${PLANT_KINDS[kind].unit.en.slice(1)} that fit`)}</div><div className="font-display text-[26px] font-bold tabular">{num(planLayout.count, lang)}</div></div>
                  <div><div className="text-[12.5px] font-semibold text-muted">{T('সারি (প্রায়)', 'Rows (about)')}</div><div className="font-display text-[26px] font-bold tabular">{num(planLayout.rows, lang)}</div></div>
                  <div className="col-span-2 text-[13px] text-muted">{T(`চাষের জমি ${num(net, lang)} বর্গমিটার (${num(net / 40.4686, lang, { dp: 1 })} শতক), আইল বাদে। সারি জমির সবচেয়ে লম্বা পাড় বরাবর।`, `Planted land ${num(net, lang)} m² (${num(net / 40.4686, lang, { dp: 1 })} decimal), bund left out. Rows run along the field’s longest edge.`)}</div>
                  <div className="col-span-2"><Tags list={['RULE']} /></div>
                </div>
              )}
              {PLANT_KINDS[kind].cite
                ? <div className="mt-4"><p className="mb-1 text-[13px] font-semibold">{T('ধানের শুরুর ফাঁক এই উৎস থেকে:', 'The rice starting spacing is from:')}</p><CitedPassages ids={[PLANT_KINDS[kind].cite]} /></div>
                : <p className="mt-4 text-[13px] text-muted">{T('এই ফসলের শুরুর ফাঁক একটি অনুমান; আপনার নিজের ফাঁক দিন বা কৃষি অফিসে জেনে নিন।', 'The starting spacing for this crop is an assumption: set your own, or ask the agriculture office.')}</p>}
            </Card>
          )}
          {!embed && <FieldSensorsCard field={field} nodes={sensorNodes} show={showSensors} setShow={setShowSensors} />}
          <p className="px-1 text-[12px] text-muted">{T('ধারণা: SeedWise (Apache-2.0), এই অ্যাপের নিজের হিসাবে নতুন করে বানানো।', 'Idea from SeedWise (Apache-2.0), rebuilt on this app’s own engines.')}</p>
        </div>
      </div>
    </div>
  );
}

const hhmm = (h, lang) => { const m = Math.round(h * 60); const t = `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; return lang === 'bn' ? bnDigits(t) : t; };

// The sun over this field: a clock-hour slider for the day shown, with where the sun is, how long shadows are, and
// sunrise and sunset. All computed (NOAA solar position), so it is tagged RULE; cloud is the month's usual rain only.
function SunCard({ hour, setHour, sunAt, daylight, dayMs, playing, onPlay }) {
  const { T, s } = useStore();
  const lang = s.lang;
  const up = sunAt.altitude > -0.833;
  const ratio = shadowRatio(sunAt.altitude);
  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={onPlay} className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-amber-500 text-white shadow-sm transition hover:bg-amber-600" aria-label={playing ? T('থামান', 'Pause') : T('দিনটা চালান', 'Play the day')}>{playing ? <Pause size={18} /> : <Play size={18} />}</button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-[14.5px] font-bold">
            {up ? <Sun size={17} className="text-amber-500" aria-hidden /> : <Moon size={17} className="text-indigo-500" aria-hidden />}
            <span className="tabular">{hhmm(hour, lang)}</span>
            <span className="font-semibold text-muted">· {fmtDate(dayMs, lang)}</span>
            <Tags list={['RULE']} />
          </div>
          <input type="range" min={4} max={20} step={0.25} value={hour} onChange={(e) => setHour(+e.target.value)} className="mt-1.5 w-full accent-amber-500" aria-label={T('দিনের সময়', 'Time of day')} />
          <div className="flex justify-between text-[12px] text-muted">
            <span className="inline-flex items-center gap-1"><Sunrise size={13} aria-hidden />{daylight.rise != null ? hhmm(daylight.rise, lang) : '—'}</span>
            <span className="inline-flex items-center gap-1"><Sunset size={13} aria-hidden />{daylight.set != null ? hhmm(daylight.set, lang) : '—'}</span>
          </div>
        </div>
      </div>
      <p className="mt-2 text-[13.5px] leading-6">
        {up
          ? T(`সূর্য ${bnDigits(Math.round(sunAt.altitude))}° উঁচুতে, ${directionName(sunAt.azimuth, 'bn')} দিকে।${ratio ? ` গাছের ছায়া গাছের ${num(ratio, 'bn', { dp: 1 })} গুণ লম্বা।` : ''} দিন ${num((daylight.set - daylight.rise), 'bn', { dp: 1 })} ঘণ্টার।`,
            `Sun ${Math.round(sunAt.altitude)}° up, in the ${directionName(sunAt.azimuth, 'en')}.${ratio ? ` A plant’s shadow is ${num(ratio, 'en', { dp: 1 })}× its height.` : ''} Daylight ${num((daylight.set - daylight.rise), 'en', { dp: 1 })} h.`)
          : T('সূর্য দিগন্তের নিচে।', 'The sun is below the horizon.')}
      </p>
      <p className="mt-1 text-[12px] text-muted">{T('এই জমির অক্ষাংশ-দ্রাঘিমা আর দিন থেকে হিসাব করা সূর্যের আসল অবস্থান (NOAA সূত্র); ছায়াও সেই দিকে পড়ে। মেঘ শুধু মাসের সাধারণ বৃষ্টি থেকে, পূর্বাভাস নয়।', 'The sun’s real position for this field’s latitude, longitude and day (NOAA formulas); shadows fall the same way. Cloud follows only the month’s usual rain, not a forecast.')}</p>
    </Card>
  );
}
