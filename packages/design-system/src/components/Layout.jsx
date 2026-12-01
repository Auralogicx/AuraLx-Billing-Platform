import { useId } from 'react';
import { Icon } from './Icon.jsx';

const cx = (...a) => a.filter(Boolean).join(' ');

export const Stack = ({ className, gap, children, ...rest }) =>
  <div className={cx('ds-stack', className)} style={gap ? { gap } : undefined} {...rest}>{children}</div>;

export const Toolbar = ({ className, children, ...rest }) =>
  <div className={cx('ds-toolbar', className)} {...rest}>{children}</div>;

export const Spacer = () => <span className="ds-spacer" />;

/** variant: auto (default) | form | 2 | stats */
export const Grid = ({ variant, className, children, ...rest }) =>
  <div className={cx('ds-grid', variant && `ds-grid--${variant}`, className)} {...rest}>{children}</div>;

/**
 * Surface with optional header. Pass `collapsible` (with `open` and `onToggle(next)`) to make the header a
 * disclosure button: the body and `actions` render only while open, and `summary` shows beside the title while closed.
 */
export function Card({ title, subtitle, actions, tone, flush, collapsible, open, onToggle, summary, className, children, ...rest }) {
  const bodyId = useId();
  if (collapsible) {
    return (
      <section className={cx('ds-card', 'ds-collapsible', open && 'is-open', tone && `ds-card--tone-${tone}`, flush && 'ds-card--flush', className)} {...rest}>
        <header className="ds-card__head ds-collapsible__head">
          <h2 className="ds-card__title ds-collapsible__title">
            <button type="button" className="ds-collapsible__toggle" aria-expanded={!!open} aria-controls={open ? bodyId : undefined} onClick={() => onToggle && onToggle(!open)}>
              <Icon name="chevronRight" className="ds-collapsible__chev" />
              <span className="ds-collapsible__text">{title}</span>
              {!open && summary && <span className="ds-collapsible__summary">{summary}</span>}
            </button>
          </h2>
          {open && actions && <div className="ds-card__actions">{actions}</div>}
        </header>
        {open && <div id={bodyId} className="ds-collapsible__body">{subtitle && <p className="ds-card__sub">{subtitle}</p>}{children}</div>}
      </section>
    );
  }
  return (
    <section className={cx('ds-card', tone && `ds-card--tone-${tone}`, flush && 'ds-card--flush', className)} {...rest}>
      {(title || actions) && (
        <header className="ds-card__head">
          <div>
            {title && <h2 className="ds-card__title">{title}</h2>}
            {subtitle && <p className="ds-card__sub">{subtitle}</p>}
          </div>
          {actions && <div className="ds-card__actions">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

/** tone: neutral | success | warning | danger | info */
export const Badge = ({ tone = 'neutral', plain, title, children }) =>
  <span className={cx('ds-badge', tone !== 'neutral' && `ds-badge--${tone}`, plain && 'ds-badge--plain')} title={title}>{children}</span>;

export function PageHeader({ title, subtitle, aside }) {
  return (
    <div className="ds-page-header">
      <div>
        <h1 className="ds-page-header__title">{title}</h1>
        {subtitle && <p className="ds-page-header__sub">{subtitle}</p>}
      </div>
      {aside && <div className="ds-page-header__aside">{aside}</div>}
    </div>
  );
}

export function EmptyState({ icon = 'inbox', title, children, action }) {
  return (
    <div className="ds-empty">
      <span className="ds-empty__icon"><Icon name={icon} size={22} /></span>
      {title && <div className="ds-empty__title">{title}</div>}
      {children && <div>{children}</div>}
      {action}
    </div>
  );
}

/** Segmented control. items: [{ value, label, icon, title }] */
export function Segmented({ items, value, onChange, label, iconsOnly }) {
  return (
    <div className={cx('ds-seg', iconsOnly && 'ds-seg--icons')} role="group" aria-label={label}>
      {items.map(it => (
        <button type="button" key={it.value} className="ds-seg__item" aria-pressed={value === it.value}
          title={it.title || (iconsOnly ? it.label : undefined)} aria-label={iconsOnly ? it.label : undefined}
          onClick={() => onChange(it.value)}>
          {it.icon && <Icon name={it.icon} />}{!iconsOnly && it.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Underlined tabs (WAI-ARIA tabs pattern): arrow keys, Home and End move between tabs, only the selected tab is in the tab order.
 * items: [{ value, label }]. Pass idPrefix and wrap the content in <TabPanel idPrefix=... value=... active> to link tabs and panel.
 */
export function Tabs({ items, value, onChange, label, idPrefix }) {
  const auto = useId(), prefix = idPrefix || auto;
  const tabId = v => prefix + '-tab-' + v;
  const key = (i, e) => {
    const n = items.length;
    const j = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : null;
    if (j === null) return;
    e.preventDefault(); onChange(items[j].value);
    requestAnimationFrame(() => document.getElementById(tabId(items[j].value))?.focus());
  };
  return (
    <div className="ds-tabs" role="tablist" aria-label={label}>
      {items.map((it, i) => (
        <button type="button" role="tab" key={it.value} id={tabId(it.value)} className="ds-tabs__item" aria-selected={value === it.value}
          aria-controls={idPrefix ? idPrefix + '-panel-' + it.value : undefined} tabIndex={value === it.value ? 0 : -1}
          onClick={() => onChange(it.value)} onKeyDown={e => key(i, e)}>{it.label}</button>
      ))}
    </div>
  );
}

/** Content for the selected tab. Renders nothing when not active. */
export function TabPanel({ idPrefix, value, active, className, children }) {
  if (!active) return null;
  return <div role="tabpanel" id={idPrefix + '-panel-' + value} aria-labelledby={idPrefix + '-tab-' + value} className={className}>{children}</div>;
}
