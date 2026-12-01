/* 24px stroke icon set (1.75 stroke). Static markup only, never user data. */
export const ICONS = {
  dashboard: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  bill: '<path d="M6 3h9l4 4v14H6z M14 3v5h5 M9 13h6 M9 17h6"/>',
  list: '<path d="M8 6h13 M8 12h13 M8 18h13 M3 6h.01 M3 12h.01 M3 18h.01"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.5 3-6 6.5-6s6.5 2.5 6.5 6 M16 4.5a3.5 3.5 0 010 7 M18 14c2 .8 3.5 2.7 3.5 6"/>',
  box: '<path d="M3 7.5L12 3l9 4.5v9L12 21l-9-4.5z M3 7.5L12 12l9-4.5 M12 12v9"/>',
  badge: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="11" r="2.5"/><path d="M5.5 17c.5-2 2-3 3.5-3s3 1 3.5 3 M15 10h3 M15 14h3"/>',
  settings: '<path d="M4 7h10 M18 7h2 M4 17h2 M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  truck: '<path d="M3 6h11v10H3z M14 9h4l3 3v4h-7"/><circle cx="7" cy="18" r="1.7"/><circle cx="17" cy="18" r="1.7"/>',
  register: '<path d="M5 4h14v16H5z M9 8h6 M9 12h6 M9 16h3"/>',
  trash: '<path d="M4 7h16 M10 11v6 M14 11v6 M6 7l1 13h10l1-13 M9 7V4h6v3"/>',
  plus: '<path d="M12 5v14 M5 12h14"/>',
  x: '<path d="M6 6l12 12 M18 6L6 18"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  print: '<path d="M7 9V3h10v6 M7 17H4v-7h16v7h-3 M7 14h10v7H7z"/>',
  chevronDown: '<path d="M6 9l6 6 6-6"/>',
  chevronRight: '<path d="M9 6l6 6-6 6"/>',
  arrowLeft: '<path d="M19 12H5 M11 6l-6 6 6 6"/>',
  arrowUp: '<path d="M12 19V5 M6 11l6-6 6 6"/>',
  arrowDown: '<path d="M12 5v14 M6 13l6 6 6-6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2 M12 20v2 M4.9 4.9l1.4 1.4 M17.7 17.7l1.4 1.4 M2 12h2 M20 12h2 M4.9 19.1l1.4-1.4 M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z"/>',
  monitor: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8 M12 16v4"/>',
  logout: '<path d="M9 4H5v16h4 M16 8l4 4-4 4 M20 12H9"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18 M8 3v4 M16 3v4"/>',
  trend: '<path d="M3 17l6-6 4 4 8-8 M15 7h6v6"/>',
  cash: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01 M18 12h.01"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  download: '<path d="M12 4v11 M7 10l5 5 5-5 M4 20h16"/>',
  upload: '<path d="M12 20V9 M7 14l5-5 5 5 M4 4h16"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z M14 6l4 4"/>',
  message: '<path d="M4 5h16v11H9l-5 4z"/>',
  alert: '<path d="M12 3l10 18H2z M12 10v5 M12 18h.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6 M12 7h.01"/>',
  palette: '<path d="M12 3a9 9 0 100 18c1 0 1.5-.8 1.5-1.5 0-1-.8-1.3-.8-2.2 0-.9.7-1.6 1.6-1.6H17a4 4 0 004-4c0-4.7-4-8.7-9-8.7z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/>',
  wallet: '<path d="M4 7h15v12H4z M4 7l11-3v3 M15 13h2"/>',
  inbox: '<path d="M3 13l3-8h12l3 8v6H3z M3 13h5l1 2h6l1-2h5"/>',
};

export function Icon({ name, size, className = '', title }) {
  const s = size ? { width: size, height: size } : undefined;
  return (
    <svg className={`ds-icon ${className}`} style={s} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined} dangerouslySetInnerHTML={{ __html: (title ? `<title>${title}</title>` : '') + (ICONS[name] || '') }} />
  );
}
