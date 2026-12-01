import { preview } from 'vite'; import { chromium } from 'playwright';
const s = await preview({ root: 'apps/web', preview: { port: 4335 }, logLevel: 'silent' }); const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const base = s.resolvedUrls.local[0];
await p.goto(base + '#/dashboard'); await p.locator('.ds-topbar').waitFor();
await p.evaluate(() => {
  const st = window.__billing.store, D = st.D, t = new Date();
  const day = n => { const d = new Date(t.getFullYear(), t.getMonth(), t.getDate() - n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  for (let i = 0; i < 300; i++) D.cust.push({ id: 'c' + i, name: 'CUST ' + i, mob: '98450' + String(10000 + i), open: 0, due: '' });
  for (let i = 0; i < 12; i++) D.prod.push({ id: 'q' + i, name: 'Prod ' + i, type: 'Type ' + (i % 6) });
  let no = 1;
  for (let n = 0; n < 400; n++) for (let k = 0; k < 8; k++) { const c = D.cust[(n * 7 + k * 13) % D.cust.length], am = 1000 + k * 37; D.bills.push({ id: 'b' + no, no: String(no++), date: day(n % 200), cust: c.id, out: 'store', h: {}, rows: [{ item: 'q' + (k % 12), cr: 5, gw: 130, lw: 10, nw: 120, rt: 20, am }], f: { tot: am, disc: 0, old: 0, gt: am, paid: am / 2, bal: am / 2, tc: 5, rc: 0, cb: 5 }, kg: 120, cr: 5, amt: am, billed: am, paid: am / 2, bal: am / 2, disc: 0, t: no }); }
  for (let i = 0; i < 500; i++) D.inw.push({ id: 'i' + i, date: day(i % 200), prod: 'q' + (i % 12), kg: 800, cr: 30, sup: 's1', rate: 12, total: 9600, paid: 4000 });
  D.sup.push({ id: 's1', name: 'Ravi' });
});
const time = async (name, hash, ready) => {
  await p.goto(base + '#/dashboard'); await p.waitForTimeout(200);
  const t0 = Date.now(); await p.goto(base + hash); await p.locator(ready).first().waitFor(); const dt = Date.now() - t0;
  const re = await p.evaluate(() => new Promise(r => { const t = performance.now(); window.__billing.store.commit([]); requestAnimationFrame(() => requestAnimationFrame(() => r(Math.round(performance.now() - t)))); }));
  console.log(name.padEnd(22), 'open', String(dt).padStart(5), 'ms   re-render after a save', String(re).padStart(5), 'ms');
};
console.log('bills:', await p.evaluate(() => window.__billing.store.D.bills.length));
await time('dashboard (sales)', '#/dashboard', '.ds-stat');
await time('bills', '#/bills', '.ds-table');
await time('customers', '#/customers', '.ds-table');
await time('stock inward', '#/stock/inward', '.ds-table');
await time('new bill', '#/new-bill', '.sheet');
await time('reports out', '#/reports/out', '.ds-table');
await p.evaluate(() => { localStorage.dash_view = 'inventory'; }); await p.goto(base + '#/dashboard');
await time('dashboard (inventory)', '#/dashboard', '.ds-stat');
await b.close(); await s.close();
