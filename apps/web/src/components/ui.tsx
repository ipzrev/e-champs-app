import { useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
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
      {action}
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
  const [thumb, setThumb] = useState<{ x: number; w: number } | null>(null);
  const index = options.findIndex((o) => o.value === value);
  useLayoutEffect(() => {
    const el = ref.current?.querySelectorAll('button')[index] as HTMLElement | undefined;
    if (el) setThumb({ x: el.offsetLeft - 3, w: el.offsetWidth });
  }, [index, options.length]);
  return (
    <div className="segmented" role="group" aria-label={label} ref={ref}>
      {thumb && (
        <span
          className="segmented__thumb"
          style={{
            width: thumb.w,
            transform: `translateX(${thumb.x}px)`,
            transition: 'transform var(--push-duration) var(--push-easing), width 0.2s',
          }}
        />
      )}
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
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
