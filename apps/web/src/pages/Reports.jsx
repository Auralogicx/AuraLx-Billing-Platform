/* Tile reports (v8 report, outRep, expR): today / week / month sales, and outstanding balances. */
import { Card, DataTable, Button, Grid, StatCard, Toolbar } from '@auralx/design-system';
import { useStore } from '../data/store.js';
import { useApp } from '../app/AppContext.js';
import { useScoped } from '../app/useScoped.js';
import { repRange, salesReport, salesCsv, outstanding, isAdj, bal, custName, cloneBill, fm, ld, sum } from '../domain/index.js';
import { download, DueBadge } from '../components/common.jsx';

export const reportTitle = k => k == 'out' ? 'Outstanding balance report' : 'Sales report';

function Back({ children }) {
  const { go, L } = useApp();
  return <Toolbar className="np"><Button icon="arrowLeft" onClick={() => go('dash')}>{L('back').replace(/^←\s*/, '')}</Button><Button icon="print" onClick={() => print()}>{L('print')}</Button>{children}</Toolbar>;
}

function Outstanding() {
  const { D, ids } = useScoped();
  const { go, setFocusCustomer } = useApp();
  const t = ld(), cs = outstanding(D, t, ids), od = cs.filter(x => x.days !== null && x.days < 0);
  const last = (l, id) => l.filter(x => x.cust == id).map(x => x.date).sort().pop() || '—';
  return <>
    <Back />
    <Card title={`Outstanding balance · as of ${t}`}>
      <Grid variant="stats">
        <StatCard label="Total outstanding" value={'₹' + fm(sum(cs, x => x.b))} tone="warning" icon="cash" />
        <StatCard label="Customers" value={cs.length} tone="brand" icon="users" />
        <StatCard label="Overdue" value={'₹' + fm(sum(od, x => x.b))} tone="danger" icon="alert" />
        <StatCard label="No due date set" value={cs.filter(x => x.days === null).length} tone="violet" icon="calendar" />
      </Grid>
    </Card>
    <Card flush title="Customers with a balance">
      <DataTable rows={cs} rowKey={x => x.c.id} empty="No pending balances" columns={[
        { key: 'n', header: 'Customer', render: x => x.c.name }, { key: 'm', header: 'Phone', render: x => x.c.mob },
        { key: 'b', header: 'Balance ₹', num: true, render: x => <b>{fm(x.b)}</b> }, { key: 'd', header: 'Due date', render: x => x.c.due || '—' },
        { key: 's', header: 'Status', render: x => <DueBadge days={x.days} /> },
        { key: 'lb', header: 'Last bill', render: x => last(D.bills, x.c.id) }, { key: 'lp', header: 'Last payment', render: x => last(D.pay.filter(p => !isAdj(p)), x.c.id) },
        { key: 'a', header: '', actions: true, className: 'np', render: x => <Button size="sm" onClick={() => { setFocusCustomer(x.c.id); go('dash'); }}>Open</Button> },
      ]} />
    </Card>
  </>;
}

export function Reports() {
  const { D, view } = useScoped();
  const { route, L, setDraft, go } = useApp();
  if (route.sub == 'out') return <div className="app-section"><Outstanding /></div>;
  const [f, e, title] = repRange(route.sub || 'today'), r = salesReport(view, f, e), T = r.totals;
  return (
    <div className="app-section">
      <Back><Button icon="download" onClick={() => download(`sales-${f}-to-${e}.csv`, salesCsv(D, f, e))}>{L('csv')}</Button></Back>
      <Card title={title}>
        <Grid>
          <StatCard label="Sales" value={'₹' + fm(T.sales)} tone="brand" />
          <StatCard label="Weight sold" value={fm(T.kg) + ' kg'} tone="teal" />
          <StatCard label="Crates" value={fm(T.crates)} tone="violet" />
          <StatCard label="Bills" value={T.count} tone="warning" />
          <StatCard label="Collected on sales" value={'₹' + fm(T.collected)} tone="success" />
          <StatCard label="Credit given" value={'₹' + fm(T.credit)} tone="danger" />
          <StatCard label="Previous balance collected" value={'₹' + fm(T.prev)} tone="success" />
          <StatCard label="Total received" value={'₹' + fm(T.received)} tone="brand" />
        </Grid>
      </Card>
      <Card flush title="By customer">
        <DataTable rows={r.byCustomer} empty="No sales in this period" columns={[
          { key: 'c', header: 'Customer', render: x => custName(D, x.id) }, { key: 'n', header: 'Bills', num: true },
          { key: 'cr', header: 'Crates', num: true, render: x => fm(x.cr) }, { key: 'kg', header: 'KG', num: true, render: x => fm(x.kg) },
          { key: 'am', header: 'Sales ₹', num: true, render: x => fm(x.am) }, { key: 'pd', header: 'Paid ₹', num: true, render: x => fm(x.pd) },
          { key: 'b', header: 'Balance now', num: true, render: x => { const c = D.cust.find(c => c.id == x.id); return c ? fm(bal(D, c)) : '—'; } },
        ]} />
      </Card>
      <Card flush title="Bills">
        <DataTable rows={r.bills} empty="No bills in this period" columns={[
          { key: 'date', header: 'Date' }, { key: 'no', header: 'Bill' }, { key: 'c', header: 'Customer', render: b => custName(D, b.cust) },
          { key: 'cr', header: 'Crates', num: true, render: b => fm(b.cr) }, { key: 'kg', header: 'KG', num: true, render: b => fm(b.kg) },
          { key: 'am', header: 'Amount', num: true, render: b => fm(b.billed) }, { key: 'pd', header: 'Paid', num: true, render: b => fm(b.paid) },
          { key: 'bal', header: 'Balance', num: true, render: b => fm(b.bal) },
          { key: 'a', header: '', actions: true, className: 'np', render: b => <Button size="sm" onClick={() => { setDraft(cloneBill(b)); go('bill'); }}>Open</Button> },
        ]} />
      </Card>
      {r.payments.length > 0 && <Card flush title="Payments received">
        <DataTable rows={r.payments} columns={[
          { key: 'date', header: 'Date' }, { key: 'c', header: 'Customer', render: p => custName(D, p.cust) },
          { key: 'amt', header: 'Amount', num: true, render: p => fm(p.amt) }, { key: 'note', header: 'Note' },
        ]} />
      </Card>}
    </div>
  );
}
