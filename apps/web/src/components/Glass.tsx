import { useRef, type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode } from 'react';
import { useGlassPress } from '@/lib/glassMotion';
import { platform } from '@/platform';

/** Круглая стеклянная кнопка: материал, появление и отклик на касание — общие для всего стекла. */
export function GlassButton({
  children,
  tinted,
  className,
  onClick,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { tinted?: boolean }) {
  const ref = useRef<HTMLButtonElement>(null);
  const press = useGlassPress(ref);
  return (
    <button
      ref={ref}
      type="button"
      className={['glass-circle glass glass-appear', tinted && 'glass--tinted', className].filter(Boolean).join(' ')}
      {...press}
      onClick={(e) => {
        platform.haptic.impact('light');
        onClick?.(e);
      }}
      {...rest}
    >
      {children}
    </button>
  );
}

/** Стеклянная панель (например, панель регистрации над таб-баром). */
export function GlassPanel({ children, className, ...rest }: HTMLAttributes<HTMLDivElement> & { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const press = useGlassPress(ref, { scale: 1.015, squash: true });
  return (
    <div ref={ref} className={['glass glass-appear', className].filter(Boolean).join(' ')} {...press} {...rest}>
      {children}
    </div>
  );
}
