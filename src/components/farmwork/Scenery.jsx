// The village edge behind every farm-work scene: a Bangladeshi treeline (coconut and tal palms, mango trees, a banana
// clump, bamboo, a thatched hut) on a low rise, drawn as one tile TILE units wide so a scene can repeat it and slide it
// for parallax. Shapes stand on y = 0 and rise upward; `base` places the tile. Two palettes: the dry Rabi months
// (dusty greens) and the monsoon (deep, wet greens). Nothing here is animated; the painters move the whole group.
import { hash } from '../../engine/motion';

export const TILE = 600;

const PALETTES = {
  dry: { rise: '#9cb67f', leaf: '#4f7d4f', leaf2: '#6b9459', leafDark: '#3d6342', trunk: '#7d6548', ring: '#5d4a35', banana: '#7fa862', thatch: '#c8a565', thatchDark: '#9c7c45', wall: '#c39a67', shade: '#3b5a3c' },
  wet: { rise: '#86ad79', leaf: '#3c6c46', leaf2: '#56865a', leafDark: '#2f573a', trunk: '#6c5841', ring: '#4f3f2e', banana: '#6a9e57', thatch: '#b6965c', thatchDark: '#8b6c3e', wall: '#a8825a', shade: '#2e4d36' },
};
const f1 = (n) => n.toFixed(1);

// A coconut palm: a trunk that leans and curves, ringed with old leaf scars, and a crown of drooping fronds.
function Coconut({ x, h, lean, c, seed }) {
  const top = [x + lean, -h];
  const fronds = Array.from({ length: 9 }, (_, i) => {
    const a = -150 + i * 37.5 + (hash(seed + i) - 0.5) * 14; // spread all round, drooping
    const r = 22 + hash(seed * 3 + i) * 8, rad = (a * Math.PI) / 180;
    const ex = top[0] + Math.cos(rad) * r, ey = top[1] + Math.sin(rad) * r * 0.55 + r * 0.42;
    const mx = top[0] + Math.cos(rad) * r * 0.55, my = top[1] + Math.sin(rad) * r * 0.5 - 4;
    return { ex, ey, mx, my };
  });
  return (
    <g>
      <path d={`M${x} 0Q${f1(x + lean * 0.15)} ${f1(-h * 0.55)} ${f1(top[0])} ${f1(top[1])}`} stroke={c.trunk} strokeWidth="3.6" fill="none" strokeLinecap="round" />
      <path d={`M${x} 0Q${f1(x + lean * 0.15)} ${f1(-h * 0.55)} ${f1(top[0])} ${f1(top[1])}`} stroke={c.ring} strokeWidth="3.7" fill="none" strokeDasharray="0.9 3.4" opacity=".55" />
      <g fill="none" strokeLinecap="round">
        {fronds.map((f, i) => <path key={i} d={`M${f1(top[0])} ${f1(top[1])}Q${f1(f.mx)} ${f1(f.my)} ${f1(f.ex)} ${f1(f.ey)}`} stroke={i % 2 ? c.leaf : c.leafDark} strokeWidth="2.6" />)}
        {fronds.map((f, i) => <path key={`l${i}`} d={`M${f1(top[0])} ${f1(top[1])}Q${f1(f.mx)} ${f1(f.my)} ${f1(f.ex)} ${f1(f.ey)}`} stroke={c.leaf2} strokeWidth="5.5" strokeDasharray="1.2 2.2" opacity=".55" />)}
      </g>
      <g fill={c.trunk}>{[[-2, 2.5], [2, 3], [0, 5]].map(([dx, dy]) => <circle key={`${dx}${dy}`} cx={f1(top[0] + dx)} cy={f1(top[1] + dy)} r="2" />)}</g>
    </g>
  );
}

// A tal (palmyra) palm: a straight trunk and a round head of stiff fan leaves.
function Tal({ x, h, c }) {
  return (
    <g>
      <path d={`M${x - 1.8} 0L${x - 1.2} ${-h}H${x + 1.2}L${x + 1.8} 0Z`} fill={c.trunk} />
      <g stroke={c.leafDark} strokeWidth="2.2" strokeLinecap="round">
        {Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2; return <path key={i} d={`M${x} ${-h - 4}l${f1(Math.cos(a) * 12)} ${f1(Math.sin(a) * 9)}`} />; })}
      </g>
      <circle cx={x} cy={-h - 4} r="7" fill={c.leaf} />
    </g>
  );
}

// A mango (or jackfruit) tree: a short forked trunk under a heavy, layered dome of leaves, darker underneath.
function Mango({ x, h, w, c, seed }) {
  const blobs = Array.from({ length: 7 }, (_, i) => ({
    cx: x + (hash(seed + i * 5) - 0.5) * w * 0.85, cy: -h + 8 + hash(seed + i * 9) * h * 0.38, r: w * (0.22 + hash(seed + i * 13) * 0.14),
  }));
  return (
    <g>
      <path d={`M${x - 2.5} 0L${x - 1.5} ${-h * 0.42}L${x - 7} ${-h * 0.62}M${x + 2.5} 0L${x + 1.5} ${-h * 0.42}L${x + 8} ${-h * 0.6}M${x} ${-h * 0.4}V${-h * 0.66}`} stroke={c.trunk} strokeWidth="3" fill="none" strokeLinecap="round" />
      <ellipse cx={x} cy={f1(-h * 0.5)} rx={f1(w * 0.55)} ry={f1(h * 0.18)} fill={c.leafDark} />
      {blobs.map((b, i) => <circle key={i} cx={f1(b.cx)} cy={f1(b.cy)} r={f1(b.r)} fill={i % 3 === 0 ? c.leaf2 : c.leaf} />)}
      {blobs.slice(0, 3).map((b, i) => <circle key={`h${i}`} cx={f1(b.cx - b.r * 0.3)} cy={f1(b.cy - b.r * 0.35)} r={f1(b.r * 0.45)} fill={c.leaf2} opacity=".6" />)}
    </g>
  );
}

