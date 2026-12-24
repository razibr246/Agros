// Charts of the admin portal. One axis each, values from the data files only; the words beside each chart say the same thing.
import { ResponsiveContainer, LineChart, Line, BarChart, Bar, Cell, XAxis, YAxis, Tooltip, CartesianGrid, ReferenceLine } from 'recharts';
import { useStore } from '../../store';
import { num, bnDigits } from '../../engine/dates';

const GREEN = '#1b6327', BLUE = '#257de0', PALE = '#a9c8ee', GRID = '#eef0ec', INK = '#13261b';
const tick = { fontSize: 12, fill: '#5d6a63' };
const tip = { contentStyle: { borderRadius: 12, border: '1px solid #dfe5da', fontSize: 13 }, labelStyle: { fontWeight: 700, color: INK }, itemStyle: { color: INK } };

export function YieldLine({ data, height = 260, name }) {
  const { s, T } = useStore(), yr = (y) => (s.lang === 'bn' ? bnDigits(String(y)) : y), unit = T('টন/হেক্টর', 't/ha');
  return (
    <div style={{ height }}><ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="year" tick={tick} tickFormatter={yr} minTickGap={36} tickLine={false} axisLine={{ stroke: '#cfd6ca' }} />
        <YAxis tick={tick} tickFormatter={(v) => num(v, s.lang, { dp: 1 })} tickLine={false} axisLine={false} domain={[0, 'auto']} />
        <Tooltip {...tip} labelFormatter={yr} formatter={(v) => [`${num(v, s.lang, { dp: 2 })} ${unit}`, name]} />
        <Line dataKey="v" stroke={GREEN} strokeWidth={2.2} dot={false} activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }} isAnimationActive={false} connectNulls={false} />
      </LineChart>
    </ResponsiveContainer></div>
  );
}
export function RainBars({ data, normal, height = 230 }) {
  const { s, T } = useStore(), yr = (y) => (s.lang === 'bn' ? bnDigits(String(y)) : y);
  return (
    <div style={{ height }}><ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 10, right: 8, left: -8, bottom: 0 }} barCategoryGap="22%">
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="year" tick={tick} tickFormatter={yr} interval="preserveStartEnd" tickLine={false} axisLine={{ stroke: '#cfd6ca' }} />
        <YAxis tick={tick} tickFormatter={(v) => num(v, s.lang)} tickLine={false} axisLine={false} />
        <Tooltip {...tip} cursor={{ fill: 'rgba(19,38,27,.05)' }} labelFormatter={yr} formatter={(v) => [`${num(v, s.lang)} ${T('মিমি', 'mm')}`, T('বর্ষার বৃষ্টি', 'Monsoon rain')]} />
        <ReferenceLine y={normal} stroke={INK} strokeDasharray="5 4" />
        <Bar dataKey="v" radius={[4, 4, 0, 0]} isAnimationActive={false}>{data.map((d, i) => <Cell key={d.year} fill={i === data.length - 1 ? BLUE : PALE} />)}</Bar>
      </BarChart>
    </ResponsiveContainer></div>
  );
}
/** Labelled bars in plain HTML: every value is written, so there is nothing to hover for. `mark` draws a reference. */
export function LabelBars({ items, max, unit, mark, markText, dp = 0 }) {
  const { s, L } = useStore();
  return (
    <div>
      <ul className="space-y-2.5">
        {items.map((x) => (
          <li key={x.name.en} className="grid grid-cols-[92px_1fr_76px] items-center gap-2.5 text-[14px]">
            <span className="truncate font-semibold text-ink">{L(x.name)}</span>
            <span className="relative h-3.5 rounded-r bg-black/[.04]"><span className="absolute inset-y-0 left-0 rounded-r" style={{ width: `${Math.min(100, (x.value / max) * 100)}%`, background: x.colour ?? GREEN }} />{mark != null && <span className="absolute -inset-y-1 w-0.5 bg-ink" style={{ left: `${(mark / max) * 100}%` }} />}</span>
            <span className="text-right tabular-nums text-ink">{num(x.value, s.lang, { dp })}{unit}</span>
          </li>
        ))}
      </ul>
      {markText && <p className="mt-2.5 text-[13px] text-muted">{markText}</p>}
    </div>
  );
}
