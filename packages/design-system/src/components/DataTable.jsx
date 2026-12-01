import { useEffect, useRef, useState } from 'react';

const cx = (...a) => a.filter(Boolean).join(' ');

/** True while the element's content is wider or taller than the element (so it scrolls). */
function useScrollable() {
  const ref = useRef(), [scrolls, set] = useState(false);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const check = () => set(el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1);
    check();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(check) : null;
    if (ro) { ro.observe(el); if (el.firstElementChild) ro.observe(el.firstElementChild); }
    addEventListener('resize', check);
    return () => { ro && ro.disconnect(); removeEventListener('resize', check); };
  }, []);
  return [ref, scrolls];
}

/**
 * Configurable data table.
 *   columns: [{ key, header, num, actions, render(row, i), className, title }]
 *     num     -> right-aligned tabular numbers
 *     actions -> right-aligned button cell
 *   rows:    array of objects
 *   rowKey:  (row, i) => key   (default row.id ?? i)
 *   rowTone: (row) => 'danger' | undefined
 *   empty:   text or node shown when there are no rows
 *   foot:    array of cells for a totals row (same length as columns), or a node
 *   scroll:  limit height and scroll inside the table
 */
export function DataTable({ columns, rows, rowKey, rowTone, empty = 'Nothing to show yet', foot, scroll, className, caption }) {
  const cols = columns.filter(Boolean);
  const cls = c => cx(c.num && 'is-num', c.actions && 'is-actions', c.className);
  const [wrap, scrolls] = useScrollable();
  // A region that scrolls must be reachable and scrollable with the keyboard.
  const a11y = scrolls ? (caption ? { tabIndex: 0, role: 'region', 'aria-label': caption } : { tabIndex: 0 }) : {};
  return (
    <div ref={wrap} className={cx('ds-table-wrap', scroll && 'ds-table-wrap--scroll', className)} {...a11y}>
      <table className="ds-table">
        {caption && <caption hidden>{caption}</caption>}
        <thead><tr>{cols.map(c => <th key={c.key} scope="col" className={cls(c)} title={c.title}>{c.header === '' || c.header == null ? <span className="ds-sr">{c.actions ? 'Actions' : 'Details'}</span> : c.header}</th>)}</tr></thead>
        <tbody>
          {rows.length ? rows.map((r, i) => (
            <tr key={rowKey ? rowKey(r, i) : (r.id ?? i)} className={rowTone && rowTone(r) ? `is-${rowTone(r)}` : undefined}>
              {cols.map(c => <td key={c.key} className={cls(c)}>{c.render ? c.render(r, i) : r[c.key]}</td>)}
            </tr>
          )) : <tr><td className="ds-table__empty" colSpan={cols.length}>{empty}</td></tr>}
        </tbody>
        {foot && rows.length > 0 && (
          <tfoot>
            {Array.isArray(foot)
              ? <tr>{foot.map((f, i) => <td key={i} className={cols[i] ? cls(cols[i]) : undefined}>{f}</td>)}</tr>
              : foot}
          </tfoot>
        )}
      </table>
    </div>
  );
}

/** Two-column label / value table for summaries. rows: [[label, value, tone?]] */
export function KeyValueTable({ rows }) {
  return (
    <table className="ds-table ds-table--kv">
      <tbody>
        {rows.filter(Boolean).map(([l, v, tone], i) => (
          <tr key={i}><td>{l}</td><td className={tone ? `ds-text-${tone}` : undefined}>{v}</td></tr>
        ))}
      </tbody>
    </table>
  );
}
