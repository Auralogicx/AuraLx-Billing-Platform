/* Employees, advances and payroll (v8 emAdv, emBata, adv, addE, ee, addA). */
import { uid, r2, nk, monthOf } from './format.js';
import { tripDate } from './transport.js';
import { isLastSuperAdmin } from './access.js';

/** Advances for an employee in month m: trip advances matched by name, plus cash advances. */
export function employeeAdvances(D, e, m) {
  const L = [], n = nk(e.name);
  D.trip.forEach(t => {
    if (monthOf(tripDate(t)) != m) return;
    const w = (t.dir == 'in' ? 'inward' : 'outward') + ' trip ' + (t.vno || '');
    if (nk(t.driver) == n && +t.dadv) L.push({ d: tripDate(t), t: 'Driver advance — ' + w, a: +t.dadv });
    if (nk(t.sales) == n && +t.sadv) L.push({ d: tripDate(t), t: 'Sales person advance — ' + w, a: +t.sadv });
  });
  D.eadv.filter(a => a.emp == e.id && monthOf(a.date) == m).forEach(a => L.push({ d: a.date, t: 'Advance — ' + (a.note || 'cash'), a: +a.amt, id: a.id }));
  return L.sort((a, b) => a.d < b.d ? -1 : 1);
}

export const advanceTotal = (D, e, m) => employeeAdvances(D, e, m).reduce((a, x) => a + x.a, 0);
export const tripBata = (D, e, m) => D.trip.filter(t => monthOf(tripDate(t)) == m && nk(t.driver) == nk(e.name)).reduce((a, t) => a + (+t.bata || 0), 0);
export const netPay = (D, e, m) => (+e.monthly || 0) - advanceTotal(D, e, m);

export function payroll(D, m) {
  const rows = D.emp.map(e => ({ e, advances: advanceTotal(D, e, m), bata: tripBata(D, e, m), net: netPay(D, e, m) }));
  return { rows, advances: rows.reduce((a, x) => a + x.advances, 0), net: rows.reduce((a, x) => a + x.net, 0) };
}

/** f: { name, phone, idt, idn, addr, role, desig, annual, monthly, pin } */
export function addEmployee(D, f) {
  const name = String(f.name || '').trim();
  if (!name) return { error: 'Enter employee name' };
  D.emp.push({ id: uid(), name, phone: f.phone || '', idt: f.idt || '', idn: f.idn || '', addr: f.addr || '', role: f.role || 'Driver', desig: f.desig || '', annual: +f.annual || 0, monthly: +f.monthly || 0, pin: f.pin || '' });
  return { ok: true, keys: ['emp'], message: 'Employee added' };
}

/** Edit one field. Annual and monthly salary keep each other in step. The last Super Admin is protected. */
export function updateEmployee(D, id, k, value, numeric) {
  const e = D.emp.find(e => e.id == id);
  if (!e) return { error: 'Employee not found' };
  if (isLastSuperAdmin(D, e) && ((k == 'role' && value != 'Super Admin') || (k == 'pin' && !value))) return { error: 'Keep at least one Super Admin with a PIN' };
  e[k] = numeric ? +value || 0 : value;
  if (k == 'annual') e.monthly = r2(e.annual / 12);
  if (k == 'monthly') e.annual = r2(e.monthly * 12);
  return { ok: true, keys: ['emp'] };
}

export function deleteEmployee(D, id) {
  const e = D.emp.find(x => x.id == id);
  if (e && isLastSuperAdmin(D, e)) return { error: 'Keep at least one Super Admin' };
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
export const checkPin = (D, id, pin) => { const e = D.emp.find(e => e.id == id); return e && e.pin && e.pin == pin ? e : null; };
