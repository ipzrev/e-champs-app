import { LOGO_PATH, LOGO_VIEWBOX } from '@/lib/logoPath';

/** Логотип e-Champs. Цвет берётся из currentColor — подстраивается под тему. */
export function Logo({ height = 26, className, title = 'e-Champs' }: { height?: number; className?: string; title?: string }) {
  const width = (height * LOGO_VIEWBOX.width) / LOGO_VIEWBOX.height;
  return (
    <svg
      className={className ?? 'logo-mark'}
      width={width}
      height={height}
      viewBox={`0 0 ${LOGO_VIEWBOX.width} ${LOGO_VIEWBOX.height}`}
      role="img"
      aria-label={title}
    >
      <path d={LOGO_PATH} fill="currentColor" />
    </svg>
  );
}
