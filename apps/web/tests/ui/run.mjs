#!/usr/bin/env node
/*
 * UI regression tests for the React app. Drives the production build in Chromium.
 *   npm run test:ui                 (builds first)
 *   node apps/web/tests/ui/run.mjs --only=bill,roles
 * Each test gets a fresh browser context (empty localStorage = first run).
 */
import { preview } from 'vite';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ONLY = (process.argv.find(a => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const tests = [];
const T = (name, fn) => tests.push({ name, fn });
const assert = (c, m) => { if (!c) throw new Error(m); };
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

/* ---------- helpers ---------- */
const D = (p, fn) => p.evaluate(fn);              // read app data: D(p, () => window.__billing.store.D.bills.length)
const nav = async (p, key) => { await p.locator(`[data-nav="${key}"]`).first().click(); };
const toast = async (p, text) => { await p.locator('.ds-toast', { hasText: text }).first().waitFor({ timeout: 3000 }); };
/** Open a collapsed dashboard section by its card id (no-op when already open). */
const expand = async (p, id) => { const t = p.locator(`#${id} .ds-collapsible__toggle`); if ((await t.getAttribute('aria-expanded')) !== 'true') await t.click(); };
async function makeBill(p, { cust = 'SRIDEVI', rows = [[2, 50, 10]], paid } = {}) {
  await p.goto(p.base + '#/new-bill');
  await p.locator('#bh-cust').selectOption({ label: cust });
  await p.locator('#bill-outward').selectOption('store');
  for (const [i, [cr, gw, rt]] of rows.entries()) {
    await p.locator(`[data-cell="${i}.cr"]`).fill(String(cr));
    await p.locator(`[data-cell="${i}.gw"]`).fill(String(gw));
    await p.locator(`[data-cell="${i}.rt"]`).fill(String(rt));
  }
  if (paid !== undefined) await p.locator('[data-foot="paid"]').fill(String(paid));
  await p.getByRole('button', { name: 'Save bill' }).click();
  await toast(p, 'Bill saved');
}

/* ---------- tests ---------- */
T('boot: first run seeds config, product and customers; dashboard renders', async p => {
  await p.locator('.ds-stat').first().waitFor();
  const keys = await p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('bb_')).sort());
  assert(['bb_cfg', 'bb_cust', 'bb_prod'].every(k => keys.includes(k)), 'seed keys: ' + keys);
  assert(await D(p, () => window.__billing.store.D.cust.length) === 13, 'seed customers');
  assert(await p.locator('.ds-stat').count() === 4, 'four KPI tiles');
});

T('bill: live maths, save, numbering, month storage, bills list', async p => {
  await p.goto(p.base + '#/new-bill');
  await p.locator('[data-cell="0.cr"]').fill('10'); await p.locator('[data-cell="0.gw"]').fill('250'); await p.locator('[data-cell="0.rt"]').fill('20');
  assert((await p.locator('[data-out="tot"]').textContent()) === '4,600', 'live total 4,600');
  await p.getByRole('button', { name: 'Save bill' }).click(); await toast(p, 'Select a customer first');
  await p.locator('#bh-cust').selectOption({ label: 'SRIDEVI' });
  await p.getByRole('button', { name: 'Save bill' }).click(); await toast(p, 'Select the outward entry');
  await p.locator('#bill-outward').selectOption('store');
  await p.locator('[data-foot="paid"]').fill('1000');
  await p.getByRole('button', { name: 'Save bill' }).click(); await toast(p, 'Bill saved');
  const b = await D(p, () => { const b = window.__billing.store.D.bills[0]; return { no: String(b.no), billed: b.billed, paid: b.paid, rows: b.rows.length }; });
  assert(b.no === '1924' && b.billed === 4600 && b.paid === 1000 && b.rows === 1, 'saved bill ' + JSON.stringify(b));
  const stored = await p.evaluate(k => JSON.parse(localStorage['bb_bills-' + k] || '[]').length, today().slice(0, 7));
  assert(stored === 1, 'stored in month partition');
  assert(await D(p, () => window.__billing.store.D.cfg.next) === 1925, 'next number');
  await nav(p, 'bills');
  await p.getByRole('cell', { name: '1924', exact: true }).waitFor();
});

T('bill: second bill carries old balance; discount helper', async p => {
  await makeBill(p, { rows: [[1, 102, 10]] });               // 1000 owed
  await p.locator('#bh-cust').selectOption({ label: 'SRIDEVI' });
  assert((await p.locator('[data-foot="old"]').inputValue()) === '1000', 'old balance filled');
  await p.locator('[data-cell="0.cr"]').fill('1'); await p.locator('[data-cell="0.gw"]').fill('52'); await p.locator('[data-cell="0.rt"]').fill('10');
  await p.locator('[data-foot="paid"]').fill('1450');
  await p.getByRole('button', { name: /of the balance as discount/ }).click();
  assert((await p.locator('[data-foot="disc"]').inputValue()) === '50', 'discount applied');
  assert((await p.locator('[data-out="bal"]').textContent()) === '0', 'balance zero');
});

T('bills: receive payment dialog caps at amount due', async p => {
  await makeBill(p, { rows: [[1, 102, 10]] });
  await nav(p, 'bills');
  await p.getByRole('button', { name: 'Receive payment' }).click();
  await p.locator('#pay-amount').fill('5000'); await p.getByRole('button', { name: 'Save payment' }).click();
  await toast(p, 'more than');
  await p.locator('#pay-amount').fill('250'); await p.getByRole('button', { name: 'Save payment' }).click();
  await toast(p, 'Still due on this bill: ₹750');
  assert(await D(p, () => window.__billing.store.D.bills[0].pl.length) === 1, 'payment logged');
});

T('dashboard: partial payment reduces balance', async p => {
  await makeBill(p, { cust: 'VEG', rows: [[1, 102, 10]] });
  await nav(p, 'dash');
  await p.locator('#statement-search').fill('VEG');
  await p.locator('#dash-pay-amount').fill('400'); await p.getByRole('button', { name: 'Add payment' }).click();
  await toast(p, 'Remaining ₹600');
});

T('customers: inline edit and ledger', async p => {
  await nav(p, 'cust');
  await p.locator('#new-customer').fill('NEW SHOP'); await p.getByRole('button', { name: '+ Add customer' }).click();
  await toast(p, 'Customer added');
  const row = p.getByRole('row').filter({ has: p.locator('input[value="NEW SHOP"]') });
  await row.locator('input[aria-label="open"]').fill('750'); await row.locator('input[aria-label="open"]').press('Enter');
  await row.getByRole('button', { name: 'Ledger' }).click();
  await p.getByRole('heading', { name: 'Ledger — NEW SHOP' }).waitFor();
  const stored = await p.evaluate(() => JSON.parse(localStorage.bb_cust).find(c => c.name == 'NEW SHOP').open);
  assert(String(stored) === '750', 'opening balance saved: ' + stored);
});

T('stock: inward purchase creates product, supplier and payable', async p => {
  await p.goto(p.base + '#/stock/inward');
  const f = n => p.locator(`form [name="${n}"]`).first();
  await f('type').fill('Papaya'); await f('name').fill('Red Papaya'); await f('kg').fill('200'); await f('rate').fill('15'); await f('supplier').fill('Ravi'); await f('paid').fill('1000');
  await p.getByRole('button', { name: 'Save inward stock' }).click(); await toast(p, 'Inward stock saved');
  await p.getByRole('heading', { name: 'Supplier ledger — Ravi' }).waitFor();
  await p.getByRole('cell', { name: '₹2,000' }).first().waitFor();
});

T('outward: create entry, returns, mismatch needs comment, approve', async p => {
  await p.goto(p.base + '#/stock/outward');
  await p.locator('#out-name').fill('Banana'); await p.locator('#trip-vno').fill('ka02'); await p.locator('#trip-sales').fill('Ram'); await p.locator('#out-lc').fill('10');
  await p.getByRole('button', { name: 'Create outward entry' }).click(); await toast(p, 'Outward entry created');
  await p.getByRole('button', { name: 'Update returns' }).click();
  await p.locator('#outward-panel [name="rc"]').fill('3');
  await p.getByRole('button', { name: 'Save returns' }).click(); await toast(p, 'Returns saved');
  await p.getByRole('button', { name: 'Approve with variance' }).click(); await toast(p, 'add a comment');
  await p.locator('#outward-comment').fill('crates lost');
  await p.getByRole('button', { name: 'Approve with variance' }).click(); await toast(p, 'Approved');
  const ap = await D(p, () => window.__billing.store.D.out[0].ap);
  assert(ap && ap.variance, 'approved with variance');
});

T('outward form: transport sections, no vehicle/sales/driver/cash-in-hand fields, one dispatch section', async p => {
  await p.goto(p.base + '#/stock/outward');
  for (const l of ['Vehicle number', 'Sales representative', 'Driver name']) assert(await p.getByLabel(l, { exact: true }).count() == 1, 'transport field ' + l);
  assert(await p.locator('#trip-cash').count() == 1 && await p.getByText('Cash in Hand for Trip Expenses').count() == 1, 'trip cash field with its note');
  assert(await p.getByLabel('Cash in hand to salesman (₹)').count() == 0 && await p.getByLabel('Sales person', { exact: true }).count() == 0, 'old outward fields gone');
  assert(await p.getByRole('heading', { name: 'Outward dispatch' }).count() == 0, 'duplicate dispatch section removed');
  for (const h of ['1. Vehicle details', '2. Transport / trip expenses', '3. Employee advance payment during trip', '4. Trip expense summary']) assert(await p.getByRole('heading', { name: h }).count() == 1, h);
  assert(await p.getByRole('button', { name: /3\. Employee advance/ }).getAttribute('aria-expanded') == 'false', 'advance section starts collapsed');
});

