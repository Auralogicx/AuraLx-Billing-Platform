/*
 * Users, roles and permissions. U = logged-in employee or null.
 *
 * Six roles. Each role has a set of screens it may open (views) and a data scope: 'all' or 'own' (only the person's own
 * data). The defaults below can be changed per role by a System Admin (cfg.roles), and a person can be given extra
 * screens (employee.grant) by a System Admin, Proprietary or Accountant. Until a System Admin has a PIN there is no
 * login and everyone has full access (first-run setup, as before).
 */
import { ld, nk } from './format.js';

export const ROLES = ['System Admin', 'Proprietary', 'Accountant', 'Sales Representative', 'Driver', 'Labour/Helper'];

/** Role names used before v9.18; saved data is read as the new names. */
export const LEGACY_ROLES = { 'Super Admin': 'System Admin', 'Admin': 'Proprietary', 'Sales Person': 'Sales Representative' };
export const normRole = r => LEGACY_ROLES[r] || r;

/** Screens a role can be given: [view key, label, group]. 'access' = may give other people extra screens. */
export const PERMS = [
  ['dash', 'Dashboard'], ['bill', 'New bill'], ['bills', 'Bills'], ['cust', 'Customers & ledger'], ['stock', 'Stock (inward and outward)'],
  ['reg', 'Outward register'], ['rs', 'Sales & transport'], ['rep', 'Reports'], ['emp', 'Employees & payroll'], ['set', 'Settings'],
  ['users', 'Users & roles'], ['access', 'Give extra access'], ['me', 'My pay & profile'],
];
export const PERM_IDS = PERMS.map(p => p[0]);

/** Default screens and data scope for each role. */
export const DEFAULT_ROLES = {
  'System Admin': { views: PERM_IDS, scope: 'all' },
  'Proprietary': { views: ['dash', 'bill', 'bills', 'cust', 'stock', 'reg', 'rs', 'rep', 'emp', 'access', 'me'], scope: 'all' },
  'Accountant': { views: ['dash', 'bills', 'cust', 'stock', 'reg', 'rs', 'rep', 'access', 'me'], scope: 'all' },
  'Sales Representative': { views: ['dash', 'bill', 'bills', 'cust', 'reg', 'rs', 'me'], scope: 'own' },
  'Driver': { views: ['me'], scope: 'own' },
  'Labour/Helper': { views: ['me'], scope: 'own' },
};
/** Screens that only a System Admin can give or take away. */
export const ADMIN_ONLY = ['set', 'users'];

/** Menu order. */
const MENU_ORDER = ['dash', 'bill', 'bills', 'cust', 'stock', 'reg', 'rs', 'emp', 'access', 'set', 'me'];

/** True when this person has something to sign in with: a password (hashed) or an older plain PIN. */
export const hasCredential = e => !!(e.pwh || e.pin);

/** Login is required once any System Admin has a password. */
export const loginRequired = D => D.emp.some(e => hasCredential(e) && normRole(e.role) == 'System Admin' && e.active !== false);

/** Views and scope of a role: the saved settings, or the defaults. A System Admin always keeps Settings and Users. */
export function roleConfig(D, role) {
  const r = normRole(role), base = DEFAULT_ROLES[r] || { views: ['me'], scope: 'own' }, o = D.cfg && D.cfg.roles && D.cfg.roles[r];
  const views = new Set((o && Array.isArray(o.views)) ? o.views.filter(v => PERM_IDS.includes(v)) : base.views);
  if (r == 'System Admin') ADMIN_ONLY.forEach(v => views.add(v));
  else ADMIN_ONLY.forEach(v => views.delete(v));
  return { views: [...views], scope: r == 'System Admin' ? 'all' : (o && (o.scope == 'all' || o.scope == 'own')) ? o.scope : base.scope };
}

/** Every screen this person may open (role + extra access). With no login set up, all of them. */
export function userViews(D, U) {
  if (!loginRequired(D)) return PERM_IDS.filter(v => v != 'me' || U);
  if (!U) return [];
  const own = roleConfig(D, U.role).views, extra = (U.grant || []).filter(v => PERM_IDS.includes(v) && !ADMIN_ONLY.includes(v));
  return [...new Set([...own, ...extra])];
}
export const can = (D, U, view) => userViews(D, U).includes(view);

/** 'all' or 'own'. */
export const dataScope = (D, U) => !loginRequired(D) || !U ? 'all' : roleConfig(D, U.role).scope;

/** Owners and admins: no login set up yet, System Admin or Proprietary. They delete, export and manage everything. */
export const hasFullAccess = (D, U) => !loginRequired(D) || ['System Admin', 'Proprietary'].includes(U && normRole(U.role));

/** May start, approve or reopen outward entries. */
export const canApprove = (D, U) => hasFullAccess(D, U) || normRole(U && U.role) == 'Accountant';

/** Admins and owners edit anything. A person with scope 'own' and the New bill screen edits only their own bill, on the same day, while its outward entry is not approved. */
export function canEdit(D, U, b) {
  if (hasFullAccess(D, U)) return true;
  if (!U || !can(D, U, 'bill') || dataScope(D, U) != 'own') return false;
  const o = D.out.find(x => x.id == b.out);
  return b.by === U.name && b.date === ld() && !(o && o.ap);
}

