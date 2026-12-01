/* Outward register: dispatch, end-of-day returns, reconciliation, approval (v8 onum, recon, skey, ost, addO, saveRet, appr). */
import { uid, fm, stamp } from './format.js';
import { TOL, CTOL } from './config.js';
import { who } from './access.js';
import { findOrCreateProduct } from './stock.js';
import { calcFormula } from './formulas.js';
import { extrasFrom } from './forms.js';

export const nextOutNo = D => 'OUT-' + String(D.out.reduce((a, o) => Math.max(a, +String(o.no).replace(/\D/g, '') || 0), 0) + 1).padStart(3, '0');

/** Reconcile an outward entry against the bills linked to it. Crates exact, weight within TOL, cash within CTOL. */
export function recon(D, o) {
  const bl = D.bills.filter(b => b.out == o.id),
    sc = bl.reduce((a, b) => a + (+b.cr || 0), 0),
    sg = Math.round(bl.reduce((a, b) => a + b.rows.reduce((x, r) => x + (+r.gw || 0), 0), 0) * 10) / 10,
    sn = bl.reduce((a, b) => a + (+b.kg || 0), 0),
    exC = calcFormula(D.cfg, 'outward.expectedCrates', { lc: +o.lc || 0, rc: +o.rc || 0 }),
    wst = Math.round(bl.reduce((a, b) => a + b.rows.reduce((x, r) => x + (+r.wst || 0), 0), 0) * 10) / 10,   // wastage / damage returned by customers, entered on the bills
    dmgTotal = Math.round(calcFormula(D.cfg, 'outward.damage', { dmg: +o.dmg || 0, wst }) * 10) / 10,
    exG = Math.round(calcFormula(D.cfg, 'outward.expectedWeight', { lg: +o.lg || 0, rg: +o.rg || 0, damage: dmgTotal }) * 10) / 10,
    dc = exC - sc, dg = Math.round((exG - sg) * 10) / 10,
    col = bl.reduce((a, b) => a + (+b.paid || 0), 0),
    dcol = Math.round(((+o.ccol || 0) - col) * 100) / 100, ccok = Math.abs(dcol) <= CTOL(D.cfg),
    exCash = calcFormula(D.cfg, 'outward.expectedCash', { cih: +o.cih || 0, collected: col, expenses: +o.cex || 0 }),
    dm = Math.round((exCash - (+o.cret || 0)) * 100) / 100,
    sok = dc == 0 && Math.abs(dg) <= TOL(D.cfg), cok = Math.abs(dm) <= CTOL(D.cfg);
  return { bl, sc, sg, sn, wst, dmgTotal, exC, exG, dc, dg, col, dcol, ccok, exCash, dm, sok, cok, ok: sok && cok && ccok };
}

/** awaiting | pending | mismatch | approved */
export const statusKey = (o, r) => o.ap ? 'approved' : !o.rdone ? 'awaiting' : r.ok ? 'pending' : 'mismatch';

export const STATUS_FILTERS = [['all', 'All'], ['awaiting', 'Awaiting returns'], ['pending', 'Pending approval'], ['mismatch', 'Mismatch'], ['approved', 'Approved']];

/** Badges for an entry: [{ tone, label }]. */
export function statusBadges(o, r) {
  if (o.ap) {
    const l = [o.ap.variance ? { tone: 'warning', label: 'Approved · with variance' } : { tone: 'success', label: 'Approved' }];
    if (o.ap.sc != r.sc || o.ap.sg != r.sg || (o.ap.col ?? r.col) != r.col) l.push({ tone: 'danger', label: 'Bills changed since approval' });
    return l;
  }
  if (!o.rdone) return [{ tone: 'neutral', label: 'Dispatched · awaiting returns' }];
  return [r.ok ? { tone: 'success', label: 'Matched · pending approval' } : { tone: 'danger', label: 'Mismatch · comment required' }];
}

/** Plain-language result of a reconciliation. */
export function reconMessage(D, o, r) {
  if (!o.rdone) return { tone: 'muted', text: 'Enter returns to check the balance.' };
  if (r.ok) return { tone: 'success', text: 'Stock and cash balance with the sales bills.' };
  const tol = TOL(D.cfg);
  return {
    tone: 'danger',
    text: 'Does not match: ' + (r.dc > 0 ? fm(r.dc) + ' crate(s) not accounted for. ' : r.dc < 0 ? fm(-r.dc) + ' more crate(s) billed than dispatched. ' : '') +
      (Math.abs(r.dg) > tol ? fm(Math.abs(r.dg)) + ' kg ' + (r.dg > 0 ? 'short in bills.' : 'extra in bills.') : '') +
      (!r.ccok ? ' Cash collected is ₹' + fm(Math.abs(r.dcol)) + (r.dcol < 0 ? ' less' : ' more') + ' than the saved bills show.' : '') +
      (!r.cok ? ' Cash returned is ₹' + fm(Math.abs(r.dm)) + (r.dm > 0 ? ' short.' : ' extra.') : ''),
  };
}

