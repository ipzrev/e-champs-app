import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';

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

export function SelectField({
  label,
  error,
  hint,
  options,
  ...rest
}: Base & { options: { value: string; label: string }[] } & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  return (
    <Wrap id={id} label={label} error={error} hint={hint} suffix={<span aria-hidden="true">⌄</span>}>
      <select id={id} className="field__control" {...rest}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Wrap>
  );
}
