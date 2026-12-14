import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ButtonHTMLAttributes, type PointerEvent, type ReactNode } from 'react';
import { platform } from '@/platform';
import { prefersReducedMotion, SpringLoop, SPRINGS, SpringValue } from '@/lib/spring';
import type { PaymentStatus, PublicUser, RegistrationStatus } from '@echamps/shared';
import { initials, fullName } from '@/lib/format';
import { Icon, type IconName } from './Icon';

// ---------- Кнопка ----------

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'tinted' | 'danger' | 'plain';
  size?: 'sm' | 'md' | 'lg';
  block?: boolean;
  loading?: boolean;
  icon?: IconName;
}

export function Button({
  variant = 'primary',
  size = 'lg',
  block,
  loading,
  icon,
  children,
  className,
  disabled,
  type = 'button',
  ...rest
}: ButtonProps) {
  const cls = ['btn', `btn--${variant}`, size !== 'lg' && `btn--${size}`, block && 'btn--block', className]
    .filter(Boolean)
    .join(' ');
  return (
    <button type={type} className={cls} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading ? <span className="btn__spinner" aria-hidden="true" /> : icon ? <Icon name={icon} size={20} /> : null}
      {children}
    </button>
  );
}

// ---------- Аватар ----------

export function Avatar({
  user,
  size = 40,
  square,
}: {
  user: Pick<PublicUser, 'firstName' | 'lastName' | 'photoUrl'> | { name: string; logoUrl: string | null };
  size?: number;
  square?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const isOrg = 'name' in user;
  const src = isOrg ? user.logoUrl : user.photoUrl;
  const label = isOrg ? user.name : fullName(user);
  const text = isOrg
    ? user.name
        .replace(/[«»"]/g, '')
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0])
        .join('')
        .toUpperCase()
    : initials(user);
  return (
    <span
      className={`avatar${square ? ' avatar--square' : ''}`}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}
      role="img"
      aria-label={label}
    >
      {src && !failed ? <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} /> : text}
    </span>
  );
}

// ---------- Статусы заявки ----------

export function RegistrationPill({
  status,
  paymentStatus,
}: {
  status: RegistrationStatus;
  paymentStatus: PaymentStatus | null;
}) {
  if (status === 'cancelled') return <span className="pill pill--neutral">Отменена</span>;
  if (paymentStatus === 'paid')
    return (
      <span className="pill pill--success">
        <Icon name="check" size={13} strokeWidth={3} />
        Оплачено
      </span>
    );
  if (paymentStatus === 'free') return <span className="pill pill--success">Участвует</span>;
  if (paymentStatus === 'unpaid') return <span className="pill pill--warning">Ждёт оплаты</span>;
  return <span className="pill pill--brand">Участник</span>;
}

// ---------- Пустое состояние ----------

