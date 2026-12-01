/* Employees, advances and payroll. Advances carry over month to month until they are recovered from salary. */
import { uid, r2, nk, monthOf, ld } from './format.js';
import { tripDate } from './transport.js';
import { isLastSuperAdmin, normRole } from './access.js';
import { calcFormula } from './formulas.js';
import { extrasFrom } from './forms.js';

const isRecovery = a => a.kind == 'recovery';

/** Every advance an employee has taken, any month: trip advances matched by name, plus cash advances. Oldest first. */
export function allAdvances(D, e) {
  const L = [], n = nk(e.name);
  D.trip.forEach(t => {
    const w = (t.dir == 'in' ? 'inward' : 'outward') + ' trip ' + (t.vno || '');
    (t.advs || []).forEach(a => { if (nk(a.emp) == n && +a.amt) L.push({ d: (a.at || tripDate(t)).slice(0, 10), t: 'Trip advance — ' + w + (a.note ? ' · ' + a.note : ''), a: +a.amt }); });
    if (nk(t.driver) == n && +t.dadv) L.push({ d: tripDate(t), t: 'Driver advance — ' + w, a: +t.dadv });
    if (nk(t.sales) == n && +t.sadv) L.push({ d: tripDate(t), t: 'Sales person advance — ' + w, a: +t.sadv });
  });
  D.eadv.filter(a => a.emp == e.id && !isRecovery(a)).forEach(a => L.push({ d: a.date, t: 'Advance — ' + (a.note || 'cash'), a: +a.amt, id: a.id }));
  return L.sort((a, b) => a.d < b.d ? -1 : 1);
}

/** Advances taken in month m (YYYY-MM). */
export const employeeAdvances = (D, e, m) => allAdvances(D, e).filter(x => monthOf(x.d) == m);
export const advanceTotal = (D, e, m) => r2(employeeAdvances(D, e, m).reduce((a, x) => a + x.a, 0));

export const recoveries = (D, e) => D.eadv.filter(a => a.emp == e.id && isRecovery(a));
/** The salary payment (advance recovery) recorded for month m, if any. */
export const salaryRecord = (D, e, m) => recoveries(D, e).find(a => a.month == m);

/**
 * Advance account for month m. opening = taken before m, minus recovered before m. due = opening + taken this month.
 * Until salary is paid, `deduction` is the most that salary can cover (min of due and monthly salary); after, what was recovered.
 */
export function advanceAccount(D, e, m) {
  const before = r2(allAdvances(D, e).filter(x => monthOf(x.d) < m).reduce((a, x) => a + x.a, 0) - recoveries(D, e).filter(a => a.month < m).reduce((a, x) => a + (+x.amt || 0), 0));
  const added = advanceTotal(D, e, m), due = r2(Math.max(0, before) + added), rec = salaryRecord(D, e, m);
  const deduction = rec ? r2(+rec.amt || 0) : r2(Math.max(0, calcFormula(D.cfg, 'payroll.recover', { due, salary: Math.max(0, +e.monthly || 0) })));
  return { opening: Math.max(0, before), added, due, deduction, paid: !!rec, record: rec, closing: r2(due - deduction) };
}

export const tripBata = (D, e, m) => D.trip.filter(t => monthOf(tripDate(t)) == m && nk(t.driver) == nk(e.name)).reduce((a, t) => a + (+t.bata || 0), 0);
export const netPay = (D, e, m) => calcFormula(D.cfg, 'payroll.net', { salary: +e.monthly || 0, recovered: advanceAccount(D, e, m).deduction });

/**
 * Month-by-month record for one employee, newest first: salary, advances taken, advance recovered from salary, net salary credited
 * (and the date), and the advance still to recover. Starts at the first advance, salary payment or joining month, up to the current month.
 */
export function salaryHistory(D, e, now = new Date()) {
  const cur = ld(now).slice(0, 7), months = [monthOf(e.doj), ...allAdvances(D, e).map(x => monthOf(x.d)), ...recoveries(D, e).map(a => a.month)].filter(Boolean);
  const first = months.length ? months.reduce((a, b) => a < b ? a : b) : cur, list = [];
  for (let [y, m] = first.split('-').map(Number); y + '-' + String(m).padStart(2, '0') <= cur; m == 12 ? (y++, m = 1) : m++) {
    const k = y + '-' + String(m).padStart(2, '0'), a = advanceAccount(D, e, k);
    list.push({ month: k, salary: +e.monthly || 0, opening: a.opening, taken: a.added, recovered: a.paid ? a.deduction : 0, planned: a.deduction, paid: a.paid, paidOn: a.record ? a.record.date : '', net: a.paid ? netPay(D, e, k) : null, closing: a.closing, current: k == cur });
  }
  return list.reverse();
}

