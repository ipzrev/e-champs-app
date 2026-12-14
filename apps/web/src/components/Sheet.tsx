import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** Нижний лист (как .sheet в iOS). Закрывается по фону, Escape или кнопке. */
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

  useEffect(() => {
    if (open) {
      setMounted(true);
      setClosing(false);
    } else if (mounted) {
      setClosing(true);
      const t = setTimeout(() => {
        setMounted(false);
        setClosing(false);
      }, 220);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [open, mounted]);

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

  if (!mounted) return null;
  return createPortal(
    <>
      <div className={`sheet-backdrop${closing ? ' sheet-backdrop--closing' : ''}`} onClick={onClose} />
      <div
        ref={ref}
        className={`sheet${closing ? ' sheet--closing' : ''}${full ? ' sheet--full' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
      >
        <div className="sheet__grabber" aria-hidden="true" />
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
