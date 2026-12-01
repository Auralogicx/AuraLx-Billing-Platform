/* Bills list (v8 bills, payCard, savePay, eb, db_, exp). */
import { useRef, useState } from 'react';
import { Card, DataTable, SearchInput, Button, ConfirmButton, Toolbar, Modal, Input, Field, Badge } from '@auralx/design-system';
import { useStore } from '../data/store.js';
import { useApp } from '../app/AppContext.js';
import { useScoped } from '../app/useScoped.js';
import { searchBills, canEdit, receiveBillPayment, deleteBill, cloneBill, billsCsv, custName, custMob, fm } from '../domain/index.js';
import { download } from '../components/common.jsx';

function ReceivePayment({ b, onClose }) {
  const { D } = useStore();
  const { U, L, run } = useApp();
  const amt = useRef(), note = useRef();
  const due = b.billed - b.paid;
  const save = () => { if (run(receiveBillPayment(D, U, b.id, amt.current.value, note.current.value))) onClose(); };
  return (
    <Modal open title={`Receive payment · bill ${b.no}`} onClose={onClose}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" icon="check" onClick={save}>Save payment</Button></>}>
      <p className="app-hint">{custName(D, b.cust)} · bill amount ₹{fm(b.billed)} · paid ₹{fm(b.paid)} · <b>yet to collect ₹{fm(due)}</b></p>
      {(b.pl || []).length > 0 && <p className="app-hint">Earlier payments on this bill: {b.pl.map(p => '₹' + fm(p.amt) + ' (' + p.at + ')').join(', ')}</p>}
      <Field label="Amount received">
        <Toolbar><Input id="pay-amount" ref={amt} type="number" step="any" style={{ flex: 1 }} onKeyDown={e => e.key == 'Enter' && save()} />
          <Button onClick={() => { amt.current.value = Math.max(due, 0); }}>{L('fullBal')}</Button></Toolbar>
      </Field>
      <Field label="Note (optional)"><Input id="pay-note" ref={note} /></Field>
    </Modal>
  );
}

export function Bills() {
  const { D, commit } = useStore();
  const { U, full, L, setDraft, go } = useApp();
  const [q, setQ] = useState('');
  const [paying, setPaying] = useState('');
  const { own } = useScoped();
  const list = searchBills(D, q, own ? (U ? U.name : null) : undefined);
  const open = (b, print) => { setDraft(cloneBill(b)); go('bill', print ? 'print' : ''); };
  const pb = D.bills.find(b => b.id == paying);

  const cols = [
    { key: 'no', header: 'No', render: b => <b>{b.no}</b> }, { key: 'date', header: 'Date' },
    { key: 'cust', header: 'Customer', render: b => custName(D, b.cust) }, { key: 'mob', header: 'Phone', render: b => custMob(D, b.cust) },
    { key: 'kg', header: 'Kg', num: true, render: b => fm(b.kg) }, { key: 'billed', header: 'Amount', num: true, render: b => fm(b.billed) },
    { key: 'paid', header: 'Paid', num: true, render: b => fm(b.paid) },
    { key: 'tc', header: 'To collect', num: true, render: b => { const tc = b.billed - b.paid; return <span className={tc > 0.005 ? 'ds-text-warning' : undefined}>{fm(Math.max(tc, 0))}</span>; } },
    { key: 'bal', header: 'Balance', num: true, render: b => fm(b.bal) },
    full && { key: 'by', header: 'By', render: b => b.by || '' },
    { key: 'a', header: '', actions: true, render: b => { const ce = canEdit(D, U, b), tc = b.billed - b.paid; return <>
      {ce ? <>
        <Button size="sm" icon="edit" onClick={() => open(b)}>Edit</Button>
        {tc > 0.005 && <Button size="sm" icon="wallet" onClick={() => setPaying(b.id)}>Receive payment</Button>}
      </> : <Badge plain>Locked</Badge>}
      <Button size="sm" icon="print" label={`Print bill ${b.no}`} onClick={() => open(b, true)} />
      {full && <ConfirmButton label={`Delete bill ${b.no}`} onConfirm={() => commit(deleteBill(D, b.id))} />}
    </>; } },
  ];

  return (
    <div className="app-section">
      <Card flush title={`${list.length} bill${list.length == 1 ? '' : 's'}`} subtitle={own ? 'You can edit your own bills and receive payments on them until the end of the day. After that they are locked.' : undefined}
        actions={<>
          <SearchInput id="bills-search" placeholder="Search no / date / customer / phone" value={q} onChange={e => setQ(e.target.value)} />
          {full && <Button icon="download" onClick={() => download('bills.csv', billsCsv(D))}>{L('csv')}</Button>}
        </>}>
        <DataTable columns={cols} rows={list.slice(0, 200)} empty={q ? `No bills match “${q}”.` : 'No bills yet. Create one from New Bill.'} />
      </Card>
      {pb && <ReceivePayment b={pb} onClose={() => setPaying('')} />}
    </div>
  );
}
