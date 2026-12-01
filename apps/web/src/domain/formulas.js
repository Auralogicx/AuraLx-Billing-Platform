/*
 * Business formulas that can be changed in Settings → Formulas. Each has an id, the variables it can use, a default
 * expression and a sample. Overrides live in cfg.formulas = { id: expression }. An override that is empty or does not
 * pass validateFormula falls back to the default, so a bad edit can never break a screen.
 * Expressions use + - * / ( ), numbers, the listed variables and min(a, b), max(a, b), abs(a). Never eval.
 */
import { ev } from './formula.js';

const v = (id, label) => ({ id, label });

export const FORMULA_GROUPS = ['Stock', 'Purchases and suppliers', 'Trips', 'Outward reconciliation', 'Payroll and advances', 'Customers'];

export const FORMULAS = [
  { id: 'stock.available', group: 'Stock', label: 'Available stock (kg)', def: 'inward-sold', vars: [v('inward', 'Inward kg'), v('sold', 'Sold net kg')], sample: { inward: 500, sold: 320 } },

  { id: 'inward.total', group: 'Purchases and suppliers', label: 'Purchase total (₹)', def: 'kg*rate', vars: [v('kg', 'Kg'), v('rate', 'Price per kg')], sample: { kg: 200, rate: 15 } },
  { id: 'inward.balance', group: 'Purchases and suppliers', label: 'Purchase balance to pay (₹)', def: 'total-paid', vars: [v('total', 'Purchase total'), v('paid', 'Amount paid')], sample: { total: 3000, paid: 1000 } },
  { id: 'supplier.payable', group: 'Purchases and suppliers', label: 'Supplier payable (₹)', def: 'total-paid-payments', vars: [v('total', 'All purchases'), v('paid', 'Paid at purchase'), v('payments', 'Later payments')], sample: { total: 9000, paid: 3000, payments: 2000 } },

  { id: 'trip.expense', group: 'Trips', label: 'Total trip expenses (₹)', def: 'fuel+toll+load+bata+food+misc', vars: [v('fuel', 'Fuel'), v('toll', 'Toll'), v('load', 'Loading and unloading'), v('bata', 'Driver bata'), v('food', 'Food allowance'), v('misc', 'Other')], sample: { fuel: 1200, toll: 300, load: 400, bata: 500, food: 200, misc: 100 } },
  { id: 'trip.balance', group: 'Trips', label: 'Trip cash balance (₹)', def: 'cash-expense', vars: [v('cash', 'Trip expense cash'), v('expense', 'Total trip expenses'), v('advances', 'Advances given')], sample: { cash: 3000, expense: 2700, advances: 500 } },

  { id: 'outward.damage', group: 'Outward reconciliation', label: 'Total damage (kg)', def: 'dmg+wst', vars: [v('dmg', 'Damage entered on returns'), v('wst', 'Wastage on bills')], sample: { dmg: 3, wst: 5.5 } },
  { id: 'outward.expectedCrates', group: 'Outward reconciliation', label: 'Expected crates sold', def: 'lc-rc', vars: [v('lc', 'Loaded crates'), v('rc', 'Returned crates')], sample: { lc: 40, rc: 6 } },
  { id: 'outward.expectedWeight', group: 'Outward reconciliation', label: 'Expected gross kg sold', def: 'lg-rg-damage', vars: [v('lg', 'Loaded gross kg'), v('rg', 'Returned kg'), v('damage', 'Total damage')], sample: { lg: 1000, rg: 133.5, damage: 8.5 } },
  { id: 'outward.expectedCash', group: 'Outward reconciliation', label: 'Expected cash back (₹)', def: 'cih+collected-expenses', vars: [v('cih', 'Cash given'), v('collected', 'Collected per bills'), v('expenses', 'Expenses from cash')], sample: { cih: 500, collected: 9500, expenses: 100 } },

  { id: 'payroll.recover', group: 'Payroll and advances', label: 'Advance recovered from salary (₹)', def: 'min(due,salary)', vars: [v('due', 'Advance due (b/f + this month)'), v('salary', 'Monthly salary')], sample: { due: 13000, salary: 10000 } },
  { id: 'payroll.net', group: 'Payroll and advances', label: 'Net pay (₹)', def: 'salary-recovered', vars: [v('salary', 'Monthly salary'), v('recovered', 'Advance recovered')], sample: { salary: 10000, recovered: 6000 } },

  { id: 'customer.balance', group: 'Customers', label: 'Customer balance (₹)', def: 'open+billed-paid-payments', vars: [v('open', 'Opening balance'), v('billed', 'Billed on bills'), v('paid', 'Paid on bills'), v('payments', 'Payments received')], sample: { open: 500, billed: 4000, paid: 1500, payments: 1000 } },
];

