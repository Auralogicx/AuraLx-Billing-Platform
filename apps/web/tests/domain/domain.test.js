/*
 * Domain behaviour tests. Port of the v8 harness (tests/run.js) to the pure domain layer,
 * plus the golden baseline: the same scenario must produce exactly tests/baseline.json.
 *   node --test apps/web/tests/domain/
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as dm from '../../src/domain/index.js';
import { fresh, cust, bill, editBill } from './helpers.js';

const near = (a, b, msg, e = 0.005) => assert.ok(Math.abs(a - b) <= e, `${msg}: expected ${b}, got ${a}`);
const today = dm.ld();

test('boot: default config, products and seed customers', () => {
  const D = fresh();
  assert.equal(D.cfg.next, 1924); assert.equal(D.prod.length, 1); assert.equal(D.cust.length, 13);
  assert.deepEqual(D.cfg.foot.map(f => f.id), ['tot', 'disc', 'old', 'gt', 'paid', 'bal', 'tc', 'rc', 'cb']);
});

test('formula engine ev(): precedence, parens, unary minus, sum(), divide by zero, junk', () => {
  const sc = { a: 2, b: 3, c: 0 }, sum = id => ({ am: 100 }[id] || 0);
  assert.equal(dm.ev('a+b*2', sc, sum), 8); assert.equal(dm.ev('(a+b)*2', sc, sum), 10);
  assert.equal(dm.ev('-a+b', sc, sum), 1); assert.equal(dm.ev('sum(am)*0.02', sc, sum), 2);
  assert.equal(dm.ev('a/c', sc, sum), 0); assert.equal(dm.ev('unknown*5', sc, sum), 0);
  assert.equal(dm.ev('1/3', sc, sum), 0.33); assert.equal(dm.ev('', sc, sum), 0);
});

test('calc(): default bill sheet maths (crate wt, net wt, amount, totals, crates)', () => {
  const D = fresh(), b = dm.newBill(D);
  b.rows = [{ item: 'p1', cr: 10, gw: 250, rt: 20 }, { item: 'p1', cr: 5, gw: 110, rt: 25 }];
  b.f = { disc: 100, old: 500, paid: 3000, rc: 4 }; dm.calc(D, b);
  assert.deepEqual([b.rows[0].lw, b.rows[0].nw, b.rows[0].am], [20, 230, 4600]);
  assert.deepEqual([b.rows[1].lw, b.rows[1].nw, b.rows[1].am], [10, 100, 2500]);
  assert.deepEqual([b.f.tot, b.f.gt, b.f.bal, b.f.tc, b.f.cb], [7100, 7500, 4500, 15, 11]);
  assert.deepEqual([b.kg, b.cr, b.amt, b.billed, b.paid, b.bal, b.disc], [330, 15, 7100, 7000, 3000, 4500, 100]);
});

test('saveBill(): validation (customer, outward entry, discount, empty rows)', () => {
  const D = fresh(), c = cust(D, 'VALID');
  let B = dm.newBill(D); assert.match(dm.saveBill(D, null, B).error, /customer/);
  B = dm.newBill(D); B.cust = c.id; assert.match(dm.saveBill(D, null, B).error, /outward/);
  B = dm.newBill(D); B.cust = c.id; B.out = 'store'; B.rows = [{ item: 'p1', cr: 1, gw: 10, rt: 10 }]; B.f = { disc: 999 }; dm.calc(D, B);
  assert.match(dm.saveBill(D, null, B).error, /Discount/);
  B = dm.newBill(D); B.cust = c.id; B.out = 'store'; assert.match(dm.saveBill(D, null, B).error, /at least one item/);
  assert.equal(D.bills.length, 0);
});

test('saveBill(): saves, numbers, month storage key, strips empty rows', () => {
  const D = fresh(), c = cust(D, 'SAVE');
  const B = dm.newBill(D); B.cust = c.id; B.out = 'store';
  B.rows = [{ item: 'p1', cr: 2, gw: 50, rt: 10 }, {}, {}]; B.f = { paid: 100, old: 0 }; dm.calc(D, B);
  const res = dm.saveBill(D, null, B), b = res.bill;
  assert.equal(String(b.no), '1924'); assert.equal(D.cfg.next, 1925); assert.equal(b.rows.length, 1);
  assert.deepEqual([b.billed, b.paid], [460, 100]);
  assert.ok(res.keys.includes('bills-' + b.date.slice(0, 7)) && res.keys.includes('cfg'));
  assert.equal(dm.valueFor(D, 'bills-' + b.date.slice(0, 7)).length, 1);
  near(dm.bal(D, c), 360, 'customer balance');
});

test('bal(): opening + bills - payments; ledger running balance', () => {
  const D = fresh(), c = cust(D, 'BAL', { open: 1000 });
  bill(D, null, c, [{ cr: 1, gw: 52, rt: 10 }], { paid: 0 });
  D.pay.push({ id: dm.uid(), date: today, cust: c.id, amt: 300, note: '' });
  near(dm.bal(D, c), 1200, 'balance');
  const L = dm.ledgerRows(D, c); near(L[L.length - 1].r, 1200, 'ledger closing');
});

test('second bill carries old balance; editing first bill shifts later bill (shiftLater)', () => {
  const D = fresh(), c = cust(D, 'SHIFT');
  const b1 = bill(D, null, c, [{ cr: 1, gw: 102, rt: 10 }], { paid: 0 });
  const b2 = bill(D, null, c, [{ cr: 1, gw: 52, rt: 10 }], { paid: 0 });
  assert.deepEqual([b2.f.old, b2.f.gt, b2.f.bal], [1000, 1500, 1500]);
  editBill(D, null, b1.id, B => { B.f.paid = 400; });
  const n2 = D.bills.find(b => b.id === b2.id);
  assert.deepEqual([n2.f.old, n2.f.gt, n2.f.bal], [600, 1100, 1100]);
  near(dm.bal(D, c), 1100, 'balance after edit');
});

test('edit moves bill to another customer: both customers stay correct', () => {
  const D = fresh(), a = cust(D, 'A'), b = cust(D, 'B');
  const b1 = bill(D, null, a, [{ cr: 1, gw: 102, rt: 10 }], { paid: 0 });
  editBill(D, null, b1.id, B => { dm.setBillCustomer(D, B, b.id); });
  near(dm.bal(D, a), 0, 'old customer'); near(dm.bal(D, b), 1000, 'new customer');
});

test('saveStamp(): bills saved in the same millisecond still get increasing save times', () => {
  const D = fresh(), c = cust(D, 'SAME');
  const ts = [1, 2, 3].map(() => bill(D, null, c, [{ cr: 1, gw: 12, rt: 10 }], {}).t);
  assert.ok(ts[0] < ts[1] && ts[1] < ts[2], 'strictly increasing: ' + ts);
  assert.equal(D.bills[2].f.old, 200, 'third bill carries both earlier bills');
});

test('receiveBillPayment(): cap at due, log, shifts later bills', () => {
  const D = fresh(), c = cust(D, 'PAY');
  const b = bill(D, null, c, [{ cr: 1, gw: 102, rt: 10 }], { paid: 0 });
  const later = bill(D, null, c, [{ cr: 1, gw: 12, rt: 10 }], {});
  assert.match(dm.receiveBillPayment(D, null, b.id, 5000).error, /more than/);
  assert.equal(b.paid, 0);
  const r = dm.receiveBillPayment(D, null, b.id, 250, 'cash');
  assert.ok(r.ok); assert.deepEqual([b.paid, b.f.paid, b.bal], [250, 250, 750]); assert.equal(b.pl.length, 1);
  assert.equal(later.f.old, 750, 'later bill old balance shifted');
  near(dm.bal(D, c), 850, 'customer balance');
  assert.match(dm.receiveBillPayment(D, null, b.id, 0).error, /amount/);
});

test('dashboard payment: reduces balance; adjustments excluded from collections', () => {
  const D = fresh(), c = cust(D, 'DP');
  bill(D, null, c, [{ cr: 1, gw: 102, rt: 10 }], { paid: 0 });
  assert.match(dm.addCustomerPayment(D, c.id, { amt: 0 }).error, /amount/);
  const r = dm.addCustomerPayment(D, c.id, { date: today, amt: 400 });
  assert.match(r.message, /Remaining ₹600/);
  near(dm.bal(D, c), 600, 'balance'); near(dm.prevColl(D, today, today), 400, 'collection');
  D.pay.push({ id: dm.uid(), date: today, cust: c.id, amt: 100, note: 'Balance adjustment' });
  near(dm.prevColl(D, today, today), 400, 'adjustment not collected'); near(dm.bal(D, c), 500, 'adjustment reduces balance');
  assert.match(dm.addCustomerPayment(D, c.id, { amt: 900 }).message, /overpaid/);
});

test('stock: stk() = inward - sold; crOut() = issued - returned crates', () => {
  const D = fresh(), c = cust(D, 'STK');
  D.inw.push({ id: dm.uid(), date: today, prod: 'p1', kg: 1000, cr: 50, sup: 's', rate: 10, total: 10000, paid: 0 });
  bill(D, null, c, [{ cr: 10, gw: 320, rt: 10 }], { rc: 3 });
  near(dm.stk(D, 'p1'), 700, 'stock'); near(dm.sold(D, 'p1'), 300, 'sold'); near(dm.crOut(D, c.id), 7, 'crates');
  near(dm.emptyCratesInStore(D), 43, 'empty crates in store');
});

test('addInward(): creates product and supplier, payable balance, linked trip', () => {
  const D = fresh();
  assert.match(dm.addInward(D, { kg: 1 }).error, /product name/);
  const trip = dm.tripFromForm('in', { vno: 'KA05', driver: 'Dan', dadv: '200' });
  const r = dm.addInward(D, { date: today, type: 'Papaya', name: 'Red Papaya', kg: '200', rate: '15', supplier: 'Ravi', paid: '1000' }, trip);
  assert.ok(r.ok);
  const pr = D.prod.find(x => x.name === 'Red Papaya'), s = D.sup.find(x => x.name === 'Ravi');
  assert.equal(pr.type, 'Papaya'); near(dm.sbal(D, s), 2000, 'supplier balance'); near(dm.stk(D, pr.id), 200, 'stock in');
  assert.equal(D.trip[0].link, D.inw[0].id, 'trip linked');
  dm.addSupplierPayment(D, s.id, { date: today, amt: 500 }); near(dm.sbal(D, s), 1500, 'after supplier payment');
  dm.deleteInward(D, D.inw[0].id); assert.equal(D.trip.length, 0, 'linked trip removed');
});

test('outward recon(): matched, crate mismatch, weight tolerance, cash', () => {
  const D = fresh(), c = cust(D, 'OUT');
  const o = { id: dm.uid(), no: 'OUT-001', date: today, prod: 'p1', vno: 'KA01', sales: 'Ram', lc: 20, lg: 500, cih: 1000 };
  D.out.push(o);
  bill(D, null, c, [{ cr: 15, gw: 375, rt: 10 }], { paid: 2000 }, { out: o.id });
  Object.assign(o, { rc: 5, rg: 125, dmg: 0, ccol: 2000, cret: 3000, cex: 0, rdone: true });
  let r = dm.recon(D, o);
  assert.deepEqual([r.sc, r.sg, r.dc, r.dg, r.col, r.exCash, r.dm, r.ok], [15, 375, 0, 0, 2000, 3000, 0, true]);
  assert.equal(dm.statusKey(o, r), 'pending');
  o.rc = 4; r = dm.recon(D, o); assert.deepEqual([r.dc, r.ok], [1, false]); assert.equal(dm.statusKey(o, r), 'mismatch');
  assert.match(dm.reconMessage(D, o, r).text, /1 crate\(s\) not accounted/);
  o.rc = 5; o.rg = 123.5; assert.ok(dm.recon(D, o).sok, 'within tol 2');
  o.rg = 122; assert.ok(!dm.recon(D, o).sok, 'outside tol');
  o.rg = 125; o.cret = 2900; assert.ok(!dm.recon(D, o).cok, 'cash short');
});

test('outward approve flow: validation, numbering, mismatch needs comment, reopen', () => {
  const D = fresh();
  assert.match(dm.addOutward(D, null, { date: today, name: 'Banana', lc: '10' }).error, /vehicle/);
  const { entry: o } = dm.addOutward(D, null, { date: today, name: 'Banana', lc: '10' }, dm.tripFromForm('out', { vno: 'ka02', sales: 'Ram', cash: '500' }));
  assert.equal(D.trip[0].link, o.id, 'trip linked to the entry'); assert.equal(o.sales, 'Ram');
  assert.deepEqual([o.no, o.vno], ['OUT-001', 'KA02']);
  assert.equal(dm.nextOutNo(D), 'OUT-002');
  assert.match(dm.approveOutward(D, null, o.id, '').error, /returns first/);
  dm.saveReturns(D, null, o.id, { rc: 3 }); assert.ok(o.rdone);
  assert.match(dm.approveOutward(D, null, o.id, '').error, /comment/);
  assert.ok(dm.approveOutward(D, null, o.id, 'crates lost').ok); assert.ok(o.ap.variance);
  assert.equal(dm.statusKey(o, dm.recon(D, o)), 'approved');
  assert.match(dm.saveReturns(D, null, o.id, { rc: 1 }).error, /approved/);
  dm.reopenOutward(D, o.id); assert.ok(!o.ap);
});

test('settings: custom formula column + footer feed calc()', () => {
  const D = fresh();
  D.cfg.cols.push({ id: 'comm', label: 'Commission', t: 'f', f: 'am*0.05' });
  D.cfg.foot.push({ id: 'tcomm', label: 'Total commission', t: 'f', f: 'sum(comm)' });
  const b = dm.newBill(D); b.rows = [{ item: 'p1', cr: 1, gw: 102, rt: 10 }]; dm.calc(D, b);
  assert.deepEqual([b.rows[0].comm, b.f.tcomm], [50, 50]);
});

test('mig(): old config without discount/routes is upgraded, idempotent', () => {
  const D = fresh();
  D.cfg.foot = D.cfg.foot.filter(f => f.id !== 'disc'); D.cfg.foot.find(f => f.id === 'gt').f = 'tot+old'; delete D.cfg.routes;
  assert.ok(dm.mig(D.cfg)); assert.ok(D.cfg.foot.some(f => f.id === 'disc'));
  assert.equal(D.cfg.foot.find(f => f.id === 'gt').f, 'tot+old-disc'); assert.equal(D.cfg.routes.length, 3);
  assert.ok(!dm.mig(D.cfg));
});

/** A company with one person in each role. Login is on (the System Admin has a PIN). */
function people() {
  const D = fresh();
  D.emp.push({ id: 'sa', name: 'Owner', role: 'System Admin', pin: '1111', monthly: 50000 }, { id: 'sp', name: 'Ram', role: 'Sales Representative', pin: '2222', monthly: 15000 },
    { id: 'ac', name: 'Acc', role: 'Accountant', pin: '3333', monthly: 25000 }, { id: 'dr', name: 'Dan', role: 'Driver', pin: '4444', monthly: 18000 },
    { id: 'lb', name: 'Hari', role: 'Labour/Helper', pin: '5555', monthly: 12000 }, { id: 'pr', name: 'Boss', role: 'Proprietary', pin: '6666', monthly: 0 });
  return { D, E: Object.fromEntries(D.emp.map(e => [e.id, e])) };
}

