/* Dashboard figures, chart series and reports (v8 prevColl, bkt, series, segKeys, ma3, chartMeta, repRange, report, rem). */
import { ld, fm, fdm, MN, sum, weekStart, addDays, shortDate, monthLabel, csvCell, toCsv } from './format.js';
import { isAdj, custName } from './customers.js';
import { chartCfg, routeName } from './config.js';

const inRange = (d, f, e) => d >= f && d <= e;

/**
 * Previous balances collected in [f, e]: overpayment on bills dated in the range,
 * later customer payments (not adjustments), and later payments on older bills.
 */
export const prevColl = (D, f, e) =>
  D.bills.filter(b => inRange(b.date, f, e)).reduce((a, b) => a + Math.max((+b.paid || 0) - Math.max(b.billed, 0), 0), 0) +
  D.pay.filter(p => inRange(p.date, f, e) && !isAdj(p)).reduce((a, p) => a + (+p.amt || 0), 0) +
  D.bills.filter(b => b.date < f).reduce((a, b) => a + (b.pl || []).filter(p => p.d && inRange(p.d, f, e)).reduce((x, p) => x + (+p.amt || 0), 0), 0);

/** Bucket totals for [f, e], split by route key (route id | 'store' | 'none'). */
export function bkt(D, f, e, l) {
  const bl = D.bills.filter(b => inRange(b.date, f, e)), br = {}, bc = {};
  let s = 0, recv = 0, extra = 0;
  bl.forEach(b => {
    const o = D.out.find(x => x.id == b.out), k = b.out == 'store' ? 'store' : (o && o.route && routeName(D.cfg, o.route) ? o.route : 'none'),
      v = Math.max(b.billed, 0), p = Math.max(+b.paid || 0, 0);
    br[k] = (br[k] || 0) + b.billed; bc[k] = (bc[k] || 0) + Math.max(b.billed - p, 0);
    s += b.billed; recv += Math.min(p, v); extra += Math.max(p - v, 0);
  });
  const later = D.pay.filter(p => inRange(p.date, f, e) && !isAdj(p)).reduce((a, p) => a + (+p.amt || 0), 0);
  return { l, s, br, bc, recv, credit: Math.max(s - recv, 0), coll: recv + extra + later };
}

/** Chart buckets for granularity ch ('d' | 'w' | 'm'), oldest first. */
export function series(D, ch, now = new Date()) {
  const o = [], y = now.getFullYear(), m = now.getMonth(), d = now.getDate(), c = chartCfg(D.cfg);
  if (ch == 'd') for (let i = c.days - 1; i >= 0; i--) { const x = new Date(y, m, d - i); o.push(bkt(D, ld(x), ld(x), fdm(x))); }
  if (ch == 'w') for (let i = c.weeks - 1; i >= 0; i--) {
    const a = new Date(y, m, d - ((now.getDay() + 6) % 7) - 7 * i), e = addDays(a, 6);
    o.push(bkt(D, ld(a), ld(e), a.getMonth() == e.getMonth() ? a.getDate() + '–' + fdm(e) : fdm(a) + '–' + fdm(e)));
  }
  if (ch == 'm') for (let i = c.months - 1; i >= 0; i--) { const a = new Date(y, m - i, 1), e = new Date(y, m - i + 1, 0); o.push(bkt(D, ld(a), ld(e), MN[a.getMonth()] + ' ' + a.getFullYear())); }
  return o;
}

/** Route keys that have any sales in the series, in route order then store, none. */
export const segKeys = (D, o) => [...(D.cfg.routes || []).map(r => r.id), 'store', 'none'].filter(k => o.some(x => (x.br[k] || 0) != 0));
/** 3-period moving average. */
export const ma3 = a => a.map((_, i) => { const z = a.slice(Math.max(0, i - 2), i + 1); return z.reduce((t, y) => t + y, 0) / z.length; });

/** Least-squares slope of sales as % of the mean per period, and latest vs previous. */
export function trend(o) {
  const n = o.length, ys = o.map(x => x.s), mean = ys.reduce((a, b) => a + b, 0) / n, xm = (n - 1) / 2;
  let nu = 0, de = 0;
  ys.forEach((y, i) => { nu += (i - xm) * (y - mean); de += (i - xm) ** 2; });
  const pct = mean && de ? nu / de / mean * 100 : 0;
  return { mean, pct, dir: pct >= 1 ? 'up' : pct <= -1 ? 'down' : 'flat', last: ys[n - 1], prev: ys[n - 2] || 0 };
}

/** Summary for one period (v8 dash A). */
export function periodStats(D, f, e) {
  const l = D.bills.filter(b => inRange(b.date, f, e)), s = x => sum(l, b => +b[x] || 0);
  return {
    n: l.length, amt: s('billed'), kg: s('kg'), cr: s('cr'),
    due: sum(l, b => Math.max(b.billed - b.paid, 0)),
    prev: prevColl(D, f, e),
    col: sum(l, b => Math.min(Math.max(+b.paid || 0, 0), Math.max(b.billed, 0))),
    l,
  };
}

