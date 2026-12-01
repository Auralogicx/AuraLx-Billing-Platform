/*
 * Bills: maths, save, edit, payments, carried-forward balances.
 * Ported 1:1 from v8 (nb, nr, calc, saveBill, shiftLater, savePay, db_, useDisc, exp).
 * Every mutating function returns { error } or { ok, keys, message } where keys are the
 * storage keys to persist ('cfg', 'cust', 'bills-YYYY-MM', ...).
 */
import { uid, ld, r2, fm, monthOf, stamp, csvCell, toCsv } from './format.js';
import { ev } from './formula.js';
import { stk } from './stock.js';
import { canEdit, who } from './access.js';
import { custName, bal } from './customers.js';

export const billKey = date => 'bills-' + monthOf(date);
export const newRow = () => ({ item: '' });   // the item is chosen from the list
export const newBill = D => ({ id: uid(), no: D.cfg.pre + D.cfg.next, date: ld(), cust: '', h: {}, rows: [newRow(D), newRow(D), newRow(D), newRow(D), newRow(D)], f: {} });
export const cloneBill = b => { const B = JSON.parse(JSON.stringify(b)); B.h = B.h || {}; B.f = B.f || {}; return B; };

/** Run column formulas per row, then footer formulas; set the bill summary fields. */
export function calc(D, b) {
  const C = D.cfg, s = id => b.rows.reduce((a, r) => a + (+r[id] || 0), 0);
  b.rows.forEach(r => {
    const sc = {};
    C.cols.forEach(c => { if (c.t == 'f') r[c.id] = ev(c.f, sc, s); sc[c.id] = c.t == 'num' || c.t == 'f' ? +r[c.id] || 0 : 0; });
  });
  const sc = {};
  C.foot.forEach(f => { if (f.t == 'f') b.f[f.id] = ev(f.f, sc, s); sc[f.id] = +b.f[f.id] || 0; });
  b.kg = s('nw'); b.cr = s('cr'); b.amt = s('am');
  b.billed = Math.round(((sc.gt || 0) - (sc.old || 0)) * 100) / 100;
  b.paid = sc.paid || 0; b.bal = sc.bal || 0; b.disc = sc.disc || 0;
  return b;
}

/** Picking a customer fills the old balance and the due date (v8 hs 'cust' / useC). */
export function setBillCustomer(D, B, cid) {
  B.cust = cid;
  const c = D.cust.find(c => c.id == cid);
  B.f.old = c ? r2(bal(D, c)) : 0;
  if (c && !B.h.due) B.h.due = c.due || '';
  return calc(D, B);
}

/**
 * Add d to f.old / f.gt / f.bal of the customer's bills that come after b0
 * (later date, or same date and saved later). Returns the set of changed months.
 */
export function shiftLater(D, cid, b0, d) {
  const ch = new Set();
  if (!d) return ch;
  const r = v => Math.round(((+v || 0) + d) * 100) / 100;
  D.bills.filter(b => b.cust == cid && b.id != b0.id && (b.date > b0.date || (b.date == b0.date && (b.t || 0) > (b0.t || 0)))).forEach(b => {
    b.f.old = r(b.f.old); b.f.gt = r(b.f.gt); b.f.bal = r(b.f.bal); b.bal = b.f.bal; ch.add(monthOf(b.date));
  });
  return ch;
}

/**
 * Save time for a new bill: Date.now(), but always after every saved bill, so same-day
 * ordering in shiftLater stays correct even when two bills are saved in the same millisecond.
 */
export const saveStamp = D => Math.max(Date.now(), ...D.bills.map(b => (b.t || 0) + 1));