test('access: login lock, role screens, the Sales Representative edit window, last System Admin', () => {
  const D = fresh(), c = cust(D, 'ACC');
  assert.ok(!dm.loginRequired(D) && dm.hasFullAccess(D, null));
  assert.equal(dm.allowedViews(D, null).includes('me'), false, 'no login: no personal page');
  const { D: P, E } = people(); assert.ok(dm.loginRequired(P)); assert.ok(!dm.hasFullAccess(P, null)); assert.deepEqual(dm.userViews(P, null), []);
  assert.deepEqual(dm.allowedViews(P, E.sa), ['dash', 'bill', 'bills', 'cust', 'stock', 'emp', 'access', 'set', 'me']);
  assert.deepEqual(dm.allowedViews(P, E.pr), ['dash', 'bill', 'bills', 'cust', 'stock', 'emp', 'access', 'me']);
  assert.deepEqual(dm.allowedViews(P, E.ac), ['dash', 'bills', 'cust', 'stock', 'access', 'me']);
  assert.deepEqual(dm.allowedViews(P, E.sp), ['dash', 'bill', 'bills', 'cust', 'reg', 'rs', 'me']);
  assert.deepEqual(dm.allowedViews(P, E.dr), ['me']); assert.deepEqual(dm.allowedViews(P, E.lb), ['me']);
  assert.ok(dm.reachableViews(P, E.ac).includes('rep') && dm.reachableViews(P, E.sa).includes('ds') && !dm.reachableViews(P, E.pr).includes('ds'));
  assert.equal(dm.dataScope(P, E.ac), 'all'); assert.equal(dm.dataScope(P, E.sp), 'own'); assert.equal(dm.dataScope(P, E.dr), 'own');
  assert.ok(dm.hasFullAccess(P, E.pr) && !dm.hasFullAccess(P, E.ac)); assert.ok(dm.canApprove(P, E.ac) && !dm.canApprove(P, E.sp));
  const U = E.sp, b = bill(P, U, cust(P, 'ACC2'), [{ cr: 1, gw: 12, rt: 10 }], {});
  assert.equal(b.by, 'Ram'); assert.ok(dm.canEdit(P, U, b)); b.date = '2000-01-01'; assert.ok(!dm.canEdit(P, U, b));
  b.date = today; b.by = 'Someone'; assert.ok(!dm.canEdit(P, U, b)); assert.ok(!dm.canEdit(P, E.ac, b), 'an accountant does not edit bills'); assert.ok(dm.canEdit(P, E.pr, b));
  assert.ok(dm.isLastSuperAdmin(P, E.sa));
  assert.match(dm.updateEmployee(P, 'sa', 'role', 'Proprietary').error, /System Admin/); assert.match(dm.deleteEmployee(P, 'sa').error, /System Admin/);
  assert.match(dm.setActive(P, 'sa', false).error, /at least one/);
  assert.equal(dm.checkPin(P, 'sp', '9999'), null); assert.equal(dm.checkPin(P, 'sp', '2222').name, 'Ram');
  assert.ok(dm.setActive(P, 'sp', false).ok); assert.equal(dm.checkPin(P, 'sp', '2222'), null, 'a switched-off login cannot sign in'); dm.setActive(P, 'sp', true); assert.ok(dm.checkPin(P, 'sp', '2222'));
});