/** [from, to, title] for a tile report key. */
export function repRange(k, n = new Date()) {
  const t = ld(n);
  if (k == 'today') return [t, t, 'Today · ' + shortDate(n)];
  if (k == 'week') { const a = weekStart(n), e = addDays(a, 6); return [ld(a), t, 'This week · ' + fdm(a) + ' – ' + fdm(e) + ' ' + e.getFullYear()]; }
  return [t.slice(0, 7) + '-01', t, 'This month · ' + monthLabel(n)];
}

/** Dashboard period ranges: today, this week, this month. */
export function periods(now = new Date()) {
  const t = ld(now), ws = weekStart(now), we = addDays(ws, 6);
  return {
    today: { f: t, e: t, label: 'Today', caption: shortDate(now) },
    week: { f: ld(ws), e: t, label: 'This week', caption: fdm(ws) + ' – ' + fdm(we) + ' ' + we.getFullYear() },
    month: { f: t.slice(0, 7) + '-01', e: t, label: 'This month', caption: monthLabel(now) },
  };
}

export function salesReport(D, f, e) {
  const bl = D.bills.filter(b => inRange(b.date, f, e)).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : (b.t || 0) - (a.t || 0));
  const ps = D.pay.filter(p => inRange(p.date, f, e) && !isAdj(p)).sort((a, b) => a.date < b.date ? 1 : -1);
  const S = k => sum(bl, b => +b[k] || 0), cb = {};
  bl.forEach(b => { const o = cb[b.cust] || (cb[b.cust] = { n: 0, cr: 0, kg: 0, am: 0, pd: 0 }); o.n++; o.cr += +b.cr || 0; o.kg += +b.kg || 0; o.am += b.billed; o.pd += b.paid; });
  const collected = sum(bl, b => Math.min(Math.max(+b.paid || 0, 0), Math.max(b.billed, 0))), prev = prevColl(D, f, e);
  return {
    bills: bl, payments: ps,
    byCustomer: Object.entries(cb).sort((a, b) => b[1].am - a[1].am).map(([id, o]) => ({ id, ...o })),
    totals: { sales: S('billed'), kg: S('kg'), crates: S('cr'), count: bl.length, collected, credit: S('billed') - S('paid'), prev, received: collected + prev, discount: S('disc') },
  };
}

export const salesCsv = (D, f, e) => toCsv('No,Date,Customer,Kg,Crates,Amount,Paid,Balance',
  D.bills.filter(b => inRange(b.date, f, e)).map(b => [csvCell(b.no), b.date, csvCell(custName(D, b.cust)), b.kg, b.cr, b.billed, b.paid, b.bal]));

/** Top 5 customers by billed amount in a list of bills. */
export function topCustomers(bills) {
  const tc = {};
  bills.forEach(b => tc[b.cust] = (tc[b.cust] || 0) + b.billed);
  return Object.entries(tc).sort((a, b) => b[1] - a[1]).slice(0, 5);
}

/** WhatsApp texts for customers due today or overdue. cs = outstanding(D). */
export function reminders(D, cs, t = ld()) {
  const l = cs.filter(x => x.days !== null && x.days <= 0), nm = D.cfg.co.name;
  const summary = '*Payment reminders — ' + t + '*\n' +
    (l.map((x, i) => (i + 1) + '. ' + x.c.name + ' | ' + (x.c.mob || 'no phone') + ' | due ' + x.c.due + ' | ₹' + fm(x.b)).join('\n') || 'No payments due today') +
    '\nTotal to collect: ₹' + fm(sum(l, x => x.b));
  return {
    list: l.map(x => ({ ...x, text: 'Hello ' + x.c.name + ', your payment of ₹' + fm(x.b) + ' to ' + nm + ' was due on ' + x.c.due + ' (today: ' + t + '). Kindly pay today. Thank you.' })),
    summary,
  };
}

export const balanceMessage = (D, c, b) => 'Hello ' + c.name + ', your balance with ' + D.cfg.co.name + ' is ₹' + fm(b) + (c.due ? ' (due ' + c.due + ')' : '') + '. Kindly pay.';

/**
 * The comparable earlier period for each dashboard tile: yesterday, the same days of last week,
 * and the same days of last month (clamped to the shorter month).
 */
export function comparePeriods(now = new Date()) {
  const y = addDays(now, -1), ws = weekStart(now);
  const pmStart = new Date(now.getFullYear(), now.getMonth() - 1, 1), pmLast = new Date(now.getFullYear(), now.getMonth(), 0);
  const pmEnd = new Date(pmStart.getFullYear(), pmStart.getMonth(), Math.min(now.getDate(), pmLast.getDate()));
  return {
    today: { f: ld(y), e: ld(y), label: 'vs yesterday' },
    week: { f: ld(addDays(ws, -7)), e: ld(addDays(now, -7)), label: 'vs last week' },
    month: { f: ld(pmStart), e: ld(pmEnd), label: 'vs last month' },
  };
}

/** Percent change from prev to cur, one decimal. null when there is nothing to compare with. */
export const pctChange = (cur, prev) => prev > 0 ? Math.round((cur - prev) / prev * 1000) / 10 : null;
