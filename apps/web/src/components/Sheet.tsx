import { useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { settlingTime, SpringLoop, SPRINGS, SpringValue } from '@/lib/spring';

const CLOSE_MS = Math.round(settlingTime(SPRINGS.standard) * 1000);

/**
 * Нижний лист. Открытие и закрытие — пружина standard (через CSS),
 * свайп вниз — палец ведёт лист пружиной interactive, после отпускания —
 * закрытие или возврат на место пружиной bouncy. Те же пружины, что у всего приложения.
 */
export function Sheet({
  open,
  onClose,
  title,
  children,
  full,
  labelledBy,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  full?: boolean;
  labelledBy?: string;
}) {
  const [mounted, setMounted] = useState(open);
  const [closing, setClosing] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const backdrop = useRef<HTMLDivElement>(null);

  const y = useMemo(() => new SpringValue(0, SPRINGS.interactive), []);
  const loop = useMemo(
    () =>
      new SpringLoop([y], () => {
        if (ref.current) ref.current.style.transform = `translateY(${Math.max(0, y.value).toFixed(1)}px)`;
        if (backdrop.current) {
          const h = ref.current?.offsetHeight || 1;
          backdrop.current.style.opacity = String(Math.max(0, 1 - y.value / h));
        }
      }),
    [y],
  );
  const drag = useRef<{ startY: number; lastY: number; lastT: number; v: number } | null>(null);

  useEffect(() => {
    if (open) {
      setMounted(true);
      setClosing(false);
      y.value = y.target = 0;
      y.velocity = 0;
    } else if (mounted) {
      setClosing(true);
      const t = setTimeout(() => {
        setMounted(false);
        setClosing(false);
      }, CLOSE_MS);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [open, mounted, y]);

  useEffect(() => () => loop.stop(), [loop]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, [open, onClose]);

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { startY: e.clientY - y.value, lastY: e.clientY, lastT: performance.now(), v: 0 };
    y.params = SPRINGS.interactive;
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const now = performance.now();
    d.v = ((e.clientY - d.lastY) / Math.max(1, now - d.lastT)) * 1000;
    d.lastY = e.clientY;
    d.lastT = now;
    const raw = e.clientY - d.startY;
    // Вверх лист тянется с сопротивлением
    y.target = raw < 0 ? raw / 4 : raw;
    loop.kick();
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const h = ref.current?.offsetHeight ?? 400;
    if (y.target > Math.min(160, h / 3) || d.v > 900) {
      // Анимация закрытия продолжается из текущего положения листа
      loop.stop();
      onClose();
      return;
    }
    y.params = SPRINGS.bouncy;
    y.target = 0;
    loop.kick();
  };

  if (!mounted) return null;
  return createPortal(
    <>
      <div ref={backdrop} className={`sheet-backdrop${closing ? ' sheet-backdrop--closing' : ''}`} onClick={onClose} />
      <div
        ref={ref}
        className={`sheet${closing ? ' sheet--closing' : ''}${full ? ' sheet--full' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
      >
        <div className="sheet__grab" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <div className="sheet__grabber" aria-hidden="true" />
        </div>
        {title && (
          <h2 className="sheet__title" id={labelledBy}>
            {title}
          </h2>
        )}
        {children}
      </div>
    </>,
    document.body,
  );
}
