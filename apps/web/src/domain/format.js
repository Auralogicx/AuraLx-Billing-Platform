/* Formatting and small helpers. Ported from v8 (fm, ld, uid, fdm, nk, wa). */
export const uid = () => Math.random().toString(36).slice(2, 9);
export const r2 = x => Math.round(x * 100) / 100;
export const r1 = x => Math.round(x * 10) / 10;
export const num = v => +v || 0;
export const sum = (list, fn) => list.reduce((a, x) => a + fn(x), 0);

/** en-IN number, up to 2 decimals (v8 fm). */
export const fm = n => (+n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
/** en-IN number, always 2 decimals (v8 fm2, chart labels). */
export const fm2 = n => (+n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const inr = n => '₹' + fm(n);

/** Local YYYY-MM-DD (v8 ld). */
export const ld = d => {
  d = d || new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
};
export const monthOf = date => String(date || '').slice(0, 7);
export const MN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const fdm = d => d.getDate() + ' ' + MN[d.getMonth()];
export const longDate = (d = new Date()) => d.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
export const shortDate = (d = new Date()) => d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
export const monthLabel = (d = new Date()) => d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
export const stamp = () => new Date().toLocaleString('en-IN');
/** Monday of the week containing d. */
export const weekStart = d => new Date(d.getFullYear(), d.getMonth(), d.getDate() - (d.getDay() + 6) % 7);
export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
/** Whole days from today to due ('YYYY-MM-DD'); null when no due date. */
export const daysUntil = (due, today) => due ? Math.round((new Date(due) - new Date(today)) / 864e5) : null;

/** Normalised name key for matching people by name (v8 nk). */
export const nk = s => String(s || '').trim().toLowerCase();
export const digits = s => String(s || '').replace(/\D/g, '');

/** WhatsApp link; 10-digit numbers get the 91 country code (v8 wa). */
export const waLink = (n, text) => {
  n = digits(n);
  return 'https://wa.me/' + (n.length === 10 ? '91' : '') + n + '?text=' + encodeURIComponent(text);
};

export const csvCell = s => '"' + String(s ?? '').replace(/"/g, '""') + '"';
export const toCsv = (header, rows) => [header, ...rows.map(r => r.join(','))].join('\n');