T('inward trip: expenses reduce trip cash, helpers, advance during trip, summary, register filters', async p => {
  await p.goto(p.base + '#/stock/inward');
  await p.locator('[name="name"]').first().fill('Papaya'); await p.locator('[name="kg"]').fill('100'); await p.locator('[name="supplier"]').fill('Ravi');
  await p.locator('[name="route"]').first().selectOption({ label: 'Route 2' });
  await p.locator('#trip-vno').fill('ka05'); await p.locator('#trip-driver').fill('Dan'); await p.locator('#trip-sales').fill('Ram');
  await p.getByRole('button', { name: 'Add helper' }).click(); await p.getByLabel('Helper 1 name').fill('Hari'); await p.getByLabel('Helper 2 name').fill('Jo');
  await p.locator('#trip-cash').fill('3000'); await p.locator('#trip-fuel').fill('1200'); await p.locator('#trip-toll').fill('300'); await p.locator('#trip-misc').fill('100');
  const bal = p.getByTestId('trip-balance'); assert((await bal.innerText()).includes('+₹1,400'), 'balance shown: ' + await bal.innerText());
  await p.locator('#trip-fuel').fill('3500'); assert((await bal.innerText()).includes('−₹900'), 'overspent shows minus: ' + await bal.innerText());
  await p.getByRole('button', { name: /3\. Employee advance/ }).click();
  await p.getByRole('button', { name: 'Add advance' }).click();
  const opts = await p.getByLabel('Advance 1 employee').locator('option').allInnerTexts();
  assert(['Dan', 'Ram', 'Hari', 'Jo'].every(n => opts.includes(n)), 'advance employees come from section 1: ' + opts);
  await p.getByLabel('Advance 1 employee').selectOption('Dan'); await p.getByLabel('Amount').last().fill('500');
  assert((await p.getByLabel('Date & time').last().inputValue()).startsWith(today()), 'advance date defaults to now');
  await p.getByRole('button', { name: 'Save inward stock' }).click(); await toast(p, 'Inward stock saved');
  const t = await D(p, () => window.__billing.store.D.trip[0]);
  assert(t.helpers.join() == 'Hari,Jo' && t.cash == 3000 && t.fuel == 3500 && t.advs.length == 1 && t.advs[0].emp == 'Dan', 'trip saved: ' + JSON.stringify(t));
  assert(await p.locator('#trip-vno').inputValue() == '', 'form cleared after save');
  const reg = p.locator('.ds-card', { has: p.getByRole('heading', { name: 'Inward register' }) });
  await reg.getByText('KA05').waitFor();
  await reg.getByLabel('Filter by route').selectOption({ label: 'Route 1' });
  assert(await reg.getByText('No inward stock for these filters').count() == 1, 'route filter hides other routes');
  await reg.getByLabel('Filter by route').selectOption({ label: 'Route 2' }); assert(await reg.getByText('KA05').count() == 1, 'route filter keeps matches');
  await reg.getByLabel('From date').fill('2999-01-01'); assert(await reg.getByText('No inward stock for these filters').count() == 1, 'date filter');
  await reg.getByRole('button', { name: 'Clear filters' }).click(); assert(await reg.getByText('KA05').count() == 1, 'filters cleared');
});

T('outward register: route and date filters; wastage on a bill adds to the damage', async p => {
  await p.goto(p.base + '#/stock/outward');
  await p.locator('#out-name').fill('Banana'); await p.locator('#out-lc').fill('10'); await p.locator('[name="lg"]').fill('300');
  await p.locator('[name="route"]').first().selectOption({ label: 'Route 3' }); await p.locator('#trip-vno').fill('ka09'); await p.locator('#trip-sales').fill('Ram');
  await p.getByRole('button', { name: 'Create outward entry' }).click(); await toast(p, 'Outward entry created');
  await p.goto(p.base + '#/new-bill');
  await p.locator('#bh-cust').selectOption({ label: 'SRIDEVI' });
  assert(await p.getByLabel('Item row 1').inputValue() == '', 'item starts empty');
  assert(await p.getByRole('columnheader', { name: 'Wastage (kg)' }).count() == 1, 'wastage column on the bill');
  await p.locator('#bill-outward').selectOption({ index: 2 });
  await p.getByLabel('Item row 1').selectOption({ label: 'Banana' });
  await p.getByLabel('Issued Crates row 1').fill('5'); await p.getByLabel('Gross Wt row 1').fill('120'); await p.getByLabel('Wastage (kg) row 1').fill('4'); await p.getByLabel('Rate row 1').fill('10');
  await p.getByRole('button', { name: 'Save bill' }).click(); await toast(p, 'saved');
  await p.goto(p.base + '#/stock/outward');
  await p.getByRole('button', { name: 'Update returns' }).click();
  await p.locator('#outward-panel [name="dmg"]').fill('3'); await p.getByRole('button', { name: 'Save returns' }).click(); await toast(p, 'Returns saved');
  const reg = p.locator('.ds-card', { has: p.getByRole('heading', { name: 'Outward register' }) });
  assert((await reg.locator('tbody tr').first().innerText()).includes('7'), 'damage 3 + wastage 4 = 7 shown in the register');
  await reg.getByLabel('Filter by route').selectOption({ label: 'Route 1' }); assert(await reg.getByText('No outward entries yet').count() == 1, 'route filter');
  await reg.getByLabel('Filter by route').selectOption({ label: 'Route 3' }); assert(await reg.locator('tbody tr').count() == 1, 'route filter keeps match');
  await reg.getByLabel('To date').fill('2000-01-01'); assert(await reg.locator('tbody tr', { hasText: 'OUT-001' }).count() == 0, 'date filter');
});

T('payroll: advance balance carries forward until recovered on pay day', async p => {
  await p.evaluate(() => { const s = window.__billing.store, D = s.D, m = new Date(), pm = new Date(m.getFullYear(), m.getMonth() - 1, 10), f = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    D.emp.push({ id: 'e1', name: 'Dan', role: 'Driver', monthly: 10000 }); D.eadv.push({ id: 'a1', emp: 'e1', date: f(pm), amt: 14000, note: 'big' }, { id: 'a2', emp: 'e1', date: f(m), amt: 1000, note: '' }); s.commit(['emp', 'eadv']); });
  await p.goto(p.base + '#/employees');
  const d = new Date(), last = new Date(d.getFullYear(), d.getMonth() - 1, 1), ym = x => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0');
  await p.getByLabel('Payroll month').fill(ym(last));
  await p.locator('tr', { hasText: 'Dan' }).last().getByRole('button', { name: 'Pay salary' }).click(); await toast(p, 'advance recovered');   // recovers 10,000 of 14,000
  await p.getByLabel('Payroll month').fill(ym(d));
  const cur = p.locator('tr', { hasText: 'Dan' }).last(); const txt = await cur.innerText();
  assert(txt.includes('4,000') && txt.includes('1,000') && txt.includes('5,000'), 'b/f 4,000 + 1,000 new = 5,000 to recover: ' + txt);
  await cur.getByRole('button', { name: 'Pay salary' }).click(); await toast(p, 'advance recovered');
  assert(await p.locator('tr', { hasText: 'Dan' }).last().getByText('Paid').count() == 1, 'marked paid');
  assert((await D(p, () => window.__billing.store.D.eadv.filter(a => a.kind == 'recovery').length)) == 2, 'both recoveries recorded');
});

T('dashboard: Sales / Inventory toggle, remembered, inventory tiles and stock by product', async p => {
  await p.goto(p.base + '#/dashboard');
  const sales = p.getByRole('button', { name: 'Sales', exact: true }), inv = p.getByRole('button', { name: 'Inventory', exact: true });
  assert(await sales.getAttribute('aria-pressed') == 'true' && await p.getByText('Outstanding balance', { exact: true }).count() >= 1, 'opens on Sales');
  await p.evaluate(() => { const s = window.__billing.store; s.D.inw.push({ id: 'i1', date: new Date().toISOString().slice(0, 10), prod: 'p1', kg: 800, cr: 30, sup: 's1', total: 9000, paid: 3000 }); s.D.sup.push({ id: 's1', name: 'Ravi' }); s.commit(['inw', 'sup']); });
  await inv.click(); await p.getByText('Stock by product type', { exact: true }).waitFor();
  assert(await inv.getAttribute('aria-pressed') == 'true' && await p.getByText('Outstanding balance', { exact: true }).count() == 0, 'inventory view replaces the sales tiles');
  for (const l of ['Stock by product type', 'Inward this month', 'Outward this month', 'Payable to suppliers']) assert(await p.getByText(l, { exact: true }).count() == 1, 'tile ' + l);
  for (const l of ['Empty crates in store', 'Outward entries']) assert(await p.getByText(l, { exact: true }).count() == 0, 'tile removed: ' + l);
  assert(await p.getByText('Stock on hand', { exact: true }).count() == 0, 'stock on hand tile removed');
  assert((await p.locator('.ds-stat', { hasText: 'Stock by product type' }).innerText()).includes('As of'), 'date shown on the stock tile');
  assert(await p.getByRole('heading', { name: 'Stock by product' }).count() == 1 && await p.getByRole('cell', { name: '₹6,000' }).count() >= 1, 'stock table and payable shown');
  await p.reload(); await p.locator('.ds-topbar').waitFor();
  assert(await p.getByRole('button', { name: 'Inventory', exact: true }).getAttribute('aria-pressed') == 'true', 'choice remembered');
  await p.getByRole('button', { name: 'Sales', exact: true }).click(); assert(await p.getByText('Outstanding balance', { exact: true }).count() >= 1, 'back to Sales');
});

T('inventory tiles: Sales-style fold per tile (collapsed, independent, remembered), hover highlight, low-stock flag', async p => {
  await p.goto(p.base + '#/stock/overview');
  await p.evaluate(() => { const s = window.__billing.store, D = s.D, d = new Date().toISOString().slice(0, 10);
    D.prod.length = 0; ['Banana', 'Papaya', 'Mango', 'Guava', 'Apple'].forEach((t, i) => { D.prod.push({ id: 'p' + i, name: t + ' A', type: t }); D.inw.push({ id: 'i' + i, date: d, prod: 'p' + i, kg: 500, cr: 10 }); });
    s.commit(['prod', 'inw']); });
  await p.reload(); await p.locator('.ds-topbar').waitFor();
  const low = p.getByLabel('Low-stock alert for Banana A'); await low.fill('800'); await low.press('Tab');
  assert((await p.evaluate(() => window.__billing.store.D.prod[0].low)) == 800, 'alert level saved on the product');
  await p.goto(p.base + '#/dashboard'); await p.getByRole('button', { name: 'Inventory', exact: true }).click();
  const tile = l => p.locator('.ds-stat', { hasText: l });
  const stock = tile('Stock by product type'), inw = tile('Inward this month'), out = tile('Outward this month'), pay = tile('Payable to suppliers');
  await stock.waitFor();
  assert(await p.locator('.ds-stat [aria-expanded="true"]').count() == 0, 'every tile starts collapsed, as on the Sales dashboard');
  for (const t of [stock, inw, out, pay]) assert(await t.getByRole('button', { name: 'Product type details' }).count() == 1, 'each tile has the fold toggle even with few types');
  const w = await Promise.all([stock, inw, out, pay].map(t => t.boundingBox()));
  assert(w.every(x => Math.abs(x.width - w[0].width) < 1), 'same width');
  assert(await stock.locator('.ds-stat__split').count() == 0, 'types hidden until opened');
  await inw.getByRole('button', { name: 'Product type details' }).click();
  assert(await inw.locator('.ds-stat__split > div').count() == 5 && await pay.locator('.ds-stat__split').count() == 0 && await stock.locator('.ds-stat__split').count() == 0, 'opens on its own and lists every product type');
  const h0 = (await out.boundingBox()).height; await stock.getByRole('button', { name: 'Product type details' }).click();
  const st = await stock.locator('.ds-stat__split').innerText();
  assert(st.includes('Banana · Low stock') && st.includes('Papaya') && (await out.boundingBox()).height == h0, 'low type flagged; other tiles unaffected: ' + st);
  const hover = async t => { await t.hover(); await p.waitForTimeout(250); return t.evaluate(e => getComputedStyle(e).borderTopColor); };
  const rest = await out.evaluate(e => getComputedStyle(e).borderTopColor);
  assert(await hover(out) != rest, 'hover highlights an inventory tile like a Sales tile');
  await p.reload(); await p.locator('.ds-topbar').waitFor();
  assert(await inw.locator('.ds-stat__split').count() == 1 && await pay.locator('.ds-stat__split').count() == 0, 'open state remembered per tile');
  await pay.getByText('View suppliers ›').click(); await p.waitForURL('**/stock/inward');
});

