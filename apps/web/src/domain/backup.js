/*
 * Snapshot load / backup export / import (v8 apply, expB, impB).
 * Storage keys and backup format are unchanged from v8: collection keys, bills-YYYY-MM partitions,
 * backup { app: 'billing-platform', v: 1, data: {...} }. A v8 backup imports into this app unchanged.
 */
import { COLLECTIONS, mig } from './config.js';
import { monthOf } from './format.js';
import { normRole } from './access.js';

export const emptyData = () => ({ cfg: null, cust: [], prod: [], bills: [], pay: [], inw: [], sup: [], spay: [], trip: [], emp: [], eadv: [], day: [], out: [] });

/** Load a { key: value } snapshot into D. Returns true when the config was migrated (needs saving). */
export function applySnapshot(D, o) {
  D.cfg = o.cfg;
  const migrated = mig(D.cfg);
  COLLECTIONS.slice(1).forEach(k => D[k] = o[k] || []);
  D.emp.forEach(e => { e.role = normRole(e.role); });   // Super Admin / Admin / Sales Person → System Admin / Proprietary / Sales Representative
  D.bills = Object.keys(o).filter(k => k.startsWith('bills-')).flatMap(k => o[k]);
  return migrated;
}

export const billMonths = D => [...new Set(D.bills.map(b => monthOf(b.date)))];

/** Value stored under one storage key. */
export const valueFor = (D, key) => key.startsWith('bills-') ? D.bills.filter(b => monthOf(b.date) == key.slice(6)) : D[key];

/** Every storage key for the current data. */
export const allKeys = D => [...COLLECTIONS, ...billMonths(D).map(m => 'bills-' + m)];

export function exportBackup(D) {
  const o = {};
  COLLECTIONS.forEach(k => o[k] = D[k]);
  billMonths(D).forEach(m => o['bills-' + m] = valueFor(D, 'bills-' + m));
  return JSON.stringify({ app: 'billing-platform', v: 1, data: o });
}

/** Import: bills merge by id, every other collection is replaced. Returns keys to persist. */
export function importBackup(D, text) {
  let j;
  try { j = JSON.parse(text).data; } catch { return { error: 'Not a valid backup file' }; }
  if (!j || typeof j !== 'object') return { error: 'Not a valid backup file' };
  const keys = new Set();
  for (const k in j) {
    if (k.startsWith('bills-')) {
      const ids = new Set(j[k].map(b => b.id));
      D.bills = D.bills.filter(b => !ids.has(b.id)).concat(j[k]);
      keys.add(k);
    } else { D[k] = j[k]; keys.add(k); }
  }
  if (D.cfg) mig(D.cfg);
  return { ok: true, keys: [...keys], message: 'Backup restored' };
}
