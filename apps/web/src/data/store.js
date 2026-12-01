/*
 * App data store. Holds D (all collections), persists changed keys through the adapter,
 * and notifies React. Domain functions mutate D and return the keys they changed;
 * pages call store.commit(keys) afterwards.
 */
import { createContext, useContext, useSyncExternalStore } from 'react';
import { initialData, emptyData, applySnapshot, valueFor } from '../domain/index.js';

export function createStore(adapter) {
  const D = emptyData();
  const listeners = new Set();
  let version = 0, lastJson = {}, onError = () => {};
  const notify = () => { version++; listeners.forEach(l => l()); };

  async function persist(keys) {
    for (const key of new Set(keys)) {
      try {
        const json = JSON.stringify(valueFor(D, key));
        lastJson[key] = json;
        await adapter.save(key, json);
      } catch (e) { onError('Could not save: ' + (e.message || e)); }
    }
  }

  return {
    D,
    adapter,
    get version() { return version; },
    subscribe(l) { listeners.add(l); return () => listeners.delete(l); },
    getVersion: () => version,
    setErrorHandler(fn) { onError = fn; },

    /** Load everything. First run seeds defaults (v8 boot). */
    async boot() {
      let o = {};
      try { o = await adapter.loadAll(); } catch (e) { onError('Could not load data: ' + (e.message || e)); }
      if (!o.cfg) {
        Object.assign(D, initialData());
        await persist(['cfg', 'prod', 'cust']);
      } else {
        const migrated = applySnapshot(D, o);
        lastJson = Object.fromEntries(Object.entries(o).map(([k, v]) => [k, JSON.stringify(v)]));
        if (migrated) await persist(['cfg']);
      }
      notify();
    },

    /** Re-render now and save the given storage keys. */
    commit(keys = []) { notify(); return persist(keys); },

    /** Pull changes made on other devices (live adapters only). Returns true when data changed. */
    async sync() {
      if (!adapter.live) return false;
      try {
        const o = await adapter.loadAll();
        if (o.cfg && Object.keys(o).some(k => JSON.stringify(o[k]) !== lastJson[k])) {
          applySnapshot(D, o);
          lastJson = Object.fromEntries(Object.entries(o).map(([k, v]) => [k, JSON.stringify(v)]));
          notify();
          return true;
        }
      } catch { /* offline: try again later */ }
      return false;
    },
  };
}

export const StoreContext = createContext(null);

/** Subscribe a component to the store. Returns { D, store, commit }. */
export function useStore() {
  const store = useContext(StoreContext);
  useSyncExternalStore(store.subscribe, store.getVersion);
  return { D: store.D, store, commit: store.commit };
}
