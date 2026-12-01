/* Transport trips (v8 TF, gt, te, tu, tdate, addT). */
import { uid, ld } from './format.js';

/** Trip form fields: [key, label, input props]. */
export const TRIP_FIELDS = [
  ['vtype', 'Vehicle type', { list: 'dl-vtype', placeholder: 'Truck, Tempo…' }],
  ['vno', 'Vehicle number', { list: 'dl-vno' }],
  ['driver', 'Driver name', { list: 'dl-driver' }],
  ['sales', 'Sales person name', { list: 'dl-sales' }],
  ['dep', 'Departed (date & time)', { type: 'datetime-local' }],
  ['arr', 'Stock arrival (date & time)', { type: 'datetime-local' }],
  ['food', 'Driver / sales person food allowance', { type: 'number', step: 'any' }],
  ['fuel', 'Fuel charges', { type: 'number', step: 'any' }],
  ['bata', 'Driver bata for this trip', { type: 'number', step: 'any' }],
  ['dadv', 'Driver advance', { type: 'number', step: 'any' }],
  ['sadv', 'Sales person advance', { type: 'number', step: 'any' }],
  ['ref', 'Reference note', {}],
];
export const EXPENSE_KEYS = ['food', 'fuel', 'bata'];

export const tripExpense = t => (+t.food || 0) + (+t.fuel || 0) + (+t.bata || 0);
export const tripDate = t => (t.dep || '').slice(0, 10) || t.date || '';
export const fmtDateTime = v => String(v || '').replace('T', ' ');
export const nowLocal = () => ld() + 'T' + new Date().toTimeString().slice(0, 5);

/** Build a trip from form values (key → string). Null when no vehicle, driver or sales person. */
export function tripFromForm(dir, values) {
  const t = { id: uid(), dir, date: ld() };
  TRIP_FIELDS.forEach(([k]) => t[k] = String(values[k] ?? '').trim());
  return t.vno || t.driver || t.sales ? t : null;
}

export function addTrip(D, dir, values, link) {
  const t = tripFromForm(dir, values);
  if (!t) return { error: 'Enter vehicle number, driver or sales person' };
  if (dir == 'out') t.link = link || '';
  D.trip.push(t);
  return { ok: true, keys: ['trip'], message: 'Transport details saved' };
}

/** Distinct values for a datalist: extra defaults + values used on earlier trips. */
export const tripSuggestions = (D, k, extra = []) => [...new Set([...extra, ...D.trip.map(t => t[k]).filter(Boolean)])];
export const employeeNames = (D, role) => D.emp.filter(e => e.role == role).map(e => e.name);

export const listTrips = (D, dir, unlinkedOnly) => D.trip.filter(t => (!dir || t.dir == dir) && (!unlinkedOnly || !t.link))
  .sort((a, b) => (a.dep || '') < (b.dep || '') ? 1 : -1);
