/* Transport trips: vehicle details, trip expenses, employee advances during the trip, and the trip summary. */
import { uid, ld, r2 } from './format.js';
import { calcFormula } from './formulas.js';
import { extrasFrom } from './forms.js';

/** Trip expense lines, in form order: [key, label]. Each is deducted from the trip cash. */
export const EXPENSE_FIELDS = [
  ['fuel', 'Trip fuel charges'], ['toll', 'Trip toll charges'], ['load', 'Loading & unloading charges'],
  ['bata', 'Driver trip bata'], ['food', 'Trip food allowance'], ['misc', 'Other miscellaneous charges'],
];
export const EXPENSE_KEYS = EXPENSE_FIELDS.map(([k]) => k);

export const nowLocal = () => ld() + 'T' + new Date().toTimeString().slice(0, 5);
export const fmtDateTime = v => String(v || '').replace('T', ' ');
export const tripDate = t => (t.dep || '').slice(0, 10) || t.date || '';

/** An empty trip for the form. Departed time defaults to now. */
export const blankTrip = () => ({ vtype: '', vno: '', driver: '', sales: '', helpers: [''], dep: nowLocal(), arr: '', cash: '', ...Object.fromEntries(EXPENSE_KEYS.map(k => [k, ''])), comments: '', advs: [] });
export const blankAdvance = () => ({ emp: '', amt: '', at: nowLocal(), note: '' });

export const tripHelpers = t => (Array.isArray(t.helpers) ? t.helpers : []).map(h => String(h || '').trim()).filter(Boolean);
/** People on the trip (driver, sales representative, helpers), the choices for an advance. */
export const tripPeople = t => [...new Set([t.driver, t.sales, ...tripHelpers(t)].map(x => String(x || '').trim()).filter(Boolean))];

export const tripExpense = (t, cfg) => calcFormula(cfg, 'trip.expense', Object.fromEntries(EXPENSE_KEYS.map(k => [k, +t[k] || 0])));
/** Advances given to employees during the trip (new records, plus the old driver / sales person advance fields). */
export const tripAdvances = t => r2((t.advs || []).reduce((a, x) => a + (+x.amt || 0), 0) + (+t.dadv || 0) + (+t.sadv || 0));
/** Cash left after the trip expenses (negative = spent more than the cash given). */
export const tripBalance = (t, cfg) => calcFormula(cfg, 'trip.balance', { cash: +t.cash || 0, expense: tripExpense(t, cfg), advances: tripAdvances(t) });

/** Everything the Trip Expense Summary shows. */
export function tripSummary(t, cfg) {
  const lines = EXPENSE_FIELDS.map(([k, label]) => ({ k, label, amt: r2(+t[k] || 0) })).filter(x => x.amt);
  const expense = tripExpense(t, cfg), cash = r2(+t.cash || 0), balance = tripBalance(t, cfg), advances = tripAdvances(t);
  return { lines, cash, expense, balance, advances, status: balance < 0 ? 'overspent' : balance > 0 ? 'unspent' : 'even' };
}

const num = v => { const n = +v; return Number.isFinite(n) && n > 0 ? n : 0; };

/**
 * Build a trip record from the form state. Returns null when there is no vehicle number, driver or sales representative.
 * Legacy keys (dadv, sadv, ref) pass through when given.
 */
export function tripFromForm(dir, v, cfg) {
  const s = k => String(v[k] ?? '').trim();
  const t = { id: uid(), dir, date: ld(), vtype: s('vtype'), vno: s('vno').toUpperCase(), driver: s('driver'), sales: s('sales'), helpers: tripHelpers(v),
    dep: s('dep'), arr: s('arr'), cash: num(v.cash), comments: s('comments') };
  EXPENSE_KEYS.forEach(k => t[k] = num(v[k]));
  t.advs = (v.advs || []).filter(a => a.emp && num(a.amt)).map(a => ({ id: a.id || uid(), emp: String(a.emp).trim(), amt: num(a.amt), at: String(a.at || '') || nowLocal(), note: String(a.note || '').trim() }));
  const x = cfg && extrasFrom(cfg, 'trip', { ...v, ...Object.fromEntries(Object.entries(v.x || {}).map(([k, val]) => ['x_' + k, val])) }); if (x) t.x = x;
  ['dadv', 'sadv', 'ref'].forEach(k => { if (v[k]) t[k] = k == 'ref' ? s(k) : num(v[k]); });
  return t.vno || t.driver || t.sales ? t : null;
}

export function addTrip(D, dir, values, link) {
  const t = tripFromForm(dir, values);
  if (!t) return { error: 'Enter vehicle number, driver or sales representative' };
  if (dir == 'out') t.link = link || '';
  D.trip.push(t);
  return { ok: true, keys: ['trip'], message: 'Transport details saved' };
}

/** Distinct values for a datalist: extra defaults + values used on earlier trips. */
export const tripSuggestions = (D, k, extra = []) => [...new Set([...extra, ...D.trip.map(t => t[k]).filter(Boolean)])];
export const employeeNames = (D, role) => D.emp.filter(e => e.role == role).map(e => e.name);

export const listTrips = (D, dir, unlinkedOnly) => D.trip.filter(t => (!dir || t.dir == dir) && (!unlinkedOnly || !t.link))
  .sort((a, b) => (a.dep || '') < (b.dep || '') ? 1 : -1);
