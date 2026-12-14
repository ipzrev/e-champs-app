import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode, type UIEvent } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { platform } from '@/platform';
import { Icon } from './Icon';

/** Класс анимации экрана (push/pop/fade) задаётся маршрутизатором приложения. */
export const ScreenTransitionContext = createContext<string>('screen--fade');

/** Позиции прокрутки экранов: при возврате назад экран открывается там же, где его оставили. */
const scrollPositions = new Map<string, number>();

interface ScreenProps {
  title: string;
  /** Крупный заголовок в начале экрана (по умолчанию — да). */
  largeTitle?: boolean;
  /** Показать кнопку «Назад» внутри приложения (если у клиента нет своей). */
  back?: boolean;
  right?: ReactNode;
  /** Над шапкой — полноэкранная обложка (страница мероприятия). */
  hero?: ReactNode;
  /** Нижние отступы под плавающую панель вместо таб-бара. */
  noTabbar?: boolean;
  /** Содержимое над крупным заголовком. */
  header?: ReactNode;
  /** Левый слот верхней панели (если нет кнопки «Назад»), например логотип. */
  left?: ReactNode;
  children: ReactNode;
}

export function BackButton({ onMedia }: { onMedia?: boolean }) {
  const navigate = useNavigate();
  return (
    <button
      type="button"
      className={`glass-circle glass${onMedia ? ' glass-circle--on-media' : ''}`}
      aria-label="Назад"
      onClick={() => navigate(-1)}
    >
      <Icon name="chevronLeft" size={22} strokeWidth={2.4} />
    </button>
  );
}

export function Screen({ title, largeTitle = true, back, right, hero, noTabbar, header, left, children }: ScreenProps) {
  const transition = useContext(ScreenTransitionContext);
  const [scrolled, setScrolled] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const showBack = back && !platform.hasNativeBack;
  const { key } = useLocation();

  useLayoutEffect(() => {
    const saved = scrollPositions.get(key);
    if (saved && ref.current) {
      ref.current.scrollTop = saved;
      setScrolled(saved > 30);
    }
  }, [key]);

  const onScroll = (e: UIEvent<HTMLDivElement>) => {
    scrollPositions.set(key, e.currentTarget.scrollTop);
    const threshold = hero ? 260 : largeTitle ? 30 : 4;
    const next = e.currentTarget.scrollTop > threshold;
    if (next !== scrolled) setScrolled(next);
  };

  return (
    <div className={`screen ${transition}`} ref={ref} onScroll={onScroll}>
      <div className={`screen__body${noTabbar ? ' screen__body--no-tabbar' : ''}`}>
        {hero ?? (
          <div className={`topbar${scrolled || !largeTitle ? ' topbar--scrolled' : ''}`}>
            <div style={{ display: 'flex', alignItems: 'center' }}>{showBack ? <BackButton /> : left}</div>
            <div className="topbar__title" aria-hidden={largeTitle && !scrolled}>
              {title}
            </div>
            <div className="topbar__right">{right}</div>
          </div>
        )}
        {header}
        {largeTitle && !hero && <h1 className="large-title">{title}</h1>}
        {children}
      </div>
    </div>
  );
}
