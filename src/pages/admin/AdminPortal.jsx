// প্রশাসক পোর্টাল (/admin): the whole country for the ministry or the DAE head office. Every upazila agriculture office with
// its officer (from the government pages), its weather this year, what its crops yielded then and later, and what needs
// attention. Rules in engine/national.js. A signed-in admin also gets the server's live account counts and can appoint
// an officer; without one the page shows the public data only, and appointing uses the sample register on this device.
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Building2, Map as MapIcon, Users, UserPlus, Phone, ExternalLink, Search, CloudRain, Thermometer, Sprout, UserX, Hourglass, CheckCircle2, LogOut, Globe, ArrowLeft, Download } from 'lucide-react';
import { useStore } from '../../store';
import { useAccounts } from '../../accounts/AccountsProvider';
import { num, bnDigits } from '../../engine/dates';
import { nationalRows, summary, byDivision, byDistrict, filterRows, mapDistrict, PROBLEMS, RULES, BASE_FROM } from '../../engine/national';
import { Card, Button, Input, Select, Note, Tags } from '../../components/ui';
import BrandMark from '../../components/brand/BrandMark';
import FarmerAtmosphere from '../../components/brand/FarmerAtmosphere';
import { LangToggle, SkipToMain } from '../../components/chrome';
import { useLiquidNav } from '../../components/useLiquidNav';
import DistrictMap from '../../components/admin/DistrictMap';
import { YieldLine, RainBars, LabelBars } from '../../components/admin/charts';

const MinistryAdmin = lazy(() => import('../officer/MinistryAdmin'));
const ICON = { dry: CloudRain, wet: CloudRain, hot: Thermometer, slow: Sprout, noOfficer: UserX, queue: Hourglass };
const CROP = { rice_major: { bn: 'ধান, প্রধান মৌসুম', en: 'Rice, main season' }, rice_second: { bn: 'ধান, দ্বিতীয় মৌসুম', en: 'Rice, second season' }, wheat_winter: { bn: 'গম', en: 'Wheat' } };
const GREENS = ['#dcebd3', '#b3d3a4', '#82b475', '#4c8c4c', '#1b6327'], SPLIT = ['#a4501a', '#e2b184', '#dfe2dc', '#a9c8ee', '#257de0'];
const PAGE = 40;