export const FORMULA_BY_ID = Object.fromEntries(FORMULAS.map(f => [f.id, f]));
export const defaultFormulas = () => Object.fromEntries(FORMULAS.map(f => [f.id, f.def]));

const FUNCS = ['min', 'max', 'abs'];

/** null when the expression is valid for these variable ids, otherwise a plain-language reason. */
export function validateFormula(expr, ids, { allowSum = false } = {}) {
  const s = String(expr ?? '').trim();
  if (!s) return 'Enter a formula';
  if (/[^a-z0-9_.+\-*/(),\s]/i.test(s)) return 'Use only numbers, names, + - * / ( ) and commas';
  const t = s.match(/[a-z_]\w*|\d*\.?\d+|[-+*/(),]/gi) || [];
  let depth = 0, prev = '';
  for (let i = 0; i < t.length; i++) {
    const x = t[i], isId = /^[a-z_]/i.test(x), isNum = /^[\d.]/.test(x);
    if (isId) {
      const fn = t[i + 1] == '(';
      if (fn && !(FUNCS.includes(x) || (allowSum && x == 'sum'))) return `"${x}" is not a function. Use ${FUNCS.join(', ')}${allowSum ? ', sum' : ''}`;
      if (!fn && !ids.includes(x)) return `Unknown name "${x}". Available: ${ids.join(', ')}`;
      if (prev && (/^[a-z_\d.]/i.test(prev) || prev == ')') && !(prev == '(')) return 'Put an operator between values';
    } else if (isNum) { if (prev && (/^[a-z_\d.]/i.test(prev) || prev == ')')) return 'Put an operator between values'; }
    else if (x == '(') { if (prev && (/^[\d.]/.test(prev) || prev == ')')) return 'Put an operator before "("'; depth++; }
    else if (x == ')') { if (--depth < 0) return 'Unmatched ")"'; if (prev == '(' || prev == ',' || '+-*/'.includes(prev)) return 'Missing a value before ")"'; }
    else if (x == ',') { if (!prev || prev == '(' || prev == ',' || '+-*/'.includes(prev)) return 'Missing a value before ","'; }
    else if ('*/'.includes(x)) { if (!prev || prev == '(' || prev == ',' || '+-*/'.includes(prev)) return `Missing a value before "${x}"`; }
    else if ('+-'.includes(x)) { if (prev == '+' || prev == '*' || prev == '/') return `Missing a value before "${x}"`; }
    prev = x;
  }
  if (depth) return 'Missing ")"';
  if ('+-*/,('.includes(prev)) return 'The formula ends with an operator';
  return null;
}

/** The expression in force for a formula id: the saved override when valid, otherwise the default. */
export function formulaExpr(cfg, id) {
  const f = FORMULA_BY_ID[id], o = cfg && cfg.formulas && cfg.formulas[id];
  return o && !validateFormula(o, f.vars.map(x => x.id)) ? o : f.def;
}

/** Evaluate a business formula with the given variable values. */
export const calcFormula = (cfg, id, vars) => ev(formulaExpr(cfg, id), vars, () => 0);

/** Save (or clear, when equal to the default) a formula override. Returns { error } or { ok, keys }. */
export function setFormula(cfg, id, expr) {
  const f = FORMULA_BY_ID[id];
  if (!f) return { error: 'Unknown formula' };
  const e = String(expr ?? '').trim(), err = validateFormula(e, f.vars.map(x => x.id));
  if (err) return { error: err };
  cfg.formulas = cfg.formulas || {};
  if (e.replace(/\s+/g, '') == f.def.replace(/\s+/g, '')) delete cfg.formulas[id]; else cfg.formulas[id] = e;
  return { ok: true, keys: ['cfg'], message: 'Formula saved' };
}

export function resetFormula(cfg, id) { if (cfg.formulas) delete cfg.formulas[id]; return ['cfg']; }
export const isCustomFormula = (cfg, id) => !!(cfg && cfg.formulas && cfg.formulas[id]) && formulaExpr(cfg, id) != FORMULA_BY_ID[id].def;

/** Result of a formula with its sample values (for the preview beside the editor). */
export const sampleResult = (expr, id) => ev(expr, FORMULA_BY_ID[id].sample, () => 0);
