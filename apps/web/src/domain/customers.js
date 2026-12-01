/* Customers, balances, ledgers and customer payments (v8 bal, lrows, crOut, isAdj, cm, addDP, addP). */
import { calcFormula } from './formulas.js';
import { uid, ld, fm, digits, daysUntil, sum } from './format.js';

/** A payment whose note contains "adjustment" is a balance correction, not cash collected. */
export const isAdj = p => /adjustment/i.test(p.note || '');

/** Customer balance = opening + Σ(billed − paid on bills) − Σ later payments. */
export const bal = (D, c) => {
  const L = D.bills.filter(b => b.cust == c.id);
  return calcFormula(D.cfg, 'customer.balance', { open: +c.open || 0, billed: L.reduce((s, b) => s + b.billed, 0), paid: L.reduce((s, b) => s + b.paid, 0), payments: D.pay.filter(p => p.cust == c.id).reduce((s, p) => s + (+p.amt || 0), 0) });
};

/** Crates still with a customer (all customers when cid is empty). */
export const crOut = (D, cid) => D.bills.filter(b => !cid || b.cust == cid).reduce((a, b) => a + (+b.cr || 0) - (+b.f.rc || 0), 0);

export const custName = (D, id) => (D.cust.find(c => c.id == id) || {}).name || '';
export const custMob = (D, id) => (D.cust.find(c => c.id == id) || {}).mob || '';

/** Ledger rows with running balance. Payments carry their id so they can be deleted. */
export function ledgerRows(D, c) {
  let r = +c.open || 0;
  return [
    ...D.bills.filter(b => b.cust == c.id).map(b => ({ d: b.date, t: 'Bill #' + b.no, dr: b.billed, cr: b.paid })),
    ...D.pay.filter(p => p.cust == c.id).map(p => ({ d: p.date, t: 'Payment' + (p.note ? ' — ' + p.note : ''), dr: 0, cr: +p.amt, id: p.id })),
  ].sort((a, b) => a.d < b.d ? -1 : 1).map(x => (r += x.dr - x.cr, { ...x, r }));
}

/** Totals behind the "Consolidated payment summary". */
export function customerSummary(D, c) {
  const bills = D.bills.filter(b => b.cust == c.id);
  const mine = D.pay.filter(p => p.cust == c.id);
  return {
    bills,
    billed: sum(bills, b => b.billed),
    paidWithBills: sum(bills, b => b.paid),
    paidLater: sum(mine.filter(p => !isAdj(p)), p => +p.amt || 0),
    adjustments: sum(mine.filter(isAdj), p => +p.amt || 0),
    balance: bal(D, c),
    crates: crOut(D, c.id),
  };
}

/** Name contains q, or phone matches when q has 3+ digits. Max 6 results. */
export function searchCustomers(D, q) {
  q = String(q || '').trim().toLowerCase();
  const d = q.replace(/\D/g, '');
  if (!q) return [];
  return D.cust.filter(c => c.name.toLowerCase().includes(q) ||
    (d.length >= 3 && (m => m && (m.includes(d) || d.endsWith(m)))(digits(c.mob)))).slice(0, 6);
}

/** Customers who owe more than ₹0.50, earliest due date first, with days until due. */
export function outstanding(D, today = ld(), only) {
  return D.cust.filter(c => !only || only.has(c.id)).map(c => ({ c, b: bal(D, c) })).filter(x => x.b > 0.5)
    .sort((a, b) => (a.c.due || '9') < (b.c.due || '9') ? -1 : 1)
    .map(x => ({ ...x, days: daysUntil(x.c.due, today) }));
}

/** { tone, label } for a due-date status pill. */
export const dueStatus = days => days === null ? { tone: 'neutral', label: 'No date' }
  : days < 0 ? { tone: 'danger', label: `Overdue ${-days}d` }
    : days == 0 ? { tone: 'warning', label: 'Due today' } : { tone: 'success', label: `In ${days}d` };

export function addCustomer(D, name) {
  name = String(name || '').trim();
  if (!name) return null;
  const c = { id: uid(), name, mob: '', open: 0, due: '' };
  D.cust.push(c);
  return c;
}

/** Dashboard partial payment (v8 addDP): amount must be > 0; overpayment is kept as advance. */
export function addCustomerPayment(D, id, { date, amt, note }) {
  const a = +amt;
  if (!(a > 0)) return { error: 'Enter the amount received' };
  const c = D.cust.find(c => c.id == id), bk = bal(D, c);
  D.pay.push({ id: uid(), date: date || ld(), cust: id, amt: a, note: note || '' });
  return { ok: true, keys: ['pay'], message: 'Payment recorded. Remaining ₹' + fm(bk - a) + (a > bk ? ' (overpaid — kept as advance)' : '') };
}

/** Ledger payment (v8 addP): any non-zero amount, negative allowed for corrections. */
export function addLedgerPayment(D, id, { date, amt, note }) {
  const a = +amt;
  if (!a) return { error: 'Enter an amount' };
  D.pay.push({ id: uid(), date, cust: id, amt: a, note: note || '' });
  return { ok: true, keys: ['pay'], message: 'Payment recorded' };
}
