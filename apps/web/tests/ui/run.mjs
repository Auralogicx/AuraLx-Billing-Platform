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
  await p.locator('#out-name').fill('Banana'); await p.locator('#out-vno').fill('ka02'); await p.locator('#out-sales').fill('Ram'); await p.locator('#out-lc').fill('10');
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

T('roles: login lock, PIN check, role menus', async p => {
  await p.evaluate(() => {
    localStorage.bb_emp = JSON.stringify([{ id: 'sa', name: 'Owner', role: 'Super Admin', pin: '1111' }, { id: 'sp', name: 'Ram', role: 'Sales Person', pin: '2222' }, { id: 'ac', name: 'Acc', role: 'Accountant', pin: '3333' }]);
  });
  await p.reload();
  await p.locator('#login-pin').waitFor();
  const signIn = async (id, pin) => { await p.locator('#login-user').selectOption(id); await p.locator('#login-pin').fill(pin); await p.getByRole('button', { name: 'Sign in' }).click(); };
  const menu = () => p.locator('.ds-sidebar [data-nav]').evaluateAll(l => l.map(e => e.dataset.nav));
  await signIn('sp', '0000'); await toast(p, 'Wrong PIN');
  await signIn('sp', '2222'); await p.locator('.ds-sidebar').waitFor();
  assert(JSON.stringify(await menu()) === '["bill","bills","rs"]', 'sales person menu ' + await menu());
  await p.goto(p.base + '#/settings'); await p.locator('#bill-outward').waitFor();   // not allowed -> first allowed view
  await p.getByRole('button', { name: 'Log out' }).click();
  await signIn('ac', '3333'); await p.locator('.ds-sidebar').waitFor();
  assert(JSON.stringify(await menu()) === '["reg","rs"]', 'accountant menu');
  await p.getByRole('button', { name: 'Log out' }).click();
  await signIn('sa', '1111'); await p.locator('.ds-sidebar').waitFor();
  assert((await menu()).length === 7, 'super admin menu');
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
  const ctx = await browser.newContext(), p = await ctx.newPage(), errors = [];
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