/** True when e is the only System Admin who can sign in (must not be removed, demoted or deactivated). */
export const isLastSuperAdmin = (D, e) =>
  loginRequired(D) && normRole(e.role) == 'System Admin' && hasCredential(e) && e.active !== false
  && D.emp.filter(x => normRole(x.role) == 'System Admin' && hasCredential(x) && x.active !== false).length < 2;

export const who = U => U ? U.name + ' (' + normRole(U.role) + ')' : 'Accountant';

/** Menu items for this person, in menu order. Reg and Sales & transport only appear when Stock does not already cover them. 'me' needs a signed-in person. */
export function allowedViews(D, U) {
  const v = userViews(D, U);
  return MENU_ORDER.filter(k => v.includes(k) && !((k == 'reg' || k == 'rs') && v.includes('stock')) && !(k == 'me' && !U));
}

/** Screens reachable by address even when they are not menu items. */
export function reachableViews(D, U) {
  const v = userViews(D, U), menu = allowedViews(D, U);
  return [...new Set([...menu, ...(v.includes('rep') ? ['rep'] : []), ...(v.includes('stock') ? ['reg', 'rs'] : []), ...(v.includes('set') ? ['ds'] : [])])];
}
/** Kept for older callers. */
export const EXTRA_FULL_VIEWS = ['rep', 'reg', 'rs', 'ds'];

/** A Sales Representative with exactly one open outward entry today gets it picked automatically on a new bill. */
export function autoOutward(D, U, B) {
  if (B.out || !U || normRole(U.role) != 'Sales Representative') return;
  const c = D.out.filter(o => !o.ap && o.date == B.date && nk(o.sales) == nk(U.name));
  if (c.length == 1) B.out = c[0].id;
}

/* ---------- own data ---------- */

/**
 * The data a person is allowed to see. For scope 'all' this is D itself. For scope 'own' it is a read-only copy holding only
 * their bills (and those bills' customers and payments), outward entries where they are the sales representative, and trips
 * they were on (driver, sales representative or helper). Never write to the copy: save through the real D.
 */
export function scopedData(D, U) {
  if (dataScope(D, U) != 'own' || !U) return D;
  const n = nk(U.name);
  const bills = D.bills.filter(b => b.by === U.name);
  const cust = new Set(bills.map(b => b.cust));
  const out = D.out.filter(o => nk(o.sales) == n);
  const trip = D.trip.filter(t => nk(t.sales) == n || nk(t.driver) == n || (t.helpers || []).some(h => nk(h) == n) || out.some(o => o.id == t.link));
  const linked = new Set(trip.map(t => t.link));
  return { ...D, bills, cust: D.cust.filter(c => cust.has(c.id)), pay: D.pay.filter(p => cust.has(p.cust)), out, trip, inw: D.inw.filter(i => linked.has(i.id)), sup: [], spay: [], emp: [U], eadv: D.eadv.filter(a => a.emp == U.id) };
}

/* ---------- managing users ---------- */

/** Screens the grantor may give to someone else: their own, never Settings or Users. */
export const grantable = (D, U) => userViews(D, U).filter(v => !ADMIN_ONLY.includes(v));

/** Give or take away one extra screen. Admins can do it for anyone; Proprietary and Accountant for Drivers and Labour/Helpers, with screens they hold themselves. */
export function setGrant(D, U, empId, view, on) {
  const e = D.emp.find(x => x.id == empId);
  if (!e) return { error: 'Employee not found' };
  if (!can(D, U, 'access') && loginRequired(D)) return { error: 'You are not allowed to give extra access' };
  if (!PERM_IDS.includes(view) || ADMIN_ONLY.includes(view)) return { error: 'This screen cannot be given as extra access' };
  const admin = !loginRequired(D) || normRole(U && U.role) == 'System Admin';
  if (!admin && !['Driver', 'Labour/Helper'].includes(normRole(e.role))) return { error: 'You can give extra access to Drivers and Labour/Helpers only' };
  if (!admin && !grantable(D, U).includes(view)) return { error: 'You can only give screens you have yourself' };
  const g = new Set(e.grant || []); on ? g.add(view) : g.delete(view);
  e.grant = [...g];
  return { ok: true, keys: ['emp'] };
}

/** System Admin only: change what a role can open and whether it sees all data or only its own. */
export function setRole(D, U, role, patch) {
  if (loginRequired(D) && normRole(U && U.role) != 'System Admin') return { error: 'Only a System Admin can change roles' };
  const r = normRole(role);
  if (!ROLES.includes(r)) return { error: 'Unknown role' };
  if (r == 'System Admin') return { error: 'The System Admin role always has full access' };
  const cur = roleConfig(D, r);
  D.cfg.roles = D.cfg.roles || {};
  const next = { views: patch.views ? patch.views.filter(v => PERM_IDS.includes(v) && !ADMIN_ONLY.includes(v)) : cur.views, scope: patch.scope || cur.scope };
  D.cfg.roles[r] = next;
  return { ok: true, keys: ['cfg'] };
}
export function resetRoles(D) { delete D.cfg.roles; return ['cfg']; }

/** Turn an employee's login on or off. The last System Admin cannot be switched off. */
export function setActive(D, empId, on) {
  const e = D.emp.find(x => x.id == empId);
  if (!e) return { error: 'Employee not found' };
  if (!on && isLastSuperAdmin(D, e)) return { error: 'Keep at least one active System Admin with a PIN' };
  if (on) delete e.active; else e.active = false;
  return { ok: true, keys: ['emp'] };
}