/** Totals for the employee's own page: this month's advances, salary detail, and what has been credited so far. */
export function myPaySummary(D, e, now = new Date()) {
  const m = ld(now).slice(0, 7), a = advanceAccount(D, e, m), hist = salaryHistory(D, e, now);
  return { month: m, account: a, advances: employeeAdvances(D, e, m), net: netPay(D, e, m), history: hist, credited: r2(hist.filter(h => h.paid).reduce((s, h) => s + h.net, 0)), totalAdvances: r2(allAdvances(D, e).reduce((s, x) => s + x.a, 0)), totalRecovered: r2(recoveries(D, e).reduce((s, x) => s + (+x.amt || 0), 0)) };
}

export function payroll(D, m) {
  const rows = D.emp.map(e => { const a = advanceAccount(D, e, m); return { e, ...a, advances: a.added, bata: tripBata(D, e, m), net: calcFormula(D.cfg, 'payroll.net', { salary: +e.monthly || 0, recovered: a.deduction }) }; });
  const sum = k => r2(rows.reduce((a, x) => a + x[k], 0));
  return { rows, advances: sum('added'), opening: sum('opening'), deduction: sum('deduction'), closing: sum('closing'), net: sum('net') };
}

/**
 * Pay salary for month m: recovers `amt` of the advance balance (default: the most salary can cover).
 * Whatever is not recovered stays as the advance balance and carries to the next month.
 */
export function paySalary(D, empId, m, amt, date) {
  const e = D.emp.find(x => x.id == empId);
  if (!e) return { error: 'Employee not found' };
  if (salaryRecord(D, e, m)) return { error: 'Salary for this month is already paid. Undo it first to change the recovery' };
  const a = advanceAccount(D, e, m), r = amt === undefined || amt === '' ? a.deduction : +amt;
  if (!(r >= 0)) return { error: 'Enter the amount to recover from salary' };
  if (r > a.due + 0.001) return { error: 'Recovery cannot be more than the advance balance (₹' + a.due + ')' };
  if (r > (+e.monthly || 0) + 0.001) return { error: 'Recovery cannot be more than the monthly salary' };
  D.eadv.push({ id: uid(), emp: e.id, date: date || ld(), amt: r2(r), note: 'Recovered from salary ' + m, kind: 'recovery', month: m });
  return { ok: true, keys: ['eadv'], message: 'Salary paid · ₹' + r2(r) + ' advance recovered' };
}

export function undoSalary(D, empId, m) {
  const e = D.emp.find(x => x.id == empId), rec = e && salaryRecord(D, e, m);
  if (!rec) return { error: 'No salary payment to undo' };
  D.eadv = D.eadv.filter(a => a.id != rec.id);
  return { ok: true, keys: ['eadv'], message: 'Salary payment undone' };
}

/** f: { name, phone, idt, idn, addr, role, desig, annual, monthly, pin } */
export function addEmployee(D, f) {
  const name = String(f.name || '').trim();
  if (!name) return { error: 'Enter employee name' };
  const e = { id: uid(), name, phone: f.phone || '', idt: f.idt || '', idn: f.idn || '', addr: f.addr || '', role: normRole(f.role) || 'Driver', doj: f.doj || '', desig: f.desig || '', annual: +f.annual || 0, monthly: +f.monthly || 0 };
  const x = extrasFrom(D.cfg, 'employee', f); if (x) e.x = x;
  D.emp.push(e);
  return { ok: true, id: e.id, keys: ['emp'], message: 'Employee added' };
}

/** Edit one field. Annual and monthly salary keep each other in step. The last Super Admin is protected. */
export function updateEmployee(D, id, k, value, numeric) {
  const e = D.emp.find(e => e.id == id);
  if (!e) return { error: 'Employee not found' };
  if (isLastSuperAdmin(D, e) && ((k == 'role' && normRole(value) != 'System Admin') || (k == 'pin' && !value))) return { error: 'Keep at least one System Admin who can sign in' };
  e[k] = numeric ? +value || 0 : k == 'role' ? normRole(value) : value;
  if (k == 'annual') e.monthly = r2(e.annual / 12);
  if (k == 'monthly') e.annual = r2(e.monthly * 12);
  return { ok: true, keys: ['emp'] };
}

export function deleteEmployee(D, id) {
  const e = D.emp.find(x => x.id == id);
  if (e && isLastSuperAdmin(D, e)) return { error: 'Keep at least one System Admin' };
  D.emp = D.emp.filter(x => x.id != id);
  return { ok: true, keys: ['emp'] };
}

export function addAdvance(D, emp, { date, amt, note }) {
  const a = +amt;
  if (!a || !emp) return { error: 'Enter an amount' };
  D.eadv.push({ id: uid(), emp, date, amt: a, note: note || '' });
  return { ok: true, keys: ['eadv'], message: 'Advance added' };
}

/** Find the employee for a login attempt. */
export const checkPin = (D, id, pin) => { const e = D.emp.find(e => e.id == id); return e && e.pin && e.pin == pin && e.active !== false ? e : null; };
