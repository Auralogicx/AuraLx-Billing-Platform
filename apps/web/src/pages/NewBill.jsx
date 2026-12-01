/* New / edit bill (v8 bill, hs, upd, oo, csum, addC, saveBill, useDisc). Layout comes from cfg.hdr / cfg.cols / cfg.foot. */
import { useEffect, useState } from 'react';
import { Button, Card, Input, Select, Toolbar, Spacer, KeyValueTable, Badge } from '@auralx/design-system';
import { useStore } from '../data/store.js';
import { useApp } from '../app/AppContext.js';
import {
  calc, newBill, newRow, saveBill, setBillCustomer, balanceHint, applyBalanceAsDiscount, autoOutward, addCustomer,
  billOutwardOptions, customerSummary, prodName, fm, r2,
} from '../domain/index.js';
import { CustomerPicker } from '../components/CustomerStatement.jsx';

function SidePanel({ B, onUse }) {
  const { D } = useStore();
  const { L } = useApp();
  const [pick, setPick] = useState('');
  const [open, setOpen] = useState(false);
  const c = D.cust.find(x => x.id == (pick || B.cust));
  const body = () => {
    if (!c) return <p className="app-hint">Search or select a customer to see their payment summary.</p>;
    const s = customerSummary(D, c), saved = D.bills.some(b => b.id == B.id), after = saved ? s.balance : s.balance + (B.billed || 0) - (B.paid || 0), other = c.id != B.cust;
    return <>
      <Toolbar style={{ marginBottom: 'var(--space-2)' }}>
        <div style={{ flex: 1, minWidth: 0 }}><b>{c.name}</b>{c.mob && <span className="ds-muted"> {c.mob}</span>}</div>
        {other && <Button size="sm" variant="primary" onClick={() => { onUse(c.id); setPick(''); }}>Use for this bill</Button>}
        <Button size="sm" variant="ghost" icon={open ? 'arrowUp' : 'chevronDown'} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? L('hide') : L('det')}</Button>
      </Toolbar>
      <KeyValueTable rows={[
        [<b key="a">Total payment made</b>, <b key="b">₹{fm(s.paidWithBills + s.paidLater)}</b>, 'success'],
        [<b key="a">Remaining balance to pay</b>, <b key="b">₹{fm(s.balance)}</b>, s.balance > 0.5 ? 'danger' : 'success'],
        !other && [<b key="a">Balance after this bill</b>, <b key="b">₹{fm(after)}</b>, after > 0.5 ? 'warning' : 'success'],
      ]} />
      {open && <>
        <div style={{ marginTop: 'var(--space-3)' }}><KeyValueTable rows={[
          ['Opening balance', '₹' + fm(c.open)], [`Total billed (${s.bills.length} bills)`, '₹' + fm(s.billed)],
          ['Paid with bills', '₹' + fm(s.paidWithBills)], ['Payments received later', '₹' + fm(s.paidLater)],
          s.adjustments ? ['Balance adjustments', (s.adjustments > 0 ? '− ' : '+ ') + '₹' + fm(Math.abs(s.adjustments))] : null,
          c.due ? ['Payment due date', c.due] : null, ['Crates with customer', fm(s.crates)],
        ]} /></div>
        <h3 className="ds-overline" style={{ margin: 'var(--space-3) 0 var(--space-1)' }}>Recent bills</h3>
        <KeyValueTable rows={s.bills.slice().sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 8).map(b =>
          [<span key="n">#{b.no}<br /><small className="ds-muted">{b.date}</small></span>, <span key="v">₹{fm(b.billed)}<br /><small className="ds-muted">{fm(b.paid)} paid</small></span>])} />
        {!s.bills.length && <p className="app-hint">No bills yet</p>}
      </>}
    </>;
  };
  return <>
    <Card><CustomerPicker id="bill-side-search" placeholder="Search customer name / phone (+91…)" onPick={setPick} /></Card>
    <Card title="Consolidated payment summary">{body()}</Card>
  </>;
}

export function NewBill() {
  const { D, commit } = useStore();
  const { U, draft: B, setDraft, touchDraft, L, toast, run, route, go } = useApp();
  const [newName, setNewName] = useState('');
  const C = D.cfg, co = C.co;
  autoOutward(D, U, B);
  calc(D, B);

  useEffect(() => {
    if (route.sub != 'print') return;
    const id = setTimeout(() => { print(); history.replaceState(null, '', '#/new-bill'); }, 300);
    return () => clearTimeout(id);
  }, [route.sub]);

  const editing = D.bills.some(b => b.id == B.id);
  const set = (path, v) => {
    const p = path.split('.'), k = p.pop();
    let o = B; p.forEach(x => o = o[x] ??= {});
    o[k] = v;
    calc(D, B); touchDraft();
  };
  const setCust = id => { setBillCustomer(D, B, id); touchDraft(); };

  const save = withPrint => {
    const res = saveBill(D, U, B);
    if (res.error) { toast(res.error); touchDraft(); return; }
    commit(res.keys); toast(res.message);
    if (withPrint) setTimeout(() => { print(); setDraft(newBill(D)); }, 150);
    else setDraft(newBill(D));
  };
  const addCust = () => {
    const c = addCustomer(D, newName);
    if (!c) return toast('Enter the new customer name');
    B.cust = c.id; B.f.old = 0; commit(['cust']); setNewName(''); touchDraft();
  };

  const headerField = h => {
    const bind = ['no', 'date', 'cust'].includes(h.id) ? h.id : 'h.' + h.id;
    const v = h.id == 'no' ? B.no : h.id == 'date' ? B.date : h.id == 'cust' ? B.cust : B.h[h.id] ?? '';
    return <div key={h.id}><label htmlFor={'bh-' + h.id}>{h.label}</label>
      {h.id == 'cust'
        ? <select id="bh-cust" value={v} onChange={e => setCust(e.target.value)}><option value="">— select —</option>{D.cust.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        : <input id={'bh-' + h.id} type={h.t == 'date' ? 'date' : 'text'} value={v} onChange={e => set(bind, e.target.value)} />}
    </div>;
  };
  const cell = (r, i, c) => {
    if (c.t == 'f') return <td key={c.id} className="is-calc">{fm(r[c.id])}</td>;
    if (c.t == 'prod') return <td key={c.id}><select aria-label={`${c.label} row ${i + 1}`} value={r[c.id] ?? ''} onChange={e => set(`rows.${i}.${c.id}`, e.target.value)}>
      <option value="">— select item —</option>{D.prod.map(p => <option key={p.id} value={p.id}>{prodName(D, p.id)}</option>)}</select></td>;
    return <td key={c.id}><input aria-label={`${c.label} row ${i + 1}`} data-cell={`${i}.${c.id}`} type={c.t == 'num' ? 'number' : 'text'} inputMode={c.t == 'num' ? 'decimal' : undefined} step="any" value={r[c.id] ?? ''} onChange={e => set(`rows.${i}.${c.id}`, e.target.value)} /></td>;
  };
  const hint = balanceHint(B);
  const outs = billOutwardOptions(D, B.out);

  return (
    <div className="app-section">
      <Toolbar className="np">
        <Button variant="primary" icon="check" onClick={() => save(false)}>{L('saveBill')}</Button>
        <Button icon="print" onClick={() => save(true)}>{L('savePrint')}</Button>
        <Button icon="plus" onClick={() => { B.rows.push(newRow(D)); touchDraft(); }}>{L('addRow')}</Button>
        <Button variant="ghost" onClick={() => setDraft(newBill(D))}>{editing ? 'Cancel edit' : L('clear')}</Button>
        <Select id="bill-outward" aria-label="Outward entry (route) or in-store sale this bill belongs to" invalid={!B.out} value={B.out || ''}
          onChange={e => { B.out = e.target.value; touchDraft(); }} style={{ maxWidth: 340 }}>
          <option value="">Select outward entry (required)</option>
          <option value="store">In-store / warehouse sale</option>
          {outs.map(o => <option key={o.id} value={o.id}>{o.no} · {o.date} · {prodName(D, o.prod)} · {o.vno} · {o.sales}</option>)}
        </Select>
        {editing && <Badge tone="info">Editing bill #{B.no}</Badge>}
        <Spacer />
        <Input id="bill-new-customer" placeholder="New customer name" value={newName} onChange={e => setNewName(e.target.value)} onKeyDown={e => e.key == 'Enter' && addCust()} />
        <Button icon="plus" onClick={addCust}>{L('addCust')}</Button>
      </Toolbar>

      <div className="bill-layout">
        <div className="sheet" id="sheet">
          <div className="sheet__head">
            {co.logo && <img src={co.logo} alt="" />}
            <div><h2>{co.name}</h2><p>{co.addr}</p></div>
            <div className="sheet__title"><b>{co.title}</b><br />Mobile: {co.mob}</div>
          </div>
          <div className="sheet__fields">{C.hdr.map(headerField)}</div>
          <div className="sheet__table">
            <table>
              <thead><tr>{C.cols.map(x => <th key={x.id} scope="col">{x.label}</th>)}<th className="np" scope="col"><span className="ds-sr">Remove row</span></th></tr></thead>
              <tbody>{B.rows.map((r, i) => <tr key={i}>{C.cols.map(c => cell(r, i, c))}
                <td className="is-tool np"><Button size="sm" variant="ghost" icon="x" label={`Remove row ${i + 1}`} onClick={() => { B.rows.splice(i, 1); calc(D, B); touchDraft(); }} /></td></tr>)}</tbody>
            </table>
          </div>
          <div className="sheet__totals">
            {C.foot.map(f => <div key={f.id}><span>{f.label}</span>
              {f.t == 'f' ? <b data-out={f.id}>{fm(B.f[f.id])}</b>
                : <input type="number" inputMode="decimal" step="any" aria-label={f.label} data-foot={f.id} value={B.f[f.id] ?? ''} onChange={e => set('f.' + f.id, e.target.value)} />}
            </div>)}
          </div>
          <div className="np" style={{ marginTop: 'var(--space-2)' }}>
            {hint?.overpaid && <span className="ds-text-danger">Overpaid by ₹{fm(hint.overpaid)}: the customer paid more than the amount due.</span>}
            {hint?.discount && <Button size="sm" onClick={() => { applyBalanceAsDiscount(D, B); touchDraft(); }}>Use ₹{fm(r2(hint.discount))} of the balance as discount</Button>}
          </div>
          <div className="sheet__sign"><span>Receiver's Signatory</span><span>For {co.name}<br />Authorised Signatory</span></div>
        </div>
        <div className="bill-aside np"><SidePanel B={B} onUse={setCust} /></div>
      </div>
      {editing && <p className="app-hint np">Changes to this bill update the carried-forward balance on the customer's later bills. <Button size="sm" variant="ghost" onClick={() => go('bills')}>Back to bills</Button></p>}
    </div>
  );
}
