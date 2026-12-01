/* Month-by-month salary and advance record for one employee (used on "My pay" and in the payroll ledger). */
import { DataTable, Badge } from '@auralx/design-system';
import { useStore } from '../data/store.js';
import { salaryHistory, fm } from '../domain/index.js';

const monthName = m => { const [y, n] = m.split('-').map(Number); return new Date(y, n - 1, 1).toLocaleString('en-IN', { month: 'short', year: 'numeric' }); };

export function PayHistory({ e }) {
  const { D } = useStore();
  const rows = salaryHistory(D, e);
  return (
    <DataTable rows={rows} rowKey={x => x.month} empty="No salary or advance records yet" caption={`Salary and advances of ${e.name}, month by month`}
      columns={[
        { key: 'm', header: 'Month', render: x => <>{monthName(x.month)}{x.current && <> <Badge tone="info">This month</Badge></>}</> },
        { key: 's', header: 'Salary', num: true, render: x => fm(x.salary) },
        { key: 'o', header: 'Advance b/f', num: true, render: x => fm(x.opening) },
        { key: 't', header: 'Advance taken', num: true, render: x => fm(x.taken) },
        { key: 'r', header: 'Recovered from salary', num: true, render: x => x.paid ? fm(x.recovered) : <span className="ds-muted">{fm(x.planned)} planned</span> },
        { key: 'n', header: 'Salary credited', num: true, render: x => x.paid ? <b>{fm(x.net)}</b> : <span className="ds-muted">Not paid yet</span> },
        { key: 'd', header: 'Credited on', render: x => x.paidOn || '—' },
        { key: 'c', header: 'Advance balance', num: true, render: x => <span className={x.closing > 0 ? 'ds-text-warning' : undefined}>{fm(x.closing)}</span> },
      ]} />
  );
}
