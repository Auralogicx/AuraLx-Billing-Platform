/*
 * Sample data for demos and proofs of concept. Built with the app's own domain functions (so every balance, reconciliation and
 * salary figure is consistent) from a fixed seed (so it is the same every time) and dates relative to today. Only fictitious
 * names. Never used unless the app is in demo mode.
 */
import { ld } from './format.js';
import { initialData } from './config.js';
import { exportBackup } from './backup.js';
import { addInward, stk } from './stock.js';
import { addOutward, saveReturns, approveOutward, recon } from './outward.js';
import { tripFromForm } from './transport.js';
import { newBill, setBillCustomer, saveBill, calc } from './bills.js';
import { addCustomer, addCustomerPayment } from './customers.js';
import { addAdvance, paySalary, addEmployee } from './payroll.js';

export const DEMO_PASSWORD = 'demo1234';
/** One person for each role, so every screen and permission can be shown. `user` is what they type to sign in. */
export const DEMO_USERS = [
  { role: 'System Admin', name: 'Asha Admin', user: 'admin', desig: 'IT & system admin', monthly: 40000, doj: '2023-01-02' },
  { role: 'Proprietary', name: 'Pradeep Owner', user: 'owner', desig: 'Proprietor', monthly: 0, doj: '2020-04-01' },
  { role: 'Accountant', name: 'Anita Accounts', user: 'accountant', desig: 'Accountant', monthly: 28000, doj: '2022-06-15' },
  { role: 'Sales Representative', name: 'Ravi Sales', user: 'sales', desig: 'Route sales', monthly: 18000, doj: '2023-08-01' },
  { role: 'Driver', name: 'Dinesh Driver', user: 'driver', desig: 'Senior driver', monthly: 20000, doj: '2021-11-10' },
  { role: 'Labour/Helper', name: 'Hari Helper', user: 'helper', desig: 'Loading helper', monthly: 12000, doj: '2024-02-12' },
];

const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const must = r => { if (r && r.error) throw new Error('demo data: ' + r.error); return r; };

const CUSTOMERS = ['Sunrise Fruits', 'Green Basket', 'City Juice Centre', 'Lakshmi Traders', 'Anand Fruit Stall', 'Fresh Mart', 'Royal Caterers', 'Hotel Madhuri', 'Metro Retail', 'K R Vegetables', 'Ganesh Juice', 'Blue Moon Cafe'];
const SUPPLIERS = ['Hosur Farms', 'Mysore Growers', 'Tumkur Agro'];
const PRODUCTS = [['Robusta', 'Banana', 12, 400], ['Elakki', 'Banana', 16, 250], ['Red Lady', 'Papaya', 9, 200], ['Totapuri', 'Mango', 22, 0]];   // name, type, buying rate, alert level (0 = set later)

