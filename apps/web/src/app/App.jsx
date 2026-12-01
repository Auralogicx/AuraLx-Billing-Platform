import { useCallback, useEffect, useMemo, useState } from 'react';
import { Topbar, Sidebar, UserChip, ThemeSwitch, Button, PageHeader, useToast, overridesToCss } from '@auralx/design-system';
import { useStore } from '../data/store.js';
import { AppContext } from './AppContext.js';
import { VIEWS, GROUP_ORDER, parseHash, toHash } from './routes.js';
import { label, loginRequired, hasFullAccess, allowedViews, EXTRA_FULL_VIEWS, newBill, longDate } from '../domain/index.js';
import { Login } from '../pages/Login.jsx';
import { Dashboard } from '../pages/Dashboard.jsx';
import { NewBill } from '../pages/NewBill.jsx';
import { Bills } from '../pages/Bills.jsx';
import { Customers } from '../pages/Customers.jsx';
import { Stock } from '../pages/Stock.jsx';
import { OutwardRegister } from '../pages/OutwardRegister.jsx';
import { SalesTransport } from '../pages/SalesTransport.jsx';
import { Employees } from '../pages/Employees.jsx';
import { Settings } from '../pages/Settings.jsx';
import { Reports, reportTitle } from '../pages/Reports.jsx';
import { DesignSystem } from '../pages/DesignSystem.jsx';

const PAGES = { dash: Dashboard, bill: NewBill, bills: Bills, cust: Customers, stock: Stock, reg: OutwardRegister, rs: SalesTransport, emp: Employees, set: Settings, rep: Reports, ds: DesignSystem };

const readPref = (k, s = localStorage) => { try { return s.getItem(k); } catch { return null; } };
const writePref = (k, v, s = localStorage) => { try { v == null ? s.removeItem(k) : s.setItem(k, v); } catch { /* storage blocked */ } };