test('access: old role names are read as the new roles', () => {
  const D = fresh(), snap = { cfg: D.cfg, emp: [{ id: 'a', name: 'O', role: 'Super Admin', pin: '1' }, { id: 'b', name: 'P', role: 'Admin' }, { id: 'c', name: 'S', role: 'Sales Person' }] };
  dm.applySnapshot(D, snap); assert.deepEqual(D.emp.map(e => e.role), ['System Admin', 'Proprietary', 'Sales Representative']); assert.ok(dm.loginRequired(D));
  assert.equal(dm.normRole('Driver'), 'Driver'); assert.equal(dm.addEmployee(D, { name: 'X', role: 'Admin' }).ok, true); assert.equal(D.emp.at(-1).role, 'Proprietary');
});

test('access: roles can be reconfigured by a System Admin only; a role keeps what it must', () => {
  const { D, E } = people();
  assert.match(dm.setRole(D, E.pr, 'Accountant', { views: ['dash'] }).error, /Only a System Admin/);
  assert.ok(dm.setRole(D, E.sa, 'Accountant', { views: ['dash', 'rep', 'set', 'users'], scope: 'own' }).ok);
  assert.deepEqual(dm.roleConfig(D, 'Accountant'), { views: ['dash', 'rep'], scope: 'own' }, 'Settings and Users are never given to other roles');
  assert.equal(dm.dataScope(D, E.ac), 'own');
  assert.match(dm.setRole(D, E.sa, 'System Admin', { views: [] }).error, /full access/); assert.match(dm.setRole(D, E.sa, 'Chef', {}).error, /Unknown/);
  D.cfg.roles['System Admin'] = { views: [], scope: 'own' }; assert.ok(dm.roleConfig(D, 'System Admin').views.includes('set') && dm.roleConfig(D, 'System Admin').scope == 'all');
  dm.resetRoles(D); assert.deepEqual(dm.roleConfig(D, 'Accountant').views, dm.DEFAULT_ROLES.Accountant.views);
});

test('access: extra screens for a Driver can be given by Proprietary or Accountant, within limits', () => {
  const { D, E } = people();
  assert.ok(dm.setGrant(D, E.ac, 'dr', 'rs', true).ok); assert.deepEqual(dm.allowedViews(D, E.dr), ['rs', 'me']);
  assert.equal(dm.setGrant(D, E.ac, 'dr', 'emp', true).error, 'You can only give screens you have yourself');
  assert.match(dm.setGrant(D, E.ac, 'dr', 'set', true).error, /cannot be given/); assert.match(dm.setGrant(D, E.ac, 'sp', 'stock', true).error, /Drivers and Labour/);
  assert.match(dm.setGrant(D, E.dr, 'lb', 'rs', true).error, /not allowed/, 'a driver cannot give access');
  assert.ok(dm.setGrant(D, E.pr, 'lb', 'emp', true).ok); assert.ok(dm.setGrant(D, E.sa, 'sp', 'stock', true).ok, 'a System Admin can give to anyone');
  assert.ok(dm.can(D, E.lb, 'emp')); dm.setGrant(D, E.ac, 'dr', 'rs', false); assert.deepEqual(dm.allowedViews(D, E.dr), ['me']);
});

test('access: scope own shows a Sales Representative only their bills, customers, outward entries and trips', () => {
  const { D, E } = people(), c1 = cust(D, 'MINE'), c2 = cust(D, 'THEIRS');
  const mine = bill(D, E.sp, c1, [{ cr: 1, gw: 12, rt: 10 }], {}), theirs = bill(D, E.pr, c2, [{ cr: 1, gw: 12, rt: 10 }], {});
  D.out.push({ id: 'o1', no: 'OUT-1', date: today, sales: 'ram' }, { id: 'o2', no: 'OUT-2', date: today, sales: 'Other' });
  D.trip.push({ id: 't1', dir: 'out', link: 'o1', sales: 'Ram' }, { id: 't2', dir: 'in', link: 'i1', driver: 'Dan', helpers: ['Hari'] }, { id: 't3', dir: 'in', link: 'i2', sales: 'Other' });
  D.inw.push({ id: 'i1' }, { id: 'i2' });
  const v = dm.scopedData(D, E.sp);
  assert.deepEqual(v.bills.map(b => b.id), [mine.id]); assert.deepEqual(v.cust.map(c => c.name), ['MINE']); assert.deepEqual(v.out.map(o => o.id), ['o1']); assert.deepEqual(v.trip.map(t => t.id), ['t1']);
  assert.equal(v.sup.length, 0); assert.equal(v.cfg, D.cfg, 'settings are shared'); assert.equal(D.bills.length, 2, 'the real data is untouched');
  assert.deepEqual(dm.scopedData(D, E.dr).trip.map(t => t.id), ['t2']); assert.deepEqual(dm.scopedData(D, E.lb).trip.map(t => t.id), ['t2'], 'a helper sees the trips they were on');
  assert.equal(dm.scopedData(D, E.ac), D, 'scope all returns the data itself'); assert.equal(dm.scopedData(D, E.sa), D);
});

test('access: a Sales Representative gets their only open outward entry picked automatically', () => {
  const D = fresh(), U = { id: 'sp', name: 'Ram', role: 'Sales Representative' };
  D.out.push({ id: 'o1', no: 'OUT-001', date: today, sales: ' ram ' });
  const B = dm.newBill(D); dm.autoOutward(D, U, B); assert.equal(B.out, 'o1');
  D.out.push({ id: 'o2', no: 'OUT-002', date: today, sales: 'Ram' });
  const B2 = dm.newBill(D); dm.autoOutward(D, U, B2); assert.equal(B2.out, undefined, 'two entries -> no auto pick');
});

test('my pay: this month, past salaries and advances month by month', () => {
  const D = fresh(), e = { id: 'e1', name: 'Dan', role: 'Driver', monthly: 10000, doj: '2026-09-15' }; D.emp.push(e);
  dm.addAdvance(D, 'e1', { date: '2026-09-20', amt: '3000' }); dm.addAdvance(D, 'e1', { date: '2026-10-05', amt: '2000' });
  D.trip.push({ id: 't', dir: 'in', dep: '2026-11-03T06:00', driver: 'Dan', advs: [{ emp: 'Dan', amt: 500, at: '2026-11-03T07:00' }] });
  dm.paySalary(D, 'e1', '2026-09', undefined, '2026-09-30'); dm.paySalary(D, 'e1', '2026-10', undefined, '2026-10-31');
  const now = new Date(2026, 10, 20), h = dm.salaryHistory(D, e, now);
  assert.deepEqual(h.map(x => x.month), ['2026-11', '2026-10', '2026-09']);
  const sep = h[2], oct = h[1], nov = h[0];
  near(sep.taken, 3000); near(sep.recovered, 3000); near(sep.net, 7000); assert.equal(sep.paidOn, '2026-09-30'); near(sep.closing, 0);
  near(oct.taken, 2000); near(oct.net, 8000); assert.ok(nov.current && !nov.paid && nov.net === null); near(nov.taken, 500); near(nov.planned, 500);
  const s = dm.myPaySummary(D, e, now); assert.equal(s.month, '2026-11'); near(s.credited, 15000); near(s.totalAdvances, 5500); near(s.totalRecovered, 5000); near(s.net, 9500);
  assert.equal(s.advances.length, 1); assert.match(s.advances[0].t, /Trip advance/);
});

