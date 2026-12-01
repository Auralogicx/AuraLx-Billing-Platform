import { forwardRef, useEffect, useState } from 'react';
import { Icon } from './Icon.jsx';

const cx = (...a) => a.filter(Boolean).join(' ');

export const Input = forwardRef(function Input({ invalid, className, ...rest }, ref) {
  // number fields open the decimal keypad on iPhone, iPad and Android
  return <input ref={ref} className={cx('ds-input', invalid && 'ds-input--invalid', className)} {...(rest.type == 'number' && rest.inputMode === undefined ? { inputMode: 'decimal' } : null)} {...rest} />;
});

/** options: [{ value, label }] or plain strings. placeholder adds an empty first option. */
export const Select = forwardRef(function Select({ options, placeholder, invalid, className, children, ...rest }, ref) {
  return (
    <select ref={ref} className={cx('ds-select', invalid && 'ds-select--invalid', className)} {...rest}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options && options.map(o => typeof o === 'string'
        ? <option key={o} value={o}>{o}</option>
        : <option key={o.value} value={o.value}>{o.label}</option>)}
      {children}
    </select>
  );
});

export function Field({ label, hint, inline, className, children }) {
  return (
    <label className={cx('ds-field', inline && 'ds-field--inline', className)}>
      {label && <span className="ds-field__label">{label}</span>}
      {children}
      {hint && <span className="ds-field__hint">{hint}</span>}
    </label>
  );
}

export function TextField({ label, hint, inline, className, ...rest }) {
  return <Field label={label} hint={hint} inline={inline} className={className}><Input {...rest} /></Field>;
}

export function SelectField({ label, hint, className, ...rest }) {
  return <Field label={label} hint={hint} className={className}><Select {...rest} /></Field>;
}

/**
 * Input that edits locally and calls onCommit(value) on blur or Enter (like a spreadsheet cell).
 * Used for inline-editable tables so every keystroke does not save.
 */
export function CommitInput({ value, onCommit, ...rest }) {
  const v = value ?? '';
  const [d, setD] = useState(String(v));
  useEffect(() => setD(String(v)), [v]);
  // Reset to the stored value after committing: an accepted edit re-renders with the new value,
  // a rejected one (validation error) snaps back instead of showing unsaved text.
  const done = () => { if (d !== String(v)) { onCommit(d); setD(String(v)); } };
  return <Input value={d} onChange={e => setD(e.target.value)} onBlur={done}
    onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} {...rest} />;
}

export function SearchInput({ className, ...rest }) {
  return (
    <span className={cx('ds-search', className)}>
      <Icon name="search" />
      <Input type="search" {...rest} />
    </span>
  );
}
