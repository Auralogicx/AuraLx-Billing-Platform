import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icon.jsx';

const cx = (...a) => a.filter(Boolean).join(' ');

/**
 * Button. variant: primary | secondary | ghost | danger. size: sm | md | lg.
 * Pass `icon` for a leading icon; with no children it renders as a square icon button (give it a `label`).
 */
export function Button({ variant = 'secondary', size = 'md', icon, label, block, className, children, type = 'button', ...rest }) {
  const iconOnly = icon && (children === undefined || children === null || children === false);
  return (
    <button type={type} aria-label={iconOnly ? label : undefined} title={iconOnly ? label : rest.title}
      className={cx('ds-btn', variant !== 'secondary' && `ds-btn--${variant}`, size !== 'md' && `ds-btn--${size}`, iconOnly && 'ds-btn--icon', block && 'ds-btn--block', className)}
      {...rest}>
      {icon && <Icon name={icon} />}
      {children}
    </button>
  );
}

/** Link styled as a button (for WhatsApp and other external links). */
export function LinkButton({ variant = 'secondary', size = 'md', icon, className, children, ...rest }) {
  return (
    <a className={cx('ds-btn', variant !== 'secondary' && `ds-btn--${variant}`, size !== 'md' && `ds-btn--${size}`, className)} target="_blank" rel="noreferrer" {...rest}>
      {icon && <Icon name={icon} />}{children}
    </a>
  );
}

/**
 * Two-step destructive button: first click arms it ("Confirm"), a second click within 3 s runs onConfirm.
 * Replaces browser confirm() dialogs, which are blocked in embedded viewers.
 */
export function ConfirmButton({ onConfirm, icon = 'trash', label = 'Delete', confirmLabel = 'Confirm', size = 'sm', children, ...rest }) {
  const [armed, setArmed] = useState(false);
  const t = useRef();
  useEffect(() => () => clearTimeout(t.current), []);
  const click = () => {
    if (armed) { clearTimeout(t.current); setArmed(false); onConfirm(); return; }
    setArmed(true); t.current = setTimeout(() => setArmed(false), 3000);
  };
  if (armed) return <Button size={size} className="ds-btn--confirm" onClick={click} {...rest}>{confirmLabel}</Button>;
  return <Button size={size} variant="ghost" className="ds-btn--danger-ghost" icon={icon} label={label} onClick={click} {...rest}>{children}</Button>;
}
