/* Stock (v8 stock, sOv, sIn, sOut, outTrip): overview, inward purchases + suppliers, outward sales. */
import { useRef, useState } from 'react';
import { Card, DataTable, Button, ConfirmButton, Tabs, TabPanel, Grid, TextField, Field, Select, Input, CommitInput, Toolbar, Badge } from '@auralx/design-system';
import { useStore } from '../data/store.js';
import { useApp } from '../app/AppContext.js';
import {
  stockIn, sold, stk, sbal, addProduct, addInward, deleteInward, addSupplierPayment, supplierLedger, salesLines, salesByProduct, stockLedger,
  emptyCratesInStore, totalPayable, purchaseTotal, purchaseBalance, productTypes, productOptions, prodName, routeName, tripFromForm, blankTrip, inwardRows, custName, fm, ld, r2,
} from '../domain/index.js';
import { formValues } from '../components/common.jsx';
import { TripFields, TripTable, tripColumns, ProductDatalists } from '../components/Trips.jsx';
import { OutwardRegister } from './OutwardRegister.jsx';

const TABS = [{ value: 'overview', label: 'Overview' }, { value: 'inward', label: 'Inward stock' }, { value: 'outward', label: 'Outward (sales) stock' }];

function Overview() {
  const { D, commit } = useStore();
  const { toast } = useApp();
  const [t, setT] = useState(''), [n, setN] = useState('');
  const edit = (p, k) => v => { p[k] = v.trim(); commit(['prod']); };
  const add = e => { e.preventDefault(); if (addProduct(D, n, t)) { commit(['prod']); setN(''); setT(''); } else toast('Enter the product name'); };
  return (
    <Card flush title="Stock overview" subtitle={<>Empty crates in store: <b>{fm(emptyCratesInStore(D))}</b> · Payable to suppliers: <b>₹{fm(totalPayable(D))}</b></>}
      actions={<form onSubmit={add} className="ds-toolbar">
        <Input list="dl-ptype" placeholder="Type (Banana…)" value={t} onChange={e => setT(e.target.value)} />
        <Input id="new-product" placeholder="New product name" value={n} onChange={e => setN(e.target.value)} />
        <Button type="submit" icon="plus">Product</Button>
      </form>}>
      <DataTable rows={D.prod} columns={[
        { key: 'type', header: 'Product type', render: p => <CommitInput list="dl-ptype" aria-label="Product type" value={p.type || ''} onCommit={edit(p, 'type')} /> },
        { key: 'name', header: 'Product name', render: p => <CommitInput aria-label="Product name" value={p.name} onCommit={edit(p, 'name')} /> },
        { key: 'low', header: 'Alert below kg', render: p => <CommitInput type="number" min="0" step="any" aria-label={`Low-stock alert for ${p.name}`} placeholder="Not set" value={p.low || ''} onCommit={v => { p.low = Math.max(0, +v || 0); commit(['prod']); }} /> },
        { key: 'in', header: 'Inward kg', num: true, render: p => fm(stockIn(D, p.id)) },
        { key: 'out', header: 'Outward kg', num: true, render: p => fm(sold(D, p.id)) },
        { key: 'av', header: 'Available kg', num: true, render: p => <b className={stk(D, p.id) < 0 ? 'ds-text-danger' : p.low > 0 && stk(D, p.id) < p.low ? 'ds-text-warning' : undefined}>{fm(stk(D, p.id))}</b> },
        { key: 'x', header: '', actions: true, render: p => <ConfirmButton label={`Delete ${p.name}`} onConfirm={() => { D.prod = D.prod.filter(x => x.id != p.id); commit(['prod']); }} /> },
      ]} />
    </Card>
  );
}

