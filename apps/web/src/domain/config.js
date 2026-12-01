/* Default configuration, labels, roles and config migrations (v8 defCfg, LD, LG, CORE, mig). */
import { uid } from './format.js';

/** Field ids that calc, bal, reports and recon depend on. They can be renamed, never deleted. */
export const CORE = ['no', 'date', 'cust', 'due', 'item', 'cr', 'nw', 'am', 'tot', 'disc', 'old', 'gt', 'paid', 'bal'];

/** Storage collections other than the month-partitioned bills. Order = backup order. */
export const COLLECTIONS = ['cfg', 'cust', 'prod', 'pay', 'inw', 'sup', 'spay', 'trip', 'emp', 'eadv', 'day', 'out'];

export const ROLES = ['Driver', 'Sales Person', 'Admin', 'Accountant', 'Super Admin'];
export const ID_TYPES = ['Aadhaar', 'PAN', 'Driving Licence', 'Voter ID', 'Passport', 'Other'];

/** Default button and menu labels. Users can override any of them in Settings (cfg.lbl). */
export const LD = {
  dash: 'Dashboard', bill: 'New Bill', bills: 'Bills', cust: 'Customers & Ledger', stock: 'Stock', emp: 'Employees', set: 'Settings',
  reg: 'Outward Register', rs: 'Sales & Transport', saveBill: 'Save bill', savePrint: 'Save & Print', addRow: 'Row', clear: 'Clear',
  addCust: 'Customer', det: 'Details', hide: 'Hide details', addPay: 'Add payment', printSum: 'Print summary', fullBal: 'Full balance',
  print: 'Print', csv: 'Export CSV', back: '← Dashboard', viewRep: 'View report ›', saveInw: 'Save inward stock', saveTrip: 'Save transport details',
  createOut: 'Create outward entry', updRet: 'Update returns', review: 'Review', saveRet: 'Save returns', approve: 'Approve',
  approveVar: 'Approve with variance', reopen: 'Reopen', addEmp: 'Add employee', addCustBtn: '+ Add customer', logout: 'Log out',
  expBk: 'Export backup (JSON)',
};

/** Label groups shown in Settings → Button & menu labels. */
export const LG = [
  ['Menu & page titles', ['dash', 'bill', 'bills', 'cust', 'stock', 'emp', 'set', 'reg', 'rs']],
  ['New bill', ['saveBill', 'savePrint', 'addRow', 'clear', 'addCust', 'det', 'hide']],
  ['Dashboard & reports', ['addPay', 'printSum', 'fullBal', 'print', 'csv', 'back', 'viewRep']],
  ['Stock, trips & registers', ['saveInw', 'saveTrip', 'createOut', 'updRet', 'review', 'saveRet', 'approve', 'approveVar', 'reopen']],
  ['Other', ['addEmp', 'addCustBtn', 'logout', 'expBk']],
];

export const label = (cfg, k) => ((cfg && cfg.lbl) || {})[k] || LD[k] || k;

export const defaultRoutes = () => [{ id: 'r1', name: 'Route 1' }, { id: 'r2', name: 'Route 2' }, { id: 'r3', name: 'Route 3' }];