test('payroll: trip and cash advances reduce net pay; salary sync', () => {
  const D = fresh(), m = today.slice(0, 7), e = { id: 'e1', name: 'Driver Dan', role: 'Driver', monthly: 15000 };
  D.emp.push(e);
  D.trip.push({ id: dm.uid(), dir: 'out', date: today, driver: 'driver dan ', dadv: 500, bata: 200 });
  D.eadv.push({ id: dm.uid(), emp: 'e1', date: today, amt: 1000, note: '' });
  near(dm.advanceTotal(D, e, m), 1500, 'advances'); near(dm.tripBata(D, e, m), 200, 'bata'); near(dm.netPay(D, e, m), 13500, 'net');
  dm.updateEmployee(D, 'e1', 'annual', '240000', true); assert.equal(e.monthly, 20000);
  assert.match(dm.addEmployee(D, {}).error, /name/);
});

test('backup: export → import round trip; bills merge by id', () => {
  const D = fresh(), c = cust(D, 'BK');
  bill(D, null, c, [{ cr: 1, gw: 52, rt: 10 }], {});
  const json = dm.exportBackup(D), parsed = JSON.parse(json);
  assert.equal(parsed.app, 'billing-platform'); assert.equal(parsed.v, 1);
  const E = dm.emptyData(); E.cfg = dm.defCfg();
  const r = dm.importBackup(E, json);
  assert.ok(r.ok); assert.equal(E.bills.length, 1); near(dm.bal(E, E.cust.find(x => x.name === 'BK')), 500, 'balance');
  dm.importBackup(E, json); assert.equal(E.bills.length, 1, 'no duplicate bills');
  assert.match(dm.importBackup(E, 'nope').error, /valid/);
  const S = dm.emptyData(); dm.applySnapshot(S, Object.fromEntries(dm.allKeys(D).map(k => [k, dm.valueFor(D, k)])));
  assert.equal(S.bills.length, 1, 'snapshot round trip');
});

test('reports: periods, sales report totals, outstanding and reminders', () => {
  const D = fresh(), c = cust(D, 'REP', { due: today, mob: '9876543210' });
  bill(D, null, c, [{ cr: 2, gw: 104, rt: 10 }], { paid: 300, disc: 20 });
  const [f, e] = dm.repRange('month');
  const r = dm.salesReport(D, f, e);
  assert.deepEqual([r.totals.sales, r.totals.collected, r.totals.credit, r.totals.discount, r.totals.count], [980, 300, 680, 20, 1]);
  const cs = dm.outstanding(D);
  assert.equal(cs.length, 1); assert.equal(cs[0].days, 0); assert.equal(dm.dueStatus(0).label, 'Due today');
  const rem = dm.reminders(D, cs);
  assert.equal(rem.list.length, 1); assert.match(rem.summary, /REP \| 9876543210/);
  assert.match(dm.waLink('98765 43210', 'hi'), /^https:\/\/wa\.me\/919876543210\?text=hi$/);
  assert.match(dm.salesCsv(D, f, e), /^No,Date,Customer/);
  assert.equal(dm.series(D, 'w').length, 8); assert.equal(dm.series(D, 'm').length, 6);
});

test('searchCustomers(): by name, by phone digits (3+), case-insensitive, max 6, empty gives none', () => {
  const D = fresh(); cust(D, 'Sridevi', { mob: '98450 12345' }); cust(D, 'Ram', { mob: '+91 98765 43210' });
  assert.deepEqual(dm.searchCustomers(D, 'sri').map(c => c.name).sort(), ['SRI MANJUNATHA', 'SRIDEVI', 'Sridevi'].sort());
  assert.deepEqual(dm.searchCustomers(D, '98450').map(c => c.name), ['Sridevi'], 'phone prefix');
  assert.deepEqual(dm.searchCustomers(D, '9876543210').map(c => c.name), ['Ram'], 'full number matches stored +91 form');
  assert.deepEqual(dm.searchCustomers(D, '98'), [], 'fewer than 3 digits does not match phones');
  assert.deepEqual(dm.searchCustomers(D, '   '), []); assert.deepEqual(dm.searchCustomers(D, 'zzz nobody'), []);
  for (let i = 0; i < 10; i++) cust(D, 'Many ' + i);
  assert.equal(dm.searchCustomers(D, 'many').length, 6, 'capped at 6');
});

test('comparePeriods(): yesterday, same days last week, same days last month (clamped)', () => {
  const c = dm.comparePeriods(new Date(2026, 10, 29));            // Sun 29 Nov 2026
  assert.deepEqual([c.today.f, c.today.e], ['2026-11-28', '2026-11-28']);
  assert.deepEqual([c.week.f, c.week.e], ['2026-11-16', '2026-11-22']);   // Mon 23 Nov is this week's start
  assert.deepEqual([c.month.f, c.month.e], ['2026-10-01', '2026-10-29']);
  const m = dm.comparePeriods(new Date(2026, 2, 31));            // 31 Mar: February has 28 days
  assert.deepEqual([m.month.f, m.month.e], ['2026-02-01', '2026-02-28']);
  assert.equal(c.month.label, 'vs last month');
});

test('pctChange(): percent vs previous period, null when nothing to compare', () => {
  assert.equal(dm.pctChange(1120, 1000), 12); assert.equal(dm.pctChange(950, 1000), -5);
  assert.equal(dm.pctChange(1000, 1000), 0); assert.equal(dm.pctChange(5, 0), null); assert.equal(dm.pctChange(0, 0), null);
  assert.equal(dm.pctChange(1, 3), -66.7);
});

/* ---------- Golden baseline (same scenario as tests/run.js) ---------- */
test('golden baseline matches tests/baseline.json from v8', () => {
  const D = fresh(), r2 = dm.r2;
  const a = cust(D, 'ALPHA', { open: 250 }), b = cust(D, 'BETA');
  D.inw.push({ id: 'i1', date: today, prod: 'p1', kg: 2000, cr: 100, sup: 's1', rate: 12, total: 24000, paid: 10000 });
  D.sup.push({ id: 's1', name: 'Supplier' });
  D.spay.push({ id: 'sp1', date: today, sup: 's1', amt: 4000 });
  const o = { id: 'o1', no: 'OUT-001', date: today, prod: 'p1', vno: 'KA', sales: 'Ram', lc: 40, lg: 1000, cih: 500 };
  D.out.push(o);
  const b1 = bill(D, null, a, [{ cr: 10, gw: 260, rt: 18 }, { cr: 4, gw: 101.5, rt: 17.5 }], { disc: 50, paid: 2000, rc: 6 }, { out: 'o1' });
  bill(D, null, b, [{ cr: 20, gw: 505, rt: 16 }], { paid: 7000, rc: 20 }, { out: 'o1' });
  bill(D, null, a, [{ cr: 3, gw: 80, rt: 20 }], { paid: 0 });
  D.pay.push({ id: 'p1', date: today, cust: a.id, amt: 1500, note: '' });
  editBill(D, null, b1.id, B => { B.f.paid = 2500; });
  Object.assign(o, { rc: 6, rg: 133.5, dmg: 0, ccol: 9500, cret: 10000, cex: 0, rdone: true });
  const rc = dm.recon(D, o), bk = dm.bkt(D, today, today, 'x'), pick = (x, ks) => Object.fromEntries(ks.map(k => [k, x[k]]));
  const bf = x => ({ no: String(x.no), f: x.f, kg: x.kg, cr: x.cr, billed: x.billed, paid: x.paid, bal: x.bal, rows: x.rows.map(r => pick(r, ['cr', 'gw', 'lw', 'nw', 'rt', 'am'])) });
  const got = JSON.parse(JSON.stringify({
    bills: D.bills.map(bf),
    balances: { ALPHA: r2(dm.bal(D, a)), BETA: r2(dm.bal(D, b)) },
    ledgerALPHA: dm.ledgerRows(D, a).map(x => [x.t, x.dr, x.cr, r2(x.r)]),
    stock: r2(dm.stk(D, 'p1')), cratesOut: { ALPHA: dm.crOut(D, a.id), BETA: dm.crOut(D, b.id), all: dm.crOut(D) },
    supplierBal: r2(dm.sbal(D, D.sup[0])),
    recon: pick(rc, ['sc', 'sg', 'sn', 'exC', 'exG', 'dc', 'dg', 'col', 'dcol', 'exCash', 'dm', 'ok']),
    today: { sales: r2(bk.s), recv: r2(bk.recv), credit: r2(bk.credit), coll: r2(bk.coll), prevColl: r2(dm.prevColl(D, today, today)) },
    nextBillNo: D.cfg.next,
  }));
  const want = JSON.parse(readFileSync(fileURLToPath(new URL('../../../../tests/baseline.json', import.meta.url)), 'utf8'));
  assert.deepEqual(got, want);
});