T('settings: Formulas tab edits a formula, refuses invalid ones, resets, and the app uses it', async p => {
  await p.goto(p.base + '#/settings');
  await p.getByRole('tab', { name: 'Formulas' }).click(); await p.waitForURL('**/settings/formulas'); await p.getByRole('heading', { name: 'Bill totals' }).waitFor();
  for (const h of ['Stock', 'Trips', 'Outward reconciliation', 'Payroll and advances', 'Customers', 'Bill item columns', 'Bill totals']) assert(await p.getByRole('heading', { name: h, exact: true }).count() == 1, 'group ' + h);
  const box = p.getByLabel('Formula for Total trip expenses (₹)');
  assert(await box.inputValue() == 'fuel+toll+load+bata+food+misc', 'default shown');
  await box.fill('fuel+oops'); await box.press('Tab'); await toast(p, 'Unknown name');
  assert(await p.getByRole('alert').filter({ hasText: 'Unknown name "oops"' }).count() == 1, 'error shown beside the formula');
  assert((await p.evaluate(() => window.__billing.store.D.cfg.formulas?.['trip.expense'])) === undefined, 'invalid formula not saved');
  await box.fill('fuel+toll'); await box.press('Tab'); await toast(p, 'Formula saved');
  assert((await p.locator('.formula-row', { has: p.getByText('Total trip expenses (₹)', { exact: true }) }).innerText()).includes('Changed'), 'marked as changed');
  await p.goto(p.base + '#/stock/inward');
  await p.locator('#trip-cash').fill('1000'); await p.locator('#trip-fuel').fill('300'); await p.locator('#trip-toll').fill('100'); await p.locator('#trip-misc').fill('50');
  assert((await p.getByTestId('trip-balance').innerText()).includes('+₹600'), 'trip summary uses the custom formula (misc not counted): ' + await p.getByTestId('trip-balance').innerText());
  await p.goto(p.base + '#/settings/formulas');
  await p.locator('.formula-row', { has: p.getByText('Total trip expenses (₹)', { exact: true }) }).getByRole('button', { name: 'Reset' }).click(); await toast(p, 'Default restored');
  await p.waitForTimeout(300); const rv = await p.getByLabel('Formula for Total trip expenses (₹)').inputValue();
  assert(rv == 'fuel+toll+load+bata+food+misc', 'reset to default, got ' + rv);
  const nw = p.getByLabel('Formula for Net Wt'); await nw.fill('gw-lw-1'); await nw.press('Tab'); await toast(p, 'Formula saved');
  assert((await p.evaluate(() => window.__billing.store.D.cfg.cols.find(c => c.id == 'nw').f)) == 'gw-lw-1', 'bill column formula editable here too');
});

T('mobile: bottom menu bar on phones, side menu on iPad landscape, decimal keypad, install metadata', async p => {
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto(p.base + '#/dashboard'); await p.locator('.ds-sidebar').waitFor();
  const bar = await p.locator('.ds-sidebar').evaluate(e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return { pos: c.position, bottom: Math.round(innerHeight - r.bottom), w: Math.round(r.width) }; });
  assert(bar.pos == 'fixed' && bar.bottom == 0 && bar.w == 390, 'menu is a fixed bottom bar on a phone: ' + JSON.stringify(bar));
  const item = await p.locator('.ds-nav-item').first().evaluate(e => { const r = e.getBoundingClientRect(); return { h: r.height, dir: getComputedStyle(e).flexDirection }; });
  assert(item.dir == 'column' && item.h >= 44, 'icon over label, 44px tall: ' + JSON.stringify(item));
  const last = await p.locator('main').evaluate(e => parseFloat(getComputedStyle(e).paddingBottom));
  assert(last >= 80, 'page content is not hidden behind the bar (padding ' + last + ')');
  await p.setViewportSize({ width: 1180, height: 820 });
  assert(await p.locator('.ds-sidebar').evaluate(e => getComputedStyle(e).position) != 'fixed' && await p.locator('.ds-sidebar').evaluate(e => e.getBoundingClientRect().width) < 260, 'iPad landscape keeps the side menu');
  await p.goto(p.base + '#/new-bill'); await p.locator('.sheet input[type="number"]').first().waitFor();
  assert(await p.locator('.sheet input[type="number"]').first().getAttribute('inputmode') == 'decimal', 'number fields ask for the decimal keypad');
  assert(await p.locator('link[rel="manifest"]').count() == 1 && await p.locator('meta[name="apple-mobile-web-app-capable"]').count() == 1 && await p.locator('link[rel="apple-touch-icon"]').count() == 1, 'install-to-home-screen metadata');
  assert((await p.request.get(p.base + 'manifest.webmanifest')).ok(), 'manifest is served');
});

T('settings: Forms tab relabels, adds sections and fields, formulas, required, register column, hide; the form follows', async p => {
  await p.goto(p.base + '#/settings'); await p.getByRole('tab', { name: 'Forms' }).click(); await p.waitForURL('**/settings/forms');
  await p.getByLabel('Form to configure').waitFor();
  const lab = p.getByLabel('Label of rate'); await lab.fill('Buying rate per kg'); await lab.press('Tab');
  await p.getByLabel('New section name').fill('Charges'); await p.getByRole('button', { name: 'Add section' }).click(); await toast(p, 'Section added');
  const addField = async (label, type, extra = {}) => {
    await p.getByLabel('New field label').fill(label); await p.getByLabel('New field type').selectOption({ label: type }); await p.getByLabel('New field section').selectOption({ label: 'Charges' });
    if (extra.formula) await p.getByLabel('New field formula').fill(extra.formula);
    await p.getByRole('button', { name: 'Add field' }).click(); await toast(p, extra.err || 'Field added');
  };
  await addField('Loading charge', 'Number');
  await addField('Landed cost', 'Calculated', { formula: 'kg*oops', err: 'Unknown name' });
  await addField('Landed cost', 'Calculated', { formula: 'kg*rate+loading_charge' });
  await p.getByLabel('List landed_cost').check(); await p.getByLabel('Require loading_charge').check();
  await p.getByLabel('Show addr').uncheck();
  assert(await p.getByLabel('Show kg').isDisabled(), 'a field the app needs cannot be hidden');
  await p.getByLabel('Form to configure').selectOption({ label: 'Transport details (inward and outward)' });
  await p.getByLabel('New field label').fill('Permit no.'); await p.getByRole('button', { name: 'Add field' }).click(); await toast(p, 'Field added');

  await p.goto(p.base + '#/stock/inward');
  assert(await p.getByRole('heading', { name: 'Charges', exact: true }).count() == 1, 'new section heading');
  assert(await p.getByLabel('Buying rate per kg').count() == 1 && await p.getByLabel('Purchase price / kg').count() == 0, 'relabelled field');
  assert(await p.getByLabel('Address', { exact: true }).count() == 0, 'hidden field is gone');
  assert(await p.locator('#trip-x-permit_no').count() == 1, 'custom field appears in the transport section');
  await p.locator('[name="name"]').first().fill('Papaya'); await p.locator('[name="kg"]').fill('100'); await p.locator('[name="rate"]').fill('12'); await p.locator('[name="supplier"]').fill('Ravi');
  assert((await p.locator('#f-inward-landed_cost').innerText()) == '1,200', 'calculated field follows the form: ' + await p.locator('#f-inward-landed_cost').innerText());
  await p.getByRole('button', { name: 'Save inward stock' }).click(); await toast(p, 'Loading charge is required');
  await p.locator('#f-inward-loading_charge').fill('250'); await p.locator('#trip-x-permit_no').fill('P-9'); await p.locator('#trip-vno').fill('ka05');
  assert((await p.locator('#f-inward-landed_cost').innerText()) == '1,450', 'recalculates');
  await p.getByRole('button', { name: 'Save inward stock' }).click(); await toast(p, 'Inward stock saved');
  const rec = await D(p, () => ({ x: window.__billing.store.D.inw[0].x, t: window.__billing.store.D.trip[0].x }));
  assert(rec.x.loading_charge == 250 && rec.x.landed_cost == 1450 && rec.t.permit_no == 'P-9', 'custom values saved with the records: ' + JSON.stringify(rec));
  const reg = p.locator('.ds-card', { has: p.getByRole('heading', { name: 'Inward register' }) });
  assert(await reg.getByRole('columnheader', { name: 'Landed cost' }).count() == 1 && (await reg.locator('tbody tr').first().innerText()).includes('1,450'), 'custom column in the register');
});