/**
 * Start-of-day dispatch. f: { date, route, type, name, lc, lg, note }. trip: the transport record (tripFromForm('out', ...)),
 * which carries the vehicle, driver, sales representative and trip cash; it is linked to the entry.
 */
export function addOutward(D, U, f, trip) {
  const d = f.date, nm = String(f.name || '').trim(), lc = +f.lc;
  const vn = String((trip && trip.vno) || f.vno || '').trim(), sp = String((trip && trip.sales) || f.sales || '').trim();
  if (!d || !nm || !vn || !(lc > 0)) return { error: 'Enter date, product name, loaded crates and the vehicle number in the transport details' };
  const p = findOrCreateProduct(D, nm, String(f.type || '').trim());
  const o = { id: uid(), no: nextOutNo(D), date: d, prod: p.id, vno: vn.toUpperCase(), sales: sp, route: f.route || '', driver: String((trip && trip.driver) || f.driver || '').trim(), lc, lg: +f.lg || 0, cih: +f.cih || 0, note: String(f.note || '').trim(), by: who(U) };
  const x = extrasFrom(D.cfg, 'outward', f); if (x) o.x = x;
  D.out.push(o);
  if (trip) { trip.link = o.id; trip.dir = 'out'; D.trip.push(trip); }
  return { ok: true, entry: o, keys: ['prod', 'out', 'trip'], message: 'Outward entry created' };
}

/** End-of-day returns. f: { rc, rg, dmg (extra damage; wastage on the bills is added automatically), ccol, cret, cex, comment } */
export function saveReturns(D, U, id, f) {
  const o = D.out.find(x => x.id == id);
  if (!o || o.ap) return { error: 'This entry is approved. Reopen it to change the returns' };
  Object.assign(o, { rc: +f.rc || 0, rg: +f.rg || 0, dmg: +f.dmg || 0, ccol: +f.ccol || 0, cret: +f.cret || 0, cex: +f.cex || 0, rcom: String(f.comment || '').trim(), rdone: true, rby: who(U), rt: stamp() });
  return { ok: true, keys: ['out'], message: 'Returns saved' };
}

/** Approve. A mismatch can only be approved with a comment (stored as variance). */
export function approveOutward(D, U, id, comment) {
  const o = D.out.find(x => x.id == id);
  if (!o.rdone) return { error: 'Enter the returns first' };
  const r = recon(D, o), c = String(comment || '').trim();
  if (!r.ok && !c) return { error: 'This entry does not match — add a comment to approve' };
  o.rcom = c;
  o.ap = { by: who(U), at: stamp(), variance: !r.ok, sc: r.sc, sg: r.sg, dc: r.dc, dg: r.dg, col: r.col, dm: r.dm };
  return { ok: true, keys: ['out'], message: 'Approved' };
}

export function reopenOutward(D, id) {
  const o = D.out.find(x => x.id == id);
  if (o) delete o.ap;
  return ['out'];
}

export function deleteOutward(D, id) { D.out = D.out.filter(x => x.id != id); D.trip = D.trip.filter(t => t.link != id); return ['out', 'trip']; }

/** Register rows, newest first, filtered by date (one day, or from / to), route and status. */
export function outwardRows(D, { date, from, to, route, status = 'all' } = {}) {
  return D.out.map(o => ({ o, r: recon(D, o) }))
    .filter(x => (!date || x.o.date == date) && (!from || x.o.date >= from) && (!to || x.o.date <= to) && (!route || x.o.route == route) && (status == 'all' || statusKey(x.o, x.r) == status))
    .sort((a, b) => a.o.date < b.o.date ? 1 : a.o.date > b.o.date ? -1 : b.o.no < a.o.no ? -1 : 1);
}

/** Open entries a bill can be linked to (unapproved, or the one already linked), newest first, max 40. */
export const billOutwardOptions = (D, current) => D.out.filter(o => !o.ap || o.id == current)
  .sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 40);