test('trip: expenses are deducted from the trip cash; advances listed separately', () => {
  const t = dm.tripFromForm('in', { vno: 'ka05ab1', driver: 'Dan', sales: 'Ram', helpers: ['Hari', ' ', 'Jo'], cash: '3000', fuel: '1200', toll: '300', load: '400', bata: '500', food: '200', misc: '100',
    advs: [{ emp: 'Dan', amt: '500', at: '2026-12-01T08:00' }, { emp: '', amt: '50' }, { emp: 'Hari', amt: '0' }] });
  assert.equal(t.vno, 'KA05AB1'); assert.deepEqual(dm.tripHelpers(t), ['Hari', 'Jo']); assert.equal(t.advs.length, 1, 'rows without employee or amount dropped');
  near(dm.tripExpense(t), 2700, 'expense'); near(dm.tripBalance(t), 300, 'balance +'); near(dm.tripAdvances(t), 500, 'advances');
  const s = dm.tripSummary(t); assert.equal(s.status, 'unspent'); assert.equal(s.lines.length, 6);
  t.cash = 2000; near(dm.tripBalance(t), -700, 'overspent is negative'); assert.equal(dm.tripSummary(t).status, 'overspent');
  assert.deepEqual(dm.tripPeople(t), ['Dan', 'Ram', 'Hari', 'Jo']);
  assert.equal(dm.tripFromForm('in', {}), null);
});

test('payroll: advances carry over until recovered from salary on pay day', () => {
  const D = fresh(), e = { id: 'e1', name: 'Dan', role: 'Driver', monthly: 10000 }; D.emp.push(e);
  D.trip.push({ id: 't1', dir: 'in', date: '2026-10-05', dep: '2026-10-05T06:00', driver: 'Dan', advs: [{ emp: 'dan', amt: 4000, at: '2026-10-05T07:00' }] });
  dm.addAdvance(D, 'e1', { date: '2026-10-20', amt: '9000', note: 'cash' });
  let a = dm.advanceAccount(D, e, '2026-10'); near(a.due, 13000); near(a.deduction, 10000, 'salary covers at most its amount'); near(a.closing, 3000);
  near(dm.netPay(D, e, '2026-10'), 0);
  assert.match(dm.paySalary(D, 'e1', '2026-10', 14000).error, /more than/);
  assert.ok(dm.paySalary(D, 'e1', '2026-10', 6000).ok);
  assert.match(dm.paySalary(D, 'e1', '2026-10').error, /already paid/);
  a = dm.advanceAccount(D, e, '2026-10'); assert.ok(a.paid); near(a.deduction, 6000); near(a.closing, 7000); near(dm.netPay(D, e, '2026-10'), 4000);
  dm.addAdvance(D, 'e1', { date: '2026-11-03', amt: '1000' });
  a = dm.advanceAccount(D, e, '2026-11'); near(a.opening, 7000, 'balance carried'); near(a.added, 1000); near(a.due, 8000); near(a.deduction, 8000);
  assert.ok(dm.paySalary(D, 'e1', '2026-11').ok); near(dm.advanceAccount(D, e, '2026-11').closing, 0);
  assert.equal(dm.employeeAdvances(D, e, '2026-11').length, 1, 'recoveries are not listed as advances');
  assert.ok(dm.undoSalary(D, 'e1', '2026-11').ok); assert.ok(!dm.advanceAccount(D, e, '2026-11').paid);
});

test('bill wastage: new bill rows start without an item; wastage adds to outward damage', () => {
  const D = fresh(); assert.ok(D.cfg.cols.some(c => c.id == 'wst'), 'default layout has the wastage column');
  assert.ok(dm.newBill(D).rows.every(r => r.item === ''), 'item starts empty');
  const old = dm.defCfg(); old.cols = old.cols.filter(c => c.id != 'wst'); assert.ok(dm.mig(old)); assert.deepEqual(old.cols.map(c => c.id).slice(3, 6), ['lw', 'nw', 'wst'], 'migration inserts it after Net Wt');
  const { entry: o } = dm.addOutward(D, null, { date: today, name: 'Banana', lc: '10', lg: '300' }, dm.tripFromForm('out', { vno: 'KA1' }));
  Object.assign(o, { rc: 2, rg: 50, dmg: 3, rdone: true });
  const c = D.cust[0], B = dm.newBill(D); B.cust = c.id; B.out = o.id; B.rows = [{ item: 'p1', cr: 5, gw: 120, rt: 10, wst: 4 }, { item: 'p1', cr: 2, gw: 50, rt: 10, wst: 1.5 }]; dm.calc(D, B);
  assert.ok(dm.saveBill(D, null, B).ok);
  const r = dm.recon(D, o); near(r.wst, 5.5, 'wastage from bills'); near(r.dmgTotal, 8.5, 'damage + wastage'); near(r.exG, 241.5, 'expected sold uses the total damage');
});

test('registers: inward and outward filter by date range and route', () => {
  const D = fresh();
  D.inw.push({ id: 'a', date: '2026-11-01', kg: 1, route: 'r1' }, { id: 'b', date: '2026-11-10', kg: 1, route: 'r2' }, { id: 'c', date: '2026-11-20', kg: 1, route: 'r1' });
  assert.deepEqual(dm.inwardRows(D, { from: '2026-11-05', to: '2026-11-25' }).map(i => i.id), ['c', 'b']);
  assert.deepEqual(dm.inwardRows(D, { route: 'r1' }).map(i => i.id), ['c', 'a']);
  D.out.push({ id: 'x', no: 'OUT-001', date: '2026-11-01', route: 'r1', lc: 1 }, { id: 'y', no: 'OUT-002', date: '2026-11-10', route: 'r2', lc: 1 });
  assert.deepEqual(dm.outwardRows(D, { from: '2026-11-05' }).map(x => x.o.id), ['y']);
  assert.deepEqual(dm.outwardRows(D, { route: 'r1', to: '2026-11-30' }).map(x => x.o.id), ['x']);
  D.trip.push({ id: 't', link: 'x' }); dm.deleteOutward(D, 'x'); assert.equal(D.trip.length, 0, 'linked trip removed with the entry');
});

test('inventorySummary: stock on hand, month movement vs last month, payables, alerts', () => {
  const D = fresh(), now = new Date(2026, 11, 15), c = D.cust[0];
  D.prod.push({ id: 'p2', name: 'Papaya', type: '' });
  D.sup.push({ id: 's1', name: 'Ravi' });
  D.inw.push({ id: 'i1', date: '2026-12-02', prod: 'p1', kg: 1000, cr: 40, sup: 's1', total: 10000, paid: 4000 }, { id: 'i2', date: '2026-11-05', prod: 'p1', kg: 500, cr: 20, sup: 's1', total: 5000, paid: 5000 });
  const mk = (id, date, nw, wst) => ({ id, no: id, date, cust: c.id, out: 'store', rows: [{ item: 'p1', nw, cr: 1, wst }], f: {}, kg: nw, cr: 1 });
  D.bills.push(mk('b1', '2026-12-03', 300, 5), mk('b2', '2026-11-04', 100, 0), mk('b3', '2026-12-04', 50, 2));
  D.bills.push({ ...mk('b4', '2026-12-04', 20, 0), rows: [{ item: 'p2', nw: 20, cr: 1 }] });
  const v = dm.inventorySummary(D, now);
  near(v.onHand, 1030, 'on hand');   // p1 1500-450 = 1050, p2 -20
  const p1 = v.products.find(x => x.p.id == 'p1'), p2 = v.products.find(x => x.p.id == 'p2');
  near(p1.avail, 1050); near(p2.avail, -20); assert.deepEqual(v.negative.map(x => x.p.id), ['p2']);
  near(v.month.in.kg, 1000); near(v.prev.in.kg, 500); near(v.month.out, 370); near(v.prev.out, 100); near(v.month.waste, 7);
  near(v.payable, 6000); assert.equal(v.payables[0].s.name, 'Ravi');
  assert.equal(v.movement.length, 14); assert.equal(v.movement.at(-1).d, '2026-12-15');
});

