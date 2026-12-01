import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ToastProvider } from '@auralx/design-system';
import '@auralx/design-system/styles.css';
import './app.css';
import { createStore, StoreContext } from './data/store.js';
import { defaultAdapter } from './data/adapters.js';
import { App } from './app/App.jsx';

const store = createStore(defaultAdapter());
// Exposed for the UI test harness and support debugging (read-only use).
window.__billing = { store };

store.boot().then(() => {
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <StoreContext.Provider value={store}>
        <ToastProvider><App /></ToastProvider>
      </StoreContext.Provider>
    </StrictMode>,
  );
});
