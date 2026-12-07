import { useId, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from './Icon';
import { IconButton } from './primitives';

type FieldBase = { label: ReactNode; help?: ReactNode; error?: ReactNode; optional?: boolean; counter?: ReactNode };

function FieldShell({ id, label, help, error, optional, counter, children }: FieldBase & { id: string; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        {label}
        {optional ? <span className="field__opt"> ({t('common.optional')})</span> : null}
      </label>
      {children}
      {error ? (
        <span id={`${id}-err`} role="alert" className="field__error">
          <Icon name="warn" size={18} stroke={2.4} />
          {error}
        </span>
      ) : help ? (
        <span id={`${id}-help`} className="field__help">{help}</span>
      ) : null}
      {counter ? <span className="field__counter" aria-live="polite">{counter}</span> : null}
    </div>
  );
}

function describedBy(id: string, error?: ReactNode, help?: ReactNode) {
  return error ? `${id}-err` : help ? `${id}-help` : undefined;
}

export function TextField({ label, help, error, optional, counter, id: idProp, className, ...rest }: FieldBase & InputHTMLAttributes<HTMLInputElement>) {
  const auto = useId();
  const id = idProp ?? auto;
  return (
    <FieldShell id={id} label={label} help={help} error={error} optional={optional} counter={counter}>
      <input
        id={id}
        className={className ? `field__control ${className}` : 'field__control'}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, error, help)}
        {...rest}
      />
    </FieldShell>
  );
}

export function TextArea({ label, help, error, optional, counter, id: idProp, ...rest }: FieldBase & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const auto = useId();
  const id = idProp ?? auto;
  return (
    <FieldShell id={id} label={label} help={help} error={error} optional={optional} counter={counter}>
      <textarea id={id} className="field__control" aria-invalid={error ? true : undefined} aria-describedby={describedBy(id, error, help)} {...rest} />
    </FieldShell>
  );
}

export function SelectField({ label, help, error, value, onChange, options, id: idProp }: FieldBase & {
  value: string; onChange: (v: string) => void; options: Array<{ value: string; label: string }>; id?: string;
}) {
  const auto = useId();
  const id = idProp ?? auto;
  return (
    <FieldShell id={id} label={label} help={help} error={error}>
      <div className="select-wrap">
        <select id={id} className="field__control" value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={error ? true : undefined} aria-describedby={describedBy(id, error, help)}>
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        <Icon name="chev" size={20} />
      </div>
    </FieldShell>
  );
}

export function Checkbox({ label, checked, onChange, error }: { label: ReactNode; checked: boolean; onChange: (v: boolean) => void; error?: ReactNode }) {
  const id = useId();
  return (
    <div className="field">
      <label className="checkbox" htmlFor={id}>
        <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-err` : undefined} />
        <span>{label}</span>
      </label>
      {error ? (
        <span id={`${id}-err`} role="alert" className="field__error">
          <Icon name="warn" size={18} stroke={2.4} />
          {error}
        </span>
      ) : null}
    </div>
  );
}

export function Toggle({ label, help, checked, onChange }: { label: ReactNode; help?: ReactNode; checked: boolean; onChange: (v: boolean) => void }) {
  const id = useId();
  return (
    <label className="toggle" htmlFor={id}>
      <span className="toggle__text">
        <span className="toggle__label">{label}</span>
        {help ? <span className="field__help">{help}</span> : null}
      </span>
      <input id={id} type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

export function Segmented<T extends string>({ label, options, value, onChange }: {
  label: string; options: Array<{ value: T; label: ReactNode }>; value: T | null; onChange: (v: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="seg">
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Stepper({ value, min, max, onChange, label }: { value: number; min: number; max: number; onChange: (v: number) => void; label: string }) {
  const { t } = useTranslation();
  return (
    <div className="stepper" role="group" aria-label={label}>
      <IconButton icon="minus" label={t('form.places.less')} disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))} />
      <span className="stepper__value" aria-live="polite">{value}</span>
      <IconButton icon="plus" label={t('form.places.more')} disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))} />
    </div>
  );
}
