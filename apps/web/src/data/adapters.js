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
export function localAdapter(prefix = 'bb_') {
  return {
    name: 'local',
    live: false,
    async loadAll() {
      const o = {};
      for (const k of Object.keys(localStorage)) {
        if (!k.startsWith(prefix)) continue;
        try { o[k.slice(prefix.length)] = JSON.parse(localStorage[k]); } catch { /* skip corrupt key */ }
      }
      return o;
    },
    async save(key, json) { localStorage[prefix + key] = json; },
  };
}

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

/** Picks the adapter from build config: VITE_API_BASE_URL set → REST, otherwise browser storage. */
export function defaultAdapter() {
  const base = import.meta.env?.VITE_API_BASE_URL;
  return base ? restAdapter(base.replace(/\/$/, '')) : localAdapter();
}
