/* Inventory dashboard numbers: stock on hand, movement, payables, crates, outward status, trips. Pure; no React. */
import { r2, sum, ld } from './format.js';
import { stockIn, sold, stk, totalPayable, sbal } from './stock.js';
import { tripExpense, tripBalance, tripDate } from './transport.js';
import { periods, comparePeriods } from './reports.js';

const inRange = (d, f, e) => d >= f && d <= e;
const soldKg = (D, f, e) => r2(D.bills.filter(b => inRange(b.date, f, e)).reduce((a, b) => a + b.rows.reduce((x, r) => x + (+r.nw || 0), 0), 0));
const wasteKg = (D, f, e) => r2(D.bills.filter(b => inRange(b.date, f, e)).reduce((a, b) => a + b.rows.reduce((x, r) => x + (+r.wst || 0), 0), 0));
const inward = (D, f, e) => {
  const L = D.inw.filter(i => inRange(i.date, f, e));
  return { kg: r2(sum(L, i => +i.kg || 0)), cr: sum(L, i => +i.cr || 0), amt: r2(sum(L, i => +i.total || 0)), n: L.length };
};

/** ok | low (below the product's threshold) | out (none left) | negative (sold more than received). Threshold = product.low kg, 0 = not set. */
export const productStatus = (p, avail, inKg = 1) => avail < 0 ? 'negative' : avail == 0 && inKg > 0 ? 'out' : (+p.low || 0) > 0 && avail < +p.low ? 'low' : 'ok';
const RANK = { negative: 0, out: 1, low: 2, ok: 3 };

/**
 * Stock available per product type (products without a type are grouped as "Other"), worst first.
 * A type is low when any of its products is below its own threshold, or the type total is below the sum of the thresholds.
 */
export function stockByType(D) {
  const groups = new Map();
  D.prod.forEach(p => { const k = String(p.type || '').trim() || 'Other'; (groups.get(k) || groups.set(k, []).get(k)).push(p); });
  return [...groups].map(([type, ps]) => {
    const items = ps.map(p => { const inKg = stockIn(D, p.id), avail = stk(D, p.id); return { p, avail, low: +p.low || 0, status: productStatus(p, avail, inKg) }; });
    const avail = r2(sum(items, x => x.avail)), threshold = r2(sum(items, x => x.low));
    let status = items.reduce((w, x) => RANK[x.status] < RANK[w] ? x.status : w, 'ok');
    if (status == 'ok' && threshold > 0 && avail < threshold) status = 'low';
    if (avail < 0) status = 'negative';
    return { type, avail, threshold, status, items, attention: items.filter(x => x.status != 'ok') };
  }).sort((a, b) => RANK[a.status] - RANK[b.status] || a.type.localeCompare(b.type));
}

const typeOf = (D, id) => String((D.prod.find(p => p.id == id) || {}).type || '').trim() || 'Other';

/**
 * This month's inward, outward and supplier payable per product type, in the same order as stockByType (worst stock first),
 * with every type present in each list so the tiles line up. Payable: each supplier's balance is shared across the types
 * they supplied, in proportion to what was left unpaid on each purchase, so the types add up to the total payable.
 */
export function typeBreakdown(D, now = new Date()) {
  const P = periods(now), types = stockByType(D).map(x => x.type);
  const blank = () => Object.fromEntries(types.map(t => [t, { type: t }]));
  const inw = blank(), out = blank(), pay = blank();
  types.forEach(t => { Object.assign(inw[t], { kg: 0, cr: 0, amt: 0, n: 0 }); Object.assign(out[t], { kg: 0, waste: 0 }); pay[t].amt = 0; pay[t].n = 0; });
  D.inw.filter(i => inRange(i.date, P.month.f, P.month.e)).forEach(i => { const r = inw[typeOf(D, i.prod)]; if (r) { r.kg = r2(r.kg + (+i.kg || 0)); r.cr += +i.cr || 0; r.amt = r2(r.amt + (+i.total || 0)); r.n++; } });
  D.bills.filter(b => inRange(b.date, P.month.f, P.month.e)).forEach(b => b.rows.forEach(x => { const r = out[typeOf(D, x.item)]; if (r) { r.kg = r2(r.kg + (+x.nw || 0)); r.waste = r2(r.waste + (+x.wst || 0)); } }));
  D.sup.forEach(s => {
    const bal = sbal(D, s); if (bal <= 0) return;
    const unpaid = {}; let tot = 0;
    D.inw.filter(i => i.sup == s.id).forEach(i => { const u = Math.max(0, (+i.total || 0) - (+i.paid || 0)), t = typeOf(D, i.prod); unpaid[t] = (unpaid[t] || 0) + u; tot += u; });
    const keys = tot > 0 ? Object.keys(unpaid) : ['Other'];
    keys.forEach(t => { const r = pay[t] || pay.Other; if (r) { r.amt = r2(r.amt + bal * (tot > 0 ? unpaid[t] / tot : 1)); r.n++; } });
  });
  return { types, inward: types.map(t => inw[t]), outward: types.map(t => out[t]), payable: types.map(t => pay[t]) };
}

/** Last n days (oldest first) of inward and outward kg. */
export function movement(D, days = 14, now = new Date()) {
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = ld(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i));
    out.push({ d, in: r2(sum(D.inw.filter(x => x.date == d), x => +x.kg || 0)), out: soldKg(D, d, d) });
  }
  return out;
}

/** Everything the inventory dashboard shows. */
export function inventorySummary(D, now = new Date()) {
  const P = periods(now), C = comparePeriods(now), t = ld(now);
  const products = D.prod.map(p => { const avail = stk(D, p.id); return { p, in: r2(stockIn(D, p.id)), out: r2(sold(D, p.id)), avail, low: +p.low || 0, status: productStatus(p, avail, stockIn(D, p.id)) }; });
  const maxIn = Math.max(1, ...products.map(x => x.in));
  products.forEach(x => x.share = x.avail > 0 ? Math.min(1, x.avail / maxIn) : 0);
  const month = { in: inward(D, P.month.f, P.month.e), out: soldKg(D, P.month.f, P.month.e), waste: wasteKg(D, P.month.f, P.month.e) };
  const prev = { in: inward(D, C.month.f, C.month.e), out: soldKg(D, C.month.f, C.month.e) };
  const today = { in: inward(D, t, t), out: soldKg(D, t, t) };
  const trips = D.trip.filter(x => inRange(tripDate(x), P.month.f, P.month.e));
  const payables = D.sup.map(s => ({ s, bal: r2(sbal(D, s)) })).filter(x => x.bal > 0).sort((a, b) => b.bal - a.bal);
  return {
    products, onHand: r2(sum(products, x => x.avail)), negative: products.filter(x => x.avail < 0), empty: products.filter(x => x.avail == 0 && x.in > 0),
    today, month, prev, labels: { month: C.month.label },
    payable: r2(totalPayable(D)), payables, types: stockByType(D), byType: typeBreakdown(D, now), lowProducts: products.filter(x => x.status == 'low'),
    trips: { n: trips.length, expense: r2(sum(trips, x => tripExpense(x, D.cfg))), overspent: trips.filter(x => tripBalance(x, D.cfg) < 0).length },
    movement: movement(D, 14, now),
  };
}
