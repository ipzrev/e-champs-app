import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { platform } from '@/platform';
import { Icon } from './Icon';

type Kind = 'success' | 'error' | 'info';
interface ToastItem {
  id: number;
  kind: Kind;
  text: string;
}

interface ToastApi {
  show(text: string, kind?: Kind): void;
  error(err: unknown): void;
}

const Ctx = createContext<ToastApi | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const show = useCallback((text: string, kind: Kind = 'info') => {
    const id = Date.now() + Math.random();
    setItems((list) => [...list.slice(-2), { id, kind, text }]);
    if (kind === 'success') platform.haptic.notify('success');
    if (kind === 'error') platform.haptic.notify('error');
    setTimeout(() => setItems((list) => list.filter((t) => t.id !== id)), kind === 'error' ? 4200 : 2600);
  }, []);

  const api = useMemo<ToastApi>(
    () => ({
      show,
      error: (err) => show(err instanceof Error ? err.message : 'Что-то пошло не так', 'error'),
    }),
    [show],
  );

  return (
    <Ctx.Provider value={api}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`toast glass glass-appear toast--${t.kind}`}>
            <span className="toast__icon">
              <Icon
                name={t.kind === 'error' ? 'exclaim' : t.kind === 'success' ? 'check' : 'infoMark'}
                size={16}
                strokeWidth={3}
              />
            </span>
            <span className="toast__text">{t.text}</span>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('ToastProvider не подключён');
  return ctx;
}