function Inward() {
  const { D, commit } = useStore();
  const { run, L } = useApp();
  const form = useRef();
  const [tot, setTot] = useState({ t: 0, b: 0 });
  const [sup, setSup] = useState('');
  const [trip, setTrip] = useState(blankTrip);
  const [f, setF] = useState({ from: '', to: '', route: '' });
  const onInput = e => {
    const v = formValues(form.current), t = purchaseTotal(D, v.kg, v.rate);
    setTot({ t, b: purchaseBalance(D, t, v.paid) });
    if (e.target.name == 'supplier') {
      const s = D.sup.find(s => s.name.toLowerCase() == e.target.value.trim().toLowerCase());
      if (s) { form.current.phone.value = s.phone || ''; form.current.addr.value = s.addr || ''; }
    }
  };
  const save = e => {
    e.preventDefault();
    const v = formValues(form.current), res = addInward(D, v, tripFromForm('in', trip));
    if (run(res)) { setSup(res.supplier); form.current.reset(); setTot({ t: 0, b: 0 }); setTrip(blankTrip()); }
  };
  const sp = D.sup.find(s => s.id == sup);
  const reg = inwardRows(D, f).slice(0, 200);
  const routes = (D.cfg.routes || []).map(r => ({ value: r.id, label: r.name }));
  const pay = e => { e.preventDefault(); const f = e.currentTarget; if (run(addSupplierPayment(D, sp.id, formValues(f)))) f.reset(); };
  return <>
    <Card title="Add inward stock (purchase)">
      <form ref={form} onSubmit={save} onInput={onInput}>
        <Grid variant="form">
          <TextField name="date" label="Date" type="date" defaultValue={ld()} />
          <TextField name="type" label="Product type" list="dl-ptype" placeholder="Banana, Papaya…" />
          <TextField name="name" label="Product name" list="dl-pname" placeholder="Small Banana…" />
          <TextField name="kg" label="KGs" type="number" step="any" />
          <TextField name="crates" label="Crates" type="number" />
          <TextField name="rate" label="Purchase price / kg" type="number" step="any" />
          <TextField name="supplier" label="Supplier name" list="dl-sup" />
          <Field label="Route"><Select name="route" placeholder="— select —" options={(D.cfg.routes || []).map(r => ({ value: r.id, label: r.name }))} /></Field>
          <TextField name="phone" label="Phone number" />
          <TextField name="addr" label="Address" />
          <TextField name="paid" label="Amount paid" type="number" step="any" />
        </Grid>
        <TripFields value={trip} onChange={setTrip} />
        <Toolbar style={{ marginTop: 'var(--space-3)' }}>
          <span>Total purchase amount: <b>₹{fm(tot.t)}</b> · Balance to be paid: <b>₹{fm(tot.b)}</b></span>
          <Button type="submit" variant="primary" icon="check">{L('saveInw')}</Button>
        </Toolbar>
      </form>
    </Card>
    <Card flush title="Suppliers & payables">
      <DataTable rows={D.sup} empty="No suppliers yet" columns={[
        { key: 'name', header: 'Supplier' }, { key: 'phone', header: 'Phone' }, { key: 'addr', header: 'Address' },
        { key: 'b', header: 'Balance to pay', num: true, render: s => <b>₹{fm(sbal(D, s))}</b> },
        { key: 'a', header: '', actions: true, render: s => <Button size="sm" onClick={() => setSup(s.id)}>Ledger</Button> },
      ]} />
    </Card>
    {sp && <Card title={`Supplier ledger — ${sp.name}`}>
      <form onSubmit={pay} className="ds-toolbar" style={{ marginBottom: 'var(--space-3)' }}>
        <Input type="date" name="date" defaultValue={ld()} aria-label="Payment date" />
        <Input type="number" step="any" name="amt" placeholder="Amount paid to supplier" />
        <Input name="note" placeholder="Note" />
        <Button type="submit" variant="primary">Record payment</Button>
      </form>
      <DataTable rows={supplierLedger(D, sp)} rowKey={(r, i) => i} columns={[
        { key: 'd', header: 'Date' }, { key: 't', header: 'Details' }, { key: 'dr', header: 'Purchase', num: true, render: r => fm(r.dr) },
        { key: 'cr', header: 'Paid', num: true, render: r => fm(r.cr) }, { key: 'r', header: 'Balance', num: true, render: r => fm(r.r) },
        { key: 'x', header: '', actions: true, render: r => r.id && <ConfirmButton onConfirm={() => { D.spay = D.spay.filter(p => p.id != r.id); commit(['spay']); }} /> },
      ]} />
    </Card>}
    <Card flush title="Inward register" actions={<>
      <Input type="date" aria-label="From date" value={f.from} onChange={e => setF({ ...f, from: e.target.value })} />
      <Input type="date" aria-label="To date" value={f.to} onChange={e => setF({ ...f, to: e.target.value })} />
      <Select aria-label="Filter by route" value={f.route} onChange={e => setF({ ...f, route: e.target.value })} placeholder="All routes" options={routes} />
      {(f.from || f.to || f.route) && <Button variant="ghost" onClick={() => setF({ from: '', to: '', route: '' })}>Clear filters</Button>}
    </>}>
      <DataTable rows={reg} empty={f.from || f.to || f.route ? 'No inward stock for these filters' : 'No inward stock yet'}
        foot={[<b key="t">Total ({reg.length})</b>, '', '', fm(reg.reduce((a, i) => a + (+i.kg || 0), 0)), fm(reg.reduce((a, i) => a + (+i.cr || 0), 0)), '', '', fm(reg.reduce((a, i) => a + (+i.total || 0), 0)), fm(reg.reduce((a, i) => a + (+i.paid || 0), 0)), fm(reg.reduce((a, i) => a + (+i.total || 0) - (+i.paid || 0), 0)), ...Array(10).fill(''), '']} columns={[
        { key: 'date', header: 'Date' }, { key: 'p', header: 'Product', render: i => prodName(D, i.prod) || '?' },
        { key: 'rt', header: 'Route', render: i => routeName(D.cfg, i.route) || '—' },
        { key: 'kg', header: 'KG', num: true, render: i => fm(i.kg) }, { key: 'cr', header: 'Crates', num: true, render: i => fm(i.cr) },
        { key: 's', header: 'Supplier', render: i => (D.sup.find(s => s.id == i.sup) || {}).name || i.note || '' },
        { key: 'rate', header: '₹/kg', num: true, render: i => fm(i.rate) }, { key: 'total', header: 'Total', num: true, render: i => fm(i.total) },
        { key: 'paid', header: 'Paid', num: true, render: i => fm(i.paid) }, { key: 'bal', header: 'Balance', num: true, render: i => fm(purchaseBalance(D, i.total, i.paid)) },
        ...tripColumns(i => D.trip.find(x => x.link == i.id), D.cfg),
        { key: 'x', header: '', actions: true, render: i => <ConfirmButton onConfirm={() => commit(deleteInward(D, i.id))} /> },
      ]} />
    </Card>
    {D.trip.some(t => t.dir == 'in' && !t.link) && <TripTable dir="in" unlinked />}
  </>;
}