export const defCfg = () => ({
  co: { name: 'Sri Ganesh Banana Cold Storage', addr: '# 31, Ambhabahavani Temple Road, Near Sambram College, Sai Nagar, Vidyaranyapura Post, Bangalore - 560 097.', mob: '7204348510', title: 'CASH BILL', logo: '' },
  pre: '', next: 1924, routes: defaultRoutes(),
  hdr: [{ id: 'no', label: 'No.', t: 'txt' }, { id: 'date', label: 'Date', t: 'date' }, { id: 'cust', label: 'M/s.', t: 'cust' }, { id: 'due', label: 'Payment due date', t: 'date' }],
  cols: [
    { id: 'item', label: 'Item', t: 'prod' }, { id: 'cr', label: 'Issued Crates', t: 'num' }, { id: 'gw', label: 'Gross Wt', t: 'num' },
    { id: 'lw', label: 'Less Crate Wt', t: 'f', f: 'cr*2' }, { id: 'nw', label: 'Net Wt', t: 'f', f: 'gw-lw' }, { id: 'wst', label: 'Wastage (kg)', t: 'num' }, { id: 'rt', label: 'Rate', t: 'num' },
    { id: 'am', label: 'Amount', t: 'f', f: 'nw*rt' },
  ],
  foot: [
    { id: 'tot', label: 'Total', t: 'f', f: 'sum(am)' }, { id: 'disc', label: 'Discount', t: 'in' }, { id: 'old', label: 'Old Balance', t: 'in' },
    { id: 'gt', label: 'Grand Total', t: 'f', f: 'tot+old-disc' }, { id: 'paid', label: 'Paid Amount', t: 'in' }, { id: 'bal', label: 'Balance', t: 'f', f: 'gt-paid' },
    { id: 'tc', label: 'Total Crates', t: 'f', f: 'sum(cr)' }, { id: 'rc', label: 'Return Crates', t: 'in' }, { id: 'cb', label: 'Crate Balance', t: 'f', f: 'tc-rc' },
  ],
});

export const SEED_CUSTOMERS = ['JAGADEESH B', 'VEG', 'SRIDEVI', 'K R S', 'LG', 'MANJANNA', 'SHASHI', 'SRI MANJUNATHA', 'KUMARANNA', 'BABU.R', 'JUICE', 'ICE', 'LAXMI .B'];

/** First-run data set (v8 boot with no saved cfg). */
export const initialData = () => ({
  cfg: defCfg(), prod: [{ id: 'p1', name: 'Banana' }],
  cust: SEED_CUSTOMERS.map(n => ({ id: uid(), name: n, mob: '', open: 0, due: '' })),
  bills: [], pay: [], inw: [], sup: [], spay: [], trip: [], emp: [], eadv: [], day: [], out: [],
});

/** Upgrade old saved configs in place. Returns true when something changed (v8 mig). */
export function mig(C) {
  let ch = false;
  if (!C.routes) { C.routes = defaultRoutes(); ch = true; }
  if (!C.foot.some(f => f.id == 'disc')) {
    const i = C.foot.findIndex(f => f.id == 'tot');
    C.foot.splice(i + 1, 0, { id: 'disc', label: 'Discount', t: 'in' });
    const g = C.foot.find(f => f.id == 'gt');
    if (g && g.f == 'tot+old') g.f = 'tot+old-disc';
    ch = true;
  }
  if (!C.cols.some(c => c.id == 'wst')) {                       // wastage / damage returned during the sale, per item
    const i = C.cols.findIndex(c => c.id == 'nw');
    C.cols.splice(i >= 0 ? i + 1 : C.cols.length, 0, { id: 'wst', label: 'Wastage (kg)', t: 'num' });
    ch = true;
  }
  return ch;
}

/* ---------- tolerances, chart and routes ---------- */
export const TOL = C => C.tol ?? 2;
export const CTOL = C => C.ctol ?? 0;

export const CHART_DEFAULTS = { days: 14, weeks: 8, months: 6, recv: '#14ae5c', credit: '#f59e0b', store: '#64748b', none: '#9ca3af' };
export const chartCfg = C => ({ ...CHART_DEFAULTS, ...(C.chart || {}) });
export const UNITS = { d: 'days', w: 'weeks', m: 'months' };
export const ROUTE_COLORS = ['#6366f1', '#14b8a6', '#f59e0b', '#ec4899', '#8b5cf6', '#0ea5e9', '#84cc16', '#f97316'];

export const routeName = (C, id) => ((C.routes || []).find(r => r.id == id) || {}).name || '';
export const routeColor = (C, k) => {
  if (k == 'none' || k == 'store') return chartCfg(C)[k];
  const rs = C.routes || [], r = rs.find(r => r.id == k);
  return (r && r.color) || ROUTE_COLORS[Math.max(0, rs.findIndex(r => r.id == k)) % ROUTE_COLORS.length];
};
export const routeLabel = (C, k) => k == 'none' ? 'No route' : k == 'store' ? 'In-store / warehouse' : routeName(C, k) || 'Deleted route';