export function EmptyState({
  icon,
  title,
  text,
  action,
}: {
  icon: IconName;
  title: string;
  text?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty__icon">
        <Icon name={icon} size={30} />
      </div>
      <div className="empty__title">{title}</div>
      {text && <p className="empty__text">{text}</p>}
      {action && <div className="empty__action">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof Error ? error.message : 'Не удалось загрузить данные';
  return (
    <EmptyState
      icon="alert"
      title="Что-то пошло не так"
      text={message}
      action={
        onRetry && (
          <Button variant="secondary" size="md" icon="refresh" onClick={onRetry}>
            Повторить
          </Button>
        )
      }
    />
  );
}

export function Skeleton({ width = '100%', height = 16, radius }: { width?: number | string; height?: number; radius?: number }) {
  return <div className="skeleton" style={{ width, height, borderRadius: radius }} aria-hidden="true" />;
}

// ---------- Сегментированный переключатель ----------

/**
 * Переключатель в духе iOS: плашка переезжает пружиной bouncy (той же, что линза меню),
 * её можно вести пальцем — тогда она следует пружиной interactive и при отпускании
 * встаёт на ближайший пункт. За края плашка не выходит.
 */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLSpanElement>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  const n = options.length;
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const cell = Math.max(0, (width - 4) / n);
  const reduce = prefersReducedMotion();

  const x = useMemo(() => new SpringValue(0, SPRINGS.bouncy), []);
  const loop = useMemo(
    () =>
      new SpringLoop([x], () => {
        const el = thumbRef.current;
        if (!el) return;
        const max = cell * (n - 1);
        el.style.transform = `translateX(${Math.max(0, Math.min(max, x.value)).toFixed(2)}px)`;
      }),
    [x, cell, n],
  );
  useEffect(() => () => loop.stop(), [loop]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => setWidth(el.offsetWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const drag = useRef<{ id: number; startX: number; moved: boolean; last: number } | null>(null);
  const placed = useRef(false);

  // Смена значения или ширины — плашка едет к пункту (первый раз — без анимации)
  useLayoutEffect(() => {
    if (!cell || drag.current) return;
    if (!placed.current) {
      placed.current = true;
      x.value = x.target = index * cell;
      x.velocity = 0;
      if (thumbRef.current) thumbRef.current.style.transform = `translateX(${(index * cell).toFixed(2)}px)`;
      return;
    }
    x.params = reduce ? SPRINGS.standard : SPRINGS.bouncy;
    x.target = index * cell;
    loop.kick();
  }, [index, cell, x, loop, reduce]);

  const at = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect();
    return Math.max(0, Math.min(cell * (n - 1), clientX - r.left - 2 - cell / 2));
  };

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!cell || e.button > 0) return;
    const r = ref.current!.getBoundingClientRect();
    const hit = Math.floor((e.clientX - r.left - 2) / cell);
    // Вести можно только саму плашку; по другому пункту — обычное нажатие
    if (hit !== index) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, startX: e.clientX, moved: false, last: index };
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    if (!d.moved && Math.abs(e.clientX - d.startX) < 4) return;
    d.moved = true;
    x.params = reduce ? SPRINGS.standard : SPRINGS.interactive;
    x.target = at(e.clientX);
    const i = Math.round(x.target / cell);
    if (i !== d.last) {
      d.last = i;
      setHover(i);
      platform.haptic.selection();
    }
    loop.kick();
  };
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    setHover(null);
    if (!d.moved) return;
    const i = Math.round(x.target / cell);
    x.params = reduce ? SPRINGS.standard : SPRINGS.bouncy;
    x.target = i * cell;
    loop.kick();
    if (i !== index) onChange(options[i]!.value);
  };

  const shown = hover ?? index;
  return (
    <div
      className="segmented"
      role="group"
      aria-label={label}
      ref={ref}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    >
      {cell > 0 && <span ref={thumbRef} className="segmented__thumb" style={{ width: cell }} aria-hidden="true" />}
      {options.map((o, i) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          data-active={i === shown || undefined}
          onClick={() => {
            if (drag.current?.moved) return;
            if (o.value !== value) {
              platform.haptic.selection();
              onChange(o.value);
            }
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ---------- Строка списка ----------

export function Row({
  icon,
  iconPlain,
  title,
  sub,
  value,
  chevron,
  danger,
  onClick,
  children,
}: {
  icon?: IconName;
  iconPlain?: boolean;
  title: ReactNode;
  sub?: ReactNode;
  value?: ReactNode;
  chevron?: boolean;
  danger?: boolean;
  onClick?: () => void;
  children?: ReactNode;
}) {
  const content = (
    <>
      {icon && (
        <span className={`row__icon${iconPlain ? ' row__icon--plain' : ''}`}>
          <Icon name={icon} size={18} />
        </span>
      )}
      <span className="row__main">
        <span className="row__title row__title--wrap" style={{ display: 'block' }}>
          {title}
        </span>
        {sub && (
          <span className="row__sub" style={{ display: 'block' }}>
            {sub}
          </span>
        )}
      </span>
      {value !== undefined && <span className="row__value">{value}</span>}
      {children}
      {chevron && <Icon name="chevronRight" size={18} className="row__chevron" />}
    </>
  );
  const cls = `row${icon ? ' row--icon' : ''}${danger ? ' row--danger' : ''}`;
  return onClick ? (
    <button type="button" className={cls} onClick={onClick}>
      {content}
    </button>
  ) : (
    <div className={cls}>{content}</div>
  );
}

export function Section({
  title,
  action,
  footer,
  children,
}: {
  title?: ReactNode;
  action?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="section">
      {(title || action) && (
        <div className="section__head">
          {title && <h2 className="section__title">{title}</h2>}
          {action}
        </div>
      )}
      {children}
      {footer && <p className="section__footer">{footer}</p>}
    </section>
  );
}
