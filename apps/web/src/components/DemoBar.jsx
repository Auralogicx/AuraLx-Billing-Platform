/* Shown in demo mode: says the data is temporary, and lets you load the sample data, start empty, keep a copy, or go back to real data. */
import { useState } from 'react';
import { Button } from '@auralx/design-system';
import { useStore } from '../data/store.js';
import { useApp } from '../app/AppContext.js';
import { demoSnapshot, exportBackup } from '../domain/index.js';
import { demoForced, setDemoMode } from '../data/adapters.js';
import { download } from './common.jsx';

export function DemoBar() {
  const { store, D } = useStore();
  const { toast, go, signOut } = useApp();
  const [ask, setAsk] = useState('');     // 'sample' | 'empty': waiting for a second click
  if (!store.adapter.demo) return null;
  const done = async (fn, msg) => { await fn(); setAsk(''); signOut(); go('dash'); toast(msg); };
  const act = (kind, fn, msg) => ask == kind ? done(fn, msg) : setAsk(kind);
  return (
    <div className="demo-bar np" role="region" aria-label="Demo mode">
      <span className="demo-bar__text"><b>Demo mode</b> · the data is temporary: it stays in this browser tab and is gone when the tab is closed.</span>
      <span className="demo-bar__actions">
        <Button size="sm" onClick={() => act('sample', () => store.loadDemo(demoSnapshot()), 'Sample data loaded')}>{ask == 'sample' ? 'Click again to replace everything' : 'Load sample data'}</Button>
        <Button size="sm" onClick={() => act('empty', () => store.emptyDemo(), 'Demo data cleared')}>{ask == 'empty' ? 'Click again to clear everything' : 'Start empty'}</Button>
        <Button size="sm" icon="download" onClick={() => download('billing-demo-backup.json', exportBackup(D), 'application/json')}>Save a copy</Button>
        {!demoForced() && <Button size="sm" onClick={() => { setDemoMode(false); location.reload(); }}>Use real data</Button>}
        {ask && <Button size="sm" variant="ghost" onClick={() => setAsk('')}>Cancel</Button>}
      </span>
    </div>
  );
}
