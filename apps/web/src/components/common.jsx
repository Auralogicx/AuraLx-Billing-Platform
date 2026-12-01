/* Small app-level helpers shared by pages. */
import { Badge } from '@auralx/design-system';
import { dueStatus, fm, listFields, showValue } from '../domain/index.js';

/** Plain object of a form's named fields. */
export const formValues = form => Object.fromEntries(new FormData(form).entries());

/** Save text as a file through a temporary Blob link. */
export function download(name, text, type = 'text/csv') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Print only the element with the given body class active (see app.css print rules). */
export function printWith(cls) {
  document.body.classList.add(cls);
  try { print(); } finally { document.body.classList.remove(cls); }
}

export const Datalist = ({ id, values }) => <datalist id={id}>{values.map(v => <option key={v} value={v} />)}</datalist>;

export const Money = ({ v, tone }) => <span className={tone ? `ds-text-${tone}` : undefined}>₹{fm(v)}</span>;

export const DueBadge = ({ days }) => { const s = dueStatus(days); return <Badge tone={s.tone}>{s.label}</Badge>; };

/** Numeric cell helper for DataTable column definitions. */
export const numCol = (key, header, get = r => r[key], opts = {}) => ({ key, header, num: true, render: r => fm(get(r)), ...opts });

/** Columns for the custom fields of a form that were set to show in the register. getRec maps a table row to the record holding `x`. */
export const customColumns = (cfg, formId, getRec = r => r) => listFields(cfg, formId).map(f => ({
  key: 'x_' + f.id, header: f.label, num: f.type == 'number' || f.type == 'formula', render: r => showValue(f, ((getRec(r) || {}).x || {})[f.id]),
}));
