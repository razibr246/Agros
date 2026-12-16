// Nakshi Field building blocks: role motifs sewn in running stitch, cards, source tags, buttons and
// the kantha progress line. Styles in nakshi.css; fonts load only on pages that use these.
import '@fontsource/galada/400.css';
import '@fontsource/baloo-da-2/500.css';
import '@fontsource/baloo-da-2/600.css';
import '@fontsource/gloock/400.css';
import './nakshi.css';

// 64×64 running-stitch drawings, one per role (no letterforms, no people).
export const MOTIFS = {
  farmer: 'M32 58 L32 26 M32 44 C26 36 22 30 20 20 M32 44 C38 36 42 30 44 20 M32 34 C28 28 27 20 28 10 M32 34 C36 28 37 20 36 10 M22 58 L42 58',
  officer: 'M32 50 C24 40 24 26 32 14 C40 26 40 40 32 50 Z M32 50 C20 46 12 36 12 26 C22 28 28 36 32 50 M32 50 C44 46 52 36 52 26 C42 28 36 36 32 50 M14 54 C24 58 40 58 50 54',
  buyer: 'M8 32 C18 18 38 16 50 32 C38 48 18 46 8 32 Z M50 32 L60 22 L58 32 L60 42 Z M22 26 C24 30 24 34 22 38 M30 24 C32 29 32 35 30 40',
  coldstore: 'M32 10 L32 54 M10 32 L54 32 M16 16 L48 48 M48 16 L16 48 M32 22 L40 32 L32 42 L24 32 Z',
  driver: 'M32 10 A22 22 0 1 1 31.9 10 M32 20 A12 12 0 1 1 31.9 20 M32 20 L32 10 M42.4 26 L51 21 M42.4 38 L51 43 M32 44 L32 54 M21.6 38 L13 43 M21.6 26 L13 21',
  bank: 'M28 56 C12 52 10 34 20 24 C28 16 40 18 42 8 C52 22 50 44 36 54 C33 56 30 56 28 56 Z M28 46 C20 42 20 32 27 28 C32 26 37 24 38 20 C42 30 40 40 32 45',
  post: 'M10 18 L54 18 L54 48 L10 48 Z M10 18 L32 36 L54 18 M10 48 L26 32 M54 48 L38 32 M32 39 C30 46 26 52 22 56',
  games: 'M32 6 L50 26 L32 50 L14 26 Z M32 6 L32 50 M14 26 L50 26 M32 50 C30 54 36 56 32 60',
  sun: 'M32 14 A12 12 0 1 1 31.9 14 M6 48 C20 42 44 42 58 48 M6 56 C22 50 42 50 58 56',
};

export function Motif({ role = 'farmer', size = 48, color = 'currentColor', label }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" {...a11y} style={{ flex: 'none' }}>
      <path d={MOTIFS[role] || MOTIFS.sun} fill="none" stroke={color} strokeWidth="2.6" strokeDasharray="3.4 3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// kind: SAT, STATION, MODEL, RECORD, RULE, AI, DEMO, OWN — or PROPOSAL for an idea that is not built.
export function ThreadTag({ kind, children }) {
  const proposal = kind === 'PROPOSAL';
  return <span className={`nk-tag${proposal ? ' nk-tag-proposal' : ''}`}>{kind}{children ? <> · {children}</> : null}</span>;
}

export function StitchCard({ title, children, tag, tagText, proposal = false, className = '', as: Tag = 'div' }) {
  return (
    <Tag className={`nk-card${proposal ? ' nk-card-proposal' : ''} ${className}`} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {title && <strong className="nk-bn" style={{ fontSize: 16, lineHeight: 1.35 }}>{title}</strong>}
      {children && <div style={{ fontSize: 14, lineHeight: 1.5, color: 'var(--nk-muted)' }}>{children}</div>}
      {(tag || proposal) && <span><ThreadTag kind={proposal ? 'PROPOSAL' : tag}>{proposal ? 'not built' : tagText}</ThreadTag></span>}
    </Tag>
  );
}

// value 0–1. Sewn part = done, pencil part = still to come, haldi knot = now.
export function KanthaProgress({ value = 0, width = '100%', label }) {
  const v = Math.max(0, Math.min(1, value));
  return (
    <svg viewBox="0 0 280 18" width={width} height="18" role="img" aria-label={label || `${Math.round(v * 100)}%`} preserveAspectRatio="none">
      <path d="M4 9 H276" stroke="var(--nk-hair)" strokeWidth="2.4" strokeDasharray="4 4" strokeLinecap="round" />
      {v > 0 && <path d={`M4 9 H${4 + 272 * v}`} stroke="var(--nk-thread)" strokeWidth="3.2" strokeDasharray="7 4" strokeLinecap="round" />}
      <circle cx="4" cy="9" r="3" fill="var(--nk-thread)" />
      <circle cx={4 + 272 * v} cy="9" r="4" fill="var(--nk-haldi)" stroke="var(--nk-ink)" strokeWidth="1" />
    </svg>
  );
}

export function GamchhaBand({ style }) {
  return <div className="nk-gamchha" aria-hidden="true" style={style} />;
}