// A banana clump: a few soft stems and broad, arching leaves, a couple torn by the wind.
function Banana({ x, c }) {
  const leaf = (a, len, i) => {
    const r = (a * Math.PI) / 180, ex = x + Math.cos(r) * len, ey = -26 + Math.sin(r) * len * 0.6 + len * 0.25;
    const mx = x + Math.cos(r) * len * 0.5, my = -32 + Math.sin(r) * len * 0.3;
    return (
      <g key={i}>
        <path d={`M${x} -26Q${f1(mx)} ${f1(my - 6)} ${f1(ex)} ${f1(ey)}Q${f1(mx)} ${f1(my + 3)} ${x} -24Z`} fill={c.banana} />
        <path d={`M${x} -25Q${f1(mx)} ${f1(my - 1.5)} ${f1(ex)} ${f1(ey)}`} stroke={c.leafDark} strokeWidth=".7" fill="none" />
      </g>
    );
  };
  return (
    <g>
      <path d={`M${x - 3} 0L${x - 1.5} -26M${x + 3} 0L${x + 1} -24M${x} 0V-27`} stroke="#8aa069" strokeWidth="2.6" strokeLinecap="round" />
      {[[-160, 22], [-125, 20], [-60, 21], [-20, 23], [-95, 16]].map(([a, l], i) => leaf(a, l, i))}
    </g>
  );
}

// A bamboo clump: tall culms bending outward at the top, with feathery leaves along the upper part.
function Bamboo({ x, h, c }) {
  return (
    <g fill="none" strokeLinecap="round">
      {[-6, -3, 0, 3, 6].map((dx, i) => {
        const bend = dx * 2.6 + (i % 2 ? 4 : -3);
        return (
          <g key={dx}>
            <path d={`M${x + dx} 0Q${x + dx * 0.6} ${f1(-h * 0.6)} ${f1(x + dx + bend)} ${f1(-h + Math.abs(dx) * 2)}`} stroke="#80984c" strokeWidth="1.5" />
            <path d={`M${x + dx} 0Q${x + dx * 0.6} ${f1(-h * 0.6)} ${f1(x + dx + bend)} ${f1(-h + Math.abs(dx) * 2)}`} stroke={c.leaf2} strokeWidth="6" strokeDasharray="0 7 3 4" opacity=".7" />
          </g>
        );
      })}
    </g>
  );
}

// A small homestead hut: mud walls, a dark doorway and a thick thatched roof.
function Hut({ x, c }) {
  return (
    <g>
      <path d={`M${x - 15} 0V-12H${x + 15}V0Z`} fill={c.wall} />
      <path d={`M${x - 4} 0V-8H${x + 2}V0Z`} fill="#4a3826" opacity=".75" />
      <path d={`M${x - 21} -11L${x - 9} -25H${x + 10}L${x + 22} -11Z`} fill={c.thatch} />
      <path d={`M${x - 21} -11H${x + 22}`} stroke={c.thatchDark} strokeWidth="1.6" />
      <path d={`M${x - 14} -16H${x + 15}M${x - 11} -21H${x + 12}`} stroke={c.thatchDark} strokeWidth=".7" opacity=".7" />
    </g>
  );
}

// One tile of treeline: a low rise of land (unless the scene draws its own), a hedge along it, and the trees, nearest drawn last.
export function Treeline({ base = 170, palette = 'dry', seed = 0, opacity = 0.82, rise = true }) {
  const c = PALETTES[palette] ?? PALETTES.dry;
  const s = seed * 97;
  return (
    <g transform={`translate(0 ${base})`} opacity={opacity}>
      {rise && <path d="M0 -2c120-22 220-10 330 3 110 13 190-8 270-4v34H0Z" fill={c.rise} opacity=".75" />}
      <Mango x={42} h={46} w={46} c={c} seed={s + 1} />
      <Coconut x={118} h={60} lean={7} c={c} seed={s + 2} />
      <Coconut x={136} h={50} lean={-6} c={c} seed={s + 3} />
      <Banana x={186} c={c} />
      <Hut x={248} c={c} />
      <Bamboo x={300} h={52} c={c} />
      <Mango x={392} h={40} w={52} c={c} seed={s + 4} />
      <Tal x={478} h={58} c={c} />
      <Coconut x={548} h={56} lean={5} c={c} seed={s + 5} />
      <path d="M0 2c18-7 30-6 44 0s30-7 46-1 28-6 44 0 34-6 48 0 30-7 46-1 26-6 42 0 32-6 48 0 30-6 44 0 28-7 44-1 30-6 46 0 28-6 48 0v6H0Z" fill={c.shade} opacity=".55" />
    </g>
  );
}

// How far a far-off layer slides down as the camera tilts down to him (vertical parallax): a share k of the camera's
// own move below its wide shot, so close shots still show a band of sky and whole trees instead of bare trunks.
export const sinkWithCamera = (view, k, y0 = 40) => k * Math.max(0, view.y - y0);