export function App() {
  const { D, store, commit } = useStore();
  const toast = useToast();
  const [theme, setTheme] = useState(() => readPref('theme_pref') || 'auto');
  const [U, setU] = useState(() => D.emp.find(e => e.id == readPref('bbu', sessionStorage)) || null);
  const [route, setRoute] = useState(() => parseHash(location.hash));
  const [draft, setDraftState] = useState(() => newBill(D));
  const [, bump] = useState(0);
  const [focusCustomer, setFocusCustomer] = useState('');

  useEffect(() => store.setErrorHandler(toast), [store, toast]);

  // Theme Studio overrides (cfg.theme) are applied as one <style> element after the base tokens.
  const themeJson = JSON.stringify(D.cfg.theme || {});
  useEffect(() => {
    let el = document.getElementById('theme-overrides');
    if (!el) { el = document.createElement('style'); el.id = 'theme-overrides'; document.head.appendChild(el); }
    el.textContent = overridesToCss(JSON.parse(themeJson));
  }, [themeJson]);

  // Theme: explicit choice sets data-theme; auto leaves it to prefers-color-scheme.
  useEffect(() => {
    const r = document.documentElement;
    if (theme == 'auto') r.removeAttribute('data-theme'); else r.dataset.theme = theme;
    writePref('theme_pref', theme);
  }, [theme]);

  useEffect(() => {
    const on = () => { setRoute(parseHash(location.hash)); scrollTo(0, 0); };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);

  const go = useCallback((view, sub) => { const h = toHash(view, sub); if (location.hash === h) setRoute(parseHash(h)); else location.hash = h; }, []);
  const setDraft = useCallback(b => { setDraftState(b); bump(x => x + 1); }, []);
  const touchDraft = useCallback(() => bump(x => x + 1), []);
  const L = useCallback(k => label(D.cfg, k), [D.cfg]);
  const run = useCallback(res => {
    if (!res) return false;
    if (res.error) { toast(res.error); return false; }
    commit(res.keys || []);
    if (res.message) toast(res.message);
    return true;
  }, [commit, toast]);
  const signOut = useCallback(() => { setU(null); writePref('bbu', null, sessionStorage); }, []);
  const signIn = useCallback(e => { setU(e); writePref('bbu', e.id, sessionStorage); go(hasFullAccess(D, e) ? 'dash' : allowedViews(D, e)[0]); }, [D, go]);

  // Multi-device sync for live (REST) storage: every 45 s and on focus, never while editing.
  useEffect(() => {
    if (!store.adapter.live) return;
    const tick = () => {
      const a = document.activeElement;
      if (document.hidden || route.view == 'bill' || ['INPUT', 'SELECT', 'TEXTAREA'].includes(a && a.tagName)) return;
      store.sync();
    };
    const id = setInterval(tick, 45000);
    addEventListener('focus', tick); document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(id); removeEventListener('focus', tick); document.removeEventListener('visibilitychange', tick); };
  }, [store, route.view]);

  const locked = loginRequired(D) && !U;
  const full = hasFullAccess(D, U);
  const menu = allowedViews(D, U);
  const reachable = full ? [...menu, ...EXTRA_FULL_VIEWS] : menu;
  const view = reachable.includes(route.view) ? route.view : menu[0];

  const ctx = useMemo(() => ({ U, signOut, route: { ...route, view }, theme, setTheme, go, draft, setDraft, touchDraft, focusCustomer, setFocusCustomer, L, toast, run, full }),
    [U, signOut, route, view, theme, go, draft, setDraft, touchDraft, focusCustomer, L, toast, run, full]);

  const co = D.cfg.co;
  const logo = co.logo ? <img src={co.logo} alt="" /> : <span aria-hidden="true">🍌</span>;
  const groups = (full ? GROUP_ORDER : [null]).map(g => ({
    label: full ? g : 'Workspace',
    items: menu.filter(k => !full || VIEWS[k].group == g).map(k => ({ key: k, label: L(k), icon: VIEWS[k].icon })),
  }));
  const navCurrent = view == 'rep' ? 'dash' : view == 'reg' && full ? 'stock' : view;
  const Page = PAGES[view] || Dashboard;
  const title = view == 'rep' ? reportTitle(route.sub) : view == 'ds' ? 'Theme Studio' : L(view);
  const docTitle = (locked ? 'Sign in' : title) + ' · ' + co.name;
  const sub = view == 'rep' ? (route.sub == 'out' ? 'Customers who still owe money' : VIEWS.rep.sub) : VIEWS[view].sub;

  // Each screen gets its own page title (also what a screen reader announces on navigation).
  useEffect(() => { document.title = docTitle; }, [docTitle]);

  return (
    <AppContext.Provider value={ctx}>
      <button type="button" className="ds-skip np" onClick={() => document.getElementById('main')?.focus()}>Skip to main content</button>
      <div className="ds-sr" role="status" aria-live="polite">{locked ? '' : title}</div>
      <Topbar logo={logo} name={co.name} subtitle={co.sub || 'Billing & stock management'}>
        {!locked && menu.includes('bill') && view != 'bill' &&
          <Button variant="primary" icon="plus" className="ds-hide-sm" onClick={() => go('bill')}>{L('bill')}</Button>}
        {!locked && full && <Button variant="ghost" icon="palette" label="Theme Studio" onClick={() => go('ds')} />}
        <ThemeSwitch value={theme} onChange={setTheme} />
        {loginRequired(D) && U && <>
          <UserChip name={U.name} role={U.role} />
          <Button icon="logout" label={L('logout')} onClick={signOut} />
        </>}
      </Topbar>
      {locked ? <main className="app-main app-main--center" id="main" tabIndex={-1}><Login onSignIn={signIn} /></main> : (
        <div className="app-shell">
          <Sidebar groups={groups} current={navCurrent} onNavigate={k => go(k)}
            footer={<>Data saved {store.adapter.live ? 'to the server' : 'in this browser'}</>} />
          <main className="app-main" id="main" tabIndex={-1}>
            <div className="np"><PageHeader title={title} subtitle={sub} aside={longDate()} /></div>
            <Page key={view} />
          </main>
        </div>
      )}
    </AppContext.Provider>
  );
}
