// ঋতুচক্র · The season wheel (Nakshi Field). Twelve Bangla months on a kantha ring, the three rice
// seasons sewn inside, and a red needle that stops on today. Tap a month to see what runs then.
// Positions and phases come from engine/seasonWheel.js (tested); months from engine/dates.js.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../../store';
import { BN_MONTHS, BN_MONTHS_EN, bnDigits, fmtDate, todayDhaka } from '../../engine/dates';
import { wheelState, angleOf, inSeason, seasonPhase, RICE_SEASONS } from '../../engine/seasonWheel';
import { Motif, ThreadTag } from './Nakshi';

const C = 200; // centre of the 400×400 drawing
const pol = (r, deg) => [C + r * Math.cos((deg * Math.PI) / 180), C + r * Math.sin((deg * Math.PI) / 180)];
const arc = (r, a0, a1) => {
  const [x0, y0] = pol(r, a0);
  const [x1, y1] = pol(r, a1);
  return `M${x0.toFixed(1)} ${y0.toFixed(1)} A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
};
const RING = { aus: 112, aman: 128, boro: 144 };
const PHASE = {
  before: { bn: 'বোনার আগে', en: 'before sowing', to: '/farmer/plan' },
  growing: { bn: 'বাড়ন্ত', en: 'growing', to: '/farmer/today' },
  harvest: { bn: 'কাটার সময়', en: 'harvest', to: '/farmer/harvest' },
};

export default function SeasonWheel({ size = 400, compact = false }) {
  const store = useStore();
  const { T } = store;
  const today = store.today ?? todayDhaka();
  const now = useMemo(() => wheelState(today), [today]);
  const [picked, setPicked] = useState(now.month);
  const pickPos = picked === now.month ? now.pos : picked + 0.5;
  const running = RICE_SEASONS.filter((s) => inSeason(s, pickPos)).map((s) => ({ ...s, phase: seasonPhase(s, pickPos) }));
    const pick = (m) => setPicked(m);

  return (
    <section className="nk nk-role-farmer" aria-label={T('ঋতুচক্র', 'Season wheel')} style={{ display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'center' }}>
      <svg className="nk-wheel-live" viewBox="0 0 400 400" width={size} height={size} style={{ maxWidth: '100%', height: 'auto', flex: '0 1 auto' }} role="group" aria-label={T('বাংলা মাস ও ধানের মৌসুম', 'Bangla months and rice seasons')}>
        <circle cx={C} cy={C} r="196" fill="var(--nk-paper)" />
        <circle className="nk-march" cx={C} cy={C} r="196" fill="none" stroke="var(--nk-neel)" strokeWidth="2" strokeDasharray="8 6" />
        {Array.from({ length: 12 }, (_, i) => {
          const [x0, y0] = pol(152, angleOf(i));
          const [x1, y1] = pol(194, angleOf(i));
          return <path key={i} d={`M${x0} ${y0} L${x1} ${y1}`} stroke="var(--nk-hair)" strokeWidth="1.6" strokeDasharray="3 4" />;
        })}
        {RICE_SEASONS.map((s, k) => {
          const d = arc(RING[s.id], angleOf(s.start), angleOf(s.end));
          const lit = running.some((r) => r.id === s.id);
          return (
            <g key={s.id} className={`nk-season ${lit ? 'is-lit' : ''}`} style={{ '--nk-d': `${0.35 + k * 0.45}s` }}>
              <title>{T(s.bn, s.en)}</title>
              <path d={d} fill="none" stroke={s.color} strokeOpacity="0.16" strokeWidth="14" strokeLinecap="round" />
              <path className="nk-season-sew" d={d} pathLength="100" fill="none" stroke={s.color} strokeWidth="10" strokeLinecap="round" />
              <path className="nk-season-stitch" d={d} fill="none" stroke={s.color} strokeWidth="10" strokeDasharray="9 4" strokeLinecap="round" />
            </g>
          );
        })}
        <circle cx={C} cy={C} r="96" fill="var(--nk-khadi)" />
        <circle className="nk-spin-rev" cx={C} cy={C} r="96" fill="none" stroke="var(--nk-mati)" strokeWidth="1.6" strokeDasharray="2 5" strokeLinecap="round" />
        <circle className="nk-spin" cx={C} cy={C} r="84" fill="none" stroke="var(--nk-haldi)" strokeOpacity="0.55" strokeWidth="1.2" strokeDasharray="1 9" strokeLinecap="round" />
        {BN_MONTHS.map((m, i) => {
          const [x, y] = pol(174, angleOf(i + 0.5));
          const on = i === picked;
          return (
            <g key={m} className="nk-wheel-month" tabIndex={0} role="button" aria-pressed={on} aria-label={T(m, BN_MONTHS_EN[i])}
              onClick={() => pick(i)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), pick(i))}>
              {i === now.month && <circle className="nk-glow" cx={x} cy={y} r="22" fill="var(--nk-kusum)" />}
              <circle className={on ? 'nk-pick' : undefined} cx={x} cy={y} r="22" fill={on ? 'var(--nk-haldi-soft)' : 'transparent'} stroke={on ? 'var(--nk-haldi)' : 'none'} strokeDasharray="3 3" />
              <text x={x} y={y + 4} textAnchor="middle" fontFamily="'Baloo Da 2','Hind Siliguri',sans-serif" fontWeight="600" fontSize="12.5"
                fill={i === now.month ? 'var(--nk-kusum)' : 'var(--nk-neel-deep)'}>{T(m, BN_MONTHS_EN[i])}</text>
            </g>
          );
        })}
        {/* the needle is drawn pointing at 0° and turned to today, so it can sweep round the year when the wheel opens */}
        <g className="nk-needle-g" style={{ '--nk-a': `${now.angle}deg`, transform: `rotate(${now.angle}deg)` }}>
          <path className="nk-needle-thread" d={`M${C + 96} ${C} L${C + 170} ${C}`} stroke="var(--nk-kusum)" strokeWidth="2.6" strokeDasharray="6 4" strokeLinecap="round" />
          <circle className="nk-ripple" cx={C + 170} cy={C} r="7" fill="none" stroke="var(--nk-haldi)" strokeWidth="2" />
          <circle cx={C + 170} cy={C} r="7" fill="var(--nk-haldi)" stroke="var(--nk-ink)" strokeWidth="1.5" />
        </g>
        <g transform={`translate(${C - 22} ${C - 70})`}><g className="nk-sway"><Motif role="farmer" size={44} color="var(--nk-green)" /></g></g>
        <text x={C} y={C + 2} textAnchor="middle" fontFamily="'Galada','Baloo Da 2',sans-serif" fontSize="24" fill="var(--nk-kusum)">
          {T(`আজ ${bnDigits(now.day)} ${BN_MONTHS[now.month]}`, `${now.day} ${BN_MONTHS_EN[now.month]}`)}
        </text>
        <text x={C} y={C + 26} textAnchor="middle" fontFamily="'JetBrains Mono Variable',monospace" fontSize="11" fill="var(--nk-muted)">{fmtDate(today, 'en')}</text>
        {compact && (
          <text key={picked} className="nk-fade" x={C} y={C + 50} textAnchor="middle" fontFamily="'Baloo Da 2',sans-serif" fontWeight="600" fontSize="12" fill="var(--nk-green)">
            {running.length ? `${T(BN_MONTHS[picked], BN_MONTHS_EN[picked])}: ${running.map((r) => T(r.bn, r.en)).join(' · ')}` : T(`${BN_MONTHS[picked]}: ধান নেই`, `${BN_MONTHS_EN[picked]}: no rice season`)}
          </text>
        )}
      </svg>

      {!compact && (
        <div style={{ flex: '1 1 240px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <p className="nk-bn-display" style={{ margin: 0, fontSize: 30, color: 'var(--nk-green)' }}>
            {T(BN_MONTHS[picked], BN_MONTHS_EN[picked])}{picked === now.month && <span className="nk-bn" style={{ fontSize: 15, color: 'var(--nk-kusum)', marginLeft: 8 }}>{T('এই মাস', 'this month')}</span>}
          </p>
          {running.length === 0 && <p style={{ margin: 0, fontSize: 14, color: 'var(--nk-muted)' }}>{T('এ মাসে কোনো ধানের মৌসুম চলছে না।', 'No rice season runs this month.')}</p>}
          {running.map((s) => {
            const ph = s.phase && PHASE[s.phase];
            return (
              <div key={s.id} className="nk-card" style={{ borderColor: s.color, padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <span style={{ width: 26, height: 8, borderRadius: 4, background: s.color }} aria-hidden="true" />
                <strong className="nk-bn" style={{ fontSize: 16 }}>{T(s.bn, s.en)}</strong>
                {ph && <span style={{ fontSize: 14, color: 'var(--nk-muted)' }}>{T(ph.bn, ph.en)}</span>}
                {ph && <Link to={ph.to} style={{ marginLeft: 'auto', fontSize: 14, color: 'var(--nk-neel)' }}>{T('কাজ দেখুন', 'See the jobs')}</Link>}
              </div>
            );
          })}
          <p style={{ margin: 0, fontSize: 12.5, color: 'var(--nk-muted)', lineHeight: 1.5 }}>
            {T('মৌসুমের সীমা দেশের সাধারণ ধানের পঞ্জিকা; আপনার নিজের পরিকল্পনাই আগে।', 'Season windows are the broad national rice calendar; your own plan comes first.')}
          </p>
          <span><ThreadTag kind="RULE">{T('বাংলা পঞ্জিকা', 'Bangla calendar')}</ThreadTag></span>
        </div>
      )}
    </section>
  );
}
