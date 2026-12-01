/* Roles and access rules (v8 LK, FULL, canEdit, lastSA, who, nav tabs). U = logged-in employee or null. */
import { ld, nk } from './format.js';

/** Login is required once any Super Admin has a PIN. */
export const loginRequired = D => D.emp.some(e => e.pin && e.role == 'Super Admin');

/** Full access: no login set up yet, or Admin / Super Admin. */
export const hasFullAccess = (D, U) => !loginRequired(D) || ['Admin', 'Super Admin'].includes(U && U.role);

/** Admins edit anything. A Sales Person edits only their own bill, on the same day, while its outward entry is not approved. */
export function canEdit(D, U, b) {
  if (hasFullAccess(D, U)) return true;
  if (!U || U.role != 'Sales Person') return false;
  const o = D.out.find(x => x.id == b.out);
  return b.by === U.name && b.date === ld() && !(o && o.ap);
}

/** True when e is the only Super Admin with a PIN (must not be removed or demoted). */
export const isLastSuperAdmin = (D, e) =>
  loginRequired(D) && e.role == 'Super Admin' && !!e.pin && D.emp.filter(x => x.role == 'Super Admin' && x.pin).length < 2;

export const who = U => U ? U.name + ' (' + U.role + ')' : 'Accountant';

/** Views each role may open, in menu order. */
export function allowedViews(D, U) {
  if (hasFullAccess(D, U)) return ['dash', 'bill', 'bills', 'cust', 'stock', 'emp', 'set'];
  return [
    ...(U && U.role == 'Accountant' ? ['reg'] : []),
    ...(U && U.role == 'Sales Person' ? ['bill', 'bills'] : []),
    'rs',
  ];
}

/** Views reachable by URL for full users even though they are not menu items. */
export const EXTRA_FULL_VIEWS = ['rep', 'reg', 'rs', 'ds'];

/** A Sales Person with exactly one open outward entry today gets it picked automatically on a new bill. */
export function autoOutward(D, U, B) {
  if (B.out || !U || U.role != 'Sales Person') return;
  const c = D.out.filter(o => !o.ap && o.date == B.date && nk(o.sales) == nk(U.name));
  if (c.length == 1) B.out = c[0].id;
}