/** Validate and save a new or edited bill draft B (mutates B and D). */
export function saveBill(D, U, B) {
  if (!B.cust) return { error: 'Select a customer first' };
  if (!B.out) return { error: 'Select the outward entry (route) or In-store / warehouse sale before saving' };
  if ((+B.f.disc || 0) > (+B.f.tot || 0) + 0.01) return { error: 'Discount cannot be more than the bill total' };
  const prev = D.bills.find(b => b.id == B.id);
  if (prev && !canEdit(D, U, prev)) return { error: 'This bill is locked and can no longer be edited' };
  B.rows = B.rows.filter(r => +r.nw || +r.cr || +r.am);
  if (!B.rows.length) { B.rows = [newRow(D)]; return { error: 'Add at least one item' }; }

  calc(D, B);
  const ex = D.bills.findIndex(b => b.id == B.id), om = ex >= 0 ? monthOf(D.bills[ex].date) : null;
  B.t = B.t || saveStamp(D); B.by = B.by || (U ? U.name : '');
  const months = new Set(), keys = new Set();
  if (prev) {
    const n0 = prev.billed - prev.paid, n1 = B.billed - B.paid;
    if (prev.cust == B.cust) shiftLater(D, B.cust, prev, n1 - n0).forEach(m => months.add(m));
    else {
      shiftLater(D, prev.cust, prev, -n0).forEach(m => months.add(m));
      shiftLater(D, B.cust, B, n1).forEach(m => months.add(m));
    }
  }
  if (ex >= 0) D.bills[ex] = B;
  else { D.bills.push(B); D.cfg.next = (+String(B.no).replace(/\D/g, '') || D.cfg.next) + 1; keys.add('cfg'); }
  const c = D.cust.find(c => c.id == B.cust);
  if (B.h.due && c) { c.due = B.h.due; keys.add('cust'); }
  months.add(monthOf(B.date)); if (om) months.add(om);
  months.forEach(m => keys.add('bills-' + m));
  const over = D.prod.filter(p => stk(D, p.id) < 0).map(p => p.name);
  return { ok: true, bill: B, keys: [...keys], message: 'Bill saved' + (over.length ? ' — stock negative: ' + over.join(', ') : '') };
}

/**
 * Delete a bill. Known v8 quirk kept on purpose: later bills keep their printed "Old Balance"
 * (bal() itself stays correct). See CLAUDE.md → Known quirks.
 */
export function deleteBill(D, id) {
  const b = D.bills.find(b => b.id == id);
  if (!b) return [];
  D.bills = D.bills.filter(x => x.id != id);
  return [billKey(b.date)];
}

/** Receive a payment on a saved bill (v8 savePay). Capped at the amount still due. */
export function receiveBillPayment(D, U, id, amount, note) {
  const b = D.bills.find(x => x.id == id), a = +amount;
  if (!b || !canEdit(D, U, b)) return { error: 'This bill is locked' };
  const due = b.billed - b.paid;
  if (!(a > 0)) return { error: 'Enter the amount received' };
  if (a > due + 0.005) return { error: 'That is more than the ₹' + fm(due) + ' still due on this bill' };
  b.paid = r2(b.paid + a); b.f.paid = r2((+b.f.paid || 0) + a); b.bal = r2(b.bal - a); b.f.bal = b.bal;
  (b.pl = b.pl || []).push({ d: ld(), at: stamp(), amt: a, by: who(U), note: note || '' });
  const ch = shiftLater(D, b.cust, b, -a); ch.add(monthOf(b.date));
  return { ok: true, keys: [...ch].map(m => 'bills-' + m), message: 'Payment recorded. Still due on this bill: ₹' + fm(b.billed - b.paid) };
}

/** Hint under the bill totals: overpaid warning, or offer to write the balance off as discount. */
export function balanceHint(B) {
  const bl = +B.f.bal || 0, room = (+B.f.tot || 0) - (+B.f.disc || 0);
  if (bl < -0.005) return { overpaid: -bl };
  if (bl > 0.005 && room > 0.005) return { discount: Math.min(bl, room) };
  return null;
}

/** Move the remaining balance into the discount, up to the bill total (v8 useDisc). */
export function applyBalanceAsDiscount(D, B) {
  const b = Math.max(+B.f.bal || 0, 0), room = Math.max((+B.f.tot || 0) - (+B.f.disc || 0), 0);
  B.f.disc = r2((+B.f.disc || 0) + Math.min(b, room));
  return calc(D, B);
}

/** Newest first; same date ordered by save time. */
export const byNewest = (a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : (b.t || 0) - (a.t || 0);

export function searchBills(D, q, onlyBy) {
  q = String(q || '').toLowerCase();
  return D.bills.filter(b => (onlyBy === undefined || b.by === onlyBy) &&
    (!q || (String(b.no) + b.date + custName(D, b.cust) + ((D.cust.find(c => c.id == b.cust) || {}).mob || '')).toLowerCase().includes(q)))
    .sort(byNewest);
}

export const billsCsv = D => toCsv('No,Date,Customer,Kg,Crates,Amount,OldBalance,Paid,Balance',
  D.bills.map(b => [csvCell(b.no), b.date, csvCell(custName(D, b.cust)), b.kg, b.cr, b.billed, b.f.old || 0, b.paid, b.bal]));
