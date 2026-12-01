#!/usr/bin/env node
/*
 * Responsive and accessibility audit of the production build. Fails (exit 1) on:
 *   - horizontal page scroll, or elements that run off the screen (320 to 1920px)
 *   - tap targets under 24px anywhere (WCAG 2.5.8), or under 44px on touch devices
 *   - form text under 16px on touch devices (iOS zooms into smaller fields)
 *   - text under 12px
 *   - any axe-core violation (names, labels, headings, landmarks, tables, scrollable regions, contrast on flat backgrounds)
 * Runs every screen in light and dark. Text on gradients cannot be checked by axe; theme.test.js covers those colours.
 *   npm run test:a11y          (needs a build)      node apps/web/tests/ui/audit.mjs --quick   (fewer sizes)
 */
import { preview } from 'vite';
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const axeSrc = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const QUICK = process.argv.includes('--quick');

const VIEWPORTS = (QUICK
  ? [{ name: '375 phone', w: 375, h: 812, touch: true }, { name: '375 narrow window', w: 375, h: 812, touch: false }, { name: '1440 desktop', w: 1440, h: 900, touch: false }]
  : [{ name: '320 small phone', w: 320, h: 640, touch: true }, { name: '375 phone', w: 375, h: 812, touch: true }, { name: '375 narrow window', w: 375, h: 812, touch: false }, { name: '768 tablet', w: 768, h: 1024, touch: true },
    { name: '1024 small laptop', w: 1024, h: 768, touch: false }, { name: '1440 desktop', w: 1440, h: 900, touch: false }, { name: '1920 wide', w: 1920, h: 1080, touch: false }]);
const VIEWS = ['dashboard', 'dashboard/inventory', 'new-bill', 'bills', 'customers', 'stock', 'stock/inward', 'stock/outward', 'outward-register', 'sales-transport', 'employees', 'settings', 'settings/formulas', 'settings/forms', 'users', 'reports/today', 'reports/out', 'design-system', 'my-pay', 'demo'];

