// Logo: a Bangladesh harvest. The flag's red sun on its bottle-green field, three ripe paddy ears (ধান) bending over a
// golden field, and two doyel (দোয়েল) in flight; no letterform. The geometry lives in ./mark.js, which also feeds
// public/icon.svg, the boot splash in index.html and scripts/build/brand/icons.html through
// `npm run brand:mark`; motion is in ./mark.css.
import { useId, useMemo } from 'react';
import { PROJECT_NAME, PROJECT_NAME_PARTS } from '../../config/brand';
import { markParts, markPartsSmall, tile } from './mark';
import './mark.css';

export function LogoGlyph({ size = 40, animate = false, title }) {
  const p = `m${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const html = useMemo(() => {
    // At 32 px and below the birds and fine rows would be noise, so the small mark (sun, field, one ear) is used.
    const { defs, shapes } = size <= 32 ? markPartsSmall(p) : markParts(p);
    return (title ? `<title>${title}</title>` : '') + `<defs>${defs}</defs>${tile(p)}${shapes}`;
  }, [p, title, size]);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      className={`agros-logo shrink-0 ${animate ? 'agros-logo--intro' : ''}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

export default function BrandMark({ compact = false, inverse = false, sub, size = 40, animate = true }) {
  return (
    <span className="group flex items-center gap-2.5 transition-transform duration-200 active:scale-95" aria-label={PROJECT_NAME}>
      <span className="agros-logo-frame">
        <LogoGlyph size={size} animate={animate} />
      </span>
      {!compact && (
        <span className="leading-none">
          <span className={`font-display block text-[22px] font-bold tracking-[-0.025em] transition-colors duration-200 ${inverse ? 'text-white' : 'text-ink group-hover:text-primary-900'}`}>
            {PROJECT_NAME_PARTS.main}
            {PROJECT_NAME_PARTS.accent && (
              <span className={`em-accent ${inverse ? 'agros-word-accent--dark' : 'agros-word-accent'}`}>
                {PROJECT_NAME_PARTS.space ? ' ' : ''}{PROJECT_NAME_PARTS.accent}
              </span>
            )}
          </span>
          {sub && <span className={`mt-1 block text-[12px] font-medium ${inverse ? 'text-primary-200' : 'text-muted'}`}>{sub}</span>}
        </span>
      )}
    </span>
  );
}
