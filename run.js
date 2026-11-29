#!/usr/bin/env node
/*
 * Billing Platform regression harness.
 *
 *   node tests/run.js                      # run every test against ../billing-platform.html
 *   node tests/run.js path/to/other.html   # run against another copy (e.g. the previous version)
 *   node tests/run.js --only=calc,recon    # run tests whose name contains any of these words
 *   node tests/run.js --update-baseline    # rewrite tests/baseline.json (only for an INTENDED behaviour change)
 *
 * Needs Node 18+ and Playwright (`npm i -D playwright && npx playwright install chromium`
 * on a fresh machine). The app runs in plain Chromium, so `claude.use('db')` throws and the
 * app falls back to localStorage (prefix bb_). Each test gets a fresh, empty browser context.
 *
 * Two layers:
 *   1. Behaviour tests (T(...) below): explicit asserts on maths, rules, persistence, roles, UI.
 *   2. Golden baseline (tests/baseline.json): a fixed scenario whose computed numbers must not
 *      change unless the change is intended. This is what protects "old functionality".
 * Add a new T(...) for every new feature or bug fix (see TESTING_POLICY.md).
 */
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const UPDATE = args.includes('--update-baseline');
const ONLY = (args.find(a => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
const HTML = path.resolve(args.find(a => !a.startsWith('--')) || path.join(__dirname, '..', 'billing-platform.html'));
const BASE = path.join(__dirname, 'baseline.json');
const URL = 'file://' + HTML;

const tests = [];
const T = (name, fn) => tests.push({ name, fn });

/* ---------- helpers (run inside the page) ---------- */
// Installed into every page before the test body runs.
const PAGE_HELPERS = () => {
  window.__t = {
    eq(a, b, msg) { const A = JSON.stringify(a), B_ = JSON.stringify(b); if (A !== B_) throw new Error((msg || 'eq') + `: expected ${B_}, got ${A}`); },
    near(a, b, msg, e = 0.005) { if (!(Math.abs(a - b) <= e)) throw new Error((msg || 'near') + `: expected ${b}, got ${a}`); },
    ok(v, msg) { if (!v) throw new Error(msg || 'expected truthy'); },
    cust(name, extra) { const c = { id: uid(), name, mob: '', open: 0, due: '', ...(extra || {}) }; D.cust.push(c); sv('cust'); return c; },
    // Build and save a bill through the real saveBill() path. rows: [{cr,gw,rt}], f: {disc,paid,rc}
    async bill(c, rows, f, opts) {
      opts = opts || {};
      B = nb(); B.cust = c.id; B.out = opts.out || 'store'; if (opts.date) B.date = opts.date;
      B.rows = rows.map(r => ({ item: opts.item || D.prod[0].id, ...r }));
      B.f = { ...(f || {}) }; B.f.old = Math.round(bal(c) * 100) / 100; calc(B);
      const id = B.id; await saveBill(); return D.bills.find(b => b.id === id);
    },
    keys() { return Object.keys(localStorage).filter(k => k.startsWith('bb_')).sort(); },
  };
};

async function freshPage(browser) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('dialog', d => d.dismiss());
  await page.goto(URL);
  await page.waitForFunction(() => typeof D !== 'undefined' && D.cfg && document.querySelector('#app').innerHTML.length > 0);
  await page.evaluate(PAGE_HELPERS);
  return { ctx, page, errors };
}

/* ======================================================================
 * 1. Behaviour tests
 * ==================================================================== */

T('boot: default config, products and seed customers', async p => p.evaluate(() => {
  const t = __t;
  t.eq(D.cfg.next, 1924, 'next bill no'); t.eq(D.prod.length, 1, 'one product'); t.eq(D.cust.length, 13, 'seed customers');
  t.eq(D.cfg.foot.map(f => f.id), ['tot', 'disc', 'old', 'gt', 'paid', 'bal', 'tc', 'rc', 'cb'], 'footer ids');
  t.ok(t.keys().includes('bb_cfg') && t.keys().includes('bb_cust') && t.keys().includes('bb_prod'), 'persisted cfg/cust/prod');
}));

T('formula engine ev(): precedence, parens, unary minus, sum(), divide by zero, junk', async p => p.evaluate(() => {
  const t = __t, sc = { a: 2, b: 3, c: 0 }, sum = id => ({ am: 100 }[id] || 0);
  t.eq(ev('a+b*2', sc, sum), 8, 'precedence'); t.eq(ev('(a+b)*2', sc, sum), 10, 'parens');
  t.eq(ev('-a+b', sc, sum), 1, 'unary minus'); t.eq(ev('sum(am)*0.02', sc, sum), 2, 'sum()');
  t.eq(ev('a/c', sc, sum), 0, 'divide by zero -> 0'); t.eq(ev('unknown*5', sc, sum), 0, 'unknown id -> 0');
  t.eq(ev('1/3', sc, sum), 0.33, 'rounded to 2dp'); t.eq(ev('', sc, sum), 0, 'empty -> 0');
}));

T('calc(): default bill sheet maths (crate wt, net wt, amount, totals, crates)', async p => p.evaluate(() => {
  const t = __t, b = nb();
  b.rows = [{ item: 'p1', cr: 10, gw: 250, rt: 20 }, { item: 'p1', cr: 5, gw: 110, rt: 25 }];
  b.f = { disc: 100, old: 500, paid: 3000, rc: 4 }; calc(b);
  t.eq([b.rows[0].lw, b.rows[0].nw, b.rows[0].am], [20, 230, 4600], 'row 1');
  t.eq([b.rows[1].lw, b.rows[1].nw, b.rows[1].am], [10, 100, 2500], 'row 2');
  t.eq([b.f.tot, b.f.gt, b.f.bal, b.f.tc, b.f.cb], [7100, 7500, 4500, 15, 11], 'footer');
  t.eq([b.kg, b.cr, b.amt, b.billed, b.paid, b.bal, b.disc], [330, 15, 7100, 7000, 3000, 4500, 100], 'bill summary fields');
}));

T('saveBill(): validation (customer, outward entry, discount, empty rows)', async p => p.evaluate(async () => {
  const t = __t, c = t.cust('VALID');
  B = nb(); await saveBill(); t.eq(D.bills.length, 0, 'no customer -> not saved');
  B = nb(); B.cust = c.id; await saveBill(); t.eq(D.bills.length, 0, 'no outward entry -> not saved');
  B = nb(); B.cust = c.id; B.out = 'store'; B.rows = [{ item: 'p1', cr: 1, gw: 10, rt: 10 }]; B.f = { disc: 999 }; calc(B); await saveBill();
  t.eq(D.bills.length, 0, 'discount > total -> not saved');
  B = nb(); B.cust = c.id; B.out = 'store'; await saveBill(); t.eq(D.bills.length, 0, 'all-empty rows -> not saved');
}));

T('saveBill(): saves, numbers, persists by month, strips empty rows', async p => p.evaluate(async () => {
  const t = __t, c = t.cust('SAVE');
  const b = await t.bill(c, [{ cr: 2, gw: 50, rt: 10 }, {}, {}], { paid: 100 });
  t.eq(D.bills.length, 1, 'saved'); t.eq(String(b.no), '1924', 'first number'); t.eq(D.cfg.next, 1925, 'next incremented');
  t.eq(b.rows.length, 1, 'empty rows stripped'); t.eq([b.billed, b.paid], [460, 100], 'amounts');
  const key = 'bb_bills-' + b.date.slice(0, 7); t.ok(t.keys().includes(key), 'stored under ' + key);
  t.eq(JSON.parse(localStorage[key]).length, 1, 'month partition holds the bill');
  t.near(bal(c), 360, 'customer balance');
}));

T('bal(): opening + bills - payments; ledger lrows running balance', async p => p.evaluate(async () => {
  const t = __t, c = t.cust('BAL', { open: 1000 });
  await t.bill(c, [{ cr: 1, gw: 52, rt: 10 }], { paid: 0 }); // 500
  D.pay.push({ id: uid(), date: ld(), cust: c.id, amt: 300, note: '' }); sv('pay');
  t.near(bal(c), 1200, 'balance');
  const L = lrows(c); t.near(L[L.length - 1].r, 1200, 'ledger closing balance matches bal()');
}));

T('second bill carries old balance; editing first bill shifts later bill (shiftLater)', async p => p.evaluate(async () => {
  const t = __t, c = t.cust('SHIFT');
  const b1 = await t.bill(c, [{ cr: 1, gw: 102, rt: 10 }], { paid: 0 });   // 1000 owed
  const b2 = await t.bill(c, [{ cr: 1, gw: 52, rt: 10 }], { paid: 0 });    // old 1000, +500
  t.eq([b2.f.old, b2.f.gt, b2.f.bal], [1000, 1500, 1500], 'b2 carries old balance');
  // edit b1: customer pays 400 on it
  eb(b1.id); B.f.paid = 400; calc(B); await saveBill();
  const n2 = D.bills.find(b => b.id === b2.id);
  t.eq([n2.f.old, n2.f.gt, n2.f.bal], [600, 1100, 1100], 'later bill shifted by -400');
  t.near(bal(c), 1100, 'customer balance after edit');
}));

T('savePay(): receive payment on a bill, cap at amount due, payment log', async p => p.evaluate(async () => {
  const t = __t, c = t.cust('PAY');
  const b = await t.bill(c, [{ cr: 1, gw: 102, rt: 10 }], { paid: 0 });
  R(); RPB = b.id; go('bills');
  document.querySelector('#rpa').value = '5000'; savePay(b.id); t.eq(b.paid, 0, 'over-payment rejected');
  RPB = b.id; R(); document.querySelector('#rpa').value = '250'; document.querySelector('#rpn').value = 'cash'; savePay(b.id);
  t.eq([b.paid, b.f.paid, b.bal], [250, 250, 750], 'bill updated'); t.eq(b.pl.length, 1, 'payment logged');
  t.near(bal(c), 750, 'customer balance');
}));

T('dashboard addDP(): partial payment reduces balance; isAdj excluded from collections', async p => p.evaluate(async () => {
  const t = __t, c = t.cust('DP');
  await t.bill(c, [{ cr: 1, gw: 102, rt: 10 }], { paid: 0 });
  DC = c.id; go('dash'); document.querySelector('#dpa').value = '400'; addDP(c.id);
  t.near(bal(c), 600, 'balance after payment'); const d = ld();
  t.near(prevColl(d, d), 400, 'later payment counted as collection');
  D.pay.push({ id: uid(), date: d, cust: c.id, amt: 100, note: 'Balance adjustment' });
  t.near(prevColl(d, d), 400, 'adjustment not counted as collection'); t.near(bal(c), 500, 'adjustment still reduces balance');
}));

T('stock: stk() = inward - sold; crOut() = issued - returned crates', async p => p.evaluate(async () => {
  const t = __t, c = t.cust('STK');
  D.inw.push({ id: uid(), date: ld(), prod: 'p1', kg: 1000, cr: 50, sup: 's', rate: 10, total: 10000, paid: 0 });
  await t.bill(c, [{ cr: 10, gw: 320, rt: 10 }], { rc: 3 });
  t.near(stk('p1'), 700, 'stock'); t.near(sold('p1'), 300, 'sold'); t.near(crOut(c.id), 7, 'crates with customer');
}));

T('addI(): inward purchase creates product/supplier, payable balance', async p => p.evaluate(() => {
  const t = __t; SK = 'in'; go('stock');
  const set = (id, v) => document.querySelector('#' + id).value = v;
  set('iT', 'Papaya'); set('iN', 'Red Papaya'); set('iK', '200'); set('iR', '15'); set('iS', 'Ravi'); set('iP', '1000');
  addI();
  const pr = D.prod.find(x => x.name === 'Red Papaya'), s = D.sup.find(x => x.name === 'Ravi');
  t.ok(pr && pr.type === 'Papaya', 'product created'); t.ok(s, 'supplier created');
  t.near(sbal(s), 2000, 'supplier balance 3000-1000'); t.near(stk(pr.id), 200, 'stock in');
}));

T('outward register recon(): matched, crate mismatch, weight tolerance, cash', async p => p.evaluate(async () => {
  const t = __t, c = t.cust('OUT');
  const o = { id: uid(), no: 'OUT-001', date: ld(), prod: 'p1', vno: 'KA01', sales: 'Ram', lc: 20, lg: 500, cih: 1000 };
  D.out.push(o);
  await t.bill(c, [{ cr: 15, gw: 375, rt: 10 }], { paid: 2000 }, { out: o.id }); // net 345 -> 3450
  Object.assign(o, { rc: 5, rg: 125, dmg: 0, ccol: 2000, cret: 3000, cex: 0, rdone: true });
  let r = recon(o); t.eq([r.sc, r.sg, r.dc, r.dg, r.col, r.exCash, r.dm, r.ok], [15, 375, 0, 0, 2000, 3000, 0, true], 'matched');
  t.eq(skey(o, r), 'pending', 'status pending approval');
  o.rc = 4; r = recon(o); t.eq([r.dc, r.ok], [1, false], 'one crate missing'); t.eq(skey(o, r), 'mismatch', 'mismatch');
  o.rc = 5; o.rg = 123.5; r = recon(o); t.ok(r.sok, 'weight diff 1.5 within default tol 2');
  o.rg = 122; r = recon(o); t.ok(!r.sok, 'weight diff 3 outside tol');
  o.rg = 125; o.cret = 2900; r = recon(o); t.ok(!r.cok, 'cash short');
}));

T('outward approve flow: mismatch needs comment; approval locks; reopen', async p => p.evaluate(async () => {
  const t = __t; go('reg');
  const set = (id, v) => document.querySelector('#' + id).value = v;
  set('on', 'Banana'); set('ov', 'ka02'); set('os', 'Ram'); set('olc', '10'); addO();
  const o = D.out[D.out.length - 1]; t.eq([o.no, o.vno], ['OUT-001', 'KA02'], 'created, number + uppercase vehicle');
  RO = o.id; R(); set('rrc', '3'); saveRet(o.id); t.ok(o.rdone, 'returns saved');
  RO = o.id; R(); set('rcm', ''); appr(o.id); t.ok(!o.ap, 'mismatch without comment not approved');
  RO = o.id; R(); set('rcm', 'crates lost'); appr(o.id); t.ok(o.ap && o.ap.variance, 'approved with variance');
  t.eq(skey(o, recon(o)), 'approved', 'status approved');
}));

T('settings: custom formula column + footer feed calc()', async p => p.evaluate(() => {
  const t = __t;
  D.cfg.cols.push({ id: 'comm', label: 'Commission', t: 'f', f: 'am*0.05' });
  D.cfg.foot.push({ id: 'tcomm', label: 'Total commission', t: 'f', f: 'sum(comm)' });
  const b = nb(); b.rows = [{ item: 'p1', cr: 1, gw: 102, rt: 10 }]; calc(b);
  t.eq([b.rows[0].comm, b.f.tcomm], [50, 50], 'custom formula columns');
}));

T('mig(): old config without discount/routes is upgraded', async p => p.evaluate(() => {
  const t = __t;
  D.cfg.foot = D.cfg.foot.filter(f => f.id !== 'disc'); D.cfg.foot.find(f => f.id === 'gt').f = 'tot+old'; delete D.cfg.routes;
  t.ok(mig(), 'reports change'); t.ok(D.cfg.foot.some(f => f.id === 'disc'), 'disc added');
  t.eq(D.cfg.foot.find(f => f.id === 'gt').f, 'tot+old-disc', 'gt formula'); t.eq(D.cfg.routes.length, 3, 'routes');
  t.ok(!mig(), 'idempotent');
}));

T('access: login lock, role tabs, Sales Person edit window (canEdit)', async p => p.evaluate(async () => {
  const t = __t, c = t.cust('ACC');
  t.ok(!LK() && FULL(), 'no Super Admin PIN -> open, full access');
  D.emp.push({ id: 'sa', name: 'Owner', role: 'Super Admin', pin: '1111' }, { id: 'sp', name: 'Ram', role: 'Sales Person', pin: '2222' }, { id: 'ac', name: 'Acc', role: 'Accountant', pin: '3333' });
  U = null; R(); t.ok(LK() && !!document.querySelector('#lp'), 'login screen shown');
  const tabs = () => [...document.querySelectorAll('#nav .ni')].map(b => b.getAttribute('onclick').match(/go\('(\w+)'\)/)[1]);
  U = D.emp[1]; V = 'bill'; R(); t.eq(tabs(), ['bill', 'bills', 'rs'], 'sales person tabs'); t.ok(!FULL(), 'sales person not full');
  U = D.emp[2]; R(); t.eq(tabs(), ['reg', 'rs'], 'accountant tabs');
  U = D.emp[0]; R(); t.eq(tabs(), ['dash', 'bill', 'bills', 'cust', 'stock', 'emp', 'set'], 'super admin tabs');
  U = D.emp[1]; const b = await t.bill(c, [{ cr: 1, gw: 12, rt: 10 }], {});
  t.ok(canEdit(b), 'own bill today editable'); b.date = '2000-01-01'; t.ok(!canEdit(b), 'old bill locked');
  b.date = ld(); b.by = 'Someone'; t.ok(!canEdit(b), 'other person bill locked');
  t.ok(lastSA(D.emp[0]), 'last Super Admin protected');
}));

T('payroll: advances from trips and cash reduce net pay', async p => p.evaluate(() => {
  const t = __t, m = ld().slice(0, 7), e = { id: 'e1', name: 'Driver Dan', role: 'Driver', monthly: 15000 };
  D.emp.push(e);
  D.trip.push({ id: uid(), dir: 'out', date: ld(), driver: 'driver dan ', dadv: 500, bata: 200 });
  D.eadv.push({ id: uid(), emp: 'e1', date: ld(), amt: 1000, note: '' });
  t.near(adv(e, m), 1500, 'advances'); t.near(emBata(e, m), 200, 'bata');
}));

T('security: names are HTML-escaped in rendered views', async p => p.evaluate(async () => {
  const t = __t, c = t.cust('<img src=x onerror="window.__x=1">');
  await t.bill(c, [{ cr: 1, gw: 12, rt: 10 }], {});
  for (const v of ['dash', 'bills', 'cust']) { go(v); t.ok(!document.querySelector('#app img[src="x"]'), 'no raw img in ' + v); }
  t.ok(!window.__x, 'no script ran');
}));

T('persistence: data survives a reload (localStorage fallback)', async (p, h) => {
  await p.evaluate(async () => { const c = __t.cust('PERSIST'); await __t.bill(c, [{ cr: 1, gw: 52, rt: 10 }], {}); });
  await p.reload();
  await p.waitForFunction(() => D.cfg && document.querySelector('#app').innerHTML.length > 0);
  await p.evaluate(PAGE_HELPERS);
  await p.evaluate(() => { const c = D.cust.find(x => x.name === 'PERSIST'); __t.ok(c, 'customer'); __t.eq(D.bills.length, 1, 'bill'); __t.near(bal(c), 500, 'balance'); __t.eq(D.cfg.next, 1925, 'numbering'); });
});

T('backup: export shape round-trips through apply()', async p => p.evaluate(async () => {
  const t = __t, c = t.cust('BK'); await t.bill(c, [{ cr: 1, gw: 52, rt: 10 }], {});
  const o = {}; BK.forEach(k => o[k] = JSON.parse(JSON.stringify(D[k])));
  [...new Set(D.bills.map(b => b.date.slice(0, 7)))].forEach(m => o['bills-' + m] = JSON.parse(JSON.stringify(D.bills.filter(b => b.date.slice(0, 7) == m))));
  D.bills = []; D.cust = []; apply(o);
  t.eq(D.bills.length, 1, 'bills restored'); t.near(bal(D.cust.find(x => x.name === 'BK')), 500, 'balance restored');
}));

T('UI smoke: every view and sub-view renders without errors', async (p, h) => {
  await p.evaluate(async () => {
    const c = __t.cust('SMOKE', { mob: '9876543210', due: ld() });
    await __t.bill(c, [{ cr: 2, gw: 60, rt: 12 }], { paid: 100 });
    D.out.push({ id: 'o1', no: 'OUT-001', date: ld(), prod: 'p1', vno: 'KA', sales: 'Ram', lc: 5, lg: 100 });
    D.trip.push({ id: 't1', dir: 'in', date: ld(), vno: 'KA', driver: 'D' });
    D.emp.push({ id: 'e1', name: 'E', role: 'Driver', monthly: 100 });
    const views = ['dash', 'bill', 'bills', 'cust', 'stock', 'emp', 'set', 'rs', 'reg'];
    for (const v of views) { go(v); __t.ok(document.querySelector('#app').innerHTML.length > 200, 'view ' + v + ' rendered'); }
    for (const k of ['ov', 'in', 'out']) { SK = k; go('stock'); }
    for (const k of ['today', 'week', 'month', 'out']) rep(k);
    for (const ch of ['d', 'w', 'm']) for (const cm of ['route', 'recv']) { CH = ch; CM = cm; go('dash'); __t.ok(document.querySelector('#app svg'), 'chart ' + ch + cm); }
    LC = c.id; go('cust'); __t.ok(document.body.innerHTML.includes('Ledger — SMOKE'), 'customer ledger');
    RO = 'o1'; go('reg'); __t.ok(document.body.innerHTML.includes('Reconciliation'), 'outward panel');
    LE = 'e1'; go('emp'); __t.ok(document.body.innerHTML.includes('Employee ledger'), 'employee ledger');
    for (const th of ['dark', 'light', 'auto']) setTh(th);
  });
  if (h.errors.length) throw new Error('errors during render: ' + h.errors.join(' | '));
});

/* ======================================================================
 * 2. Golden baseline scenario: numbers that must stay the same
 * ==================================================================== */
async function scenario(page) {
  return page.evaluate(async () => {
    const t = __t, r2 = x => Math.round(x * 100) / 100;
    const a = t.cust('ALPHA', { open: 250 }), b = t.cust('BETA');
    D.inw.push({ id: 'i1', date: ld(), prod: 'p1', kg: 2000, cr: 100, sup: 's1', rate: 12, total: 24000, paid: 10000 });
    D.sup.push({ id: 's1', name: 'Supplier' });
    D.spay.push({ id: 'sp1', date: ld(), sup: 's1', amt: 4000 });
    const o = { id: 'o1', no: 'OUT-001', date: ld(), prod: 'p1', vno: 'KA', sales: 'Ram', lc: 40, lg: 1000, cih: 500 };
    D.out.push(o);
    const b1 = await t.bill(a, [{ cr: 10, gw: 260, rt: 18 }, { cr: 4, gw: 101.5, rt: 17.5 }], { disc: 50, paid: 2000, rc: 6 }, { out: 'o1' });
    const b2 = await t.bill(b, [{ cr: 20, gw: 505, rt: 16 }], { paid: 7000, rc: 20 }, { out: 'o1' });
    const b3 = await t.bill(a, [{ cr: 3, gw: 80, rt: 20 }], { paid: 0 });
    D.pay.push({ id: 'p1', date: ld(), cust: a.id, amt: 1500, note: '' });
    eb(b1.id); B.f.paid = 2500; calc(B); await saveBill();
    Object.assign(o, { rc: 6, rg: 133.5, dmg: 0, ccol: 9500, cret: 10000, cex: 0, rdone: true });
    const rc = recon(o), d = ld(), bk = bkt(d, d, 'x'), pick = (x, ks) => Object.fromEntries(ks.map(k => [k, x[k]]));
    const bf = x => ({ no: String(x.no), f: x.f, kg: x.kg, cr: x.cr, billed: x.billed, paid: x.paid, bal: x.bal, rows: x.rows.map(r => pick(r, ['cr', 'gw', 'lw', 'nw', 'rt', 'am'])) });
    return {
      bills: D.bills.map(bf),
      balances: { ALPHA: r2(bal(a)), BETA: r2(bal(b)) },
      ledgerALPHA: lrows(a).map(x => [x.t, x.dr, x.cr, r2(x.r)]),
      stock: r2(stk('p1')), cratesOut: { ALPHA: crOut(a.id), BETA: crOut(b.id), all: crOut() },
      supplierBal: r2(sbal(D.sup[0])),
      recon: pick(rc, ['sc', 'sg', 'sn', 'exC', 'exG', 'dc', 'dg', 'col', 'dcol', 'exCash', 'dm', 'ok']),
      today: { sales: r2(bk.s), recv: r2(bk.recv), credit: r2(bk.credit), coll: r2(bk.coll), prevColl: r2(prevColl(d, d)) },
      nextBillNo: D.cfg.next,
    };
  });
}

/* ---------- runner ---------- */
(async () => {
  if (!fs.existsSync(HTML)) { console.error('HTML not found: ' + HTML); process.exit(2); }
  const browser = await chromium.launch();
  let pass = 0, fail = 0; const sel = tests.filter(x => !ONLY.length || ONLY.some(o => x.name.includes(o)));
  for (const t of sel) {
    const h = await freshPage(browser);
    try { await t.fn(h.page, h); if (h.errors.length && !t.name.startsWith('UI smoke')) throw new Error(h.errors.join(' | ')); console.log('  ok   ' + t.name); pass++; }
    catch (e) { console.log('  FAIL ' + t.name + '\n       ' + String(e.message).split('\n')[0]); fail++; }
    await h.ctx.close();
  }
  if (!ONLY.length || ONLY.some(o => 'baseline'.includes(o))) {
    const h = await freshPage(browser); const got = await scenario(h.page); await h.ctx.close();
    if (UPDATE || !fs.existsSync(BASE)) { fs.writeFileSync(BASE, JSON.stringify(got, null, 1)); console.log('  baseline written -> ' + BASE); pass++; }
    else {
      const want = JSON.parse(fs.readFileSync(BASE, 'utf8')), diffs = [];
      const walk = (a, b, p) => { if (typeof a === 'object' && a && typeof b === 'object' && b) { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) walk(a[k], b[k], p + '.' + k); } else if (JSON.stringify(a) !== JSON.stringify(b)) diffs.push(`${p}: baseline ${JSON.stringify(a)} -> now ${JSON.stringify(b)}`); };
      walk(want, got, 'baseline');
      if (diffs.length) { console.log('  FAIL golden baseline (' + diffs.length + ' differences)\n       ' + diffs.slice(0, 15).join('\n       ')); fail++; }
      else { console.log('  ok   golden baseline'); pass++; }
    }
  }
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed  (${path.basename(HTML)})`);
  process.exit(fail ? 1 : 0);
})();