test('stockByType: totals per product type, alert thresholds, worst first', () => {
  const D = fresh();
  D.prod.length = 0;
  D.prod.push({ id: 'a', name: 'Small', type: 'Banana', low: 100 }, { id: 'b', name: 'Big', type: 'Banana', low: 50 }, { id: 'c', name: 'Red', type: 'Papaya' }, { id: 'd', name: 'Misc' }, { id: 'e', name: 'Gone', type: 'Mango', low: 10 });
  D.inw.push({ id: 'i1', date: today, prod: 'a', kg: 300 }, { id: 'i2', date: today, prod: 'b', kg: 400 }, { id: 'i3', date: today, prod: 'c', kg: 90 }, { id: 'i4', date: today, prod: 'd', kg: 10 }, { id: 'i5', date: today, prod: 'e', kg: 20 });
  const cust = D.cust[0], sell = (item, nw) => D.bills.push({ id: 'b' + item, no: item, date: today, cust: cust.id, out: 'store', rows: [{ item, nw, cr: 1 }], f: {}, kg: nw, cr: 1 });
  sell('a', 250); sell('e', 20);
  const t = dm.stockByType(D), by = k => t.find(x => x.type == k);
  assert.deepEqual(t.map(x => x.type), ['Mango', 'Banana', 'Other', 'Papaya'], 'out of stock first, then low, then ok by name');
  near(by('Banana').avail, 450); assert.equal(by('Banana').status, 'low', 'Small has 50 left, below its alert of 100, although the type total is 450');
  assert.deepEqual(by('Banana').attention.map(x => x.p.id), ['a']);
  assert.equal(by('Mango').status, 'out'); assert.equal(by('Papaya').status, 'ok'); assert.equal(by('Other').status, 'ok', 'no threshold, no alert');
  D.prod[0].low = 0; D.prod[1].low = 500; assert.equal(dm.stockByType(D).find(x => x.type == 'Banana').status, 'low', 'type total 450 is below the sum of its thresholds');
  const v = dm.inventorySummary(D); assert.equal(v.lowProducts.length, 1, 'Big (400 left? no: 400 < 500) is low'); assert.ok(!('crates' in v) && !('outward' in v));
});

test('typeBreakdown: month inward, outward and supplier payable per product type', () => {
  const D = fresh(), c = D.cust[0], m = today.slice(0, 8);
  D.prod.length = 0; D.prod.push({ id: 'a', name: 'Small', type: 'Banana' }, { id: 'b', name: 'Red', type: 'Papaya' }, { id: 'z', name: 'Misc' });
  D.sup.push({ id: 's1', name: 'Ravi' }, { id: 's2', name: 'Sam' });
  D.inw.push({ id: 'i1', date: today, prod: 'a', kg: 100, cr: 4, sup: 's1', total: 3000, paid: 1000 }, { id: 'i2', date: today, prod: 'b', kg: 50, cr: 2, sup: 's1', total: 1000, paid: 0 },
    { id: 'i3', date: today, prod: 'a', kg: 10, cr: 1, sup: 's2', total: 500, paid: 500 });
  D.spay.push({ id: 'p1', date: today, sup: 's1', amt: 1500 });                       // Ravi owes 2000 + 1000 - 1500 = 1500, shared 2000 : 1000
  D.bills.push({ id: 'b1', no: '1', date: today, cust: c.id, out: 'store', rows: [{ item: 'a', nw: 40, wst: 3 }, { item: 'b', nw: 5 }], f: {}, kg: 45, cr: 1 });
  const t = dm.typeBreakdown(D), by = (L, k) => L.find(x => x.type == k);
  assert.deepEqual(t.types.sort(), ['Banana', 'Other', 'Papaya'], 'every type listed in every tile');
  near(by(t.inward, 'Banana').kg, 110); near(by(t.inward, 'Banana').amt, 3500); near(by(t.inward, 'Papaya').cr, 2); near(by(t.inward, 'Other').kg, 0);
  near(by(t.outward, 'Banana').kg, 40); near(by(t.outward, 'Banana').waste, 3); near(by(t.outward, 'Papaya').kg, 5);
  near(by(t.payable, 'Banana').amt, 1000); near(by(t.payable, 'Papaya').amt, 500);
  near(t.payable.reduce((a, x) => a + x.amt, 0), dm.totalPayable(D), 'types add up to the total payable');
});

test('formulas: validation, min/max/abs, invalid falls back to the default, reset', () => {
  const ids = ['a', 'b'];
  for (const ok of ['a+b', 'a*(b-1)', 'min(a,b)', 'max(a, b)*2', 'abs(a-b)', '-a+3.5']) assert.equal(dm.validateFormula(ok, ids), null, ok);
  for (const [bad, re] of [['', /Enter/], ['a+c', /Unknown name "c"/], ['a b', /operator/], ['(a+b', /Missing "\)"/], ['a+b)', /Unmatched/], ['a+', /ends with/], ['foo(a)', /not a function/], ['a;b', /Use only/], ['a**b', /Missing a value/], ['a+()', /Missing a value/]])
    assert.match(dm.validateFormula(bad, ids) || 'OK', re, bad);
  assert.equal(dm.ev('min(a,b)+max(a,b)+abs(a-b)', { a: 3, b: 10 }, () => 0), 3 + 10 + 7);
  const D = fresh(), id = 'trip.expense', t = { fuel: 100, toll: 50, misc: 20 };
  near(dm.tripExpense(t, D.cfg), 170, 'default');
  assert.ok(dm.setFormula(D.cfg, id, 'fuel+toll').ok); near(dm.tripExpense(t, D.cfg), 150, 'override applies'); assert.ok(dm.isCustomFormula(D.cfg, id));
  assert.match(dm.setFormula(D.cfg, id, 'fuel+oops').error, /Unknown name/); assert.equal(D.cfg.formulas[id], 'fuel+toll', 'a bad edit is not saved');
  D.cfg.formulas[id] = 'fuel+oops'; near(dm.tripExpense(t, D.cfg), 170, 'an invalid saved formula falls back to the default');
  dm.setFormula(D.cfg, id, 'fuel + toll + load + bata + food + misc'); assert.ok(!D.cfg.formulas[id], 'same as the default clears the override');
  dm.setFormula(D.cfg, id, 'fuel'); dm.resetFormula(D.cfg, id); near(dm.tripExpense(t, D.cfg), 170, 'reset');
  assert.match(dm.setFormula(D.cfg, 'nope', '1').error, /Unknown/);
});

test('formulas: stock, purchase, customer balance, payroll and outward use the configured formula', () => {
  const D = fresh(), c = D.cust[0];
  D.inw.push({ id: 'i1', date: today, prod: 'p1', kg: 100 }); D.bills.push({ id: 'b1', no: '1', date: today, cust: c.id, out: 'store', rows: [{ item: 'p1', nw: 30 }], f: {}, kg: 30, cr: 1, billed: 600, paid: 200 });
  near(dm.stk(D, 'p1'), 70); dm.setFormula(D.cfg, 'stock.available', 'inward-sold-5'); near(dm.stk(D, 'p1'), 65, 'safety stock held back');
  near(dm.purchaseTotal(D, 10, 12), 120); dm.setFormula(D.cfg, 'inward.total', 'kg*rate*1.05'); near(dm.purchaseTotal(D, 10, 12), 126);
  near(dm.bal(D, c), 400); dm.setFormula(D.cfg, 'customer.balance', 'open+billed-paid-payments+10'); near(dm.bal(D, c), 410);
  const e = { id: 'e1', name: 'Dan', role: 'Driver', monthly: 10000 }; D.emp.push(e); dm.addAdvance(D, 'e1', { date: today.slice(0, 7) + '-02', amt: '12000' });
  const m = today.slice(0, 7); near(dm.advanceAccount(D, e, m).deduction, 10000);
  dm.setFormula(D.cfg, 'payroll.recover', 'min(due, salary/2)'); near(dm.advanceAccount(D, e, m).deduction, 5000, 'recover at most half the salary'); near(dm.netPay(D, e, m), 5000);
  const { entry: o } = dm.addOutward(D, null, { date: today, name: 'Banana', lc: '10', lg: '300' }, dm.tripFromForm('out', { vno: 'K1' })); Object.assign(o, { rc: 2, rg: 50, dmg: 3, rdone: true });
  near(dm.recon(D, o).exG, 247); dm.setFormula(D.cfg, 'outward.expectedWeight', 'lg-rg-damage*2'); near(dm.recon(D, o).exG, 244, 'damage counted twice');
  near(dm.tripBalance({ cash: 1000, fuel: 300 }, D.cfg), 700); dm.setFormula(D.cfg, 'trip.balance', 'cash-expense-advances'); near(dm.tripBalance({ cash: 1000, fuel: 300, advs: [{ amt: 100 }] }, D.cfg), 600);
});

