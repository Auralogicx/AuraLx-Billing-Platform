/*
 * Sign-in: username and password. Passwords are never stored: each person has a random salt and a PBKDF2-SHA-256 hash
 * (employee.salt, employee.pwh). The username is employee.user, or the person's name when none is set. Older data that has a
 * plain `pin` still signs in, and is converted to a hash on the first successful sign-in.
 *
 * Too many wrong tries lock that username for a few minutes. This protects a shared screen; it is not a substitute for the
 * server-side checks the .NET service will add (see docs/api-contract.md).
 */
import { nk, ld } from './format.js';
import { hasCredential, loginRequired } from './access.js';
import { addEmployee } from './payroll.js';

export const MIN_PASSWORD = 6;
export const MAX_TRIES = 5;
export const LOCK_MS = 5 * 60 * 1000;
const ITERATIONS = 120000;

const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const subtle = () => globalThis.crypto && globalThis.crypto.subtle;

export const loginName = e => String(e.user || e.name || '').trim();

export const newSalt = () => hex(globalThis.crypto.getRandomValues(new Uint8Array(16)));

/** PBKDF2-SHA-256 of the password with the salt, as hex. */
export async function hashPassword(password, salt) {
  const key = await subtle().importKey('raw', new TextEncoder().encode(String(password)), 'PBKDF2', false, ['deriveBits']);
  return hex(await subtle().deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: ITERATIONS }, key, 256));
}

/** Why a new password is not acceptable, or '' when it is. */
export function passwordProblem(password, username = '') {
  const p = String(password ?? '');
  if (p.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters`;
  if (nk(p) == nk(username)) return 'The password cannot be the same as the username';
  if (/^(.)\1+$/.test(p)) return 'Choose a password that is not one repeated character';
  return '';
}

/** Rules for a username: 3 to 30 letters, numbers, spaces and . _ - @, and not used by anyone else. '' when fine. */
export function usernameProblem(D, name, exceptId) {
  const u = String(name ?? '').trim();
  if (u.length < 3 || u.length > 30) return 'A username needs 3 to 30 characters';
  if (!/^[\p{L}\p{N} ._@-]+$/u.test(u)) return 'Use letters, numbers, spaces and . _ - @ only';
  if (D.emp.some(e => e.id != exceptId && nk(loginName(e)) == nk(u))) return 'This username is already used by someone else';
  return '';
}

export function setUsername(D, empId, name) {
  const e = D.emp.find(x => x.id == empId);
  if (!e) return { error: 'Employee not found' };
  const u = String(name ?? '').trim(), bad = u ? usernameProblem(D, u, empId) : '';
  if (bad) return { error: bad };
  if (u) e.user = u; else delete e.user;
  return { ok: true, keys: ['emp'] };
}

/** Set a new password (temp = they must change it at their next sign-in). Async because it hashes. */
export async function setPassword(D, empId, password, { temp = false } = {}) {
  const e = D.emp.find(x => x.id == empId);
  if (!e) return { error: 'Employee not found' };
  const bad = passwordProblem(password, loginName(e));
  if (bad) return { error: bad };
  e.salt = newSalt(); e.pwh = await hashPassword(password, e.salt); delete e.pin;
  if (temp) e.mustChange = true; else delete e.mustChange;
  e.pwAt = ld();
  return { ok: true, keys: ['emp'] };
}

/** Remove a person's ability to sign in. The last System Admin keeps theirs (checked by the caller). */
export function clearPassword(D, empId) {
  const e = D.emp.find(x => x.id == empId);
  if (!e) return { error: 'Employee not found' };
  delete e.pwh; delete e.salt; delete e.pin; delete e.mustChange;
  return { ok: true, keys: ['emp'] };
}

async function matches(e, password) {
  if (e.pwh) return await hashPassword(password, e.salt) === e.pwh;
  return !!e.pin && String(e.pin) === String(password);       // older data: a plain PIN
}

/** In-memory failed-attempt record; the app passes one backed by localStorage. */
export const memoryLocks = () => { const m = {}; return { get: k => m[k], set: (k, v) => { if (v) m[k] = v; else delete m[k]; } }; };

const GENERIC = 'Incorrect username or password';
const minutes = ms => Math.max(1, Math.ceil(ms / 60000));

/**
 * Check a sign-in. Returns { user } on success (and `upgraded: true` when an older PIN was converted: save 'emp'),
 * or { error, locked?, retryIn?, triesLeft? }. The same message is shown for an unknown name and a wrong password.
 */
export async function login(D, username, password, { now = Date.now(), locks = memoryLocks() } = {}) {
  const key = nk(username);
  if (!key || !String(password ?? '')) return { error: 'Enter your username and password' };
  const rec = locks.get(key) || { n: 0, until: 0 };
  if (rec.until > now) return { error: `Too many wrong tries. Try again in ${minutes(rec.until - now)} minute${minutes(rec.until - now) == 1 ? '' : 's'}.`, locked: true, retryIn: rec.until - now };
  const e = D.emp.find(x => nk(loginName(x)) == key && hasCredential(x));
  const ok = e ? await matches(e, password) : false;
  if (!ok) {
    const n = rec.until && rec.until <= now ? 1 : rec.n + 1;
    if (n >= MAX_TRIES) { locks.set(key, { n: 0, until: now + LOCK_MS }); return { error: `Too many wrong tries. Try again in ${minutes(LOCK_MS)} minutes.`, locked: true, retryIn: LOCK_MS }; }
    locks.set(key, { n, until: 0 });
    return { error: GENERIC, triesLeft: MAX_TRIES - n };
  }
  if (e.active === false) return { error: 'This account is switched off. Ask your System Admin.' };
  locks.set(key, null);
  let upgraded = false;
  if (!e.pwh && e.pin) { e.salt = newSalt(); e.pwh = await hashPassword(password, e.salt); delete e.pin; upgraded = true; }
  return { user: e, upgraded };
}

/** Change your own password: needs the current one. */
export async function changeOwnPassword(D, empId, current, next) {
  const e = D.emp.find(x => x.id == empId);
  if (!e) return { error: 'Employee not found' };
  if (!(await matches(e, current))) return { error: 'The current password is not correct' };
  if (String(current) === String(next)) return { error: 'Choose a different password from the current one' };
  return setPassword(D, empId, next, { temp: false });
}

/**
 * First-run setup: create the System Admin. Only allowed while nobody can sign in yet, so it cannot be used to add a second
 * administrator later (those are made in Users & Access). Turns the sign-in on. Async because it hashes.
 */
export async function createFirstAdmin(D, { name, username, password }) {
  if (loginRequired(D)) return { error: 'An administrator already exists. Sign in instead' };
  const n = String(name ?? '').trim();
  if (!n) return { error: 'Enter your name' };
  const u = String(username ?? '').trim() || n, bad = usernameProblem(D, u) || passwordProblem(password, u);
  if (bad) return { error: bad };
  const r = addEmployee(D, { name: n, role: 'System Admin' });
  if (r.error) return r;
  const e = D.emp.find(x => x.id == r.id);
  if (u != n) e.user = u;
  const p = await setPassword(D, e.id, password);
  return p.error ? p : { ok: true, keys: ['emp'], user: e, message: 'Administrator account created' };
}
