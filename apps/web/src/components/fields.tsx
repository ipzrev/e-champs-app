import { useId, useState, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react';
import { platform } from '@/platform';
import { Icon } from './Icon';
import { Sheet } from './Sheet';

interface Base {
  label: string;
  error?: string | null;
  hint?: ReactNode;
}

function Wrap({ id, label, error, hint, children, suffix }: Base & { id: string; children: ReactNode; suffix?: ReactNode }) {
  return (
    <div className={`field${error ? ' field--invalid' : ''}`}>
      <label className="field__label" htmlFor={id}>
        {label}
      </label>
      {children}
      {suffix && <span className="field__suffix">{suffix}</span>}
      {error ? (
        <div className="field__error" id={`${id}-err`} role="alert">
          {error}
        </div>
      ) : hint ? (
        <div className="field__hint">{hint}</div>
      ) : null}
    </div>
  );
}

export function TextField({
  label,
  error,
  hint,
  suffix,
  ...rest
}: Base & { suffix?: ReactNode } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <Wrap id={id} label={label} error={error} hint={hint} suffix={suffix}>
      <input
        id={id}
        className="field__control"
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={error ? `${id}-err` : undefined}
        {...rest}
      />
    </Wrap>
  );
}

export function TextArea({ label, error, hint, ...rest }: Base & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return (
    <Wrap id={id} label={label} error={error} hint={hint}>
      <textarea id={id} className="field__control" aria-invalid={Boolean(error) || undefined} {...rest} />
    </Wrap>
  );
}

/**
 * Выбор из списка в общей стилистике приложения: вместо системного меню —
 * нижний лист из того же материала, с отметкой фирменного цвета и пружинами приложения.
 */
export function SelectField({
  label,
  error,
  hint,
  options,
  value,
  onChange,
  placeholder = 'Выберите',
}: Base & {
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value);
  const pick = (v: string) => {
    if (v !== value) {
      platform.haptic.selection();
      onChange(v);
    }
    setOpen(false);
  };
  return (
    <>
      <Wrap id={id} label={label} error={error} hint={hint}>
        <button
          id={id}
          type="button"
          className="field__control field__select"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-invalid={Boolean(error) || undefined}
          onClick={() => setOpen(true)}
        >
          <span className={current ? undefined : 'field__placeholder'}>{current?.label ?? placeholder}</span>
          <Icon name="chevronDown" size={20} className="field__chevron" />
        </button>
      </Wrap>
      <Sheet open={open} onClose={() => setOpen(false)} title={label} labelledBy={`${id}-sheet`}>
        <div className="picker" role="listbox" aria-label={label}>
          {options.map((o) => (
            <button
              key={o.value}
              type="button"
              role="option"
              aria-selected={o.value === value}
              className="picker__option"
              onClick={() => pick(o.value)}
            >
              <span className="picker__label">{o.label}</span>
              {o.value === value && <Icon name="check" size={20} strokeWidth={2.5} className="picker__check" />}
            </button>
          ))}
        </div>
      </Sheet>
    </>
  );
}