test('forms: default layout, relabel, hide, require, core fields protected, reset', () => {
  const D = fresh(), c = D.cfg, ids = f => dm.resolveForm(c, f).sections.flatMap(x => x.fields.map(y => y.id));
  assert.deepEqual(ids('inward'), ['date', 'type', 'name', 'kg', 'crates', 'rate', 'supplier', 'route', 'phone', 'addr', 'paid']);
  assert.ok(!c.forms, 'nothing is stored until a form is changed');
  assert.ok(dm.setFieldProp(c, 'inward', 'rate', 'label', 'Buying rate per kg').ok);
  assert.equal(dm.resolveForm(c, 'inward').sections[0].fields.find(f => f.id == 'rate').label, 'Buying rate per kg');
  assert.match(dm.setFieldProp(c, 'inward', 'rate', 'label', '  ').error, /label/);
  assert.ok(dm.setFieldProp(c, 'inward', 'addr', 'hidden', true).ok); assert.ok(!ids('inward').includes('addr'));
  assert.match(dm.setFieldProp(c, 'inward', 'kg', 'hidden', true).error, /needed by the app/);
  assert.match(dm.setFieldProp(c, 'inward', 'kg', 'type', 'text').error, /built-in/);
  assert.ok(dm.setFieldProp(c, 'inward', 'phone', 'required', true).ok);
  assert.match(dm.requiredError(c, 'inward', { phone: '' }), /Phone number is required/); assert.equal(dm.requiredError(c, 'inward', { phone: '98' }), '');
  assert.ok(dm.isFormCustomised(c, 'inward')); assert.ok(!dm.isFormCustomised(c, 'outward'));
  dm.resetForm(c, 'inward'); assert.ok(ids('inward').includes('addr') && dm.resolveForm(c, 'inward').sections[0].fields.find(f => f.id == 'rate').label == 'Purchase price / kg');
});

test('forms: sections and fields can be added, moved, ordered and removed', () => {
  const D = fresh(), c = D.cfg, form = () => dm.resolveForm(c, 'inward', { all: true }), sec = id => form().sections.find(s => s.id == id);
  const s2 = dm.addSection(c, 'inward', 'Charges'); assert.ok(s2.ok); assert.match(dm.addSection(c, 'inward', ' ').error, /section name/);
  const f = dm.addField(c, 'inward', { label: 'Loading charge', type: 'number', section: s2.id }); assert.ok(f.ok); assert.equal(f.id, 'loading_charge');
  assert.equal(dm.addField(c, 'inward', { label: 'Loading charge', type: 'text' }).id, 'loading_charge_2', 'ids stay unique');
  assert.deepEqual(sec(s2.id).fields.map(x => x.id), ['loading_charge']);
  assert.match(dm.addField(c, 'inward', { label: 'Grade', type: 'select' }).error, /choices/);
  const g = dm.addField(c, 'inward', { label: 'Grade', type: 'select', options: 'A, B ,C' }); assert.deepEqual(sec('main').fields.find(x => x.id == g.id).options, ['A', 'B', 'C']);
  assert.match(dm.addField(c, 'inward', { label: 'Total', type: 'formula', formula: 'kg*oops' }).error, /Unknown name/);
  assert.ok(dm.addField(c, 'inward', { label: 'Landed cost', type: 'formula', formula: 'kg*rate+loading_charge', section: s2.id }).ok);
  assert.ok(dm.moveFieldToSection(c, 'inward', 'paid', s2.id).ok); assert.ok(sec(s2.id).fields.some(x => x.id == 'paid') && !sec('main').fields.some(x => x.id == 'paid'));
  assert.ok(dm.moveField(c, 'inward', 'paid', -1).ok); assert.equal(sec(s2.id).fields.findIndex(x => x.id == 'paid'), 1, 'moved up one place');
  assert.ok(dm.moveSection(c, 'inward', s2.id, -1).ok); assert.equal(form().sections[0].id, s2.id); assert.ok(dm.renameSection(c, 'inward', s2.id, 'Money').ok); assert.equal(sec(s2.id).title, 'Money');
  assert.match(dm.removeField(c, 'inward', 'kg').error, /Built-in/); assert.match(dm.removeSection(c, 'inward', 'main').error, /Built-in/);
  assert.ok(dm.removeField(c, 'inward', g.id).ok); assert.ok(dm.removeSection(c, 'inward', s2.id).ok);
  assert.ok(sec('main').fields.some(x => x.id == 'paid' && x) && sec('main').fields.some(x => x.id == 'loading_charge'), 'fields of a deleted section move to the first section');
  const T = n => dm.resolveForm(c, 'trip', { all: true }).sections.find(s => s.id == n);
  assert.match(dm.moveFieldToSection(c, 'trip', 'fuel', 's3').error, /fixed block/); assert.ok(T('s3').fixed && dm.renameSection(c, 'trip', 's3', 'Advances').ok);
});

test('forms: custom values are saved on the record; calculated fields use the form numbers; required and list columns', () => {
  const D = fresh(), c = D.cfg;
  dm.addField(c, 'inward', { label: 'Loading charge', type: 'number' }); dm.addField(c, 'inward', { label: 'Grade', type: 'select', options: 'A,B' });
  dm.addField(c, 'inward', { label: 'Insured', type: 'checkbox' }); dm.addField(c, 'inward', { label: 'Landed cost', type: 'formula', formula: 'kg*rate+loading_charge' });
  dm.setFieldProp(c, 'inward', 'grade', 'required', true); dm.setFieldProp(c, 'inward', 'landed_cost', 'showInList', true);
  assert.match(dm.requiredError(c, 'inward', { x_grade: '' }), /Grade is required/);
  const vals = { date: today, name: 'Papaya', kg: '100', rate: '12', supplier: 'Ravi', x_loading_charge: '250', x_grade: 'A', x_insured: 'on' };
  assert.deepEqual(dm.extrasFrom(c, 'inward', vals), { loading_charge: 250, grade: 'A', insured: true, landed_cost: 1450 });
  const r = dm.addInward(D, vals); assert.ok(r.ok); assert.equal(D.inw[0].x.landed_cost, 1450); assert.equal(D.inw[0].x.grade, 'A');
  assert.deepEqual(dm.listFields(c, 'inward').map(f => f.id), ['landed_cost']); assert.equal(dm.showValue(dm.listFields(c, 'inward')[0], 1450), '1,450');
  assert.equal(dm.extrasFrom(c, 'outward', { date: today }), undefined, 'a form with no custom fields saves no extras');
  dm.addField(c, 'trip', { label: 'Permit no.', type: 'text' }); const t = dm.tripFromForm('in', { vno: 'ka1', x: { permit_no: 'P-9' } }, c); assert.equal(t.x.permit_no, 'P-9');
  dm.addField(c, 'employee', { label: 'Blood group', type: 'text' }); dm.addEmployee(D, { name: 'Dan', x_blood_group: 'O+' }); assert.equal(D.emp[0].x.blood_group, 'O+');
  dm.setFieldProp(c, 'inward', 'grade', 'hidden', true); assert.equal(dm.extrasFrom(c, 'inward', vals).grade, undefined, 'hidden custom fields are not saved');
});