export default function AdminPortal() {
  const { T, s } = useStore(), { me, logout, national, localServer, openSampleOfficer } = useAccounts();
  const [tab = '', id = ''] = (useParams()['*'] ?? '').split('/'), { pathname } = useLocation();
  const [data, setData] = useState(null), [live, setLive] = useState(null), [failed, setFailed] = useState(false);
  const admin = me?.role === 'admin' && me.status === 'active' ? me : null;
  const load = () => {
    setFailed(false);
    Promise.all([import('../../data/region/upazilas_bd.json'), import('../../data/region/agri_offices.json'), import('../../data/region/national_crops.json'), import('../../data/geo/bangladesh_crops.json'), import('../../data/harvest/harvest_records.json')])
      .then(([u, o, c, m, h]) => setData({ units: u.default.upazilas, offices: o.default.offices, crops: c.default, map: m.default, harvest: h.default })).catch(() => setFailed(true));
  };
  useEffect(load, []);
  useEffect(() => { if (admin) national().then(setLive); else setLive(null); }, [admin?.id, national]);
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); }, [pathname]);
  const rows = useMemo(() => (data ? nationalRows({ ...data, live }) : null), [data, live]);
  const tabs = [
    { to: '/admin', end: true, icon: MapIcon, label: T('দেশের চিত্র', 'The country') },
    { to: '/admin/upazilas', icon: Users, label: T('উপজেলা ও কর্মকর্তা', 'Upazilas and officers') },
    { to: '/admin/appoint', icon: UserPlus, label: T('নিয়োগ', 'Appoint') },
  ];
  const navRef = useRef(null), pillRef = useRef(null), hoverRef = useRef(null);
  useLiquidNav({ containerRef: navRef, pillRef, hoverRef, activeSelector: 'a[aria-current="page"]', itemSelector: 'a', deps: [pathname, s.lang] });
  return (
    <div className="farmer-experience relative min-h-screen">
      <FarmerAtmosphere />
      <SkipToMain />
      <header className="farmer-header glass-bar sticky top-0 z-[1000]">
        <div className="page-shell flex h-[64px] items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link to="/admin" aria-label={T('প্রশাসক পোর্টাল', 'Admin portal')} className="shrink-0 rounded-xl"><span className="hidden sm:block"><BrandMark /></span><span className="sm:hidden"><BrandMark compact size={38} /></span></Link>
            <span className="flex min-w-0 items-center gap-2 rounded-full border border-primary-200/70 bg-primary-50/80 py-1 pl-1 pr-3"><span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary-800 text-white"><Building2 size={15} /></span><span className="truncate text-[14px] font-bold text-primary-950">{T('প্রশাসক', 'Admin')}</span></span>
          </div>
          <div className="flex shrink-0 items-center gap-2"><LangToggle />{admin && <button type="button" onClick={logout} className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-white px-3 text-[13px] font-semibold text-ink/80 hover:bg-primary-50"><LogOut size={16} className="text-primary-700" /><span className="hidden sm:inline">{T('সাইন আউট', 'Sign out')}</span></button>}</div>
        </div>
        <nav className="farmer-desktop-nav border-t border-border" aria-label={T('পাতা', 'Pages')}>
          <div className="page-shell"><div ref={navRef} className="hide-scrollbar relative flex gap-1 overflow-x-auto py-1.5">
            <span ref={hoverRef} aria-hidden="true" className="nav-hover-ind !rounded-xl opacity-0" /><span ref={pillRef} aria-hidden="true" className="nav-pill-liquid !rounded-xl opacity-0" />
            {tabs.map((t) => <NavLink key={t.to} to={t.to} end={t.end} className={({ isActive }) => `relative z-[2] flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-[14px] font-semibold ${isActive ? 'text-white' : 'text-ink/70 hover:text-primary-800'}`}><t.icon size={16} />{t.label}</NavLink>)}
          </div></div>
        </nav>
      </header>
      <main id="main" tabIndex={-1} className="page-shell relative space-y-6 py-6 pb-24 outline-none lg:py-8">
        {admin?.details?.sample || !admin ? (
          <Note tone="gold">{admin ? T('নমুনা প্রশাসক, এই কম্পিউটারের পরীক্ষার সার্ভারে। অ্যাকাউন্টের সংখ্যা এই সার্ভারের।', 'Sample admin on this computer’s test server. The account counts are from this server.')
            : T('নমুনা প্রশাসক হিসেবে দেখছেন। কর্মকর্তা, আবহাওয়া ও ফলনের তথ্য আসল; অ্যাকাউন্টের হিসাব দেখতে প্রশাসকের অ্যাকাউন্টে সাইন ইন করতে হয়।', 'You are looking as the sample admin. The officers, weather and yields are real; account counts need an admin sign-in.')}{' '}
            {!admin && (localServer ? <button type="button" className="font-bold underline" onClick={() => openSampleOfficer(null, 'admin')}>{T('নমুনা প্রশাসক হিসেবে সাইন ইন', 'Sign in as the sample admin')}</button> : <Link className="font-bold underline" to="/login?role=admin">{T('সাইন ইন', 'Sign in')}</Link>)}</Note>
        ) : null}
        {tab === 'appoint' ? <Appoint admin={admin} rows={rows} id={id} onDone={() => national().then(setLive)} />
          : failed ? <Card className="p-6"><p className="mb-3">{T('তথ্য খোলা যায়নি।', 'The data did not open.')}</p><Button onClick={load}>{T('আবার চেষ্টা করুন', 'Try again')}</Button></Card>
            : !rows ? <p className="py-20 text-center text-muted" role="status">{T('তথ্য খোলা হচ্ছে…', 'Opening the data…')}</p>
              : tab === 'upazilas' && id ? <Detail row={rows.find((r) => r.id === id)} data={data} rows={rows} />
                : tab === 'upazilas' ? <Places rows={rows} /> : <Country rows={rows} data={data} live={live} />}
      </main>
      <footer className="border-t border-border"><div className="page-shell flex flex-wrap justify-between gap-2 py-4 pb-16 text-[13px] text-muted">
        <span>{T('কর্মকর্তার তথ্য সরকারি ওয়েবসাইট থেকে, ১৪ ডিসেম্বর ২০২৬-এ পড়া। এটি সরকারি ওয়েবসাইট নয়।', 'Officer details were read from government websites on 14 December 2026. This is not a government website.')}</span>
        <Link to="/" className="inline-flex items-center gap-1 font-semibold hover:text-primary-800"><Globe size={14} />{T('মূল সাইট', 'Main site')}</Link>
      </div></footer>
    </div>
  );
}