/* Shared by the role tests: people (saved with the old role names on purpose, to prove they are migrated), this month's advances and two bills by different people. */
const seedPeople = async p => {
  await p.evaluate(() => {
    const d = new Date(), m = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'), day = m + '-' + String(d.getDate()).padStart(2, '0');
    localStorage.bb_emp = JSON.stringify([
      { id: 'sa', name: 'Owner', role: 'Super Admin', pin: '1111', monthly: 50000 }, { id: 'sp', name: 'Ram', role: 'Sales Person', pin: '2222', monthly: 15000 },
      { id: 'ac', name: 'Acc', role: 'Accountant', pin: '3333', monthly: 25000 }, { id: 'dr', name: 'Dan', role: 'Driver', pin: '4444', monthly: 18000, desig: 'Senior driver', doj: '2025-04-01', idt: 'Aadhaar', idn: '123456789012' },
      { id: 'lb', name: 'Hari', role: 'Labour/Helper', pin: '5555', monthly: 12000 }, { id: 'pr', name: 'Boss', role: 'Admin', pin: '6666' }]);
    localStorage.bb_eadv = JSON.stringify([{ id: 'a1', emp: 'dr', date: day, amt: 1000, note: 'festival' }, { id: 'a0', emp: 'dr', date: '2025-06-10', amt: 4000, note: 'old' }, { id: 'r0', emp: 'dr', date: '2025-06-30', amt: 4000, note: 'Recovered from salary 2025-06', kind: 'recovery', month: '2025-06' }]);
    localStorage.bb_cust = JSON.stringify([{ id: 'c1', name: 'RAMS CUSTOMER', mob: '', open: 0, due: '' }, { id: 'c2', name: 'BOSS CUSTOMER', mob: '', open: 0, due: '' }]);
    const mk = (id, no, cust, by) => ({ id, no, date: day, cust, out: 'store', h: {}, rows: [{ item: 'p1', cr: 1, gw: 52, lw: 2, nw: 50, rt: 10, am: 500 }], f: { tot: 500, old: 0, gt: 500, paid: 0, bal: 500, disc: 0 }, kg: 50, cr: 1, amt: 500, billed: 500, paid: 0, bal: 500, disc: 0, t: Date.now() + no, by });
    localStorage['bb_bills-' + m] = JSON.stringify([mk('b1', 1, 'c1', 'Ram'), mk('b2', 2, 'c2', 'Boss')]);
  });
  await p.reload();
  await p.locator('#login-password').waitFor();
};
const NAMES = { sa: 'Owner', sp: 'Ram', ac: 'Acc', dr: 'Dan', lb: 'Hari', pr: 'Boss' };
const signInAs = async (p, id, pin) => { await p.locator('#login-username').fill(NAMES[id]); await p.locator('#login-password').fill(pin); await p.getByRole('button', { name: 'Sign in' }).click(); await p.locator('.ds-sidebar').waitFor(); };
const menuOf = p => p.locator('.ds-sidebar [data-nav]').evaluateAll(l => l.map(e => e.dataset.nav));
const signOutUi = async p => { await p.getByRole('button', { name: 'Log out' }).click(); await p.locator('#login-password').waitFor(); };

T('roles: login lock, PIN check, a menu for each role, old role names migrated', async p => {
  await seedPeople(p);
  await p.locator('#login-username').fill('Ram'); await p.locator('#login-password').fill('0000'); await p.getByRole('button', { name: 'Sign in' }).click(); await p.getByRole('alert').filter({ hasText: 'Incorrect username or password' }).waitFor();
  await signInAs(p, 'sp', '2222');
  assert(JSON.stringify(await menuOf(p)) === '["dash","bill","bills","cust","reg","rs","me"]', 'sales representative menu ' + await menuOf(p));
  await p.goto(p.base + '#/settings'); await p.locator('.ds-card', { hasText: 'Advance taken this month' }).first().waitFor({ timeout: 100 }).catch(() => {});   // not allowed -> first allowed view
  assert(!(await p.url()).includes('settings') || (await p.locator('h1').first().innerText()).includes('Dashboard'), 'Settings is not open to a sales representative');
  await signOutUi(p); await signInAs(p, 'ac', '3333');
  assert(JSON.stringify(await menuOf(p)) === '["dash","bills","cust","stock","access","me"]', 'accountant menu ' + await menuOf(p));
  await signOutUi(p); await signInAs(p, 'pr', '6666');
  assert(JSON.stringify(await menuOf(p)) === '["dash","bill","bills","cust","stock","emp","access","me"]', 'proprietary menu ' + await menuOf(p));
  await signOutUi(p); await signInAs(p, 'dr', '4444'); assert(JSON.stringify(await menuOf(p)) === '["me"]', 'driver menu ' + await menuOf(p));
  await signOutUi(p); await signInAs(p, 'lb', '5555'); assert(JSON.stringify(await menuOf(p)) === '["me"]', 'labour menu');
  await signOutUi(p); await signInAs(p, 'sa', '1111');
  assert(JSON.stringify(await menuOf(p)) === '["dash","bill","bills","cust","stock","emp","access","set","me"]', 'system admin menu ' + await menuOf(p));
  assert((await D(p, () => window.__billing.store.D.emp.map(e => e.role).join())).startsWith('System Admin,Sales Representative,Accountant,Driver,Labour/Helper,Proprietary'), 'saved role names are read as the new roles');
});

T('scope: a sales representative sees only their own bills, customers and ledger; others see all', async p => {
  await seedPeople(p);
  await signInAs(p, 'sp', '2222'); await nav(p, 'bills'); await p.locator('.ds-table tbody tr').first().waitFor();
  assert((await p.locator('.ds-table tbody tr').count()) == 1 && (await p.locator('.ds-table tbody').innerText()).includes('RAMS CUSTOMER'), 'own bills only');
  await nav(p, 'cust'); await p.locator('.ds-table tbody tr').first().waitFor();
  const names = await p.locator('.ds-table tbody input[aria-label="name"]').evaluateAll(l => l.map(e => e.value));
  assert(names.join() == 'RAMS CUSTOMER', 'own customers only: ' + names);
  assert(await p.getByRole('button', { name: /^Delete / }).count() == 0, 'a sales representative cannot delete customers');
  await nav(p, 'dash'); await p.getByText('Outstanding balance', { exact: true }).waitFor();
  assert(await p.getByRole('button', { name: 'Inventory', exact: true }).count() == 0, 'no inventory dashboard without the Stock screen');
  assert((await p.locator('.ds-stat', { hasText: 'Today' }).first().innerText()).includes('₹500'), 'the dashboard counts only their bill (₹500, not ₹1,000)');
  await signOutUi(p); await signInAs(p, 'ac', '3333'); await nav(p, 'bills'); await p.locator('.ds-table tbody tr').first().waitFor();
  assert((await p.locator('.ds-table tbody tr').count()) == 2, 'an accountant sees every bill');
});

T('my pay: advances this month, salary detail, history and profile for the signed-in person only', async p => {
  await seedPeople(p);
  await signInAs(p, 'dr', '4444'); await p.getByText('Advance taken this month', { exact: true }).waitFor();
  const stat = await p.locator('.ds-stat', { hasText: 'Advance taken this month' }).innerText();
  assert(stat.includes('₹1,000') && stat.includes('1 advance'), 'this month: ' + stat);
  assert((await p.locator('.ds-card', { hasText: 'Advances taken this month' }).innerText()).includes('festival'), 'advance listed');
  const hist = await p.locator('.ds-card', { hasText: 'Past salaries and advances' }).innerText();
  assert(hist.includes('Jun 2025') && hist.includes('4,000') && hist.includes('2025-06-30'), 'past salary and advance recovery shown: ' + hist.slice(0, 300));
  const prof = await p.locator('.ds-card', { hasText: 'My profile' }).innerText();
  assert(prof.includes('Dan') && prof.includes('Senior driver') && prof.includes('Aadhaar') && prof.includes('9012') && !prof.includes('123456789012'), 'profile with the ID masked: ' + prof);
  assert(!(await p.locator('main').innerText()).includes('Hari'), "no one else's details");
  await p.goto(p.base + '#/employees'); await p.getByText('Advance taken this month', { exact: true }).waitFor();   // not allowed -> back to own page
  assert(await p.getByRole('heading', { name: 'Add employee' }).count() == 0, 'Employees is not open to a driver');
});

T('users: roles, login switch, PIN, role matrix, and extra access given by an accountant', async p => {
  await seedPeople(p);
  await signInAs(p, 'sa', '1111'); await nav(p, 'access'); await p.getByRole('heading', { name: 'People' }).waitFor();
  await p.getByLabel('Active Hari').uncheck(); await p.getByRole('heading', { name: 'What each role can open' }).waitFor();
  await p.getByLabel('Accountant can open Stock (inward and outward)').uncheck();
  await p.getByLabel('Data scope of Accountant').selectOption('own');
  await p.getByLabel('Role of Boss').selectOption('Accountant');
  await signOutUi(p);
  await p.locator('#login-username').fill('Hari'); await p.locator('#login-password').fill('5555'); await p.getByRole('button', { name: 'Sign in' }).click(); await p.getByRole('alert').filter({ hasText: 'switched off' }).waitFor();
  await signInAs(p, 'ac', '3333'); assert(JSON.stringify(await menuOf(p)) === '["dash","bills","cust","reg","rs","access","me"]', 'the role change applies: ' + await menuOf(p));
  await nav(p, 'access'); await p.getByRole('heading', { name: 'People' }).waitFor();
  assert(await p.getByRole('heading', { name: 'What each role can open' }).count() == 0 && await p.getByLabel('Role of Dan').count() == 0, 'an accountant cannot change roles');
  const row = p.locator('tr', { hasText: 'Dan' }); await row.getByRole('button', { name: 'Access' }).click();
  await p.getByLabel('Extra access Sales & transport for Dan').check();
  assert(await p.locator('tr', { hasText: 'Hari' }).getByRole('button', { name: 'Access' }).count() == 1, 'labour can be given access too');
  assert(await p.locator('tr', { hasText: 'Ram' }).getByRole('button', { name: 'Access' }).count() == 0, 'but not a sales representative');
  await signOutUi(p); await signInAs(p, 'dr', '4444');
  assert(JSON.stringify(await menuOf(p)) === '["rs","me"]', 'the driver now has the extra screen: ' + await menuOf(p));
});