async function seed(p) {
  await p.evaluate(() => {
    const s = window.__billing.store, D = s.D, t = new Date();
    const day = n => { const d = new Date(t.getFullYear(), t.getMonth(), t.getDate() - n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    D.cust.forEach((c, i) => { c.mob = '98450' + String(10000 + i * 137).slice(0, 5); if (i < 6) c.due = day(i - 2); });
    D.sup.push({ id: 's1', name: 'Hosur Farms', phone: '9845012345', addr: 'Hosur' });
    D.inw.push({ id: 'i1', date: day(10), prod: 'p1', kg: 9000, cr: 400, sup: 's1', rate: 12, total: 108000, paid: 60000, route: 'r1' });
    D.trip.push({ id: 't1', dir: 'in', date: day(10), link: 'i1', vtype: 'Truck', vno: 'KA04AB1234', driver: 'Dan', sales: 'Ram', dep: day(10) + 'T06:00', arr: day(10) + 'T14:30', food: 300, fuel: 4200, bata: 500, dadv: 1000 });
    D.emp.push({ id: 'e1', name: 'Dan Driver', role: 'Driver', monthly: 18000, phone: '9000000001', idt: 'Aadhaar', idn: '1234 5678 9012', addr: 'Bangalore', desig: 'Senior driver', annual: 216000 });
    D.eadv.push({ id: 'a1', emp: 'e1', date: day(2), amt: 1500, note: 'festival' });
    D.out.push({ id: 'o1', no: 'OUT-001', date: day(0), prod: 'p1', vno: 'KA04AB1234', sales: 'Ram', route: 'r1', driver: 'Dan', lc: 60, lg: 1500, cih: 500, rc: 6, rg: 150, dmg: 0, ccol: 5000, cret: 5400, cex: 100, rdone: true });
    let no = 1924;
    for (let n = 45; n >= 0; n--) for (let k = 0; k < 2 + (n % 3); k++) {
      const c = D.cust[(n + k * 3) % D.cust.length], cr = 4 + ((n * 7 + k) % 9), gw = cr * 24 + 6, rt = 18 + (n % 4), nw = gw - cr * 2, am = nw * rt;
      const paid = Math.round(am * [1, .6, 0, .8][(n + k) % 4]);
      D.bills.push({ id: 'b' + no, no: String(no++), date: day(n), cust: c.id, out: k % 2 ? 'store' : 'o1', h: {}, rows: [{ item: 'p1', cr, gw, lw: cr * 2, nw, rt, am }], f: { tot: am, disc: 0, old: 0, gt: am, paid, bal: am - paid, tc: cr, rc: 0, cb: cr }, kg: nw, cr, amt: am, billed: am, paid, bal: am - paid, disc: 0, t: n });
    }
    s.commit([]);
  });
}

/* runs inside the page */
const MEASURE = ({ touch }) => {
  const vw = document.documentElement.clientWidth, found = [];
  const visible = e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const clipsX = e => { for (let p = e.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden') return true; } return false; };
  const desc = e => e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '') + ' "' + (e.getAttribute('aria-label') || e.textContent || e.value || '').trim().replace(/\s+/g, ' ').slice(0, 24) + '"';
  if (document.documentElement.scrollWidth > document.documentElement.clientWidth + 1) found.push(['layout', 'page scrolls horizontally (' + document.documentElement.scrollWidth + 'px in a ' + document.documentElement.clientWidth + 'px window)']);
  for (const e of document.querySelectorAll('main *, header *, nav *')) {
    if (!visible(e) || e.closest('.ds-sr, .ds-skip')) continue;
    const r = e.getBoundingClientRect();
    if (r.right > vw + 1 && !clipsX(e)) found.push(['layout', 'runs off the screen: ' + desc(e) + ' right edge ' + Math.round(r.right)]);
  }
  for (const e of document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, [role=tab], [role=button], summary')) {
    if (!visible(e) || e.type === 'color' || e.type === 'file') continue;
    const r = e.getBoundingClientRect(), h = Math.round(r.height), w = Math.round(r.width);
    if (e.closest('.ds-skip') && !e.matches(':focus')) { if (touch && h < 44) found.push(['target', 'skip link is ' + w + 'x' + h]); continue; }
    if (Math.min(r.width, r.height) < 24) found.push(['target', 'under 24px: ' + desc(e) + ' ' + w + 'x' + h]);
    else if (touch && r.height < 43.5) found.push(['target', 'under 44px tall on touch: ' + desc(e) + ' ' + w + 'x' + h]);
    if (touch && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.tagName) && parseFloat(getComputedStyle(e).fontSize) < 16) found.push(['font', 'form text under 16px on touch: ' + desc(e) + ' ' + getComputedStyle(e).fontSize]);
  }
  for (const e of document.querySelectorAll('main *, nav *, header *')) {
    if (!visible(e) || e.closest('.ds-sr')) continue;
    if ([...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 11.99) found.push(['text', 'text under 12px: ' + desc(e) + ' ' + getComputedStyle(e).fontSize]);
  }
  return found;
};

const server = await preview({ root, preview: { port: 4211, strictPort: false }, logLevel: 'silent' });
const base = server.resolvedUrls.local[0];
const browser = await chromium.launch();
const problems = new Map();
const add = (kind, msg, where) => { const k = kind + ': ' + msg.replace(/[0-9]+x[0-9]+|right edge [0-9]+/g, '').replace(/"[^"]*"/g, '"…"'); const e = problems.get(k) || { n: 0, ex: msg, where: new Set() }; e.n++; e.where.add(where); problems.set(k, e); };
const quick = { timeout: 1500 };
let checks = 0;

for (const vp of VIEWPORTS) for (const theme of ['light', 'dark']) {
  const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, hasTouch: vp.touch, isMobile: vp.touch, colorScheme: theme });
  await ctx.addInitScript(() => { try { if (!localStorage.getItem('setup_force')) localStorage.setItem('setup_skip', '1'); } catch { /* blocked */ } });
  const p = await ctx.newPage();
  await p.goto(base + '#/dashboard'); await p.locator('.ds-topbar').waitFor(); await seed(p);
  await p.evaluate(t => { localStorage.theme_pref = t; }, theme); await p.reload(); await p.locator('.ds-topbar').waitFor();
  await p.evaluate(src => (0, eval)(src), axeSrc);
  for (const v of VIEWS) {
    const where = vp.name + ' / ' + theme + ' / ' + v;
    await p.goto(base + '#/' + v.replace('/inventory', '')); await p.waitForTimeout(100);
    if (v === 'dashboard/inventory') await p.getByRole('button', { name: 'Inventory', exact: true }).click(quick).catch(() => {});
    else await p.evaluate(() => { try { localStorage.dash_view = 'sales'; } catch { /* blocked */ } });
    if (v === 'dashboard') {                                       // open everything that can open
      await p.getByRole('button', { name: 'Expand all' }).click(quick).catch(() => {});
      for (let i = 0; i < 4; i++) await p.locator('.ds-stat').nth(i).locator('.ds-stat__more').click(quick).catch(() => {});
      await p.locator('#statement-search').fill('manju', quick).catch(() => {}); await p.waitForTimeout(150);
    }
    if (v === 'stock/inward' || v === 'stock/outward') {              // open the collapsible advance section with one row
      await p.getByRole('button', { name: /3. Employee advance/ }).click(quick).catch(() => {}); await p.getByRole('button', { name: 'Add advance' }).click(quick).catch(() => {}); await p.getByRole('button', { name: 'Add helper' }).click(quick).catch(() => {});
    }
    if (v === 'customers' || v === 'employees') { await p.getByRole('button', { name: 'Ledger' }).first().click(quick).catch(() => {}); await p.waitForTimeout(100); }
    if (v === 'outward-register') { await p.getByRole('button', { name: /Review|Update returns/ }).first().click(quick).catch(() => {}); await p.waitForTimeout(100); }
    if (v === 'bills') { await p.getByRole('button', { name: 'Receive payment' }).first().click(quick).catch(() => {}); await p.waitForTimeout(100); }
    if (v === 'demo') {                                                // demo mode: the bar, the sample data and the demo logins
      await p.evaluate(() => { localStorage.mode_pref = 'demo'; sessionStorage.clear(); });
      await p.reload(); await p.locator('.demo-bar').waitFor(); await p.locator('#login-password').waitFor(); await p.evaluate(src => (0, eval)(src), axeSrc);
      (await p.evaluate(MEASURE, { touch: vp.touch })).forEach(([kind, msg]) => add(kind, msg, vp.name + ' / ' + theme + ' / demo sign-in'));
      (await p.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.map(x => ({ id: x.id, impact: x.impact, help: x.help, ex: x.nodes.slice(0, 2).map(n => n.target.join(' ').slice(0, 80)) })))).forEach(x => add('axe', `${x.impact} ${x.id} (${x.help}) e.g. ${x.ex.join(' | ')}`, vp.name + ' / ' + theme + ' / demo sign-in'));
      await p.getByRole('button', { name: 'Proprietary', exact: true }).click(); await p.locator('.ds-sidebar').waitFor(); await p.waitForTimeout(150); await p.evaluate(src => (0, eval)(src), axeSrc);
    }
    if (v === 'my-pay') {                                              // needs a signed-in person: set up a login, sign in as a driver
      await p.evaluate(() => {
        const d = new Date(), day = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
        localStorage.bb_emp = JSON.stringify([{ id: 'sa', name: 'Owner', role: 'System Admin', pin: '1111', monthly: 50000 }, { id: 'dr', name: 'Dan', role: 'Driver', pin: '4444', monthly: 18000, desig: 'Senior driver', doj: '2025-04-01', idt: 'Aadhaar', idn: '123456789012', addr: 'Bangalore', phone: '9000000001' }]);
        localStorage.bb_eadv = JSON.stringify([{ id: 'a1', emp: 'dr', date: day, amt: 1000, note: 'festival' }, { id: 'a0', emp: 'dr', date: '2025-06-10', amt: 4000, note: 'old' }, { id: 'r0', emp: 'dr', date: '2025-06-30', amt: 4000, note: 'Recovered', kind: 'recovery', month: '2025-06' }]);
      });
      await p.reload(); await p.locator('#login-password').waitFor();
      await p.evaluate(src => (0, eval)(src), axeSrc);                  // the sign-in screen itself
      (await p.evaluate(MEASURE, { touch: vp.touch })).forEach(([kind, msg]) => add(kind, msg, vp.name + ' / ' + theme + ' / sign-in'));
      (await p.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.map(x => ({ id: x.id, impact: x.impact, help: x.help, ex: x.nodes.slice(0, 2).map(n => n.target.join(' ').slice(0, 80)) })))).forEach(x => add('axe', `${x.impact} ${x.id} (${x.help}) e.g. ${x.ex.join(' | ')}`, vp.name + ' / ' + theme + ' / sign-in')); checks++;
      await p.locator('#login-username').fill('Dan'); await p.locator('#login-password').fill('4444'); await p.getByRole('button', { name: 'Sign in' }).click();
      await p.getByText('Advance taken this month', { exact: true }).waitFor(); await p.evaluate(src => (0, eval)(src), axeSrc);
    }
    (await p.evaluate(MEASURE, { touch: vp.touch })).forEach(([kind, msg]) => add(kind, msg, where));
    const violations = await p.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.map(x => ({ id: x.id, impact: x.impact, help: x.help, n: x.nodes.length, ex: x.nodes.slice(0, 2).map(n => n.target.join(' ').slice(0, 80)) })));
    violations.forEach(x => add('axe', `${x.impact} ${x.id} (${x.help}) e.g. ${x.ex.join(' | ')}`, where));
    checks++;
    if (v === 'bills') await p.keyboard.press('Escape');
    if (v === 'my-pay') await p.evaluate(() => { localStorage.removeItem('bb_emp'); localStorage.removeItem('bb_eadv'); sessionStorage.clear(); });
    if (v === 'demo') await p.evaluate(() => { localStorage.removeItem('mode_pref'); sessionStorage.clear(); });
  }
  await ctx.close();
}
await browser.close(); await server.close();

if (!problems.size) { console.log(`  ok   responsive and accessibility audit: ${checks} screens x sizes x themes, no problems`); process.exit(0); }
console.log(`  FAIL responsive and accessibility audit: ${problems.size} kinds of problem in ${checks} checks`);
for (const [k, e] of [...problems].sort((a, b) => b[1].where.size - a[1].where.size).slice(0, 25))
  console.log(`     ${k}\n        ${e.where.size} places, e.g. ${[...e.where].slice(0, 2).join(' ; ')}\n        sample: ${e.ex.slice(0, 160)}`);
process.exit(1);
