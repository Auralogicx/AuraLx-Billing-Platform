/* Stock, products, inward purchases, suppliers (v8 stk, sold, pin, sbal, fp, addI, addSP, sOut). */
import { uid, r2, fm, sum } from './format.js';
import { crOut } from './customers.js';
import { calcFormula } from './formulas.js';
import { extrasFrom } from './forms.js';

export const stockIn = (D, p) => D.inw.filter(i => i.prod == p).reduce((a, i) => a + (+i.kg || 0), 0);
export const sold = (D, p) => D.bills.reduce((a, b) => a + b.rows.filter(r => r.item == p).reduce((x, r) => x + (+r.nw || 0), 0), 0);
/** Available kg = Σ inward kg − Σ sold net weight. */
export const stk = (D, p) => calcFormula(D.cfg, 'stock.available', { inward: stockIn(D, p), sold: sold(D, p) });

export const prodName = (D, id) => { const p = D.prod.find(p => p.id == id); return p ? p.name + (p.type ? ' (' + p.type + ')' : '') : ''; };
export const productOptions = D => D.prod.map(p => ({ value: p.id, label: p.name + (p.type ? ' (' + p.type + ')' : '') }));
export const productTypes = D => [...new Set(['Banana', 'Papaya', ...D.prod.map(p => p.type).filter(Boolean)])];

/** Supplier payable = Σ(purchase − paid at purchase) − Σ later payments. */
export const sbal = (D, s) => {
  const L = D.inw.filter(i => i.sup == s.id);
  return calcFormula(D.cfg, 'supplier.payable', { total: L.reduce((a, i) => a + (+i.total || 0), 0), paid: L.reduce((a, i) => a + (+i.paid || 0), 0), payments: D.spay.filter(p => p.sup == s.id).reduce((a, p) => a + (+p.amt || 0), 0) });
};
/** Purchase total and balance for one inward entry (formulas inward.total and inward.balance). */
export const purchaseTotal = (D, kg, rate) => calcFormula(D.cfg, 'inward.total', { kg: +kg || 0, rate: +rate || 0 });
export const purchaseBalance = (D, total, paid) => calcFormula(D.cfg, 'inward.balance', { total: +total || 0, paid: +paid || 0 });

export const emptyCratesInStore = D => sum(D.inw, i => +i.cr || 0) - crOut(D);
export const totalPayable = D => sum(D.sup, s => sbal(D, s));

/** Find a product by name (+ type), or create it (v8 fp). */
export function findOrCreateProduct(D, nm, ty = '') {
  const l = s => String(s || '').toLowerCase();
  let p = D.prod.find(p => l(p.name) == l(nm) && l(p.type) == l(ty)) || D.prod.find(p => l(p.name) == l(nm) && !p.type);
  if (!p) D.prod.push(p = { id: uid(), name: nm, type: ty });
  else if (!p.type && ty) p.type = ty;
  return p;
}

export function addProduct(D, name, type) {
  name = String(name || '').trim();
  if (!name) return null;
  const p = { id: uid(), name, type: String(type || '').trim() };
  D.prod.push(p);
  return p;
}

/**
 * Inward purchase (v8 addI). f: { date, type, name, kg, crates, rate, supplier, phone, addr, paid, route }.
 * trip: optional transport record from tripFromForm('in', ...), linked to the new entry.
 */
export function addInward(D, f, trip) {
  const k = +f.kg, nm = String(f.name || '').trim(), ty = String(f.type || '').trim(), sn = String(f.supplier || '').trim();
  if (!k || !nm || !sn) return { error: 'Enter product name, KGs and supplier name' };
  const p = findOrCreateProduct(D, nm, ty);
  let s = D.sup.find(s => s.name.toLowerCase() == sn.toLowerCase());
  if (!s) D.sup.push(s = { id: uid(), name: sn });
  s.phone = f.phone || s.phone || ''; s.addr = f.addr || s.addr || '';
  const r = +f.rate || 0, t = purchaseTotal(D, k, r), pd = +f.paid || 0;
  const rec = { id: uid(), date: f.date, prod: p.id, kg: k, cr: +f.crates || 0, sup: s.id, rate: r, total: t, paid: pd, route: f.route || '' };
  const x = extrasFrom(D.cfg, 'inward', f); if (x) rec.x = x;
  D.inw.push(rec);
  if (trip) { trip.link = rec.id; D.trip.push(trip); }
  return { ok: true, keys: ['prod', 'sup', 'inw', 'trip'], supplier: s.id, message: 'Inward stock saved' };
}

/** Inward register rows, newest first, filtered by date range and route. */
export const inwardRows = (D, { from, to, route } = {}) => D.inw
  .filter(i => (!from || i.date >= from) && (!to || i.date <= to) && (!route || i.route == route))
  .sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0);

export function deleteInward(D, id) {
  D.inw = D.inw.filter(x => x.id != id);
  D.trip = D.trip.filter(x => x.link != id);
  return ['inw', 'trip'];
}

export function addSupplierPayment(D, sup, { date, amt, note }) {
  const a = +amt;
  if (!a) return { error: 'Enter an amount' };
  D.spay.push({ id: uid(), date, sup, amt: a, note: note || '' });
  return { ok: true, keys: ['spay'], message: 'Supplier payment recorded' };
}

export function supplierLedger(D, s) {
  let run = 0;
  return [
    ...D.inw.filter(i => i.sup == s.id).map(i => ({ d: i.date, t: `${(D.prod.find(p => p.id == i.prod) || {}).name || ''} ${fm(i.kg)} kg @ ₹${fm(i.rate)}`, dr: +i.total || 0, cr: +i.paid || 0 })),
    ...D.spay.filter(p => p.sup == s.id).map(p => ({ d: p.date, t: 'Payment' + (p.note ? ' — ' + p.note : ''), dr: 0, cr: +p.amt, id: p.id })),
  ].sort((a, b) => a.d < b.d ? -1 : 1).map(x => (run += x.dr - x.cr, { ...x, r: run }));
}

/** Every sold line (rows with weight or crates), newest bill first. */
export const salesLines = D => D.bills.flatMap(b => b.rows.filter(r => +r.nw || +r.cr).map(r => ({ b, r })))
  .sort((a, b) => a.b.date < b.b.date ? 1 : -1);

export function salesByProduct(D) {
  const fl = salesLines(D);
  return D.prod.map(p => {
    const l = fl.filter(x => x.r.item == p.id), amt = sum(l, x => +x.r.am || 0), kg = sold(D, p.id);
    return { p, crates: sum(l, x => +x.r.cr || 0), kg, amt, avg: kg ? amt / kg : 0 };
  });
}

/** Stock ledger for one product: inward and sold lines with running kg. */
export function stockLedger(D, pid) {
  const fl = salesLines(D);
  let run = 0;
  return [
    ...D.inw.filter(i => i.prod == pid).map(i => ({ d: i.date, t: 'Inward — ' + ((D.sup.find(s => s.id == i.sup) || {}).name || ''), i: +i.kg || 0, o: 0 })),
    ...fl.filter(x => x.r.item == pid).map(x => ({ d: x.b.date, t: `Sold — bill #${x.b.no}, ${(D.cust.find(c => c.id == x.b.cust) || {}).name || ''}`, i: 0, o: +x.r.nw || 0 })),
  ].sort((a, b) => a.d < b.d ? -1 : 1).map(x => (run += x.i - x.o, { ...x, r: run }));
}