T('login screen: username and password, show / hide, errors, lock after five wrong tries, remembered username, old PINs upgraded', async p => {
  await seedPeople(p);
  assert(await p.getByRole('heading', { name: 'Sign in' }).count() >= 0 && await p.getByLabel('Username').count() == 1 && await p.locator('#login-password').getAttribute('type') == 'password', 'username and password fields');
  assert(await p.locator('#login-password').evaluate(e => e === document.activeElement) || await p.locator('#login-username').evaluate(e => e === document.activeElement), 'focus starts in the form');
  await p.getByRole('button', { name: /^Show/ }).click(); assert(await p.locator('#login-password').getAttribute('type') == 'text', 'show password'); await p.getByRole('button', { name: /^Hide/ }).click(); assert(await p.locator('#login-password').getAttribute('type') == 'password', 'hide again');
  await p.getByRole('button', { name: 'Sign in' }).click(); await p.getByRole('alert').filter({ hasText: 'Enter your username and password' }).waitFor();
  const tryPw = async (u, pw) => { await p.locator('#login-username').fill(u); await p.locator('#login-password').fill(pw); await p.getByRole('button', { name: 'Sign in' }).click(); };
  await tryPw('Owner', 'nope1'); await p.getByRole('alert').filter({ hasText: 'Incorrect username or password' }).waitFor();
  assert(await p.locator('#login-password').inputValue() == '', 'the wrong password is cleared');
  for (let i = 0; i < 3; i++) { await tryPw('Owner', 'nope' + i); await p.waitForTimeout(150); }
  await tryPw('Owner', 'nope9'); await p.getByRole('alert').filter({ hasText: 'Too many wrong tries' }).waitFor();
  await tryPw('Owner', '1111'); await p.getByRole('alert').filter({ hasText: 'Too many wrong tries' }).waitFor();
  assert(await p.locator('.ds-sidebar').count() == 0, 'still locked out even with the right password');
  await p.evaluate(() => localStorage.removeItem('login_locks')); await p.reload(); await p.locator('#login-password').waitFor();
  await tryPw('owner', '1111'); await p.locator('.ds-sidebar').waitFor();                      // not case-sensitive; an old plain PIN
  const o = await D(p, () => window.__billing.store.D.emp.find(e => e.id == 'sa'));
  assert(o.pwh && o.pwh.length == 64 && o.salt && o.pin === undefined, 'the old PIN was converted to a salted hash: ' + JSON.stringify(o));
  assert(await p.evaluate(() => localStorage.getItem('bb_emp').includes('1111')) === false, 'the PIN is no longer in storage');
  await signOutUi(p); assert(await p.locator('#login-username').inputValue() == 'owner', 'the last username is remembered');
});

T('passwords: admin sets a temporary password, the person must choose their own; they can change it later', async p => {
  await seedPeople(p);
  await signInAs(p, 'sa', '1111'); await nav(p, 'access'); await p.getByRole('heading', { name: 'People' }).waitFor();
  const pw = p.getByLabel('New password for Dan'); await pw.fill('abc'); await pw.press('Tab'); await toast(p, 'at least 6');
  await pw.fill('temp-pass-1'); await pw.press('Tab'); await toast(p, 'Password set');
  assert((await p.locator('tr', { hasText: 'Dan' }).innerText()).includes('Must change'), 'marked as must change');
  await signOutUi(p);
  await p.locator('#login-username').fill('Dan'); await p.locator('#login-password').fill('temp-pass-1'); await p.getByRole('button', { name: 'Sign in' }).click();
  await p.getByRole('heading', { name: 'Choose a new password' }).waitFor();
  assert(await p.locator('.ds-sidebar').count() == 0, 'nothing else is reachable until the password is changed');
  await p.locator('#pw-new').fill('abc'); await p.locator('#pw-again').fill('abc'); await p.getByRole('button', { name: 'Save and continue' }).click(); await p.getByRole('alert').filter({ hasText: 'at least 6' }).waitFor();
  await p.locator('#pw-new').fill('my-own-pass'); await p.locator('#pw-again').fill('different1'); await p.getByRole('button', { name: 'Save and continue' }).click(); await p.getByRole('alert').filter({ hasText: 'not the same' }).waitFor();
  await p.locator('#pw-new').fill('my-own-pass'); await p.locator('#pw-again').fill('my-own-pass'); await p.getByRole('button', { name: 'Save and continue' }).click();
  await p.getByText('Advance taken this month', { exact: true }).waitFor();
  await p.locator('#pw-current').fill('wrong-one'); await p.locator('#pw-new').fill('third-pass-9'); await p.locator('#pw-again').fill('third-pass-9'); await p.getByRole('button', { name: 'Change password' }).click(); await p.getByRole('alert').filter({ hasText: 'current password is not correct' }).waitFor();
  await p.locator('#pw-current').fill('my-own-pass'); await p.getByRole('button', { name: 'Change password' }).click(); await toast(p, 'Password changed');
  await signOutUi(p);
  await p.locator('#login-username').fill('Dan'); await p.locator('#login-password').fill('my-own-pass'); await p.getByRole('button', { name: 'Sign in' }).click(); await p.getByRole('alert').filter({ hasText: 'Incorrect' }).waitFor();
  await p.locator('#login-password').fill('third-pass-9'); await p.getByRole('button', { name: 'Sign in' }).click(); await p.locator('.ds-sidebar').waitFor();
});

T('demo mode: temporary sample data kept apart from real data; demo logins; start empty; load sample; back to real', async p => {
  await p.goto(p.base + '#/dashboard'); await p.locator('.ds-topbar').waitFor();
  const real = await p.evaluate(() => { localStorage.bb_marker_cust = JSON.stringify('keep'); return Object.keys(localStorage).filter(k => k.startsWith('bb_')).sort().join(); });
  await p.getByRole('button', { name: 'Settings' }).first().click().catch(() => {}); await p.goto(p.base + '#/settings');
  await p.getByRole('button', { name: 'Switch to demo mode' }).click(); await p.locator('.demo-bar').waitFor();
  assert((await p.locator('.demo-bar').innerText()).includes('temporary'), 'the bar says the data is temporary');
  await p.locator('#login-password').waitFor();
  assert(await p.locator('.login-demo__list button').count() == 6, 'a demo login for each role');
  await p.getByRole('button', { name: 'Proprietary', exact: true }).click(); await p.locator('.ds-sidebar').waitFor();
  const n = await D(p, () => window.__billing.store.D.bills.length); assert(n > 80, 'sample data is loaded: ' + n + ' bills');
  const where = await p.evaluate(() => ({ session: Object.keys(sessionStorage).filter(k => k.startsWith('bbdemo_')).length, leaked: Object.keys(localStorage).filter(k => k.startsWith('bbdemo_')).length }));
  assert(where.session > 5 && where.leaked == 0, 'demo data is in the tab only: ' + JSON.stringify(where));
  assert((await p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('bb_')).sort().join())) == real, 'real data keys are untouched');
  await p.getByRole('button', { name: 'Log out' }).click(); await p.getByRole('button', { name: 'Driver', exact: true }).click(); await p.getByText('Advance taken this month', { exact: true }).waitFor();
  await p.getByRole('button', { name: 'Log out' }).click(); await p.locator('#login-password').waitFor();
  await p.getByRole('button', { name: 'System Admin', exact: true }).click(); await p.locator('.ds-sidebar').waitFor();
  await p.getByRole('button', { name: 'Start empty' }).click(); assert(await D(p, () => window.__billing.store.D.bills.length) > 0, 'one click only asks');
  await p.getByRole('button', { name: 'Click again to clear everything' }).click(); await toast(p, 'Demo data cleared');
  assert((await D(p, () => window.__billing.store.D.bills.length)) == 0 && await p.locator('#login-password').count() == 0, 'empty, and no login without a System Admin');
  await p.reload(); await p.locator('.demo-bar').waitFor(); assert((await D(p, () => window.__billing.store.D.bills.length)) == 0, 'the empty choice lasts for the tab');
  await p.getByRole('button', { name: 'Load sample data' }).click(); await p.getByRole('button', { name: 'Click again to replace everything' }).click(); await toast(p, 'Sample data loaded');
  assert((await D(p, () => window.__billing.store.D.bills.length)) > 80, 'sample data again');
  await p.getByRole('button', { name: 'Use real data' }).click(); await p.locator('.ds-topbar').waitFor();
  assert(await p.locator('.demo-bar').count() == 0, 'back to real data: no demo bar');
  assert((await p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('bb_')).sort().join())) == real, 'real data is exactly as it was');
});

T('first run: the first page is the administrator setup, then always the sign-in screen', async p => {
  await p.evaluate(() => { localStorage.setItem('setup_force', '1'); localStorage.removeItem('setup_skip'); });
  await p.reload(); await p.getByRole('heading', { name: /^Welcome to/ }).waitFor();
  assert(await p.locator('.ds-sidebar').count() == 0 && await p.locator('#setup-password').count() == 1, 'nothing else is reachable on a new copy');
  await p.goto(p.base + '#/stock'); assert(await p.locator('.ds-sidebar').count() == 0 && await p.locator('#setup-name').count() == 1, 'even by address');
  const create = async (n, u, a, b) => { await p.locator('#setup-name').fill(n); await p.locator('#setup-username').fill(u); await p.locator('#setup-password').fill(a); await p.locator('#setup-again').fill(b); await p.getByRole('button', { name: 'Create account and continue' }).click(); };
  await create('Asha Rao', 'asha', 'abc', 'abc'); await p.getByRole('alert').filter({ hasText: 'at least 6' }).waitFor();
  await create('Asha Rao', 'asha', 'secret1', 'secret2'); await p.getByRole('alert').filter({ hasText: 'not the same' }).waitFor();
  await create('Asha Rao', 'asha', 'secret1', 'secret1'); await p.locator('.ds-sidebar').waitFor();
  assert(await D(p, () => window.__billing.store.D.emp.map(e => e.role + ':' + e.user).join()) == 'System Admin:asha', 'the administrator exists');
  assert(await p.getByRole('button', { name: 'Log out' }).count() == 1, 'already signed in');
  await p.getByRole('button', { name: 'Log out' }).click(); await p.locator('#login-password').waitFor();
  assert(await p.locator('#setup-name').count() == 0 && await p.locator('.ds-sidebar').count() == 0, 'from now on the first page is the sign-in screen');
  await p.reload(); await p.locator('#login-password').waitFor(); assert(await p.locator('.ds-sidebar').count() == 0, 'also after a reload');
  await p.locator('#login-username').fill('asha'); await p.locator('#login-password').fill('secret1'); await p.getByRole('button', { name: 'Sign in' }).click(); await p.locator('.ds-sidebar').waitFor();
});

T('security: customer names are escaped', async p => {
  await nav(p, 'cust');
  await p.locator('#new-customer').fill('<img src=x onerror="window.__x=1">'); await p.getByRole('button', { name: '+ Add customer' }).click();
  await makeBill(p, { cust: '<img src=x onerror="window.__x=1">' });
  for (const v of ['dash', 'bills', 'cust']) { await nav(p, v); assert(!(await p.locator('main img[src="x"]').count()), 'raw img in ' + v); }
  assert(!(await p.evaluate(() => window.__x)), 'script ran');
});

T('persistence: data survives a reload', async p => {
  await makeBill(p, { cust: 'LG', rows: [[1, 52, 10]] });
  await p.reload(); await p.locator('.ds-sidebar').waitFor();
  const r = await D(p, () => ({ n: window.__billing.store.D.bills.length, next: window.__billing.store.D.cfg.next }));
  assert(r.n === 1 && r.next === 1925, 'reloaded ' + JSON.stringify(r));
});

