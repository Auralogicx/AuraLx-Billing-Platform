/* Employees, roles, payroll and advances (v8 emp, addE, ee, esal, addA). */
import { useRef, useState } from 'react';
import { Card, DataTable, Button, ConfirmButton, Grid, TextField, SelectField, Input, CommitInput, Select, Badge } from '@auralx/design-system';
import { useStore } from '../data/store.js';
import { useApp } from '../app/AppContext.js';
import { ROLES, ID_TYPES, addEmployee, updateEmployee, deleteEmployee, addAdvance, payroll, employeeAdvances, advanceAccount, netPay, paySalary, undoSalary, requiredError, passwordProblem, setPassword, fm, ld, r2 } from '../domain/index.js';
import { formValues, customColumns } from '../components/common.jsx';
import { ConfiguredForm } from '../components/ConfiguredForm.jsx';
import { PayHistory } from '../components/PayHistory.jsx';

export function Employees() {
  const { D, commit } = useStore();
  const { L, run, toast } = useApp();
  const [month, setMonth] = useState(ld().slice(0, 7));
  const [sel, setSel] = useState('');
  const form = useRef();
  const pr = payroll(D, month), le = D.emp.find(e => e.id == sel), acc = le ? advanceAccount(D, le, month) : null;

  const salary = which => {
    const f = form.current, a = f.annual, m = f.monthly;
    if (!a || !m) return;
    if (which == 'annual') m.value = a.value ? r2(a.value / 12) : ''; else a.value = m.value ? r2(m.value * 12) : '';
  };
  const add = async e => {
    e.preventDefault(); const f = form.current, v = formValues(f), bad = requiredError(D.cfg, 'employee', v) || (v.pin ? passwordProblem(v.pin, v.name) : '');
    if (bad) return toast(bad);
    const r = addEmployee(D, v);
    if (r.ok && v.pin) await setPassword(D, r.id, v.pin, { temp: true });   // stored as a hash; they must choose their own at first sign-in
    if (run(r)) f.reset();
  };
  const upd = (e, k, numeric) => v => { const r = updateEmployee(D, e.id, k, v, numeric); if (r.error) toast(r.error); commit(r.keys || []); };
  const inp = (k, type) => e => <CommitInput type={type} aria-label={k} value={e[k] ?? ''} onCommit={upd(e, k, type == 'number')} />;
  const sel_ = (k, opts) => e => <Select aria-label={k} value={e[k] || ''} onChange={ev => upd(e, k)(ev.target.value)} options={opts} />;
  const [rec, setRec] = useState('');
  const pay = (id, amt) => { const r = paySalary(D, id, month, amt); if (r.error) toast(r.error); else run(r); };
  const undo = id => run(undoSalary(D, id, month));
  const adv = ev => { ev.preventDefault(); const f = ev.currentTarget; if (run(addAdvance(D, sel, formValues(f)))) f.reset(); };

  return (
    <div className="app-section">
      <Card title="Add employee" subtitle="Roles decide what each person can open (Users & Access). A password lets them sign in; a System Admin needs one to turn the login on. Drivers and Labour/Helpers see only their own pay and profile.">
        <form ref={form} onSubmit={add} onInput={e => { if (e.target.name == 'annual' || e.target.name == 'monthly') salary(e.target.name); }}>
          <ConfiguredForm formId="employee" />
          <Button type="submit" variant="primary" icon="plus" style={{ marginTop: 'var(--space-3)' }}>{L('addEmp')}</Button>
        </form>
      </Card>

      <Card flush title="Employees">
        <DataTable rows={D.emp} empty="No employees yet" columns={[
          { key: 'name', header: 'Name', render: inp('name') }, { key: 'phone', header: 'Phone', render: inp('phone') },
          { key: 'idt', header: 'ID type', render: sel_('idt', ID_TYPES) }, { key: 'idn', header: 'ID number', render: inp('idn') },
          { key: 'addr', header: 'Address', render: inp('addr') }, { key: 'role', header: 'Role', render: sel_('role', ROLES) },
          { key: 'desig', header: 'Designation', render: inp('desig') }, { key: 'doj', header: 'Joined', render: inp('doj', 'date') }, { key: 'annual', header: 'Annual ₹', render: inp('annual', 'number') },
          { key: 'monthly', header: 'Monthly ₹', render: inp('monthly', 'number') }, 
          ...customColumns(D.cfg, 'employee'),
          { key: 'x', header: '', actions: true, render: e => <ConfirmButton label={`Delete ${e.name}`} onConfirm={() => { const r = deleteEmployee(D, e.id); if (r.error) toast(r.error); else commit(r.keys); }} /> },
        ]} />
      </Card>

      <Card flush title="Monthly payroll" subtitle="Advances (cash and trip advances) are tracked month to month. On pay day they are recovered from the salary; whatever is not recovered stays as the advance balance and carries to the next month."
        actions={<Input type="month" aria-label="Payroll month" value={month} onChange={e => setMonth(e.target.value)} />}>
        <DataTable rows={pr.rows} rowKey={x => x.e.id} empty="No employees yet"
          foot={[<b key="t">Total</b>, '', fm(pr.opening), fm(pr.advances), fm(pr.deduction), <b key="c">{fm(pr.closing)}</b>, '', <b key="n">{fm(pr.net)}</b>, '', '']} columns={[
          { key: 'n', header: 'Employee', render: x => <>{x.e.name}<br /><small className="ds-muted">{x.e.role}{x.e.desig ? ' · ' + x.e.desig : ''}</small></> },
          { key: 'm', header: 'Monthly salary', num: true, render: x => fm(x.e.monthly) },
          { key: 'o', header: 'Advance b/f', num: true, render: x => fm(x.opening) },
          { key: 'a', header: 'Advances this month', num: true, render: x => fm(x.added) },
          { key: 'd', header: 'Recovered from salary', num: true, render: x => fm(x.deduction) },
          { key: 'c', header: 'Advance balance c/f', num: true, render: x => <b className={x.closing > 0 ? 'ds-text-warning' : undefined}>{fm(x.closing)}</b> },
          { key: 'b', header: 'Trip bata (info)', num: true, render: x => fm(x.bata) },
          { key: 'net', header: 'Net pay', num: true, render: x => <b className={x.net < 0 ? 'ds-text-danger' : undefined}>{fm(x.net)}</b> },
          { key: 'p', header: 'Salary', render: x => x.paid ? <Badge tone="success">Paid</Badge> : <Badge tone="neutral">Due</Badge> },
          { key: 'l', header: '', actions: true, render: x => <>
            {x.paid ? <ConfirmButton label={`Undo salary payment for ${x.e.name}`} onConfirm={() => undo(x.e.id)} /> : <Button size="sm" variant="primary" onClick={() => pay(x.e.id)}>Pay salary</Button>}
            <Button size="sm" onClick={() => { setSel(x.e.id); setRec(''); }}>Ledger</Button>
          </> },
        ]} />
      </Card>

      {le && <Card title={`Employee ledger — ${le.name} · ${month}`}>
        {!acc.paid && <form className="ds-toolbar" style={{ marginBottom: 'var(--space-3)' }} onSubmit={e => { e.preventDefault(); pay(le.id, rec === '' ? undefined : rec); }}>
          <Input type="number" step="any" min={0} aria-label="Advance to recover from salary" placeholder={`Recover from salary (default ₹${fm(acc.deduction)})`} value={rec} onChange={e => setRec(e.target.value)} />
          <Button type="submit" variant="primary">Pay salary</Button>
        </form>}
        {acc.paid && <p className="app-hint">Salary for {month} is paid. ₹{fm(acc.deduction)} of the advance was recovered{acc.closing > 0 ? `; ₹${fm(acc.closing)} carries to the next month` : ''}.</p>}
        <form onSubmit={adv} className="ds-toolbar" style={{ marginBottom: 'var(--space-3)' }}>
          <Input type="date" name="date" defaultValue={ld()} aria-label="Advance date" />
          <Input type="number" step="any" name="amt" placeholder="Cash advance" />
          <Input name="note" placeholder="Note" />
          <Button type="submit">Add advance</Button>
        </form>
        <DataTable rows={employeeAdvances(D, le, month)} rowKey={(x, i) => i} empty="No advances this month"
          foot={<>
            <tr><td colSpan={2}>Monthly salary</td><td className="is-num">{fm(le.monthly)}</td><td /></tr>
            <tr><td colSpan={2}>Advance brought forward</td><td className="is-num">{fm(acc.opening)}</td><td /></tr>
            <tr><td colSpan={2}>Advances this month</td><td className="is-num">{fm(acc.added)}</td><td /></tr>
            <tr><td colSpan={2}>{acc.paid ? 'Recovered from salary' : 'To recover from salary (planned)'}</td><td className="is-num">− {fm(acc.deduction)}</td><td /></tr>
            <tr><td colSpan={2}>Advance balance carried forward</td><td className="is-num">{fm(acc.closing)}</td><td /></tr>
            <tr><td colSpan={2}><b>Net pay</b></td><td className="is-num"><b>{fm(netPay(D, le, month))}</b></td><td /></tr>
          </>}
          columns={[
            { key: 'd', header: 'Date' }, { key: 't', header: 'Details' }, { key: 'a', header: 'Advance', num: true, render: x => fm(x.a) },
            { key: 'x', header: '', actions: true, render: x => x.id && <ConfirmButton onConfirm={() => { D.eadv = D.eadv.filter(a => a.id != x.id); commit(['eadv']); }} /> },
          ]} />
      </Card>}

      {le && <Card flush title={`Salary and advance history — ${le.name}`} subtitle="Every month: salary, advances taken, recovered from salary, credited, and the advance still to recover"><PayHistory e={le} /></Card>}
    </div>
  );
}
