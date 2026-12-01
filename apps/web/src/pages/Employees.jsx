/* Employees, roles, payroll and advances (v8 emp, addE, ee, esal, addA). */
import { useRef, useState } from 'react';
import { Card, DataTable, Button, ConfirmButton, Grid, TextField, SelectField, Input, CommitInput, Select, Toolbar } from '@auralx/design-system';
import { useStore } from '../data/store.js';
import { useApp } from '../app/AppContext.js';
import { ROLES, ID_TYPES, addEmployee, updateEmployee, deleteEmployee, addAdvance, payroll, employeeAdvances, advanceTotal, fm, ld, r2 } from '../domain/index.js';
import { formValues } from '../components/common.jsx';

export function Employees() {
  const { D, commit } = useStore();
  const { L, run, toast } = useApp();
  const [month, setMonth] = useState(ld().slice(0, 7));
  const [sel, setSel] = useState('');
  const form = useRef();
  const pr = payroll(D, month), le = D.emp.find(e => e.id == sel);

  const salary = which => {
    const f = form.current, a = f.annual, m = f.monthly;
    if (which == 'annual') m.value = a.value ? r2(a.value / 12) : ''; else a.value = m.value ? r2(m.value * 12) : '';
  };
  const add = e => { e.preventDefault(); if (run(addEmployee(D, formValues(form.current)))) form.current.reset(); };
  const upd = (e, k, numeric) => v => { const r = updateEmployee(D, e.id, k, v, numeric); if (r.error) toast(r.error); commit(r.keys || []); };
  const inp = (k, type) => e => <CommitInput type={type} aria-label={k} value={e[k] ?? ''} onCommit={upd(e, k, type == 'number')} />;
  const sel_ = (k, opts) => e => <Select aria-label={k} value={e[k] || ''} onChange={ev => upd(e, k)(ev.target.value)} options={opts} />;
  const adv = ev => { ev.preventDefault(); const f = ev.currentTarget; if (run(addAdvance(D, sel, formValues(f)))) f.reset(); };

  return (
    <div className="app-section">
      <Card title="Add employee" subtitle="Admin and Super Admin (Owner) have full control. Driver, Sales Person and Accountant see only their own screens. Login turns on once a Super Admin has a PIN.">
        <form ref={form} onSubmit={add}>
          <Grid variant="form">
            <TextField id="emp-name" name="name" label="Name" />
            <TextField name="phone" label="Phone number" />
            <SelectField name="idt" label="ID type" options={ID_TYPES} />
            <TextField name="idn" label="ID number" />
            <TextField name="addr" label="Address" />
            <SelectField id="emp-role" name="role" label="Role" options={ROLES} />
            <TextField name="desig" label="Designation" />
            <TextField name="annual" label="Annual salary" type="number" onInput={() => salary('annual')} />
            <TextField name="monthly" label="Monthly salary" type="number" onInput={() => salary('monthly')} />
            <TextField id="emp-pin" name="pin" label="Login PIN (optional)" type="password" inputMode="numeric" autoComplete="new-password" />
          </Grid>
          <Button type="submit" variant="primary" icon="plus" style={{ marginTop: 'var(--space-3)' }}>{L('addEmp')}</Button>
        </form>
      </Card>

      <Card flush title="Employees">
        <DataTable rows={D.emp} empty="No employees yet" columns={[
          { key: 'name', header: 'Name', render: inp('name') }, { key: 'phone', header: 'Phone', render: inp('phone') },
          { key: 'idt', header: 'ID type', render: sel_('idt', ID_TYPES) }, { key: 'idn', header: 'ID number', render: inp('idn') },
          { key: 'addr', header: 'Address', render: inp('addr') }, { key: 'role', header: 'Role', render: sel_('role', ROLES) },
          { key: 'desig', header: 'Designation', render: inp('desig') }, { key: 'annual', header: 'Annual ₹', render: inp('annual', 'number') },
          { key: 'monthly', header: 'Monthly ₹', render: inp('monthly', 'number') }, { key: 'pin', header: 'PIN', render: inp('pin', 'password') },
          { key: 'x', header: '', actions: true, render: e => <ConfirmButton label={`Delete ${e.name}`} onConfirm={() => { const r = deleteEmployee(D, e.id); if (r.error) toast(r.error); else commit(r.keys); }} /> },
        ]} />
      </Card>

      <Card flush title="Monthly payroll" subtitle="Net pay = monthly salary − all advances in the month (trip advances + cash advances)."
        actions={<Input type="month" aria-label="Payroll month" value={month} onChange={e => setMonth(e.target.value)} />}>
        <DataTable rows={pr.rows} rowKey={x => x.e.id} empty="No employees yet" foot={[<b key="t">Total</b>, '', fm(pr.advances), '', <b key="n">{fm(pr.net)}</b>, '']} columns={[
          { key: 'n', header: 'Employee', render: x => <>{x.e.name}<br /><small className="ds-muted">{x.e.role}{x.e.desig ? ' · ' + x.e.desig : ''}</small></> },
          { key: 'm', header: 'Monthly salary', num: true, render: x => fm(x.e.monthly) }, { key: 'a', header: 'Advances', num: true, render: x => fm(x.advances) },
          { key: 'b', header: 'Trip bata (info)', num: true, render: x => fm(x.bata) },
          { key: 'net', header: 'Net pay', num: true, render: x => <b className={x.net < 0 ? 'ds-text-danger' : undefined}>{fm(x.net)}</b> },
          { key: 'l', header: '', actions: true, render: x => <Button size="sm" onClick={() => setSel(x.e.id)}>Ledger</Button> },
        ]} />
      </Card>

      {le && <Card title={`Employee ledger — ${le.name} · ${month}`}>
        <form onSubmit={adv} className="ds-toolbar" style={{ marginBottom: 'var(--space-3)' }}>
          <Input type="date" name="date" defaultValue={ld()} aria-label="Advance date" />
          <Input type="number" step="any" name="amt" placeholder="Cash advance" />
          <Input name="note" placeholder="Note" />
          <Button type="submit">Add advance</Button>
        </form>
        <DataTable rows={employeeAdvances(D, le, month)} rowKey={(x, i) => i} empty="No advances this month"
          foot={<>
            <tr><td colSpan={2}>Monthly salary</td><td className="is-num">{fm(le.monthly)}</td><td /></tr>
            <tr><td colSpan={2}>Total advances</td><td className="is-num">− {fm(advanceTotal(D, le, month))}</td><td /></tr>
            <tr><td colSpan={2}><b>Net pay</b></td><td className="is-num"><b>{fm((+le.monthly || 0) - advanceTotal(D, le, month))}</b></td><td /></tr>
          </>}
          columns={[
            { key: 'd', header: 'Date' }, { key: 't', header: 'Details' }, { key: 'a', header: 'Advance', num: true, render: x => fm(x.a) },
            { key: 'x', header: '', actions: true, render: x => x.id && <ConfirmButton onConfirm={() => { D.eadv = D.eadv.filter(a => a.id != x.id); commit(['eadv']); }} /> },
          ]} />
        {!employeeAdvances(D, le, month).length && <Toolbar style={{ marginTop: 'var(--space-2)' }}><span className="app-hint">Monthly salary ₹{fm(le.monthly)} · Net pay ₹{fm(le.monthly)}</span></Toolbar>}
      </Card>}
    </div>
  );
}
