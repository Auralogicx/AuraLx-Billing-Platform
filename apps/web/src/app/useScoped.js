import { useMemo } from 'react';
import { useStore } from '../data/store.js';
import { useApp } from './AppContext.js';
import { scopedData } from '../domain/index.js';

/**
 * D is the real data (write through it). `view` is what the signed-in person may see: D itself for scope 'all', otherwise a
 * read-only copy of their own bills, customers, entries and trips. `own` is true when the view is restricted.
 */
export function useScoped() {
  const { D, store } = useStore();
  const { U } = useApp();
  const view = useMemo(() => scopedData(D, U), [D, U, store.version]);
  return { D, view, own: view !== D, ids: view !== D ? new Set(view.cust.map(c => c.id)) : undefined };
}
