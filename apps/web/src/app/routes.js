/* View registry: URL path, icon, menu group and page subtitle for each view key (v8 view keys kept). */
export const VIEWS = {
  dash: { path: 'dashboard', icon: 'dashboard', group: 'Sales', sub: 'Sales, collections and outstanding balances at a glance' },
  bill: { path: 'new-bill', icon: 'bill', group: 'Sales', sub: 'Create a bill, take payment and print' },
  bills: { path: 'bills', icon: 'list', group: 'Sales', sub: 'Search, edit and print all bills' },
  cust: { path: 'customers', icon: 'users', group: 'Sales', sub: 'Customer accounts, balances and ledgers' },
  stock: { path: 'stock', icon: 'box', group: 'Inventory', sub: 'Inward, outward and available stock' },
  reg: { path: 'outward-register', icon: 'register', group: 'Inventory', sub: 'Outward dispatch, end-of-day returns and approvals' },
  rs: { path: 'sales-transport', icon: 'truck', group: 'Inventory', sub: 'Sales and transport details' },
  emp: { path: 'employees', icon: 'badge', group: 'People', sub: 'Staff details, payroll and advances' },
  set: { path: 'settings', icon: 'settings', group: 'Admin', sub: 'Company details, bill layout, labels and backup' },
  access: { path: 'users', icon: 'badge', group: 'People', sub: 'Who can sign in, what each role can open, and extra access for individuals' },
  me: { path: 'my-pay', icon: 'cash', group: 'My work', sub: 'Your profile, this month\'s advances and salary, and your past salaries' },
  rep: { path: 'reports', icon: 'trend', group: null, sub: 'Sales and collections for the selected period' },
  ds: { path: 'design-system', icon: 'palette', group: null, sub: 'Edit colours, shades, tokens and components. Changes apply to the whole app instantly' },
};
export const GROUP_ORDER = ['Sales', 'Inventory', 'People', 'Admin', 'My work'];

const byPath = Object.fromEntries(Object.entries(VIEWS).map(([k, v]) => [v.path, k]));

/** '#/stock/inward' -> { view: 'stock', sub: 'inward' } */
export function parseHash(hash) {
  const [p, sub] = String(hash || '').replace(/^#\/?/, '').split('/');
  return { view: byPath[p] || 'dash', sub: sub || '' };
}
export const toHash = (view, sub) => '#/' + (VIEWS[view] || VIEWS.dash).path + (sub ? '/' + sub : '');
