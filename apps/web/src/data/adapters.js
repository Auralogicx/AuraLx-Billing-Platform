/*
 * Storage adapters. Each adapter stores JSON strings under the v8 keys
 * ('cfg', 'cust', ..., 'bills-YYYY-MM'). The rest of the app never talks to storage directly,
 * so the backend can change (localStorage today, .NET REST microservices later) without UI changes.
 *
 * Adapter contract:
 *   loadAll(): Promise<{ [key]: any }>     every stored key, parsed
 *   save(key, json): Promise<void>         json is a JSON string
 *   live: boolean                           true when other devices can change data (enables polling sync)
 */

/** Browser storage. Same key prefix as v8 (bb_), so a v8 browser profile on the same origin keeps its data. */
export function localAdapter(prefix = 'bb_', storage = localStorage) {
  return {
    name: 'local',
    live: false,
    async loadAll() {
      const o = {};
      for (const k of Object.keys(storage)) {
        if (!k.startsWith(prefix)) continue;
        try { o[k.slice(prefix.length)] = JSON.parse(storage[k]); } catch { /* skip corrupt key */ }
      }
      return o;
    },
    async save(key, json) { storage[prefix + key] = json; },
    /** Remove every key this adapter owns (used by demo mode only). */
    async clear() { Object.keys(storage).filter(k => k.startsWith(prefix)).forEach(k => storage.removeItem(k)); },
  };
}

/**
 * Demo / proof-of-concept storage: the same as browser storage but kept in sessionStorage under its own prefix, so it is
 * temporary (gone when the tab is closed) and can never touch real data (bb_ keys in localStorage).
 */
export function demoAdapter() { return { ...localAdapter('bbdemo_', sessionStorage), name: 'demo', demo: true }; }

const MODE = 'mode_pref';
/** True when the build is a demo build (VITE_DEMO=1, for example the GitHub Pages site): demo mode cannot be switched off. */
export const demoForced = () => import.meta.env?.VITE_DEMO === '1';
export const demoChosen = () => { try { return localStorage.getItem(MODE) === 'demo'; } catch { return false; } };
export const setDemoMode = on => { try { on ? localStorage.setItem(MODE, 'demo') : localStorage.removeItem(MODE); sessionStorage.removeItem('bbu'); } catch { /* storage blocked */ } };

/**
 * REST adapter for the planned .NET Store service (see docs/api-contract.md):
 *   GET  {base}/api/v1/store          -> [{ key, value }]     value is the JSON string
 *   PUT  {base}/api/v1/store/{key}    <- { value }
 */
export function restAdapter(base, { token } = {}) {
  const h = { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) };
  const ok = async r => { if (!r.ok) throw new Error(`${r.status} ${r.statusText}`); return r; };
  return {
    name: 'rest',
    live: true,
    async loadAll() {
      const r = await ok(await fetch(`${base}/api/v1/store`, { headers: h }));
      const o = {};
      for (const { key, value } of await r.json()) o[key] = JSON.parse(value);
      return o;
    },
    async save(key, json) {
      await ok(await fetch(`${base}/api/v1/store/${encodeURIComponent(key)}`, { method: 'PUT', headers: h, body: JSON.stringify({ value: json }) }));
    },
  };
}

/** Picks the adapter from build config: VITE_API_BASE_URL set → REST; demo mode (VITE_DEMO=1 or chosen in Settings) → temporary demo storage; otherwise browser storage. */
export function defaultAdapter() {
  const base = import.meta.env?.VITE_API_BASE_URL;
  if (base) return restAdapter(base.replace(/\/$/, ''));
  return demoForced() || demoChosen() ? demoAdapter() : localAdapter();
}