test('auth: passwords are hashed with a salt, never stored; rules for passwords and usernames', async () => {
  const D = fresh(); D.emp.push({ id: 'e1', name: 'Ram Kumar', role: 'Driver' }, { id: 'e2', name: 'Sita', role: 'Driver' });
  assert.match(dm.passwordProblem('abc', 'x'), /at least 6/); assert.match(dm.passwordProblem('ram kumar', 'Ram Kumar'), /same as the username/); assert.match(dm.passwordProblem('aaaaaa', 'x'), /repeated/); assert.equal(dm.passwordProblem('s3cret!', 'x'), '');
  const r = await dm.setPassword(D, 'e1', 'correct horse', { temp: true }); assert.ok(r.ok); const e = D.emp[0];
  assert.ok(e.pwh && e.salt && !JSON.stringify(e).includes('correct horse'), 'only the hash is kept'); assert.equal(e.pwh.length, 64); assert.ok(e.mustChange);
  await dm.setPassword(D, 'e2', 'correct horse'); assert.notEqual(D.emp[1].pwh, e.pwh, 'same password, different salt, different hash');
  assert.match((await dm.setPassword(D, 'e1', 'abc')).error, /at least 6/); assert.ok(!dm.setUsername(D, 'e1', 'ram.k').error); assert.equal(dm.loginName(e), 'ram.k');
  assert.match(dm.setUsername(D, 'e1', 'ab').error, /3 to 30/); assert.match(dm.setUsername(D, 'e1', 'ram<k>').error, /letters, numbers/); assert.match(dm.setUsername(D, 'e1', ' SITA ').error, /already used/);
  assert.ok(dm.setUsername(D, 'e1', '').ok); assert.equal(dm.loginName(e), 'Ram Kumar', 'an empty username falls back to the name');
  assert.ok(dm.clearPassword(D, 'e2').ok); assert.ok(!dm.hasCredential(D.emp[1]));
});

test('auth: sign-in checks, the same message for unknown name and wrong password, lock after 5 wrong tries, upgrade of old PINs', async () => {
  const D = fresh(), locks = dm.memoryLocks(), t0 = 1_000_000;
  D.emp.push({ id: 'sa', name: 'Owner', role: 'System Admin' }, { id: 'old', name: 'Old Timer', role: 'Driver', pin: '4321' }, { id: 'off', name: 'Gone', role: 'Driver', active: false });
  await dm.setPassword(D, 'sa', 'owner-secret'); await dm.setPassword(D, 'off', 'gone-secret');
  const go = (u, pw, now = t0) => dm.login(D, u, pw, { now, locks });
  assert.match((await go('', '')).error, /Enter your username/);
  const bad = await go('owner', 'nope'), ghost = await go('nobody', 'nope'); assert.equal(bad.error, ghost.error, 'no hint whether the username exists'); assert.equal(bad.triesLeft, 4);
  const ok = await go(' OWNER ', 'owner-secret'); assert.equal(ok.user.id, 'sa', 'username is not case-sensitive'); assert.equal((await go('owner', 'Owner-secret')).error, bad.error, 'the password is');
  assert.match((await go('gone', 'gone-secret')).error, /switched off/);
  for (let i = 0; i < 4; i++) await go('Owner', 'wrong');
  const locked = await go('Owner', 'wrong'); assert.ok(locked.locked); assert.match(locked.error, /Too many wrong tries/);
  assert.ok((await go('Owner', 'owner-secret', t0 + 1000)).locked, 'even the right password waits while locked'); assert.equal((await go('Owner', 'owner-secret', t0 + dm.LOCK_MS + 1)).user.id, 'sa', 'works again after the lock');
  assert.ok(!(await go('Owner', 'wrong', t0 + 2 * dm.LOCK_MS)).locked, 'the counter starts again');
  const up = await go('old timer', '4321'); assert.ok(up.user && up.upgraded); assert.ok(D.emp[1].pwh && !D.emp[1].pin, 'a plain PIN is replaced by a hash'); assert.ok((await go('old timer', '4321')).user, 'and keeps working');
  const ch = await dm.changeOwnPassword(D, 'sa', 'wrong', 'brand-new-1'); assert.match(ch.error, /current password/);
  assert.match((await dm.changeOwnPassword(D, 'sa', 'owner-secret', 'owner-secret')).error, /different/); assert.ok((await dm.changeOwnPassword(D, 'sa', 'owner-secret', 'brand-new-1')).ok);
  assert.equal((await go('owner', 'owner-secret', t0 + 9 * dm.LOCK_MS)).error, bad.error); assert.ok((await go('owner', 'brand-new-1', t0 + 9 * dm.LOCK_MS)).user);
  assert.ok(dm.loginRequired(D), 'a System Admin with a hashed password turns the login on');
});

test('demo data: complete, consistent, repeatable, with a login for every role', async () => {
  const now = new Date(2026, 11, 1), D = dm.demoData(now);
  assert.ok(D.bills.length > 80 && D.cust.length >= 10 && D.inw.length >= 10 && D.out.length > 25 && D.trip.length > 30, 'a full data set');
  assert.deepEqual(D.emp.map(e => e.role).slice(0, 6), ['System Admin', 'Proprietary', 'Accountant', 'Sales Representative', 'Driver', 'Labour/Helper'], 'one person for each role');
  assert.ok(D.bills.every(b => b.out && D.out.some(o => o.id == b.out)), 'every bill belongs to an outward entry');
  assert.ok(D.prod.every(p => dm.stk(D, p.id) >= 0), 'stock never negative'); assert.ok(D.prod.some(p => dm.productStatus(p, dm.stk(D, p.id)) == 'low'), 'one product is low on stock, to show the alert');
  const st = new Set(D.out.map(o => dm.statusKey(o, dm.recon(D, o)))); for (const k of ['approved', 'mismatch', 'pending', 'awaiting']) assert.ok(st.has(k), 'outward status ' + k);
  assert.ok(D.eadv.some(a => a.kind == 'recovery') && D.eadv.some(a => !a.kind), 'advances and paid salaries'); assert.ok(dm.outstanding(D).length > 0 && dm.totalPayable(D) > 0, 'receivables and payables');
  const snap = dm.demoSnapshot(now), again = dm.demoSnapshot(now); const sig = x => JSON.stringify([x.cust.map(c => c.name + c.mob + c.due), Object.keys(x).filter(k => k.startsWith('bills-')).flatMap(k => x[k].map(b => [b.no, b.date, b.billed, b.paid]))]); assert.equal(sig(snap), sig(again), 'the same names, dates and amounts every time');
  assert.ok(Object.keys(snap).some(k => k.startsWith('bills-')) && snap.cfg.co.name == 'Demo Cold Storage' && !JSON.stringify(snap).includes('Sri Ganesh'), 'fictitious company, partitioned bills');
  const L = fresh(); dm.applySnapshot(L, snap); assert.ok(dm.loginRequired(L), 'the demo System Admin turns the login on');
  for (const u of dm.DEMO_USERS) { const r = await dm.login(L, u.user, dm.DEMO_PASSWORD, { locks: dm.memoryLocks() }); assert.equal(r.user && r.user.role, u.role, u.role + ' can sign in'); }
});

test('first-run setup: the first administrator turns the sign-in on, and only once', async () => {
  const D = fresh(); assert.ok(!dm.loginRequired(D));
  assert.match((await dm.createFirstAdmin(D, { name: ' ', password: 'secret1' })).error, /your name/);
  assert.match((await dm.createFirstAdmin(D, { name: 'Asha', password: 'abc' })).error, /at least 6/); assert.match((await dm.createFirstAdmin(D, { name: 'Asha', username: 'asha', password: 'asha' })).error, /at least 6/);
  assert.match((await dm.createFirstAdmin(D, { name: 'Asha', username: 'a', password: 'secret1' })).error, /3 to 30/); assert.equal(D.emp.length, 0, 'nothing is created when a check fails');
  const r = await dm.createFirstAdmin(D, { name: 'Asha Rao', username: 'asha', password: 'secret1' }); assert.ok(r.ok); assert.equal(r.user.role, 'System Admin'); assert.equal(r.user.user, 'asha');
  assert.ok(r.user.pwh && !JSON.stringify(r.user).includes('secret1') && dm.loginRequired(D), 'a hashed password, and the sign-in is now on');
  assert.match((await dm.createFirstAdmin(D, { name: 'Other', password: 'secret2' })).error, /already exists/);
  assert.ok((await dm.login(D, 'ASHA', 'secret1', { locks: dm.memoryLocks() })).user, 'the new administrator can sign in');
});