/** The whole demo data set as a data object D (same shape as the app's data). */
export function demoData(now = new Date()) {
  const r = rng(20261201), pick = a => a[Math.floor(r() * a.length)], between = (a, b) => a + Math.floor(r() * (b - a + 1));
  const day = n => ld(new Date(now.getFullYear(), now.getMonth(), now.getDate() - n)), month = n => day(n).slice(0, 7);
  const D = initialData();
  D.cfg.co = { name: 'Demo Cold Storage', addr: '12 Market Road, Sample City - 000 000', mob: '9000000000', title: 'CASH BILL', logo: '', sub: 'Demo data' };
  D.cfg.routes = [{ id: 'r1', name: 'North route' }, { id: 'r2', name: 'South route' }, { id: 'r3', name: 'Market' }];
  D.cfg.next = 1001; D.cfg.pre = '';
  D.prod = PRODUCTS.map(([name, type], i) => ({ id: 'p' + (i + 1), name, type }));
  D.cust = []; CUSTOMERS.forEach((n, i) => { const c = addCustomer(D, n); c.mob = '98' + String(45000000 + i * 31337).slice(0, 8); c.due = day(-(i % 5) + 2); });
  D.emp = DEMO_USERS.map((u, i) => ({ id: 'e' + (i + 1), name: u.name, user: u.user, role: u.role, desig: u.desig, monthly: u.monthly, annual: u.monthly * 12, doj: u.doj, pin: DEMO_PASSWORD,
    phone: '90000000' + String(10 + i), idt: 'Aadhaar', idn: '4000 0000 ' + String(1000 + i), addr: 'Sample City' }));
  const rep = D.emp.find(e => e.role == 'Sales Representative'), owner = D.emp.find(e => e.role == 'Proprietary');
  const people = { driver: 'Dinesh Driver', sales: 'Ravi Sales', helpers: ['Hari Helper'] };

  /* inward purchases with their trips, spread over the last 38 days */
  const inwardDays = [38, 34, 30, 26, 22, 18, 14, 10, 6, 3, 1];
  const inward = (n, i, kg) => {
    const [name, type, rate] = PRODUCTS[i % PRODUCTS.length], total = kg * rate, fuel = between(1800, 2600), toll = between(200, 400), load = between(300, 600), bata = 500, food = 250, misc = between(0, 200);
    const trip = tripFromForm('in', { vtype: 'Truck', vno: i % 2 ? 'KA05CD5678' : 'KA01AB1234', ...people, dep: day(n) + 'T05:30', arr: day(n) + 'T13:15', cash: 4500, fuel, toll, load, bata, food, misc,
      comments: i % 3 ? '' : 'Rain delay near the border', advs: i % 2 ? [{ emp: 'Dinesh Driver', amt: 500, at: day(n) + 'T06:00', note: 'Trip advance' }] : [] }, D.cfg);
    must(addInward(D, { date: day(n), type, name, kg, crates: Math.round(kg / 22), rate, supplier: SUPPLIERS[i % SUPPLIERS.length], route: ['r1', 'r2', 'r3'][i % 3], paid: Math.round(total * (i % 3 ? 0.6 : 1)) }, trip));
  };
  inwardDays.forEach((n, i) => inward(n, i, between(2200, 3400)));

  /* every business day: an outward entry, its bills, collections, then end-of-day returns and approval */
  const items = D.prod.map(p => p.id);
  for (let n = 36; n >= 0; n--) {
    const date = day(n); if (new Date(date + 'T00:00:00').getDay() == 0) continue;
    const route = ['r1', 'r2', 'r3'][n % 3], prod = D.prod[n % D.prod.length];
    const o = must(addOutward(D, null, { date, route, type: prod.type, name: prod.name, lc: 1, lg: 1, note: n % 9 == 0 ? 'Festival rush' : '' },
      tripFromForm('out', { vtype: 'Tempo', vno: 'KA03EF9012', driver: 'Dinesh Driver', sales: 'Ravi Sales', helpers: ['Hari Helper'], dep: date + 'T06:00', arr: date + 'T17:30', cash: 1500, fuel: between(600, 900), toll: 100, food: 150, misc: between(0, 80) }, D.cfg))).entry;
    let crates = 0, gross = 0, cash = 0;
    for (let k = between(3, 5); k > 0; k--) {
      const c = pick(D.cust), B = newBill(D); B.date = date; B.out = o.id;
      setBillCustomer(D, B, c.id);
      B.rows = [0, 1].slice(0, between(1, 2)).map(() => { const cr = between(3, 9), gw = cr * 24 + between(2, 9); return { item: pick(items), cr, gw, rt: between(18, 28), wst: r() < 0.25 ? between(1, 4) : '' }; });
      calc(D, B);
      B.f.paid = Math.round(B.f.tot * pick([1, 1, 0.6, 0.5, 0]));
      must(saveBill(D, n % 4 == 0 ? owner : rep, B));
      const b = D.bills[D.bills.length - 1]; crates += +b.cr; gross += b.rows.reduce((a, x) => a + (+x.gw || 0), 0); cash += +b.paid;
    }
    const rc = between(0, 3), wst = D.bills.filter(b => b.out == o.id).reduce((a, b) => a + b.rows.reduce((x, y) => x + (+y.wst || 0), 0), 0);
    o.lc = crates + rc; o.lg = Math.round((gross + rc * 22 + wst + 2) * 10) / 10;
    if (n >= 2) {                                                         // earlier days are closed; the last two are still out
      const mismatch = n == 5;                                            // one entry that does not reconcile
      must(saveReturns(D, null, o.id, { rc: rc + (mismatch ? 2 : 0), rg: Math.round(rc * 22 * 10) / 10, dmg: 2, ccol: cash, cret: cash - 150, cex: 150, comment: mismatch ? 'Two crates left at a customer' : '' }));
      if (n > 5) must(approveOutward(D, null, o.id, recon(D, o).ok ? '' : 'Accepted: small weight variance'));
    }
    if (n % 5 == 0 && D.bills.length) { const c = pick(D.cust); must(addCustomerPayment(D, c.id, { date, amt: between(500, 2500), note: 'Collected on visit' })); }
  }

  /* stock never goes negative: top up any product that sold more than it received, then set alert levels (one product ends up low) */
  D.prod.forEach(p => { const a = stk(D, p.id); if (a < 0) inward(40, items.indexOf(p.id), Math.ceil(-a / 100) * 100 + 400); });
  D.prod.forEach((p, i) => { const a = stk(D, p.id); p.low = i == 3 ? Math.ceil(a * 1.5 / 50) * 50 : Math.floor(a * 0.4 / 50) * 50; });

  /* advances and salaries: last two months paid, this month open */
  [[month(0), 'Dinesh Driver', 1500], [month(0), 'Hari Helper', 800], [month(31), 'Hari Helper', 1000], [month(31), 'Ravi Sales', 2500]].forEach(([m, name, amt], i) => {
    const e = D.emp.find(x => x.name == name); must(addAdvance(D, e.id, { date: m + '-0' + (3 + i), amt, note: 'Advance' }));
  });
  [month(62), month(31)].forEach(m => D.emp.filter(e => e.monthly > 0).forEach(e => must(paySalary(D, e.id, m, undefined, m + '-28'))));
  must(addEmployee(D, { name: 'Sunita Packer', role: 'Labour/Helper', monthly: 11000, doj: day(120) }));
  return D;
}

/** The demo data as a storage snapshot { key: value } (what the app loads with applySnapshot). */
export const demoSnapshot = (now = new Date()) => JSON.parse(exportBackup(demoData(now))).data;
