/* Dashboard "Consolidated payment summary": statement, due date, partial payment, ledger (v8 dsum, addDP, setDue, prt). */
import { useEffect, useRef, useState } from 'react';
import { Card, SearchInput, Button, Field, Input, KeyValueTable, DataTable, EmptyState, Toolbar } from '@auralx/design-system';
import { useStore } from '../data/store.js';
import { useScoped } from '../app/useScoped.js';
import { useApp } from '../app/AppContext.js';
import { customerSummary, ledgerRows, searchCustomers, addCustomerPayment, ld, fm } from '../domain/index.js';
import { printWith } from './common.jsx';

export function CustomerPicker({ onPick, placeholder = 'Search customer by name or phone (+91…)', id }) {
  const { D } = useStore();
  const [q, setQ] = useState('');
  const hits = searchCustomers(D, q);
  return (
    <div>
      <SearchInput id={id} placeholder={placeholder} value={q} onChange={e => setQ(e.target.value)} />
      {q.trim() && <div className="app-pick">
        {hits.length ? hits.map(c => <Button key={c.id} size="sm" onClick={() => { onPick(c.id); setQ(''); }}>{c.name}{c.mob ? ' · ' + c.mob : ''}</Button>)
          : <span className="app-hint">No customer matches “{q}”.</span>}
      </div>}
    </div>
  );
}

/**
 * Dashboard "Consolidated payment summary". Minimised to the search box until a customer name or phone number is typed:
 * a match opens the summary (statement, due date, partial payment, ledger), no match says so, clearing the box minimises it.
 * focusCustomer (set by "Pay" in the collection list or a report) fills the search with that customer.
 */
export function CustomerStatement() {
  const { D, commit } = useStore();
  const { view } = useScoped();
  const { focusCustomer, setFocusCustomer, L, run } = useApp();
  const amt = useRef();
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState('');
  const t = ld();

  useEffect(() => {
    if (!focusCustomer) return;
    const f = D.cust.find(x => x.id == focusCustomer);
    if (f) { setQ(f.name); setPicked(f.id); }
    setFocusCustomer('');
  }, [focusCustomer]);   // eslint-disable-line react-hooks/exhaustive-deps

  const typed = q.trim() !== '';
  const hits = typed ? searchCustomers(view, q) : [];
  const c = typed ? (hits.find(h => h.id == picked) || hits[0]) : null;
  const type = v => { setQ(v); setPicked(''); };

  const search = (
    <div className="np">
      <SearchInput id="statement-search" placeholder="Type a customer name or phone number" aria-label="Search customer by name or phone number" value={q} onChange={e => type(e.target.value)} />
      {hits.length > 1 && <div className="app-pick" role="group" aria-label="Matching customers">
        {hits.map(h => <Button key={h.id} size="sm" variant={h.id == c.id ? 'primary' : 'secondary'} onClick={() => setPicked(h.id)}>{h.name}{h.mob ? ' · ' + h.mob : ''}</Button>)}
      </div>}
    </div>
  );
  const card = children => <Card id="statement" title={<span className="np">Consolidated payment summary</span>}
    subtitle={!typed ? 'Type a customer name or phone number to see their summary.' : undefined}
    actions={typed ? <Button size="sm" variant="ghost" icon="x" onClick={() => type('')}>Clear</Button> : undefined}>{search}{children}</Card>;

  if (!typed) return card(null);
  if (!c) return card(<div id="statement-empty"><EmptyState icon="search" title="Data not found">Data not found for the given name or number. Check it and try again.</EmptyState></div>);

  const s = customerSummary(D, c), rows = ledgerRows(D, c), co = D.cfg.co;
  const setDue = v => { c.due = v; commit(['cust']); };
  const pay = e => {
    e.preventDefault();
    const f = e.currentTarget, v = Object.fromEntries(new FormData(f));
    if (run(addCustomerPayment(D, c.id, v))) f.reset();
  };
  return card(<>
      <div className="print-only"><h2>{co.name}</h2><p>{co.addr} · {co.mob}</p><h3>Customer statement — {t}</h3></div>
      <div className="app-split" style={{ marginTop: 'var(--space-4)' }}>
        <div>
          <Toolbar style={{ marginBottom: 'var(--space-2)' }}><b style={{ fontSize: 'var(--font-size-lg)' }}>{c.name}</b>{c.mob && <span className="ds-muted">{c.mob}</span>}</Toolbar>
          <KeyValueTable rows={[
            ['Opening balance', '₹' + fm(c.open)],
            [`Total billed (${s.bills.length} bills)`, '₹' + fm(s.billed)],
            ['Paid with bills', '₹' + fm(s.paidWithBills)],
            ['Payments received later', '₹' + fm(s.paidLater)],
            s.adjustments ? ['Balance adjustments', (s.adjustments > 0 ? '− ' : '+ ') + '₹' + fm(Math.abs(s.adjustments))] : null,
            [<b key="l">Total payment made</b>, <b key="v">₹{fm(s.paidWithBills + s.paidLater)}</b>, 'success'],
            [<b key="l">Remaining balance</b>, <b key="v">₹{fm(s.balance)}</b>, s.balance > 0.5 ? 'danger' : 'success'],
            ['Payment due date', c.due || '—'],
            ['Crates with customer', fm(s.crates)],
          ]} />
          <div className="np" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)', marginTop: 'var(--space-4)' }}>
            <Field label="Change payment due date"><Input type="date" value={c.due || ''} onChange={e => setDue(e.target.value)} /></Field>
            <form onSubmit={pay} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
              <h3 className="ds-overline">Add partial payment</h3>
              <Toolbar>
                <Input type="date" name="date" defaultValue={t} aria-label="Payment date" />
                <Input id="dash-pay-amount" ref={amt} type="number" step="any" name="amt" placeholder="Amount received" style={{ width: 150 }} />
                <Button onClick={() => { amt.current.value = Math.max(s.balance, 0); }}>{L('fullBal')}</Button>
              </Toolbar>
              <Input name="note" placeholder="Note (optional)" />
              <Toolbar>
                <Button type="submit" variant="primary" icon="plus">{L('addPay')}</Button>
                <Button icon="print" onClick={() => printWith('print-statement')}>{L('printSum')}</Button>
              </Toolbar>
            </form>
          </div>
        </div>
        <div>
          <h3 className="ds-overline" style={{ marginBottom: 'var(--space-2)' }}>Ledger</h3>
          <DataTable scroll rows={rows} rowKey={(r, i) => i} empty="No transactions yet" columns={[
            { key: 'd', header: 'Date' }, { key: 't', header: 'Details' },
            { key: 'dr', header: 'Debit', num: true, render: r => fm(r.dr) }, { key: 'cr', header: 'Credit', num: true, render: r => fm(r.cr) },
            { key: 'r', header: 'Balance', num: true, render: r => fm(r.r) },
          ]} />
        </div>
      </div>
  </>);
}