function Outward() {
  const { D } = useStore();
  const [pid, setPid] = useState(D.prod[0]?.id || '');
  const fl = salesLines(D);
  return <>
    <OutwardRegister embedded />
    <Card flush title="Outward (sales) summary" subtitle="Outward stock is recorded automatically whenever a bill is saved.">
      <DataTable rows={salesByProduct(D)} rowKey={x => x.p.id} columns={[
        { key: 'p', header: 'Product', render: x => prodName(D, x.p.id) },
        { key: 'cr', header: 'Crates sold', num: true, render: x => fm(x.crates) }, { key: 'kg', header: 'KG sold', num: true, render: x => fm(x.kg) },
        { key: 'am', header: 'Sales ₹', num: true, render: x => fm(x.amt) }, { key: 'avg', header: 'Avg ₹/kg', num: true, render: x => fm(x.avg) },
      ]} />
    </Card>
    <Card flush title="Stock ledger" actions={<>
      <Select aria-label="Product" value={pid} onChange={e => setPid(e.target.value)} options={productOptions(D)} />
      <Badge tone={stk(D, pid) < 0 ? 'danger' : 'info'}>Available {fm(stk(D, pid))} kg</Badge>
    </>}>
      <DataTable rows={stockLedger(D, pid)} rowKey={(r, i) => i} empty="No movement yet" columns={[
        { key: 'd', header: 'Date' }, { key: 't', header: 'Details' }, { key: 'i', header: 'In kg', num: true, render: r => fm(r.i) },
        { key: 'o', header: 'Out kg', num: true, render: r => fm(r.o) }, { key: 'r', header: 'Balance kg', num: true, render: r => fm(r.r) },
      ]} />
    </Card>
    <SalesRegister lines={fl.slice(0, 150)} />
    {D.trip.some(t => t.dir == 'out' && !D.out.some(o => o.id == t.link)) && <TripTable dir="out" title="Other outward trips (not linked to an outward entry)" />}
  </>;
}

/** Sales line register, shared with Sales & Transport. */
export function SalesRegister({ lines, title = 'Sales register' }) {
  const { D } = useStore();
  return (
    <Card flush title={title}>
      <DataTable rows={lines} rowKey={(x, i) => x.b.id + i} empty="No sales yet" columns={[
        { key: 'd', header: 'Date', render: x => x.b.date }, { key: 'no', header: 'Bill', render: x => x.b.no },
        { key: 'c', header: 'Customer', render: x => custName(D, x.b.cust) }, { key: 'p', header: 'Product', render: x => prodName(D, x.r.item) || '?' },
        { key: 'cr', header: 'Crates', num: true, render: x => fm(x.r.cr) }, { key: 'kg', header: 'KG', num: true, render: x => fm(x.r.nw) },
        { key: 'rt', header: 'Rate', num: true, render: x => fm(x.r.rt) }, { key: 'am', header: 'Amount', num: true, render: x => fm(x.r.am) },
      ]} />
    </Card>
  );
}

export function Stock() {
  const { route, go } = useApp();
  const tab = TABS.some(t => t.value == route.sub) ? route.sub : 'overview';
  return (
    <div className="app-section">
      <ProductDatalists />
      <Tabs label="Stock sections" idPrefix="stock" items={TABS} value={tab} onChange={v => go('stock', v)} />
      <TabPanel idPrefix="stock" value={tab} active className="app-section">
        {tab == 'overview' && <Overview />}
        {tab == 'inward' && <Inward />}
        {tab == 'outward' && <Outward />}
      </TabPanel>
    </div>
  );
}
