import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ToastProvider } from '@auralx/design-system';
import '@auralx/design-system/styles.css';
import './app.css';
import { createStore, StoreContext } from './data/store.js';
import { defaultAdapter } from './data/adapters.js';
import { demoSnapshot } from './domain/index.js';
import { App } from './app/App.jsx';

const store = createStore(defaultAdapter());
// Exposed for the UI test harness and support debugging (read-only use).
window.__billing = { store };

/* Demo mode starts with sample data the first time in a tab ("Start empty" in the demo bar opts out for the rest of the tab). */
const seedDemo = async () => {
  if (!store.adapter.demo) return;
  try { if (sessionStorage.getItem('demo_seeded')) return; sessionStorage.setItem('demo_seeded', '1'); } catch { return; }
  await store.loadDemo(demoSnapshot());
};

store.boot().then(seedDemo).then(() => {
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <StoreContext.Provider value={store}>
        <ToastProvider><App /></ToastProvider>
      </StoreContext.Provider>
    </StrictMode>,
  );
});
