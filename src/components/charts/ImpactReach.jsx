// Who this is for, and how many: Bangladesh farm households (BBS Agriculture Census 2019), Boro rice area (BBS 2022-23),
// people in the 7 live upazilas (BBS Population Census 2022), national admin coverage (495 upazilas + 12 city corps),
// and three NASA SEDAC measures inside each upazila's own boundary (GPW v4.11 density, LECZ v3 low coast, cropland 2000).
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck, Scale, Lock, Eye, ArrowRight, Users, Droplets, MapPin, Globe2,
  ArrowUpDown, Waves, Sprout, Satellite, Layers,
} from 'lucide-react';
import { useStore } from '../../store';
import { Tags } from '../ui';
import { num } from '../../engine/dates';
import { UPAZILAS } from '../../data/upazilas';
import { LEVELS } from '../../data/stories';
import census from '../../data/region/census.json';
import sedac from '../../data/region/sedac.json';
import upazilasBd from '../../data/region/upazilas_bd.json';
import BD from '../../data/geo/bangladesh_crops.json';

const BORO_HA = BD.national.rabi.find((c) => c.key === 'boro').ha;
const pct = (x, lang) => `${num(Math.round(x * 100), lang)}%`;

export default function ImpactReach() {
  const { s, T, L } = useStore();
  const lang = s.lang;

  const [filter, setFilter] = useState('all'); // all | coastal | cropland | dense
  const [sortBy, setSortBy] = useState('order'); // order | people | lecz | cropland
  const [sortDir, setSortDir] = useState('desc');
  const [selectedId, setSelectedId] = useState('dhamrai');

  const baseRows = useMemo(
    () =>
      LEVELS.map((l, idx) => ({
        id: l.upz,
        idx,
        level: l,
        u: UPAZILAS[l.upz],
        people: census.upazilas[l.upz],
        sd: sedac.upazilas[l.upz],
      })).filter((r) => r.u && r.people && r.sd),
    [],
  );

  const people = baseRows.reduce((a, r) => a + r.people, 0);
  const coast = baseRows.filter((r) => r.sd.leczShare >= 0.5);
  const totalCells = baseRows.reduce((a, r) => a + (r.sd.cells || 0), 0);
  const avgCropland = baseRows.reduce((a, r) => a + (r.sd.croplandShare ?? 0), 0) / Math.max(1, baseRows.length);

  // GIBS shows GPW density in classes up to "1000 and more", so the median class is what can be said.
  const density = ([lo, hi]) => (lo >= 1000 ? T(`${num(1000, 'bn')}+`, '1,000+') : `${num(lo, lang)}–${num(hi, lang)}`);

  const rows = useMemo(() => {
    const filtered = baseRows.filter((r) => {
      if (filter === 'coastal') return r.sd.leczShare >= 0.5;
      if (filter === 'cropland') return (r.sd.croplandShare ?? 0) >= 0.75;
      if (filter === 'dense') return r.sd.density.medianClass[0] >= 1000;
      return true;
    });
    if (sortBy === 'order') return filtered;
    const val = (r) => (sortBy === 'people' ? r.people : sortBy === 'lecz' ? r.sd.leczShare : r.sd.croplandShare ?? -1);
    return [...filtered].sort((a, b) => (sortDir === 'desc' ? val(b) - val(a) : val(a) - val(b)));
  }, [baseRows, filter, sortBy, sortDir]);

  const active = baseRows.find((r) => r.id === selectedId) ?? baseRows[0];

  const toggleSort = (key) => {
    if (sortBy === key) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(key);
      setSortDir('desc');
    }
  };

  const big = [
    {
      icon: Users,
      tone: 'bg-emerald-50 text-emerald-700 ring-emerald-200/70',
      accent: 'from-emerald-500/12 via-white to-white border-emerald-200/70',
      numClass: 'text-emerald-900',
      v: T(`${num(census.bangladesh.farmHouseholds / 1e7, 'bn', { dp: 2 })} কোটি`, `${num(census.bangladesh.farmHouseholds / 1e6, 'en', { dp: 1 })} million`),
      label: T('কৃষক পরিবার সারা দেশে', 'Farm households nationwide'),
      k: T('প্রতি মৌসুমে ফসল ও সেচের সিদ্ধান্ত নিতে হয়', 'Making crop & irrigation choices every season'),
      badge: 'BBS',
      src: T('কৃষি শুমারি ২০১৯ (বিবিএস)', 'Agriculture Census 2019 (BBS)'),
    },
    {
      icon: Droplets,
      tone: 'bg-sky-50 text-sky-700 ring-sky-200/70',
      accent: 'from-sky-500/12 via-white to-white border-sky-200/70',
      numClass: 'text-sky-900',
      v: T(`${num(BORO_HA / 1e5, 'bn', { dp: 1 })} লাখ হে.`, `${num(BORO_HA / 1e6, 'en', { dp: 2 })} million ha`),
      label: T('বোরো ধানের জমি', 'Boro rice area'),
      k: T('সেচের পানি বাঁচানোর সবচেয়ে বড় সুযোগ', 'Largest opportunity to save irrigation water'),
      badge: 'BBS',
      src: T('বিবিএস ২০২২–২৩', 'BBS 2022–23'),
    },
    {
      icon: MapPin,
      tone: 'bg-amber-50 text-amber-700 ring-amber-200/70',
      accent: 'from-amber-500/12 via-white to-white border-amber-200/70',
      numClass: 'text-amber-900',
      v: T(`${num(people / 1e5, 'bn', { dp: 1 })} লাখ`, `${num(people / 1e6, 'en', { dp: 2 })} million`),
      label: T(`${num(baseRows.length, 'bn')}টি লাইভ উপজেলা`, `${baseRows.length} live upazilas today`),
      k: T('সাত বিভাগে পূর্ণ নাসা ও মাটি ডেটাসহ চালু', 'One per division running full NASA & soil data'),
      badge: 'BBS',
      src: T('জনশুমারি ২০২২ (বিবিএস)', 'Population Census 2022 (BBS)'),
    },
    {
      icon: Globe2,
      tone: 'bg-teal-50 text-teal-700 ring-teal-200/70',
      accent: 'from-teal-500/12 via-white to-white border-teal-200/70',
      numClass: 'text-teal-900',
      v: T(`${num(upazilasBd.stats.upazilas, 'bn')} + ${num(upazilasBd.stats.cityCorporations, 'bn')}`, `${upazilasBd.stats.upazilas} + ${upazilasBd.stats.cityCorporations}`),
      label: T('জাতীয় বিস্তার কাঠামো', 'National expansion index'),
      k: T(`${num(upazilasBd.stats.districts, 'bn')} জেলা ও ${num(upazilasBd.stats.divisions, 'bn')} বিভাগের মানচিত্র প্রস্তুত`, `${upazilasBd.stats.districts} districts across ${upazilasBd.stats.divisions} divisions mapped`),
      badge: 'GEO',
      src: T('অ্যাগ্রোস উপজেলা সূচি (৫০৭ ইউনিট)', 'Agros Upazila Registry (507 units)'),
    },
  ];

  const filters = [
    { id: 'all', label: T(`সবগুলো (${num(baseRows.length, 'bn')})`, `All (${baseRows.length})`) },
    { id: 'coastal', label: T(`নিচু উপকূল ≥৫০% (${num(coast.length, 'bn')})`, `Low coast ≥50% (${coast.length})`) },
    { id: 'cropland', label: T('বেশি ফসলি ≥৭৫%', 'High cropland ≥75%') },
    { id: 'dense', label: T('ঘনবসতি ১,০০০+/কিমি²', 'Dense 1,000+/km²') },
  ];

  return (
    <section id="impact" className="scroll-mt-20 py-16 sm:py-20">
      <div className="page-shell">
        {/* Header */}
        <div data-reveal className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-3xl">
            <div className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-primary-700">
              {T('জাতীয় পরিসর ও উপগ্রহ পরিমাপ', 'NATIONAL REACH & NASA SEDAC FOOTPRINT')}
            </div>
            <h2 className="mt-1.5 font-display text-[32px] font-bold leading-tight text-ink sm:text-[42px]">
              {T('কারা উপকার পাবে, কতজন', 'Who it is for, and how many')}
            </h2>
            <p className="mt-3 text-[16px] leading-7 text-muted">
              {T(
                'প্রতিটি হিসাবের উপকরণ সারা দেশের জন্য খোলা (নাসার উপগ্রহ, বিশ্বের মাটির মানচিত্র, সরকারি পরিসংখ্যান), তাই নতুন উপজেলা যোগ করা মানে একই স্ক্রিপ্ট আবার চালানো। নিচের সারণিতে প্রতিটি উপজেলার নিজের সীমানার ভেতরে নাসার SEDAC পরিমাপ দেখানো হয়েছে।',
                'Every input is open for the whole country (NASA satellites, global soil maps, and official BBS statistics), so adding a new upazila means running the exact same pipeline. The table below reports NASA SEDAC measurements computed strictly inside each upazila’s own boundary.',
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Tags list={['RECORD']} />
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/90 px-3 py-1 font-mono text-[11px] font-semibold text-emerald-900">
              <Satellite size={12} />
              {T(`${num(totalCells, 'bn')} গ্রিড সেল মাপা`, `${num(totalCells, 'en')} grid cells sampled`)}
            </span>
          </div>
        </div>

        {/* 4 balanced KPI cards (fixes clipping & adds national scale context) */}
        <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4" data-stagger>
          {big.map((b) => (
            <div
              key={b.src}
              data-reveal
              className={`group relative overflow-hidden rounded-[22px] border bg-gradient-to-br p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${b.accent}`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className={`inline-grid h-10 w-10 shrink-0 place-items-center rounded-xl ring-1 ${b.tone}`}>
                  <b.icon size={19} />
                </span>
                <span className="rounded-full border border-border/70 bg-white/90 px-2 py-0.5 font-mono text-[10px] font-semibold text-muted">
                  {b.badge}
                </span>
              </div>
              <div className={`mt-4 font-display text-[32px] font-bold leading-none tabular ${b.numClass}`}>{b.v}</div>
              <div className="mt-2 text-[14px] font-bold text-ink">{b.label}</div>
              <p className="mt-1 text-[13px] leading-5 text-muted">{b.k}</p>
              <p className="mt-3 border-t border-border/60 pt-2 text-[11.5px] font-medium text-muted">{b.src}</p>
            </div>
          ))}
        </div>

        {/* Interactive Seven Upazilas Explorer */}
        <div data-reveal className="mt-6 overflow-hidden rounded-[24px] border border-border/90 bg-white shadow-sm">
          {/* Top toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/80 bg-gradient-to-r from-emerald-50/60 via-white to-amber-50/50 px-5 py-4 sm:px-6">
            <div>
              <h3 className="flex items-center gap-2 text-[17px] font-bold text-ink">
                <Layers size={17} className="text-primary-700" />
                {T('সাত উপজেলা, এক নজরে', 'The seven upazilas at a glance')}
              </h3>
              <p className="mt-0.5 text-[12.5px] text-muted">
                {T(
                  `গড় ফসলি জমি ${pct(avgCropland, 'bn')} · ${num(coast.length, 'bn')}টি উপজেলা ১০ মিটারের নিচের ঝুঁকিপূর্ণ অঞ্চলে`,
                  `Mean cropland ${pct(avgCropland, 'en')} · ${coast.length} of ${baseRows.length} upazilas have ≥50% land below 10 m`,
                )}
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label={T('উপজেলা ফিল্টার', 'Filter upazilas')}>
              {filters.map((f) => {
                const isOn = filter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilter(f.id)}
                    className={`rounded-full px-3 py-1.5 text-[12px] font-semibold transition cursor-pointer ${
                      isOn
                        ? 'bg-primary-800 text-white shadow-xs'
                        : 'border border-border bg-white text-ink hover:border-primary-400 hover:bg-emerald-50/60'
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Phones: upgraded cards with micro-bars */}
          <div className="sm:hidden">
            <ul className="divide-y divide-border/80">
              {rows.map((r) => {
                const isCoast = r.sd.leczShare >= 0.5;
                const isSel = active?.id === r.id;
                return (
                  <li
                    key={r.id}
                    onClick={() => setSelectedId(r.id)}
                    className={`px-4 py-3.5 transition ${isSel ? 'bg-emerald-50/60' : 'bg-white'}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 font-bold text-ink">
                          {L(r.u.name)}
                          <span className="text-[11.5px] font-normal text-muted">{L(r.u.division)}</span>
                        </div>
                        <div className="mt-0.5 text-[11.5px] text-muted">{L(r.u.region)}</div>
                      </div>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-bold ${isCoast ? 'bg-sky-100 text-sky-900' : 'bg-emerald-100 text-emerald-900'}`}>
                        {isCoast ? T('নিচু উপকূল', 'Low coast') : T('উঁচু/সমতল', 'Inland')}
                      </span>
                    </div>
                    <div className="mt-2.5 grid grid-cols-3 gap-2 text-[12px]">
                      <div>
                        <div className="text-muted">{T('মানুষ', 'People')}</div>
                        <div className="font-bold tabular text-ink">{num(r.people, lang)}</div>
                      </div>
                      <div>
                        <div className="text-muted">{T('প্রতি কিমি²', 'Per km²')}</div>
                        <div className="font-bold tabular text-ink">{density(r.sd.density.medianClass)}</div>
                      </div>
                      <div>
                        <div className="text-muted">{T('ফসলি', 'Cropland')}</div>
                        <div className="font-bold tabular text-emerald-800">{r.sd.croplandShare == null ? '–' : pct(r.sd.croplandShare, lang)}</div>
                      </div>
                    </div>
                    <div className="mt-2 space-y-1.5">
                      <div>
                        <div className="flex justify-between text-[11px] text-muted">
                          <span>{T('১০ মিটারের নিচে', 'Below 10 m')}</span>
                          <span className={`font-bold tabular ${isCoast ? 'text-sky-800' : 'text-ink'}`}>{pct(r.sd.leczShare, lang)}</span>
                        </div>
                        <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                          <div className={`h-full rounded-full ${isCoast ? 'bg-sky-500' : 'bg-slate-400'}`} style={{ width: `${Math.round(r.sd.leczShare * 100)}%` }} />
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Desktop/Tablet: sortable table with inline bars & risk badges */}
          <div className="hidden overflow-x-auto sm:block">
            <table className="w-full min-w-[740px] text-left text-[13.5px]">
              <thead className="border-b border-border/80 bg-canvas/70 text-[12px] text-muted">
                <tr>
                  <th scope="col" className="px-6 py-3 font-semibold">{T('উপজেলা ও ভূপ্রকৃতি', 'Upazila & Agro-zone')}</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">
                    <button type="button" onClick={() => toggleSort('people')} className="inline-flex items-center gap-1 hover:text-ink cursor-pointer">
                      {T('মানুষ (২০২২)', 'People (2022)')}
                      <ArrowUpDown size={12} className={sortBy === 'people' ? 'text-primary-700' : 'opacity-40'} />
                    </button>
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">{T('প্রতি বর্গকিমি', 'People / km²')}</th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">
                    <button type="button" onClick={() => toggleSort('lecz')} className="inline-flex items-center gap-1 hover:text-ink cursor-pointer">
                      {T('১০ মি-এর নিচে নিচু জমি', 'Low land below 10 m')}
                      <ArrowUpDown size={12} className={sortBy === 'lecz' ? 'text-sky-700' : 'opacity-40'} />
                    </button>
                  </th>
                  <th scope="col" className="px-6 py-3 text-right font-semibold">
                    <button type="button" onClick={() => toggleSort('cropland')} className="inline-flex items-center gap-1 hover:text-ink cursor-pointer">
                      {T('ফসলি জমি', 'Cropland')}
                      <ArrowUpDown size={12} className={sortBy === 'cropland' ? 'text-emerald-700' : 'opacity-40'} />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {rows.map((r) => {
                  const isCoast = r.sd.leczShare >= 0.5;
                  const isSel = active?.id === r.id;
                  const cropVal = r.sd.croplandShare ?? 0;
                  return (
                    <tr
                      key={r.id}
                      onClick={() => setSelectedId(r.id)}
                      className={`cursor-pointer transition-colors ${isSel ? 'bg-emerald-50/65' : 'hover:bg-canvas/80'}`}
                    >
                      <th scope="row" className="px-6 py-3 text-left">
                        <div className="flex items-center gap-2">
                          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${isCoast ? 'bg-sky-500' : 'bg-emerald-500'}`} />
                          <span className="font-bold text-ink">{L(r.u.name)}</span>
                          <span className="rounded-md bg-canvas px-1.5 py-0.5 text-[11px] font-medium text-muted">{L(r.u.division)}</span>
                        </div>
                        <span className="mt-0.5 block pl-4.5 text-[12px] font-normal text-muted">{L(r.u.region)}</span>
                      </th>
                      <td className="px-4 py-3 text-right font-semibold tabular text-ink">{num(r.people, lang)}</td>
                      <td className="px-4 py-3 text-right tabular text-ink">
                        <span className={`rounded-full px-2 py-0.5 text-[12px] font-semibold ${r.sd.density.medianClass[0] >= 1000 ? 'bg-amber-50 text-amber-900 border border-amber-200/80' : 'text-ink'}`}>
                          {density(r.sd.density.medianClass)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="ml-auto flex max-w-[150px] flex-col items-end gap-1">
                          <span className={`inline-flex items-center gap-1 tabular text-[13px] ${isCoast ? 'font-bold text-sky-800' : 'font-medium text-ink'}`}>
                            {isCoast && <Waves size={13} className="text-sky-600" />}
                            {pct(r.sd.leczShare, lang)}
                          </span>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${isCoast ? 'bg-gradient-to-r from-sky-500 to-cyan-500' : 'bg-slate-300'}`}
                              style={{ width: `${Math.max(r.sd.leczShare > 0 ? 4 : 0, Math.round(r.sd.leczShare * 100))}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-3 text-right">
                        <div className="ml-auto flex max-w-[140px] flex-col items-end gap-1">
                          <span className="inline-flex items-center gap-1 font-semibold tabular text-emerald-900">
                            <Sprout size={13} className="text-emerald-600" />
                            {r.sd.croplandShare == null ? '–' : pct(cropVal, lang)}
                          </span>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-emerald-50">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-emerald-600 to-teal-500 transition-all duration-300"
                              style={{ width: `${Math.round(cropVal * 100)}%` }}
                            />
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!rows.length && (
                  <tr>
                    <td colSpan={5} className="px-6 py-8 text-center text-[13.5px] text-muted">
                      {T('এই ফিল্টারে কোনো উপজেলা পাওয়া যায়নি।', 'No upazilas match this filter.')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Interactive Selected Upazila Detail Strip */}
          {active && (
            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border/80 bg-gradient-to-r from-emerald-50/75 via-canvas to-sky-50/60 px-5 py-3.5 sm:px-6">
              <div className="space-y-0.5 text-[12.5px]">
                <div className="flex flex-wrap items-center gap-2 font-bold text-ink">
                  <span>{L(active.u.name)}, {L(active.u.division)}</span>
                  <span className="rounded-full bg-white px-2 py-0.5 font-mono text-[10.5px] font-semibold text-primary-800 border border-emerald-200/80">
                    {T(`${num(active.sd.cells, 'bn')} SEDAC সেল`, `${num(active.sd.cells, 'en')} SEDAC cells`)}
                  </span>
                  <span className="rounded-full bg-white px-2 py-0.5 font-mono text-[10.5px] font-semibold text-sky-900 border border-sky-200/80">
                    {T(`১,০০০+/কিমি² এলাকা: ${pct(active.sd.density.share1000Plus, 'bn')}`, `1,000+/km² area: ${pct(active.sd.density.share1000Plus, 'en')}`)}
                  </span>
                </div>
                {active.level?.hazard && (
                  <p className="text-muted">
                    <span className="font-semibold text-ink">{T('মূল জলবায়ু ঝুঁকি:', 'Primary climate risk:')}</span>{' '}
                    {L(active.level.hazard)}
                  </p>
                )}
              </div>
              <Link
                to="/officer/radar"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-primary-800 px-4 py-2 text-[12.5px] font-bold text-white shadow-xs transition hover:bg-primary-900"
              >
                {T('রাডার ও ডেটা দেখুন', 'Explore live radar')}
                <ArrowRight size={14} />
              </Link>
            </div>
          )}

          {/* Sources footnote */}
          <p className="border-t border-border/60 bg-canvas/50 px-5 py-3.5 text-[12px] leading-5 text-muted sm:px-6">
            {T(
              `${coast.map((r) => r.u.name.bn).join(', ')}-এর অর্ধেকের বেশি জমি সমুদ্রের সঙ্গে যুক্ত ১০ মিটারের নিচের নিচু অঞ্চলে: সেখানে বন্যার পানি দেরিতে নামে, আর সমুদ্রের কাছে জোয়ার, জলোচ্ছ্বাস আর লবণ আগে পৌঁছায়। তাই সেখানে আগাম আর পানি-সহিষ্ণু ফসল, উপকূলে লবণ-সহিষ্ণু জাতের হিসাব আগে আসে। `,
              `More than half of ${coast.map((r) => r.u.name.en).join(', ')} lies in the low zone joined to the sea, below 10 m: floods drain slowly there, and near the sea tides, surges and salt arrive first. So early and flood-tolerant crops, and on the coast salt-tolerant varieties, come first there. `,
            )}
            {T(
              'উৎস: জনসংখ্যা বিবিএস জনশুমারি ২০২২; ঘনত্ব নাসা SEDAC GPW v4.11 (২০২০, মাঝামাঝি শ্রেণি); নিচু উপকূল নাসা SEDAC LECZ v3; ফসলি জমি নাসা SEDAC Global Agricultural Lands (২০০০)। SEDAC-এর স্তরগুলো নাসা GIBS থেকে পড়া।',
              'Sources: people, BBS Population Census 2022; density, NASA SEDAC GPW v4.11 (2020, median class); low coast, NASA SEDAC LECZ v3; cropland, NASA SEDAC Global Agricultural Lands (2000). SEDAC layers read through NASA GIBS.',
            )}
          </p>
        </div>

        {/* Ethical AI Compliance & Responsible Safeguards */}
        <div data-reveal className="mt-5 overflow-hidden rounded-[24px] border border-emerald-200/75 bg-gradient-to-br from-emerald-50/45 via-white to-sky-50/40 p-5 shadow-xs sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-primary-700">
                {T('নৈতিক এআই ও সুরক্ষা মানদণ্ড', 'ETHICAL AI COMPLIANCE & SAFEGUARDS')}
              </div>
              <h3 className="mt-1 text-[20px] font-bold text-ink">
                {T('দায়িত্বশীল ডেটা, পক্ষপাত হ্রাস এবং পূর্ণ স্বচ্ছতা', 'Responsible Data, Bias Mitigation & Human-in-the-Loop Safety')}
              </h3>
            </div>
            <div className="flex flex-wrap gap-3 text-[13px] font-semibold">
              <Link to="/whitepaper" className="inline-flex items-center gap-1 text-primary-700 hover:underline">
                {T('EU AI Act ও নিরাপত্তা অডিট', 'EU AI Act & safety audit')}
                <ArrowRight size={14} />
              </Link>
              <Link to="/verify" className="inline-flex items-center gap-1 text-sky-700 hover:underline">
                {T('ডিজিটাল রসিদ যাচাই', 'Verify signed advice')}
                <ArrowRight size={14} />
              </Link>
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: Lock,
                tone: 'text-emerald-700 bg-emerald-50 ring-emerald-200/70',
                title: T('দায়িত্বশীল ডেটা ও গোপনীয়তা', 'Responsible Data & Privacy'),
                body: T(
                  'কল নোটে আগে কৃষকের সম্মতি; কাঁচা অডিও বা পাতার ছবি সার্ভারে রাখা হয় না; চ্যাট ব্রাউজারেই থাকে এবং আঞ্চলিক সারসংক্ষেপে MIN_CELL-এর নিচে নাম বা নোট লুকানো থাকে।',
                  'Consent-first call notes; raw audio & leaf photos are never stored server-side; chats stay local in-browser; regional summaries suppress cells below MIN_CELL with zero names.',
                ),
              },
              {
                icon: Scale,
                tone: 'text-sky-700 bg-sky-50 ring-sky-200/70',
                title: T('পক্ষপাত হ্রাস ও সবার অংশগ্রহণ', 'Bias Mitigation & Inclusion'),
                body: T(
                  '৭ বিভাগের ৭ ধরনের জলবায়ু (খরা, উপকূলীয় লবণ, হাওর, চর), ৫টি আঞ্চলিক বাংলা উপভাষা, ভয়েস এবং ৭০-অক্ষর SMS—যাতে প্রান্তিক বা স্বল্পশিক্ষিত কৃষক বাদ না পড়েন।',
                  'Evaluated across all 7 agro-climatic divisions, 5 regional Bangla dialects, voice, and 70-char SMS so off-grid, non-Dhaka, and low-literacy farmers are never excluded.',
                ),
              },
              {
                icon: ShieldCheck,
                tone: 'text-rose-700 bg-rose-50 ring-rose-200/70',
                title: T('রেড-লাইন ও কনফর্মাল বিরতি', 'Red-Line & Abstention Gates'),
                body: T(
                  'নিষিদ্ধ কীটনাশক ও PPE/PHI ছাড়া ডোজ ১০০% ব্লক; অনিশ্চিত ছবিতে রোগের নাম না বলে কৃষি কর্মকর্তার অনুমোদন-গেটে (gateFor) পাঠানো হয়।',
                  '100% block on banned pesticides & doses lacking PPE/PHI; uncertain leaf photos abstain below CUT and route through officer human-approval gates (gateFor).',
                ),
              },
              {
                icon: Eye,
                tone: 'text-amber-700 bg-amber-50 ring-amber-200/70',
                title: T('EU AI Act Art. 50 ও অডিট ট্রেস', 'EU AI Act Art. 50 Transparency'),
                body: T(
                  'প্রতিটি সংখ্যায় SAT/MODEL/RULE/AI/DEMO উৎস-ট্যাগ, AI উত্তরে মডেল ও [cite:*] যাচাই, এবং ১৮০-দিনের SHA-256 হ্যাশ-শৃঙ্খলিত অডিট লগ।',
                  'Every number carries SAT/MODEL/RULE/AI/DEMO provenance tags; AI replies disclose model, latency & [cite:*] verification with 180-day SHA-256 hash-chained audit logs.',
                ),
              },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-2xl border border-border/80 bg-white p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-sm"
              >
                <span className={`inline-grid h-9 w-9 place-items-center rounded-xl ring-1 ${item.tone}`}>
                  <item.icon size={18} />
                </span>
                <h4 className="mt-2.5 text-[14.5px] font-bold text-ink">{item.title}</h4>
                <p className="mt-1 text-[12.5px] leading-5 text-muted">{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
