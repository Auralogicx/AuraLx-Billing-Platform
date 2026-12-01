import { Icon } from './Icon.jsx';
import { Segmented } from './Layout.jsx';

export function Topbar({ logo, name, subtitle, children }) {
  return (
    <header className="ds-topbar np">
      <div className="ds-topbar__brand">
        <span className="ds-topbar__logo">{logo}</span>
        <div style={{ minWidth: 0 }}>
          <div className="ds-topbar__name">{name}</div>
          {subtitle && <div className="ds-topbar__sub">{subtitle}</div>}
        </div>
      </div>
      <div className="ds-topbar__end">{children}</div>
    </header>
  );
}

/** groups: [{ label, items: [{ key, label, icon }] }] */
export function Sidebar({ groups, current, onNavigate, footer }) {
  return (
    <nav className="ds-sidebar np" aria-label="Main">
      {groups.filter(g => g.items.length).map(g => (
        <div key={g.label} style={{ display: 'contents' }}>
          {g.label && <div className="ds-sidebar__group ds-overline">{g.label}</div>}
          {g.items.map(it => (
            <button type="button" key={it.key} className="ds-nav-item" data-nav={it.key}
              aria-current={current === it.key ? 'page' : undefined} onClick={() => onNavigate(it.key)}>
              <Icon name={it.icon} /><span>{it.label}</span>
            </button>
          ))}
        </div>
      ))}
      {footer && <div className="ds-sidebar__foot">{footer}</div>}
    </nav>
  );
}

export function UserChip({ name, role }) {
  const initials = String(name || '?').split(/\s+/).map(s => s[0]).join('').slice(0, 2).toUpperCase();
  return (
    <div className="ds-user">
      <span className="ds-user__avatar" aria-hidden="true">{initials}</span>
      <span className="ds-user__meta"><b>{name}</b><small>{role}</small></span>
    </div>
  );
}

export function ThemeSwitch({ value, onChange }) {
  return (
    <Segmented iconsOnly label="Theme" value={value} onChange={onChange} items={[
      { value: 'light', icon: 'sun', label: 'Light' },
      { value: 'dark', icon: 'moon', label: 'Dark' },
      { value: 'auto', icon: 'monitor', label: 'Match device' },
    ]} />
  );
}
