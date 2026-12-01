/* Customers table and ledger (v8 cust, cu, ledger, addP). */
import { useState } from 'react';
import { Card, DataTable, Button, ConfirmButton, Toolbar, Input, CommitInput, SearchInput } from '@auralx/design-system';
import { useStore } from '../data/store.js';
import { useApp } from '../app/AppContext.js';
import { useScoped } from '../app/useScoped.js';
import { addCustomer, addLedgerPayment, bal, crOut, ledgerRows, fm, ld } from '../domain/index.js';
import { formValues } from '../components/common.jsx';

function Ledger({ c }) {
  const { D, commit } = useStore();
  const { run } = useApp();
  const rows = ledgerRows(D, c);
  const pay = e => { e.preventDefault(); const f = e.currentTarget; if (run(addLedgerPayment(D, c.id, formValues(f)))) f.reset(); };
  return (
    <Card id="ledger" title={`Ledger — ${c.name}`} subtitle={`Crates with this customer: ${fm(crOut(D, c.id))}`}>
      <form onSubmit={pay} className="ds-toolbar np" style={{ marginBottom: 'var(--space-3)' }}>
        <Input type="date" name="date" defaultValue={ld()} aria-label="Payment date" />
        <Input id="ledger-amount" type="number" step="any" name="amt" placeholder="Amount received" />
        <Input name="note" placeholder="Note" />
        <Button type="submit" variant="primary" icon="plus">Record payment</Button>
      </form>
      <DataTable rowKey={(r, i) => i} rows={[{ opening: true, r: +c.open || 0 }, ...rows]} columns={[
        { key: 'd', header: 'Date', render: r => r.opening ? '' : r.d },
        { key: 't', header: 'Details', render: r => r.opening ? 'Opening balance' : r.t },
        { key: 'dr', header: 'Debit', num: true, render: r => r.opening ? '' : fm(r.dr) },
        { key: 'cr', header: 'Credit', num: true, render: r => r.opening ? '' : fm(r.cr) },
        { key: 'r', header: 'Balance', num: true, render: r => fm(r.r) },
        { key: 'x', header: '', actions: true, render: r => r.id && <ConfirmButton label="Delete payment" onConfirm={() => { D.pay = D.pay.filter(p => p.id != r.id); commit(['pay']); }} /> },
      ]} />
    </Card>
  );
}

export function Customers() {
  const { D, commit } = useStore();
  const { L, toast, full } = useApp();
  const { view } = useScoped();
  const [sel, setSel] = useState('');
  const [name, setName] = useState('');
  const [q, setQ] = useState('');
  const c = D.cust.find(x => x.id == sel);
  const add = e => { e.preventDefault(); if (addCustomer(D, name)) { commit(['cust']); setName(''); toast('Customer added'); } else toast('Enter the customer name'); };
  const edit = (x, k) => v => { x[k] = v; commit(['cust']); };
  const ql = q.trim().toLowerCase();
  const list = view.cust.filter(x => !ql || x.name.toLowerCase().includes(ql) || String(x.mob || '').includes(ql));
  const inp = (k, type) => x => <CommitInput type={type} aria-label={k} value={x[k]} onCommit={edit(x, k)} />;
  return (
    <div className="app-section">
      <Card flush title={`${view.cust.length} customers`} actions={<>
        <SearchInput placeholder="Filter by name or phone" value={q} onChange={e => setQ(e.target.value)} />
        <form onSubmit={add} className="ds-toolbar">
          <Input id="new-customer" placeholder="Customer name" value={name} onChange={e => setName(e.target.value)} />
          <Button type="submit" variant="primary">{L('addCustBtn')}</Button>
        </form>
      </>}>
        <DataTable rows={list} empty="No customers match this filter." columns={[
          { key: 'name', header: 'Name', render: inp('name') }, { key: 'mob', header: 'Mobile', render: inp('mob') },
          { key: 'open', header: 'Opening bal.', render: inp('open', 'number') }, { key: 'due', header: 'Payment due', render: inp('due', 'date') },
          { key: 'bal', header: 'Balance', num: true, render: x => <b>{fm(bal(D, x))}</b> },
          { key: 'cr', header: 'Crates', num: true, render: x => fm(crOut(D, x.id)) },
          { key: 'a', header: '', actions: true, render: x => <>
            <Button size="sm" onClick={() => { setSel(x.id); setTimeout(() => document.getElementById('ledger')?.scrollIntoView({ behavior: 'smooth' }), 0); }}>Ledger</Button>
            {full && <ConfirmButton label={`Delete ${x.name}`} onConfirm={() => { D.cust = D.cust.filter(y => y.id != x.id); commit(['cust']); if (sel == x.id) setSel(''); }} />}
          </> },
        ]} />
      </Card>
      {c && <Ledger c={c} />}
    </div>
  );
}