const H = ({ children, tags }) => <h2 className="mb-1.5 flex flex-wrap items-center gap-2 text-[19px] font-bold">{children}{tags && <Tags list={tags} />}</h2>;
const Chips = ({ value, onChange, options, label }) => <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">{options.map((o) => <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)} className={`min-h-10 rounded-full px-3.5 text-[13.5px] font-bold transition-colors ${value === o.value ? 'bg-primary-800 text-white' : 'bg-black/[.05] text-ink/80 hover:bg-black/[.09]'}`}>{o.label}</button>)}</div>;
function Problem({ k, children }) { const { L } = useStore(), I = ICON[k]; return <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-1 text-[12.5px] font-semibold text-amber-950"><I size={14} />{children ?? L(PROBLEMS[k])}</span>; }

function Country({ rows, data, live }) {
  const { s, T, L } = useStore(), n = (v, dp = 0) => num(v, s.lang, { dp }), go = useNavigate();
  const [measure, setMeasure] = useState('rain'), [crop, setCrop] = useState('rice');
  const sum = useMemo(() => summary(rows), [rows]);
  const area = (k) => Object.fromEntries(data.map.districts.map((d) => [d.en, d.rice[k] == null ? null : d.rice[k] / 1000]));
  const thousand = T('হাজার হেক্টর', 'thousand ha');
  const M = {
    rain: { label: T('এ বছরের বর্ষা', 'This monsoon'), values: () => byDistrict(rows, (r) => r.weather?.rainPct), bins: [80, 90, 110, 120], colours: SPLIT, unit: '%', tags: ['MODEL', 'RULE'], text: T(`জুন–সেপ্টেম্বরের বৃষ্টি, ${bnDigits(BASE_FROM)}–২০২৫ সালের গড়ের কত ভাগ। ১০০% মানে গড়ের সমান।`, `June to September rain as a share of the ${BASE_FROM}–2025 mean. 100% is the same as the mean.`) },
    change: { label: T('ধানের ফলন কত বেড়েছে', 'Rice yield gain'), values: () => byDistrict(rows, (r) => r.yields.rice_major?.change), bins: [40, 60, 80, 100], colours: GREENS, unit: '%', tags: ['MODEL'], text: T('১৯৮১–৯০ সালের গড় থেকে ২০০৭–১৬ সালের গড়ে প্রধান মৌসুমের ধানের ফলন কত ভাগ বেড়েছে।', 'How much the main-season rice yield rose from the 1981–90 mean to the 2007–16 mean.') },
    boro: { label: T('বোরোর জমি', 'Boro area'), values: () => area('boro'), bins: [25, 50, 100, 150], colours: GREENS, unit: thousand, tags: ['RECORD'], text: T('২০২২–২৩ সালে জেলায় কত জমিতে বোরো হয়েছে (BBS)।', 'Boro rice area in the district in 2022–23 (BBS).') },
    aman: { label: T('আমনের জমি', 'Aman area'), values: () => area('aman'), bins: [25, 50, 100, 150], colours: GREENS, unit: thousand, tags: ['RECORD'], text: T('২০২২–২৩ সালে জেলায় কত জমিতে আমন হয়েছে (BBS)।', 'Aman rice area in the district in 2022–23 (BBS).') },
  };
  const m = M[measure], values = useMemo(m.values, [measure, rows]);
  const rain = byDivision(rows, (r) => r.weather?.rainPct), c = data.harvest.crops[crop], rec = c.records, first = rec[0], last = rec.at(-1);
  const kpi = [[T('উপজেলা ও নগর এলাকা', 'Upazilas and city areas'), sum.places], [T('যেখানে কর্মকর্তার নাম আছে', 'With a named officer'), sum.named], [T('ফোন নম্বর আছে', 'With a phone number'), sum.reachable], ...(live ? [[T('এখানে খোলা অ্যাকাউন্ট', 'Accounts opened here'), sum.accounts], [T('যাচাইয়ের অপেক্ষায়', 'Waiting for a check'), sum.waiting]] : [])];
  const y = (v) => (s.lang === 'bn' ? bnDigits(String(v)) : v);
  return (
    <>
      <div>
        <h1 className="text-[30px] font-bold leading-tight sm:text-[36px]">{T('সারা দেশের কৃষি, এক পাতায়', 'The country’s farming on one page')}</h1>
        <dl className="mt-4 flex flex-wrap gap-x-10 gap-y-4">{kpi.map(([k, v]) => <div key={k} className="flex flex-col-reverse"><dt className="text-[14px] text-muted">{k}</dt><dd className="text-[30px] font-bold leading-9 text-primary-900">{n(v)}</dd></div>)}</dl>
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[1.1fr_1fr]">
        <Card className="p-5">
          <H tags={m.tags}>{T('জেলার মানচিত্র', 'District map')}</H>
          <Chips label={T('কী দেখাবে', 'What to show')} value={measure} onChange={setMeasure} options={Object.entries(M).map(([value, x]) => ({ value, label: x.label }))} />
          <p className="my-3 text-[14px] leading-6 text-muted">{m.text}</p>
          <DistrictMap map={data.map} values={values} bins={m.bins} colours={m.colours} unit={m.unit} rows={rows} onPick={(d) => { const r = rows.find((x) => mapDistrict(x.district.en) === d); if (r) go(`/admin/upazilas?district=${encodeURIComponent(r.district.en)}`); }} />
        </Card>
        <div className="space-y-6">
          <Card className="p-5">
            <H tags={['RULE']}>{T('কোথায় নজর দরকার', 'What needs attention')}</H>
            <ul className="divide-y divide-border/60">{Object.keys(PROBLEMS).filter((k) => k !== 'queue' || live).map((k) => { const I = ICON[k], v = sum.problems[k]; return (
              <li key={k}><Link to={`/admin/upazilas?problem=${k}`} className={`flex min-h-12 items-center gap-3 py-2 text-[15px] ${v ? 'font-semibold hover:text-primary-800' : 'pointer-events-none text-muted'}`} tabIndex={v ? undefined : -1}>
                {v ? <I size={19} className="text-amber-700" /> : <CheckCircle2 size={19} className="text-emerald-700" />}<span className="flex-1">{L(PROBLEMS[k])}</span><span className="tabular-nums">{v ? T(`${n(v)}টি জায়গা`, `${n(v)} places`) : T('নেই', 'None')}</span></Link></li>); })}</ul>
          </Card>
          <Card className="p-5">
            <H tags={['MODEL']}>{T('বিভাগে এ বছরের বর্ষা', 'This monsoon by division')}</H>
            <div className="mt-3"><LabelBars items={rain.map((d) => ({ ...d, colour: d.value < 80 ? SPLIT[0] : '#5b97dc' }))} max={130} unit="%" mark={100} markText={T(`কালো দাগ = স্বাভাবিক (১০০%)। বাদামি = ${n(RULES.dry)}%-এর কম।`, `The black line is normal (100%). Brown is under ${RULES.dry}%.`)} /></div>
          </Card>
        </div>
      </div>
      <Card className="p-5">
        <H tags={['RECORD']}>{T('আগে কী ছিল, এখন কত', 'Then and now')}</H>
        <div className="grid items-center gap-5 lg:grid-cols-[280px_1fr]">
          <div>
            <label className="text-[14px] font-semibold">{T('ফসল', 'Crop')}<Select value={crop} onChange={(e) => setCrop(e.target.value)} className="mt-1">{Object.entries(data.harvest.crops).map(([k, x]) => <option key={k} value={k}>{L(x.name)}</option>)}</Select></label>
            <p className="mt-4 text-[16px] leading-7">{T(`${y(first.year)} সালে হেক্টরে ${n(first.yieldTHa, 2)} টন হতো, ${y(last.year)} সালে ${n(last.yieldTHa, 2)} টন: ${n(last.yieldTHa / first.yieldTHa, 1)} গুণ।`, `${n(first.yieldTHa, 2)} t/ha in ${first.year}, ${n(last.yieldTHa, 2)} t/ha in ${last.year}: ${n(last.yieldTHa / first.yieldTHa, 1)} times.`)}</p>
            <p className="mt-2 text-[13px] text-muted">{T('সারা দেশের গড় ফলন, সূত্র FAOSTAT।', 'National mean yield, source FAOSTAT.')}</p>
          </div>
          <YieldLine data={rec.map((r) => ({ year: r.year, v: r.yieldTHa }))} name={L(c.name)} />
        </div>
      </Card>
    </>
  );
}

function Places({ rows }) {
  const { s, T, L } = useStore(), n = (v, dp = 0) => num(v, s.lang, { dp }), { search } = useLocation(), go = useNavigate();
  const p = new URLSearchParams(search), f = { division: p.get('division') ?? '', district: p.get('district') ?? '', problem: p.get('problem') ?? '' };
  const [q, setQ] = useState(''), [shown, setShown] = useState(PAGE);
  const set = (patch) => { const next = new URLSearchParams(Object.entries({ ...f, ...patch }).filter(([, v]) => v)); setShown(PAGE); go(`/admin/upazilas?${next}`, { replace: true }); };
  const list = useMemo(() => filterRows(rows, { ...f, q }), [rows, search, q]);
  const uniq = (k, from = rows) => [...new Map(from.map((r) => [r[k].en, r[k]])).values()].sort((a, b) => L(a).localeCompare(L(b), s.lang));
  const csv = () => {
    const cell = (v) => `"${String(v ?? '').replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
    const lines = [['Upazila', 'District', 'Division', 'Officer', 'Rain % of normal', 'Main rice t/ha 1981-90', 'Main rice t/ha 2007-16', 'Attention'], ...list.map((r) => [r.en, r.district.en, r.division.en, r.officer?.name, r.weather?.rainPct, r.yields.rice_major?.then, r.yields.rice_major?.later, r.problems.map((k) => PROBLEMS[k].en).join('; ')])];
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([`\ufeff${lines.map((l) => l.map(cell).join(',')).join('\n')}`], { type: 'text/csv' })); a.download = 'agros-upazilas.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  return (
    <>
      <h1 className="text-[28px] font-bold leading-tight sm:text-[34px]">{T('উপজেলা ও কর্মকর্তা', 'Upazilas and officers')}</h1>
      <Card className="p-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <label className="col-span-2 text-[13.5px] font-semibold lg:col-span-1">{T('খুঁজুন', 'Search')}<span className="relative mt-1 block"><Search size={17} className="pointer-events-none absolute left-3 top-1/2 z-[1] -translate-y-1/2 text-muted" /><Input type="search" value={q} onChange={(e) => { setQ(e.target.value); setShown(PAGE); }} placeholder={T('উপজেলা বা কর্মকর্তার নাম', 'Upazila or officer name')} className="!pl-10" /></span></label>
          <label className="text-[13.5px] font-semibold">{T('বিভাগ', 'Division')}<Select className="mt-1" value={f.division} onChange={(e) => set({ division: e.target.value, district: '' })}><option value="">{T('সব', 'All')}</option>{uniq('division').map((d) => <option key={d.en} value={d.en}>{L(d)}</option>)}</Select></label>
          <label className="text-[13.5px] font-semibold">{T('জেলা', 'District')}<Select className="mt-1" value={f.district} onChange={(e) => set({ district: e.target.value })}><option value="">{T('সব', 'All')}</option>{uniq('district', f.division ? rows.filter((r) => r.division.en === f.division) : rows).map((d) => <option key={d.en} value={d.en}>{L(d)}</option>)}</Select></label>
          <label className="col-span-2 text-[13.5px] font-semibold lg:col-span-1">{T('সমস্যা', 'Problem')}<Select className="mt-1" value={f.problem} onChange={(e) => set({ problem: e.target.value })}><option value="">{T('সব', 'All')}</option>{Object.entries(PROBLEMS).map(([k, v]) => <option key={k} value={k}>{L(v)}</option>)}</Select></label>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2"><p role="status" className="text-[14.5px] font-semibold">{T(`${n(list.length)}টি জায়গা`, `${n(list.length)} places`)}</p><Button variant="ghost" onClick={csv}><Download size={16} />{T('তালিকা নামান (CSV)', 'Download the list (CSV)')}</Button></div>
      </Card>
      {!list.length && <Card className="p-6 text-[15px]">{T('এমন কোনো জায়গা নেই। অন্য নাম লিখুন বা বাছাই বদলান।', 'No place matches. Try another name or change the filters.')}</Card>}
      {list.length > 0 && <Card className="overflow-hidden p-0"><ul className="divide-y divide-border/60">{list.slice(0, shown).map((r) => (
        <li key={r.id}><Link to={`/admin/upazilas/${r.id}`} className="grid gap-x-5 gap-y-1.5 px-4 py-3.5 transition-colors hover:bg-primary-50 focus-visible:bg-primary-50 md:grid-cols-[1.1fr_1.3fr_1.5fr] md:items-center">
          <span><b className="block text-[16.5px]">{L(r)}</b><span className="text-[13.5px] text-muted">{L(r.district)}, {L(r.division)}</span></span>
          <span className="text-[14.5px]">{r.officer?.name ? <><span className="block font-semibold">{r.officer.name}</span><span className="text-[13px] text-muted">{r.officer.title}</span></> : <span className="text-muted">{r.kind === 'upazila' ? T('ওয়েবসাইটে নাম পাওয়া যায়নি', 'No name on the website') : T('নগর এলাকা', 'City area')}</span>}</span>
          <span className="flex flex-wrap items-center gap-1.5 text-[13.5px]"><span className="mr-1 whitespace-nowrap">{T('বৃষ্টি', 'Rain')} <b>{n(r.weather?.rainPct)}%</b></span>{r.problems.map((k) => <Problem key={k} k={k} />)}</span>
        </Link></li>))}</ul></Card>}
      {list.length > shown && <div className="text-center"><Button variant="secondary" onClick={() => setShown(shown + 100)}>{T(`আরও দেখান (বাকি ${n(list.length - shown)}টি)`, `Show more (${n(list.length - shown)} left)`)}</Button></div>}
    </>
  );
}

function Detail({ row: r, data, rows }) {
  const { s, T, L } = useStore(), n = (v, dp = 0) => num(v, s.lang, { dp });
  const [crop, setCrop] = useState('rice_major');
  if (!r) return <Card className="p-6">{T('এমন উপজেলা নেই।', 'No such upazila.')} <Link className="font-bold underline" to="/admin/upazilas">{T('তালিকায় যান', 'Go to the list')}</Link></Card>;
  const w = r.weather, y = r.yields[crop], c = data.crops, area = data.map.districts.find((d) => d.en === mapDistrict(r.district.en))?.rice ?? {};
  const from = BASE_FROM - c.weatherYears[0], rain = c.weather[r.weatherCell].rain.slice(from).map((v, i) => ({ year: BASE_FROM + i, v }));
  const shared = rows.filter((x) => x.weatherCell === r.weatherCell).length;
  const rice = [['aman', { bn: 'আমন', en: 'Aman' }], ['boro', { bn: 'বোরো', en: 'Boro' }], ['aus', { bn: 'আউশ', en: 'Aus' }]].filter(([k]) => area[k] != null).map(([k, name]) => ({ name, value: area[k] / 1000 }));
  const why = {
    dry: T(`বর্ষায় ${n(w?.rain)} মিমি বৃষ্টি, স্বাভাবিক ${n(w?.rainNormal)} মিমি`, `${n(w?.rain)} mm of monsoon rain, normal is ${n(w?.rainNormal)} mm`), wet: T(`বর্ষায় ${n(w?.rain)} মিমি বৃষ্টি, স্বাভাবিক ${n(w?.rainNormal)} মিমি`, `${n(w?.rain)} mm of monsoon rain, normal is ${n(w?.rainNormal)} mm`),
    hot: T(`সবচেয়ে গরম দিন ${n(w?.heat, 1)}°সে., স্বাভাবিকের ${n(w?.heatDiff, 1)}° বেশি`, `Hottest day ${n(w?.heat, 1)}°C, ${n(w?.heatDiff, 1)}° above normal`), slow: T(`প্রধান মৌসুমের ধানের ফলন ${n(r.yields.rice_major?.change)}% বেড়েছে, সীমা ${n(RULES.slowYield)}%`, `Main rice yield rose ${n(r.yields.rice_major?.change)}%, the rule is ${RULES.slowYield}%`),
    noOfficer: T('সরকারি ওয়েবসাইটে উপজেলা কৃষি অফিসারের নাম পাওয়া যায়নি; পদ খালি কি না তা এতে জানা যায় না', 'The government website names no upazila agriculture officer; that alone does not say the post is vacant'), queue: T(`সবচেয়ে পুরোনো আবেদন ${n(r.live?.oldestDays)} দিন ধরে অপেক্ষায়`, `The oldest application has waited ${n(r.live?.oldestDays)} days`),
  };
  return (
    <>
      <div>
        <Link to="/admin/upazilas" className="inline-flex min-h-10 items-center gap-1.5 text-[14px] font-semibold text-primary-800 hover:underline"><ArrowLeft size={16} />{T('সব উপজেলা', 'All upazilas')}</Link>
        <h1 className="text-[30px] font-bold leading-tight sm:text-[36px]">{L(r)}</h1><p className="text-[16px] text-muted">{T(`${r.district.bn} জেলা, ${r.division.bn} বিভাগ`, `${r.district.en} district, ${r.division.en} division`)}{r.areaKm2 ? `, ${n(r.areaKm2)} ${T('বর্গকিমি', 'km²')}` : ''}</p>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <H tags={['RECORD']}>{T('কৃষি কর্মকর্তা', 'Agriculture officer')}</H>
          {r.officer?.name ? <><p className="text-[20px] font-bold">{r.officer.name}</p><p className="text-[14.5px] text-muted">{r.officer.title}</p>
            <div className="mt-3 flex flex-wrap gap-2">{[...new Set([r.officer.mobile, r.officer.officePhone].filter(Boolean))].map((t) => <a key={t} href={`tel:${t}`} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-white px-4 text-[15px] font-semibold hover:bg-primary-50"><Phone size={16} className="text-primary-700" />{s.lang === 'bn' ? bnDigits(t) : t}</a>)}</div></>
            : <p className="text-[15px] leading-7">{r.kind === 'upazila' ? why.noOfficer : T('এটি নগর এলাকা; আলাদা উপজেলা কৃষি অফিস নেই।', 'This is a city area without its own upazila agriculture office.')}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-[13.5px]">{r.officeSource && <a href={r.officeSource} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center gap-1.5 font-semibold text-primary-800 underline"><ExternalLink size={14} />{T('সরকারি পাতা', 'Government page')}</a>}{r.kind === 'upazila' && <Link to={`/admin/appoint/${r.id}`} className="inline-flex min-h-10 items-center gap-1.5 font-semibold text-primary-800 underline"><UserPlus size={14} />{T('এখানে নিয়োগ দিন', 'Appoint here')}</Link>}</div>
        </Card>
        <Card className="p-5">
          <H tags={['RULE']}>{T('সমস্যা কী', 'What is wrong')}</H>
          {r.problems.length ? <ul className="space-y-3">{r.problems.map((k) => <li key={k}><Problem k={k} /><p className="mt-1 text-[14.5px] leading-6">{why[k]}</p></li>)}</ul> : <p className="flex items-center gap-2 text-[15px]"><CheckCircle2 size={19} className="text-emerald-700" />{T('এই নিয়মগুলোতে কোনো সমস্যা ধরা পড়েনি।', 'These rules found no problem here.')}</p>}
          {r.live && <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-border/60 pt-3">{[[T('অ্যাকাউন্ট', 'Accounts'), r.live.accounts], [T('কৃষক', 'Farmers'), r.live.farmers], [T('অপেক্ষায়', 'Waiting'), r.live.waiting]].map(([k, v]) => <div key={k}><dt className="text-[13px] text-muted">{k}</dt><dd className="text-[20px] font-bold">{n(v)}</dd></div>)}</dl>}
        </Card>
        <Card className="p-5">
          <H tags={['MODEL']}>{T('ফলন আগে ও পরে', 'Yield then and later')}</H>
          <Chips label={T('ফসল', 'Crop')} value={crop} onChange={setCrop} options={c.crops.map((k) => ({ value: k, label: L(CROP[k]) }))} />
          {y ? <><p className="my-3 text-[15.5px] leading-7">{T(`১৯৮১–৯০ সালে গড়ে হেক্টরে ${n(y.then, 2)} টন, ২০০৭–১৬ সালে ${n(y.later, 2)} টন`, `${n(y.then, 2)} t/ha on average in 1981–90, ${n(y.later, 2)} t/ha in 2007–16`)}{y.change != null && <b> ({y.change > 0 ? '+' : ''}{n(y.change)}%)</b>}</p>
            <YieldLine data={y.series.map((v, i) => ({ year: c.yieldYears[0] + i, v }))} name={L(CROP[crop])} height={220} />
            <p className="mt-2 text-[13px] leading-5 text-muted">{T('উপগ্রহ ও জাতীয় হিসাব মিলিয়ে করা অনুমান, প্রায় ৫০ কিমি ঘরের গড়; মাঠে মাপা নয়। ধারাটি ২০১৬ সালে শেষ।', 'An estimate from satellite and national records for a cell about 50 km wide, not measured in fields. The series ends in 2016.')}{!y.own && ` ${T('এই উপজেলার নিজের ঘরে তথ্য নেই, পাশের ঘরের মান।', 'This upazila’s own cell has no data; the value is from the nearest one.')}`}</p></> : <p className="mt-3 text-[15px]">{T('এই ফসলের তথ্য এখানে নেই।', 'No data for this crop here.')}</p>}
        </Card>
        <Card className="p-5">
          <H tags={['MODEL']}>{T('বর্ষার বৃষ্টি', 'Monsoon rain')}</H>
          <p className="my-3 text-[15.5px] leading-7">{T(`এ বছর ${n(w.rain)} মিমি, স্বাভাবিকের ${n(w.rainPct)}%। ড্যাশ দাগ স্বাভাবিক: ${n(w.rainNormal)} মিমি।`, `${n(w.rain)} mm this year, ${n(w.rainPct)}% of normal. The dashed line is normal: ${n(w.rainNormal)} mm.`)}</p>
          <RainBars data={rain} normal={w.rainNormal} />
          <p className="mt-2 text-[13px] leading-5 text-muted">{T(`NASA POWER-এর হিসাব${shared > 1 ? `; একই ঘরে ${n(shared)}টি জায়গা, তাই তাদের সংখ্যা এক` : ''}। ২০১৭-এর আগের বছর বাদ, কারণ তখন নাসার ধারায় হঠাৎ লাফ আছে।`, `NASA POWER estimate${shared > 1 ? `; ${shared} places share this cell and its numbers` : ''}. Years before 2017 are left out because the NASA series jumps there.`)}</p>
        </Card>
        {rice.length > 0 && <Card className="p-5 lg:col-span-2">
          <H tags={['RECORD']}>{T(`${r.district.bn} জেলায় কোন ধান কত জমিতে`, `Rice area in ${r.district.en} district`)}</H>
          <div className="mt-3 max-w-2xl"><LabelBars items={rice} max={Math.max(...rice.map((x) => x.value))} unit="" dp={1} markText={T('হাজার হেক্টর, ২০২২–২৩ (BBS)। উপজেলার আলাদা হিসাব এই বইয়ে নেই।', 'Thousand hectares, 2022–23 (BBS). The yearbook has no separate figure for the upazila.')} /></div>
        </Card>}
      </div>
    </>
  );
}

function Appoint({ admin, rows, id, onDone }) {
  const { T, L, s } = useStore(), { appoint } = useAccounts();
  const blank = { upazila: id, name: '', phone: '', orderNo: '' }, [f, setF] = useState(blank), [busy, setBusy] = useState(false), [r, setR] = useState(null);
  useEffect(() => { setF((x) => ({ ...x, upazila: id || x.upazila })); }, [id]);
  if (!admin) return <Suspense fallback={null}><MinistryAdmin /></Suspense>;
  const WHY = { upazila: T('উপজেলা বেছে নিন', 'Choose an upazila'), name: T('নাম লিখুন', 'Write the name'), orderNo: T('স্মারক নম্বর লিখুন', 'Write the memo number'), phone: r?.errors?.phone === 'exists' ? T('এই নম্বরে কর্মকর্তার অ্যাকাউন্ট আগেই আছে', 'This number is an officer’s account already') : T('১১ অঙ্কের মোবাইল নম্বর দিন', 'Give an 11-digit mobile number') };
  const err = (k) => r?.errors?.[k] && <span role="alert" className="mt-1 block text-[13px] font-semibold text-red-700">{WHY[k]}</span>;
  const field = (k, label, props) => <label className="block text-[14px] font-semibold">{label}<Input className="mt-1" value={f[k]} aria-invalid={Boolean(r?.errors?.[k])} onChange={(e) => setF({ ...f, [k]: e.target.value })} {...props} />{err(k)}</label>;
  const ups = (rows ?? []).filter((x) => x.kind === 'upazila').sort((a, b) => L(a).localeCompare(L(b), s.lang));
  const send = async (e) => { e.preventDefault(); setBusy(true); const x = await appoint(f); setBusy(false); setR({ ...x, name: f.name }); if (x.ok) { setF({ ...blank, upazila: '' }); onDone(); } };
  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div><h1 className="text-[28px] font-bold sm:text-[34px]">{T('কর্মকর্তা নিয়োগ', 'Appoint an officer')}</h1><p className="mt-1 text-[15.5px] leading-7 text-muted">{T('কর্মকর্তা নিজে অ্যাকাউন্ট খুলতে পারেন না। আপনি এখানে খুলে দিলে তিনি নিজের ফোনে কোড নিয়ে পাসওয়ার্ড বসাবেন।', 'An officer cannot open an account alone. You open it here, and they set the password with a code sent to their own phone.')}</p></div>
      {r?.ok && <Note tone="ok"><b>{T(`${r.name}: অ্যাকাউন্ট খোলা হয়েছে।`, `${r.name}: account opened.`)}</b> {T('তাঁকে বলুন: সাইন ইন পাতায় “কর্মকর্তা” বেছে “পাসওয়ার্ড ভুলে গেছেন” চাপতে।', 'Tell them: on the sign-in page choose “Officer” and tap “Forgot password”.')}</Note>}
      {r && !r.ok && !Object.keys(r.errors ?? {}).length && <div role="alert"><Note tone="warn">{L(r.message)}</Note></div>}
      <Card className="p-5"><form onSubmit={send} className="space-y-4" noValidate>
        <label className="block text-[14px] font-semibold">{T('উপজেলা', 'Upazila')}<Select className="mt-1" value={f.upazila} onChange={(e) => setF({ ...f, upazila: e.target.value })}><option value="">{T('বেছে নিন', 'Choose')}</option>{ups.map((u) => <option key={u.id} value={u.id}>{L(u)}, {L(u.district)}</option>)}</Select>{err('upazila')}</label>
        {field('name', T('কর্মকর্তার নাম', 'Officer’s name'), { autoComplete: 'off' })}
        {field('phone', T('মোবাইল নম্বর', 'Mobile number'), { inputMode: 'tel', placeholder: '01XXXXXXXXX', autoComplete: 'off' })}
        {field('orderNo', T('সরকারি আদেশের স্মারক নম্বর', 'Government order memo number'), { autoComplete: 'off' })}
        <Button type="submit" loading={busy} className="w-full"><UserPlus size={17} />{T('অ্যাকাউন্ট খুলুন', 'Open the account')}</Button>
      </form></Card>
    </div>
  );
}
