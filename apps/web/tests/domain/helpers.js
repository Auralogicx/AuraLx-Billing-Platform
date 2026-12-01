/* Shared fixtures for domain tests. Mirrors the __t helpers of tests/run.js (v8 harness). */
import * as dm from '../../src/domain/index.js';

/** Fresh first-run data set, like a new browser profile. */
export const fresh = () => dm.initialData();

export function cust(D, name, extra) {
  const c = { id: dm.uid(), name, mob: '', open: 0, due: '', ...(extra || {}) };
  D.cust.push(c);
  return c;
}

/** Build and save a bill through the real saveBill() path. rows: [{cr,gw,rt}], f: {disc,paid,rc} */
export function bill(D, U, c, rows, f, opts = {}) {
  const B = dm.newBill(D);
  B.cust = c.id; B.out = opts.out || 'store'; if (opts.date) B.date = opts.date;
  B.rows = rows.map(r => ({ item: opts.item || D.prod[0].id, ...r }));
  B.f = { ...(f || {}) }; B.f.old = dm.r2(dm.bal(D, c)); dm.calc(D, B);
  const res = dm.saveBill(D, U, B);
  if (!res.ok) throw new Error('saveBill failed: ' + res.error);
  return D.bills.find(b => b.id === B.id);
}

/** Edit a saved bill the way the UI does: clone, change, save. */
export function editBill(D, U, id, change) {
  const B = dm.cloneBill(D.bills.find(b => b.id === id));
  change(B); dm.calc(D, B);
  return dm.saveBill(D, U, B);
}
