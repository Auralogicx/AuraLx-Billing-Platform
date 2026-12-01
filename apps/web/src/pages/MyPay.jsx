/* My pay & profile: what an employee sees about themselves: profile, this month's advances and salary, and every past salary and advance. */
import { Card, Grid, StatCard, DataTable, KeyValueTable, EmptyState } from '@auralx/design-system';
import { useStore } from '../data/store.js';
import { useApp } from '../app/AppContext.js';
import { myPaySummary, loginRequired, fm, monthLabel } from '../domain/index.js';
import { PayHistory } from '../components/PayHistory.jsx';
import { ChangePassword } from '../components/ChangePassword.jsx';

/** ID numbers are masked on screen: only the last four characters show. */
const mask = v => { const s = String(v || '').replace(/\s+/g, ''); return s.length > 4 ? '•'.repeat(s.length - 4) + s.slice(-4) : s; };

export function MyPay() {
  const { D } = useStore();
  const { U } = useApp();
  const e = U && D.emp.find(x => x.id == U.id);
  if (!e) return <EmptyState title="No profile to show">Sign in with your name to see your pay.</EmptyState>;
  const s = myPaySummary(D, e), a = s.account;
  return (
    <div className="app-section">
      <Grid variant="stats">
        <StatCard label="Advance taken this month" caption={monthLabel(new Date())} icon="cash" tone={s.advances.length ? 'warning' : 'success'} value={'₹' + fm(a.added)} trend={{ pct: null }}
          meta={s.advances.length ? `${s.advances.length} advance${s.advances.length == 1 ? '' : 's'}` : 'No advance this month'} />
        <StatCard label="To recover from salary" caption="Advance b/f + this month" icon="register" tone={a.due > 0 ? 'warning' : 'success'} value={'₹' + fm(a.deduction)} trend={{ pct: null }}
          meta={a.opening > 0 ? `₹${fm(a.opening)} brought forward` : a.paid ? 'Recovered on pay day' : 'Nothing brought forward'} />
        <StatCard label="Salary this month" caption={a.paid ? 'Credited' : 'After advance recovery'} icon="badge" tone="brand" value={'₹' + fm(s.net)} trend={{ pct: null }}
          meta={`Monthly salary ₹${fm(e.monthly)}${a.paid ? '' : ' · not paid yet'}`} />
        <StatCard label="Advance balance" caption="Still to recover after this month" icon="clock" tone={a.closing > 0 ? 'danger' : 'success'} value={'₹' + fm(a.closing)} trend={{ pct: null }}
          meta={a.closing > 0 ? 'Carries to next month' : 'No advance outstanding'} />
      </Grid>

      <Card flush title="Advances taken this month" subtitle="Cash advances and advances given on trips">
        <DataTable rows={s.advances} rowKey={(x, i) => i} empty="No advance this month" columns={[
          { key: 'd', header: 'Date' }, { key: 't', header: 'Details' }, { key: 'a', header: 'Amount', num: true, render: x => fm(x.a) },
        ]} foot={s.advances.length ? [<b key="t">Total</b>, '', <b key="a">{fm(a.added)}</b>] : undefined} />
      </Card>

      <Card flush title="Past salaries and advances" subtitle={`Credited so far ₹${fm(s.credited)} · advances taken ₹${fm(s.totalAdvances)} · recovered ₹${fm(s.totalRecovered)}`}>
        <PayHistory e={e} />
      </Card>

      {loginRequired(D) && <ChangePassword />}

      <Card title="My profile & employment details">
        <KeyValueTable rows={[
          ['Name', e.name], ['Role', e.role], ['Designation', e.desig || '—'], ['Phone', e.phone || '—'], ['Date of joining', e.doj || '—'],
          ['ID', e.idt ? `${e.idt} ${mask(e.idn)}` : '—'], ['Address', e.addr || '—'], ['Monthly salary', '₹' + fm(e.monthly)], ['Annual salary', '₹' + fm(e.annual)],
          ...Object.entries(e.x || {}).map(([k, v]) => [k.replace(/_/g, ' '), String(v)]),
        ]} />
      </Card>
    </div>
  );
}