T('compatibility: a v8 backup imports and shows balances', async p => {
  const m = today().slice(0, 7);
  const backup = { app: 'billing-platform', v: 1, data: { cust: [{ id: 'c1', name: 'OLD CUSTOMER', mob: '', open: 100, due: '' }], [`bills-${m}`]: [{ id: 'b1', no: 1500, date: today(), cust: 'c1', out: 'store', h: {}, rows: [{ item: 'p1', cr: 1, gw: 52, lw: 2, nw: 50, rt: 10, am: 500 }], f: { tot: 500, old: 0, gt: 500, paid: 0, bal: 500, disc: 0 }, kg: 50, cr: 1, amt: 500, billed: 500, paid: 0, bal: 500, disc: 0, t: 1 }] } };
  await p.goto(p.base + '#/settings');
  await p.locator('input[type=file][accept^=".json"]').setInputFiles({ name: 'billing-backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) });
  await toast(p, 'Backup restored');
  await nav(p, 'cust');
  const bal = await p.getByRole('row').filter({ has: p.locator('input[value="OLD CUSTOMER"]') }).locator('td.is-num').first().textContent();
  assert(bal === '600', 'balance 600, got ' + bal);
});

T('UI smoke: every view, tab, report and theme renders without errors', async (p, h) => {
  await makeBill(p, { rows: [[2, 60, 12]], paid: 100 });
  const views = ['dashboard', 'new-bill', 'bills', 'customers', 'stock', 'stock/inward', 'stock/outward', 'outward-register', 'sales-transport', 'employees', 'settings',
    'reports/today', 'reports/week', 'reports/month', 'reports/out', 'design-system'];
  for (const v of views) {
    await p.goto(p.base + '#/' + v); await p.waitForTimeout(60);
    assert((await p.locator('main').innerText()).length > 50, 'view ' + v);
  }
  await p.goto(p.base + '#/dashboard'); await expand(p, 'dash-chart');
  for (const m of ['Weekly', 'Monthly', 'Daily']) { await p.getByRole('button', { name: m, exact: true }).click(); assert(await p.locator('main svg[aria-label="Sales chart"]').count() === 1, 'chart ' + m); }
  await p.getByRole('button', { name: 'Sales vs received' }).click();
  for (const t of ['Dark', 'Light', 'Match device']) await p.getByRole('button', { name: t }).click();
  if (h.errors.length) throw new Error(h.errors.join(' | '));
});

T('layout: no horizontal page scroll at phone width', async p => {
  await p.setViewportSize({ width: 375, height: 800 });
  for (const v of ['dashboard', 'new-bill', 'bills', 'settings']) {
    await p.goto(p.base + '#/' + v); await p.waitForTimeout(80);
    const w = await p.evaluate(() => document.documentElement.scrollWidth);
    assert(w <= 376, `${v}: page is ${w}px wide`);
  }
});

/* ---------- Sales report summary ---------- */
T('report: the Discount tile is removed and the other eight tiles remain', async p => {
  await makeBill(p, { cust: 'SRIDEVI', rows: [[2, 50, 10]], paid: 300 });         // 460 billed, 300 paid
  await p.goto(p.base + '#/reports/today');
  const card = p.locator('main section.ds-card').first();
  await card.locator('.ds-stat').first().waitFor();
  const labels = await card.locator('.ds-stat__label').allInnerTexts();
  assert(JSON.stringify(labels) === JSON.stringify(['Sales', 'Weight sold', 'Crates', 'Bills', 'Collected on sales', 'Credit given', 'Previous balance collected', 'Total received']), 'eight tiles in order: ' + labels);
  assert(!(await p.locator('main').innerText()).includes('Discount'), 'no Discount anywhere in the report');
  const text = await card.innerText();
  assert(text.includes('₹460') && text.includes('₹300') && text.includes('₹160'), 'sales 460, received 300, credit 160');
});

/* ---------- Dashboard tiles and sections ---------- */
T('dashboard: sections start collapsed, expand, remember the choice, expand/collapse all', async p => {
  const ids = ['dash-chart', 'dash-whatsapp', 'dash-stats', 'dash-collect'];
  const state = () => p.evaluate(ids => ids.map(i => document.querySelector('#' + i + ' .ds-collapsible__toggle').getAttribute('aria-expanded')), ids);
  assert((await state()).every(x => x === 'false'), 'all collapsed by default: ' + await state());
  assert(await p.locator('#dash-chart .ds-collapsible__body').count() === 0, 'body not rendered while collapsed');
  assert((await p.locator('#dash-chart .ds-collapsible__summary').innerText()).startsWith('Last 14 days'), 'chart summary shown');
  await p.locator('#dash-stats .ds-collapsible__toggle').click();
  assert((await state())[2] === 'true' && await p.locator('#dash-stats .ds-collapsible__body').count() === 1, 'stats expanded');
  await p.reload(); await p.locator('#dash-stats').waitFor();
  assert((await state()).join() === 'false,false,true,false', 'choice remembered after reload: ' + await state());
  await p.getByRole('button', { name: 'Expand all' }).click();
  assert((await state()).every(x => x === 'true'), 'expand all');
  assert(await p.locator('main svg[aria-label="Sales chart"]').count() === 1, 'chart visible when expanded');
  await p.getByRole('button', { name: 'Collapse all' }).click();
  assert((await state()).every(x => x === 'false'), 'collapse all');
});

T('dashboard: tiles show trend, progress, and the Outstanding tile has the yet-to-collect split', async p => {
  await makeBill(p, { cust: 'VEG', rows: [[2, 50, 10]], paid: 300 });       // 460 billed, 300 paid, today
  await nav(p, 'dash');
  const tiles = p.locator('.ds-stat');
  const today = tiles.nth(0), out = tiles.nth(3);
  assert((await today.innerText()).includes('₹460'), 'today sales');
  assert(await today.locator('[role=progressbar]').getAttribute('aria-valuenow') === '65', 'collected 300 of 460 = 65%');
  assert(await today.locator('.ds-trend').count() === 0, 'no trend chip with nothing to compare');
  for (const t of [today, out]) {
    assert(!(await t.innerText()).includes('Yet to collect'), 'split hidden until opened');
    const more = t.locator('.ds-stat__more'); assert(await more.getAttribute('aria-expanded') === 'false', 'toggle collapsed');
    await more.click();
    const x = await t.innerText(); assert(x.includes('Yet to collect') && x.includes('Prev. bal collected'), 'split shown after opening');
  }
  assert((await out.innerText()).toLowerCase().includes('this month'), 'Outstanding split is labelled This month');
  assert((await out.innerText()).includes('₹160'), 'outstanding 160 shown');
  await p.evaluate(() => { const D = window.__billing.store.D, d = new Date(); d.setDate(d.getDate() - 1);
    const ds = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    D.bills.push({ id: 'y1', no: '1', date: ds, cust: D.cust[0].id, out: 'store', h: {}, rows: [], f: { rc: 0 }, kg: 10, cr: 1, amt: 100, billed: 100, paid: 100, bal: 0, disc: 0, t: 1 });
    window.__billing.store.commit([]); });
  await p.waitForTimeout(100);
  const chip = (await tiles.nth(0).locator('.ds-trend').textContent()).replace(/\s+/g, ' ');
  assert(chip.includes('360%') && chip.includes('vs yesterday'), 'trend vs yesterday (460 vs 100): ' + chip);
  assert(await tiles.nth(0).locator('.ds-trend--up').count() === 1, 'rising shown as up');
});

T('dashboard: tile collection details start collapsed, open per tile, and are remembered', async p => {
  const tiles = p.locator('.ds-stat');
  for (let i = 0; i < 4; i++) assert(await tiles.nth(i).locator('.ds-stat__more').getAttribute('aria-expanded') === 'false', 'tile ' + i + ' collapsed by default');
  await tiles.nth(1).locator('.ds-stat__more').click();
  assert(await tiles.nth(1).locator('.ds-stat__split').count() === 1 && await tiles.nth(0).locator('.ds-stat__split').count() === 0, 'only the clicked tile opens');
  await p.reload(); await p.locator('.ds-stat').first().waitFor();
  assert(await tiles.nth(1).locator('.ds-stat__more').getAttribute('aria-expanded') === 'true', 'open tile remembered');
  assert(await tiles.nth(2).locator('.ds-stat__more').getAttribute('aria-expanded') === 'false', 'other tiles still collapsed');
  await tiles.nth(1).locator('.ds-stat__more').click();
  assert(await tiles.nth(1).locator('.ds-stat__split').count() === 0, 'closes again');
  await tiles.nth(0).locator('.ds-stat__link').click(); await p.waitForURL(/reports\/today/);   // drill-down still works from the link
});

T('dashboard: each tile expands on its own and never moves or resizes the others', async p => {
  const tiles = p.locator('.ds-stat');
  const scrollY = () => p.evaluate(() => window.scrollY);
  const box = async i => { const b = await tiles.nth(i).boundingBox(); return { ...b, y: b.y + await scrollY() }; };   // page coordinates: clicks may scroll
  const more = async i => (await tiles.nth(i).locator('.ds-stat__more').boundingBox()).y;
  const base = [await box(0), await box(1), await box(2), await box(3)];
  const ys = [await more(0), await more(1), await more(2), await more(3)];
  assert(ys.every(y => Math.abs(y - ys[0]) < 1), 'the four toggles line up when collapsed: ' + ys);
  for (let open = 0; open < 4; open++) {
    await tiles.nth(open).locator('.ds-stat__more').click();
    await tiles.nth(open).locator('.ds-stat__split').waitFor();
    const now = [await box(0), await box(1), await box(2), await box(3)];
    for (let i = 0; i < 4; i++) {
      if (i === open) assert(now[i].height > base[i].height + 20, 'tile ' + i + ' grows when opened');
      else assert(Math.abs(now[i].height - base[i].height) < 1 && Math.abs(now[i].y - base[i].y) < 1.5, 'tile ' + i + ' unchanged while tile ' + open + ' opens: ' + now[i].height + ' vs ' + base[i].height);
    }
    await tiles.nth(open).locator('.ds-stat__more').click();
    await p.waitForFunction(i => document.querySelectorAll('.ds-stat')[i].querySelector('.ds-stat__split') === null, open);
  }
  // two open at once, close one: the other stays open and the closed one returns to its collapsed size
  await tiles.nth(0).locator('.ds-stat__more').click(); await tiles.nth(2).locator('.ds-stat__more').click();
  await tiles.nth(0).locator('.ds-stat__more').click();
  assert(await tiles.nth(2).locator('.ds-stat__split').count() === 1 && await tiles.nth(0).locator('.ds-stat__split').count() === 0, 'independent open/close');
  assert(Math.abs((await box(0)).height - base[0].height) < 1, 'closed tile is back to its collapsed height');
});

T('dashboard: customer summary is minimised until a name or phone is typed', async p => {
  await p.evaluate(() => { const s = window.__billing.store, c = s.D.cust.find(x => x.name == 'SRIDEVI'); c.mob = '9845012345'; s.commit(['cust']); });
  await makeBill(p, { cust: 'SRIDEVI', rows: [[1, 102, 10]] });
  await nav(p, 'dash');
  const card = p.locator('#statement');
  await card.locator('#statement-search').waitFor();
  assert(await card.locator('#statement-search').count() === 1, 'search box shown');
  assert(!(await card.innerText()).includes('Remaining balance'), 'no summary before typing');
  await p.locator('#statement-search').fill('sridevi');
  await card.getByText('Remaining balance').waitFor();
  assert((await card.innerText()).includes('SRIDEVI'), 'summary opened by name');
  await p.locator('#statement-search').fill('98450');
  await card.getByText('Remaining balance').waitFor();                                 // phone digits
  assert((await card.innerText()).includes('9845012345'), 'summary opened by phone number');
  await p.locator('#statement-search').fill('zzz nobody');
  await p.locator('#statement-empty').waitFor();
  assert((await card.innerText()).includes('Data not found for the given name or number'), 'not-found message');
  assert(!(await card.innerText()).includes('Remaining balance'), 'no summary when nothing matches');
  await p.getByRole('button', { name: 'Clear' }).click();
  assert(await p.locator('#statement-search').inputValue() === '' && !(await card.innerText()).includes('Remaining balance'), 'clear minimises again');
});

T('dashboard: several matches show choices and the summary follows the choice', async p => {
  await nav(p, 'dash');
  await p.locator('#statement-search').fill('SRI');                       // SRIDEVI and SRI MANJUNATHA
  const group = p.getByRole('group', { name: 'Matching customers' });
  await group.waitFor();
  assert(await group.getByRole('button').count() === 2, 'two matches listed');
  await group.getByRole('button', { name: 'SRI MANJUNATHA' }).click();
  assert((await p.locator('#statement').innerText()).includes('SRI MANJUNATHA'), 'summary follows the choice');
});

T('dashboard: Pay in the collection list opens the statement and focuses the amount', async p => {
  await makeBill(p, { cust: 'LG', rows: [[1, 102, 10]] });
  await nav(p, 'dash'); await expand(p, 'dash-collect');
  await p.getByRole('row').filter({ hasText: 'LG' }).getByRole('button', { name: 'Pay' }).click();
  await p.locator('#dash-pay-amount').waitFor();
  assert(await p.locator('#statement-search').inputValue() === 'LG', 'search filled with the customer');
  assert((await p.locator('#statement').innerText()).includes('Remaining balance'), 'summary shown');
  await p.waitForFunction(() => document.activeElement && document.activeElement.id === 'dash-pay-amount', null, { timeout: 3000 });
});

/* ---------- Chrome: title band, menu, page background ---------- */
const rgbs = str => [...String(str).matchAll(/rgb[(]([0-9]+), ([0-9]+), ([0-9]+)[)]/g)].map(m => [+m[1], +m[2], +m[3]]);
const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
const mixc = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
const styles = (p, sels) => p.evaluate(sels => Object.fromEntries(Object.entries(sels).map(([k, [sel, prop]]) => [k, getComputedStyle(document.querySelector(sel))[prop]])), sels);
const topTheme = (p, name) => p.locator('.ds-topbar').getByRole('button', { name }).click();

T('chrome: title band is a dark grey gradient with a bolder title, the menu a medium charcoal, both with a faint shine', async p => {
  const st = await styles(p, { top: ['.ds-topbar', 'backgroundImage'], side: ['.ds-sidebar', 'backgroundImage'], name: ['.ds-topbar__name', 'color'], weight: ['.ds-topbar__name', 'fontWeight'],
    sub: ['.ds-topbar__sub', 'color'], item: ['.ds-nav-item:not([aria-current])', 'color'], group: ['.ds-sidebar__group', 'color'] });
  assert((st.top.match(/linear-gradient/g) || []).length === 2 && (st.side.match(/linear-gradient/g) || []).length === 2, 'base gradient plus a shine layer on both');
  const top = rgbs(st.top), side = rgbs(st.side);
  assert(top.length === 2 && side.length === 2, 'two opaque stops each');
  for (const c of top) assert(lum(c) > 0.01 && lum(c) < 0.08, 'band stop is dark grey: rgb(' + c + ')');
  for (const c of side) assert(lum(c) > 0.02 && lum(c) < 0.2, 'menu stop is a medium charcoal: rgb(' + c + ')');
  for (const c of [...top, ...side]) assert(Math.max(...c) - Math.min(...c) < 40, 'stop stays a grey: rgb(' + c + ')');
  assert(lum(top[0]) < lum(side[0]), 'band is darker than the menu');
  assert(ratio(top[0], top[1]) >= 1.3 && ratio(side[0], side[1]) >= 1.3, 'gradients are visible end to end');
  for (const [name, fg, bgs] of [['band title', st.name, top], ['band subtitle', st.sub, top], ['menu item', st.item, side], ['menu section', st.group, side]])
    for (const bg of bgs) assert(ratio(rgbs(fg)[0], bg) >= 4.5, name + ' contrast ' + ratio(rgbs(fg)[0], bg).toFixed(2));
  assert(+st.weight >= 700, 'title is bold: ' + st.weight);
  const [bandShine, menuShine] = await p.evaluate(() => { const s = getComputedStyle(document.documentElement); return [s.getPropertyValue('--component-topbar-shineStrength'), s.getPropertyValue('--component-sidebar-shineStrength')].map(x => parseFloat(x)); });
  assert(bandShine > 0 && bandShine <= 8 && menuShine > 0 && menuShine <= 6, 'shine is faint: ' + bandShine + '% / ' + menuShine + '%');
});

T('chrome: title band is dark grey in both themes (darker in dark); page is a light grey gradient, then a dark grey gradient in dark', async p => {
  const get = async theme => { await topTheme(p, theme); return styles(p, { top: ['.ds-topbar', 'backgroundImage'], body: ['body', 'backgroundImage'] }); };
  const light = await get('Light'), dark = await get('Dark');
  const lt = rgbs(light.top), dt = rgbs(dark.top);
  assert(lt.length === 2 && dt.length === 2 && lum(dt[0]) <= lum(lt[0]) && lum(dt[1]) <= lum(lt[1]), 'dark band is as dark or darker than the light band');
  for (const c of dt) assert(lum(c) < 0.03 && Math.max(...c) - Math.min(...c) < 40, 'dark band stop is dark grey: rgb(' + c + ')');
  const lb = rgbs(light.body), db = rgbs(dark.body);
  assert(light.body.includes('linear-gradient') && lb.length === 2 && db.length === 2, 'page background is a gradient in both themes');
  for (const c of lb) assert(lum(c) > 0.55, 'light page stop is light grey: rgb(' + c + ')');
  assert(ratio(lb[0], lb[1]) >= 1.08, 'light page gradient is visible');
  for (const c of db) assert(lum(c) < 0.03 && Math.max(...c) - Math.min(...c) < 30, 'dark page stop is a dark grey: rgb(' + c + ')');
  assert(ratio(db[0], db[1]) >= 1.04, 'dark page gradient is visible');
});

T('chrome: in the dark theme the menu is a flat dark grey with no gradient or shine', async p => {
  await topTheme(p, 'Dark');
  const r = await styles(p, { side: ['.ds-sidebar', 'backgroundImage'], item: ['.ds-nav-item:not([aria-current])', 'color'] });
  const stops = rgbs(r.side);
  assert(stops.length === 2 && stops[0].toString() === stops[1].toString(), 'both gradient stops are the same colour: ' + r.side);
  assert(lum(stops[0]) > 0.005 && lum(stops[0]) < 0.05 && Math.max(...stops[0]) - Math.min(...stops[0]) < 40, 'dark grey: rgb(' + stops[0] + ')');
  assert(ratio(rgbs(r.item)[0], stops[0]) >= 4.5, 'menu text readable');
  const shine = await p.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--component-sidebar-shineStrength')));
  assert(shine === 0, 'no shine in the dark theme: ' + shine);
  await topTheme(p, 'Light');
  const light = rgbs((await styles(p, { side: ['.ds-sidebar', 'backgroundImage'] })).side);
  assert(light[0].toString() !== light[1].toString(), 'the light theme menu keeps its gradient');
});

T('chrome: dark cards are a medium dark grey gradient and light cards stay white, with readable text and inputs', async p => {
  await p.goto(p.base + '#/dashboard'); await p.locator('.ds-stat').first().waitFor();
  for (const theme of ['Light', 'Dark']) {
    await topTheme(p, theme);
    const r = await styles(p, { card: ['.ds-stat', 'backgroundImage'], label: ['.ds-stat__label', 'color'], meta: ['.ds-stat__meta', 'color'], input: ['#statement-search', 'backgroundColor'], page: ['body', 'backgroundImage'] });
    const stops = rgbs(r.card);
    assert(stops.length === 2, theme + ': card is a two-stop gradient: ' + r.card);
    for (const s of stops) { assert(ratio(rgbs(r.label)[0], s) >= 4.5, theme + ': card title readable'); assert(ratio(rgbs(r.meta)[0], s) >= 4.5, theme + ': card secondary text readable'); }
    if (theme === 'Light') assert(stops[0].toString() === stops[1].toString() && lum(stops[0]) > 0.9, 'light cards are flat white');
    else {
      for (const s of stops) assert(lum(s) > 0.02 && lum(s) < 0.07 && Math.max(...s) - Math.min(...s) < 40, 'medium dark grey card stop: rgb(' + s + ')');
      assert(ratio(stops[0], stops[1]) >= 1.1, 'card gradient is visible');
      assert(lum(stops[0]) > lum(rgbs(r.page)[0]), 'cards are lighter than the page');
      assert(ratio(rgbs(r.input.replace('rgba', 'rgb'))[0], stops[1]) >= 1.2, 'inputs stand out from the card');
    }
  }
});

T('chrome: selected menu item is a medium grey gradient with readable text, and selected switches stand out, in both themes', async p => {
  for (const theme of ['Light', 'Dark']) {
    await topTheme(p, theme);
    const r = await styles(p, { pill: ['.ds-nav-item[aria-current="page"]', 'backgroundImage'], fg: ['.ds-nav-item[aria-current="page"]', 'color'], side: ['.ds-sidebar', 'backgroundImage'] });
    const pill = rgbs(r.pill), side = rgbs(r.side), fg = rgbs(r.fg)[0];
    assert(r.pill.includes('linear-gradient') && pill.length === 2, theme + ': selected item is a gradient');
    assert(ratio(fg, pill[0]) >= 4.5 && ratio(fg, mixc(pill[0], pill[1], 0.8)) >= 4.5, theme + ': selected text readable');
    assert(ratio(pill[1], side[0]) >= 1.2, theme + ': selected item stands out from the menu');
  }
  await p.goto(p.base + '#/design-system'); await p.locator('.studio__editor .ds-seg').waitFor();
  for (const [theme, min] of [['Light', 1.05], ['Dark', 1.5]]) {
    await topTheme(p, theme);
    const s = await p.evaluate(() => ({ track: getComputedStyle(document.querySelector('.studio__editor .ds-seg')).backgroundColor, on: getComputedStyle(document.querySelector('.studio__editor .ds-seg__item[aria-pressed="true"]')).backgroundColor }));
    assert(ratio(rgbs(s.on.replace('rgba', 'rgb'))[0], rgbs(s.track.replace('rgba', 'rgb'))[0]) >= min, theme + ': selected switch option stands out from its track');
  }
});

T('chrome: controls on the dark band are readable in light and dark themes, and the page body stays light', async p => {
  for (const theme of ['light', 'dark']) {
    await topTheme(p, theme == 'light' ? 'Light' : 'Dark');
    const r = await p.evaluate(() => {
      const bg = getComputedStyle(document.querySelector('.ds-topbar')).backgroundImage, cs = e => getComputedStyle(e);
      const ghost = document.querySelector('.ds-topbar .ds-btn--ghost'), pressed = document.querySelector('.ds-topbar .ds-seg__item[aria-pressed="true"]'), seg = document.querySelector('.ds-topbar .ds-seg');
      return { bg, ghost: ghost && cs(ghost).color, pressedBg: cs(pressed).backgroundColor, pressedFg: cs(pressed).color, segBg: cs(seg).backgroundColor, canvas: cs(document.body).backgroundImage };
    });
    const stops = rgbs(r.bg);
    if (r.ghost) for (const s of stops) assert(ratio(rgbs(r.ghost)[0], s) >= 4.5, theme + ': ghost button contrast');
    assert(ratio(rgbs(r.pressedFg)[0], rgbs(r.pressedBg)[0]) >= 4.5, theme + ': selected theme switch readable');
    assert(ratio(rgbs(r.pressedBg)[0], rgbs(r.segBg)[0]) >= 3, theme + ': selected switch stands out from the rest');
    if (theme == 'light') for (const c of rgbs(r.canvas)) assert(lum(c) > 0.55, 'page background stays light in the light theme');
  }
});

/* ---------- Theme Studio ---------- */
const rootVar = (p, n) => p.evaluate(n => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), n);
const studioTab = (p, name) => p.getByRole('tab', { name }).click();

T('studio: generate brand shades restyles the app, persists, and resets', async p => {
  await p.goto(p.base + '#/design-system');
  assert(await rootVar(p, '--color-blue-500') === '#0d99ff', 'default brand blue');
  await p.locator('[data-scale-base="blue"]').fill('#16a34a');
  await p.locator('[data-scale-apply="blue"]').click();
  assert(await rootVar(p, '--color-blue-500') === '#16a34a', 'blue 500 changed');
  await p.waitForTimeout(400);   // the button colour transitions
  const btn = await p.locator('.ds-btn--primary').first().evaluate(e => getComputedStyle(e).backgroundColor);
  assert(btn !== 'rgb(10, 111, 196)', 'primary button restyled: ' + btn);
  assert(/^[0-9]+ changes$/.test(await p.locator('.studio__editor .ds-badge').first().innerText()), 'change count shown');
  await p.reload(); await p.locator('.studio').waitFor();
  assert(await rootVar(p, '--color-blue-500') === '#16a34a', 'persisted after reload');
  await studioTab(p, 'Save & share');
  await p.getByRole('button', { name: 'Reset all changes' }).click(); await p.getByRole('button', { name: 'Click again to reset' }).click();
  assert(await rootVar(p, '--color-blue-500') === '#0d99ff', 'reset restores defaults');
  assert(await p.evaluate(() => !('theme' in window.__billing.store.D.cfg)), 'theme key removed from config');
});

T('studio: component tokens change size, and a single colour step can be edited', async p => {
  await p.goto(p.base + '#/design-system');
  await studioTab(p, 'Components');
  await p.locator('select[aria-label="component.button.height reference"]').selectOption('__custom');
  await p.locator('input[aria-label="component.button.height value"]').fill('48px'); await p.locator('input[aria-label="component.button.height value"]').press('Enter');
  const h = await p.locator('.ds-btn--primary').first().evaluate(e => getComputedStyle(e).height);
  assert(h === '48px', 'button height ' + h);
  await studioTab(p, 'Shades');
  await p.locator('[data-token="global:color.red.500"]').fill('#aa0000');
  assert(await rootVar(p, '--color-red-500') === '#aa0000', 'single step edit');
});

T('studio: title band and menu gradients can be edited (colours and direction)', async p => {
  await p.goto(p.base + '#/design-system'); await studioTab(p, 'Components');
  await p.locator('.studio__editor select[aria-label="Component"]').selectOption('topbar');
  await p.locator('[data-token="light:component.topbar.from"]').fill('#8800aa');
  await p.locator('input[aria-label="component.topbar.angle value"]').fill('45deg'); await p.locator('input[aria-label="component.topbar.angle value"]').press('Enter');
  const bg = await p.evaluate(() => getComputedStyle(document.querySelector('.ds-topbar')).backgroundImage);
  assert(bg.includes('45deg') && bg.includes('rgb(136, 0, 170)'), 'band restyled: ' + bg);
  await p.locator('.studio__editor select[aria-label="Component"]').selectOption('sidebar');
  await p.locator('[data-token="light:component.sidebar.to"]').fill('#003355');
  assert((await p.evaluate(() => getComputedStyle(document.querySelector('.ds-sidebar')).backgroundImage)).includes('rgb(0, 51, 85)'), 'menu restyled');
  await studioTab(p, 'Colours');
  assert((await p.locator('[data-contrast="component.topbar.text"]').innerText()).length > 0, 'band contrast row exists');
});

T('studio: dark theme overrides apply only in the dark theme', async p => {
  await p.goto(p.base + '#/design-system');
  await p.locator('.studio__editor').getByRole('button', { name: 'Dark' }).click();
  await studioTab(p, 'Colours');
  await p.locator('[data-token="dark:color.bg.canvas"]').fill('#101010');
  assert(await rootVar(p, '--color-bg-canvas') === '#101010', 'dark canvas changed');
  await p.locator('.studio__editor').getByRole('button', { name: 'Light' }).click();
  assert(await rootVar(p, '--color-bg-canvas') === '#f4f6f9', 'light canvas untouched: ' + await rootVar(p, '--color-bg-canvas'));
});

T('studio: contrast check flags a low-contrast brand colour', async p => {
  await p.goto(p.base + '#/design-system'); await studioTab(p, 'Colours');
  assert((await p.locator('[data-contrast="text.on-brand"]').innerText()).includes('AA pass'), 'default passes AA');
  await studioTab(p, 'Shades');
  await p.locator('[data-token="global:color.blue.600"]').fill('#9fd4ff'); await studioTab(p, 'Colours');
  assert((await p.locator('[data-contrast="text.on-brand"]').innerText()).includes('Fails'), 'light brand fails');
});

T('studio: tampered theme in saved config cannot inject CSS', async p => {
  await p.evaluate(() => { const s = window.__billing.store; s.D.cfg.theme = { global: { x: 'red;}body{display:none', y: 'url(http://evil/x)' }, light: { 'color.bg.canvas': '#123456' } }; s.commit(['cfg']); });
  await p.waitForTimeout(100);
  const css = await p.evaluate(() => document.getElementById('theme-overrides').textContent);
  assert(!css.includes('display:none') && !css.includes('url('), 'unsafe values dropped: ' + css);
  assert(css.includes('#123456'), 'safe value kept');
  assert(await p.evaluate(() => getComputedStyle(document.body).display) !== 'none', 'page still visible');
});

T('studio: tokens.json export and import round trip', async p => {
  const { readFileSync } = await import('node:fs');
  const tokens = JSON.parse(readFileSync(join(root, '../../packages/design-system/tokens/tokens.json'), 'utf8'));
  tokens.global.radius.lg.value = '22px'; tokens.light.color.bg.canvas.value = '#fefefe';
  await p.goto(p.base + '#/design-system'); await studioTab(p, 'Save & share');
  await p.locator('input[type=file]').setInputFiles({ name: 'tokens.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(tokens)) });
  await toast(p, 'Imported 2 changes');
  assert(await rootVar(p, '--radius-lg') === '22px', 'imported radius');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Download tokens.json' }).click()]);
  const out = JSON.parse(readFileSync(await dl.path(), 'utf8'));
  assert(out.global.radius.lg.value === '22px' && out.light.color.bg.canvas.value === '#fefefe', 'export contains changes');
  await p.locator('input[type=file]').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('nope') });
  await toast(p, 'Not a valid tokens.json');
});

/* ---------- runner ---------- */
const server = await preview({ root, preview: { port: 4179, strictPort: false }, logLevel: 'silent' });
const base = server.resolvedUrls.local[0];
const browser = await chromium.launch();
let pass = 0, fail = 0;
for (const t of tests.filter(x => !ONLY.length || ONLY.some(o => x.name.includes(o)))) {
  const ctx = await browser.newContext(); await ctx.addInitScript(() => { try { if (!localStorage.getItem('setup_force')) localStorage.setItem('setup_skip', '1'); } catch { /* blocked */ } });
  const p = await ctx.newPage(), errors = [];
  p.base = base;
  p.on('pageerror', e => errors.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  try {
    await p.goto(base + '#/dashboard'); await p.locator('.ds-topbar').waitFor();
    await t.fn(p, { errors });
    if (errors.length) throw new Error(errors.join(' | '));
    console.log('  ok   ' + t.name); pass++;
  } catch (e) { console.log('  FAIL ' + t.name + '\n       ' + String(e.message).split('\n')[0]); fail++; }
  await ctx.close();
}
await browser.close(); await server.close();
console.log(`\n${pass} passed, ${fail} failed  (React app)`);
process.exit(fail ? 1 : 0);
