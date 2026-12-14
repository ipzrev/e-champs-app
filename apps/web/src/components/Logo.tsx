import { useId } from 'react';
import { LOGO_BRIDGE, LOGO_PATH, LOGO_STROKE, LOGO_VIEWBOX } from '@/lib/logoPath';

/** Логотип e-Champs. Цвет берётся из currentColor — подстраивается под тему. */
export function Logo({ height = 24, className, title = 'e-Champs' }: { height?: number; className?: string; title?: string }) {
  const width = (height * LOGO_VIEWBOX.width) / LOGO_VIEWBOX.height;
  // У каждого логотипа на странице своя маска, иначе id совпадут
  const mask = `logo-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return (
    <svg
      className={className ?? 'logo-mark'}
      width={width}
      height={height}
      viewBox={`0 0 ${LOGO_VIEWBOX.width} ${LOGO_VIEWBOX.height}`}
      fill="none"
      role="img"
      aria-label={title}
    >
      <mask id={mask} maskUnits="userSpaceOnUse" x="-1" y="-1" width={LOGO_VIEWBOX.width + 2} height={LOGO_VIEWBOX.height + 2}>
        <rect x="-1" y="-1" width={LOGO_VIEWBOX.width + 2} height={LOGO_VIEWBOX.height + 2} fill="white" />
        <path d={LOGO_PATH} fill="black" />
      </mask>
      <path d={LOGO_PATH} stroke="currentColor" strokeWidth={LOGO_STROKE} mask={`url(#${mask})`} />
      <rect {...LOGO_BRIDGE} fill="currentColor" />
    </svg>
  );
}
