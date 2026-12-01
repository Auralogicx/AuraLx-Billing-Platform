/* Dashboard (v8 dash): KPI tiles (collection details collapse inside each tile), the customer summary search, then collapsible chart, reminders, statistics and collection list. */
import { useMemo, useState } from 'react';
import { Grid, StatCard, Badge, Card, DataTable, KeyValueTable, LinkButton, Button, EmptyState, Toolbar, Spacer, Segmented } from '@auralx/design-system';
import { useStore } from '../data/store.js';
import { useApp } from '../app/AppContext.js';
import { useScoped } from '../app/useScoped.js';
import {
  can, periods, comparePeriods, pctChange, periodStats, outstanding, reminders, topCustomers, stk, crOut, custName, waLink, balanceMessage,
  series, chartCfg, fm, shortDate, sum, ld,
} from '../domain/index.js';
import { CustomerStatement } from '../components/CustomerStatement.jsx';
import { SalesChart } from '../components/SalesChart.jsx';
import { DueBadge } from '../components/common.jsx';
import { InventoryDashboard } from './InventoryDashboard.jsx';

const BAR = ['var(--color-chart-1)', 'var(--color-chart-5)', 'var(--color-chart-2)', 'var(--color-chart-3)', 'var(--color-chart-4)'];

/* Which sections are open is remembered in this browser. Default: all collapsed. */
const SECTIONS = ['chart', 'whatsapp', 'stats', 'collect'];
const KEY = 'dash_sections';
const allSet = v => Object.fromEntries(SECTIONS.map(k => [k, v]));
const load = () => { try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); return Object.fromEntries(SECTIONS.map(k => [k, !!o[k]])); } catch { return allSet(false); } };
const save = o => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* storage blocked */ } };

/* Each tile's "Collection details" (yet to collect / prev. balance collected) is collapsed until opened; remembered per tile. */
const TILES = ['today', 'week', 'month', 'out'];
const TKEY = 'dash_tiles';
const loadTiles = () => { try { const o = JSON.parse(localStorage.getItem(TKEY) || '{}'); return Object.fromEntries(TILES.map(k => [k, !!o[k]])); } catch { return Object.fromEntries(TILES.map(k => [k, false])); } };

function PeriodTile({ p, x, before, cmp, icon, tone, onOpen, L, ...fold }) {
  return (
    <StatCard {...fold} label={p.label} caption={p.caption} icon={icon} tone={tone} onClick={onOpen} linkLabel={L('viewRep')}
      value={'₹' + fm(x.amt)} meta={x.n ? `${fm(x.kg)} kg · ${x.n} bill${x.n == 1 ? '' : 's'}` : 'No bills yet'}
      trend={{ pct: pctChange(x.amt, before.amt), label: cmp.label }}
      progress={x.amt > 0 ? { value: x.col / x.amt, label: `Collected ₹${fm(x.col)}` } : null}
      split={[['Yet to collect', '₹' + fm(x.due), 'warning'], ['Prev. bal collected', '₹' + fm(x.prev), 'success', 'Earlier balances collected in this period']]} />
  );
}

function SalesDashboard() {
  const { D, view, ids } = useScoped();
  const { store } = useStore();
  const { go, L, setFocusCustomer } = useApp();
  const [open, setOpen] = useState(load);
  const [tiles, setTiles] = useState(loadTiles);
  const fold = k => ({ splitOpen: tiles[k], onSplitToggle: v => setTiles(o => { const n = { ...o, [k]: v }; try { localStorage.setItem(TKEY, JSON.stringify(n)); } catch { /* storage blocked */ } return n; }) });
  /* The numbers only change when data changes (or the date does), so they are computed once per save, not on every render. */
  const { P, C, t, T, W, M, before, cs, total, od, overdue, top, rem, own, collRate } = useMemo(() => {
    const P = periods(), C = comparePeriods(), t = ld();
    const T = periodStats(view, P.today.f, P.today.e), W = periodStats(view, P.week.f, P.week.e), M = periodStats(view, P.month.f, P.month.e);
    const before = { today: periodStats(view, C.today.f, C.today.e), week: periodStats(view, C.week.f, C.week.e), month: periodStats(view, C.month.f, C.month.e) };
    const cs = outstanding(D, t, ids), total = sum(cs, x => x.b), od = cs.filter(x => x.days !== null && x.days < 0), overdue = sum(od, x => x.b);
    const top = topCustomers(M.l), rem = reminders(D, cs, t), own = D.cfg.co.own;
    const collRate = M.amt ? M.col / M.amt : 0;
    return { P, C, t, T, W, M, before, cs, total, od, overdue, top, rem, own, collRate };
  }, [D, view, ids, store.version, ld()]);

  const toggle = k => v => setOpen(o => { const n = { ...o, [k]: v }; save(n); return n; });
  const setAll = v => { const n = allSet(v); save(n); setOpen(n); };
  const section = (k, summary, id) => ({ collapsible: true, open: open[k], onToggle: toggle(k), summary, ...(id ? { id } : {}) });
  const openPay = id => {
    setFocusCustomer(id);
    setTimeout(() => { document.getElementById('statement')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); setTimeout(() => document.getElementById('dash-pay-amount')?.focus(), 400); }, 150);
  };

  const dayCount = chartCfg(D.cfg).days;
  const salesSummary = `Last ${dayCount} days · ₹${fm(sum(series(view, 'd'), x => x.s))}`;
  const anyOpen = SECTIONS.some(k => open[k]), allOpen = SECTIONS.every(k => open[k]);

  return (
    <div className="app-section statement-host">
      <Grid variant="stats">
        <PeriodTile p={P.today} x={T} before={before.today} cmp={C.today} icon="clock" tone="brand" onOpen={() => go('rep', 'today')} L={L} {...fold('today')} />
        <PeriodTile p={P.week} x={W} before={before.week} cmp={C.week} icon="calendar" tone="violet" onOpen={() => go('rep', 'week')} L={L} {...fold('week')} />
        <PeriodTile p={P.month} x={M} before={before.month} cmp={C.month} icon="trend" tone="teal" onOpen={() => go('rep', 'month')} L={L} {...fold('month')} />
        <StatCard label="Outstanding balance" caption={'As of ' + shortDate()} icon="cash" tone={od.length ? 'danger' : 'warning'}
          onClick={() => go('rep', 'out')} linkLabel={L('viewRep')} value={'₹' + fm(total)} trend={{ pct: null }}
          meta={cs.length ? `${cs.length} customer${cs.length == 1 ? '' : 's'} to collect from` : 'Every customer is paid up'}
          progress={total > 0 ? { value: overdue / total, label: `Overdue ₹${fm(overdue)} · ${od.length} customer${od.length == 1 ? '' : 's'}` } : null}
          splitLabel="This month" {...fold('out')}
          split={[['Yet to collect', '₹' + fm(M.due), 'warning', 'Unpaid on this month\'s bills'], ['Prev. bal collected', '₹' + fm(M.prev), 'success', 'Earlier balances collected this month']]} />
      </Grid>

      <CustomerStatement />

      <Toolbar className="np" style={{ marginTop: 'var(--space-2)' }}>
        <h2 className="ds-overline">Details</h2><Spacer />
        <Button size="sm" variant="ghost" icon="chevronDown" disabled={allOpen} onClick={() => setAll(true)}>Expand all</Button>
        <Button size="sm" variant="ghost" icon="arrowUp" disabled={!anyOpen} onClick={() => setAll(false)}>Collapse all</Button>
      </Toolbar>

      <SalesChart section={section('chart', salesSummary, 'dash-chart')} />

      <Card title="WhatsApp reminders" subtitle={`${rem.list.length} customer(s) due today or overdue.`}
        {...section('whatsapp', rem.list.length ? `${rem.list.length} due today or overdue` : 'Nothing due today', 'dash-whatsapp')}
        actions={own ? <LinkButton variant="primary" icon="message" href={waLink(own, rem.summary)}>Send summary to owner</LinkButton>
          : <span className="ds-text-warning app-hint">Add the owner WhatsApp number in Settings</span>}>
        <pre style={{ marginBottom: 'var(--space-3)' }}>{rem.summary}</pre>
        {rem.list.length > 0 && <DataTable rows={rem.list} rowKey={x => x.c.id} columns={[
          { key: 'n', header: 'Customer', render: x => <>{x.c.name}<br /><small className="ds-muted">{x.c.mob || 'no phone'}</small></> },
          { key: 'd', header: 'Due', render: x => x.c.due }, { key: 'b', header: 'Balance', num: true, render: x => '₹' + fm(x.b) },
          { key: 'a', header: '', actions: true, render: x => x.c.mob && <LinkButton size="sm" icon="message" href={waLink(x.c.mob, x.text)}>Remind customer</LinkButton> },
        ]} />}
      </Card>

      <Card title={'Statistics · ' + P.month.caption} {...section('stats', M.n ? `Avg bill ₹${fm(M.amt / M.n)} · ${Math.round(collRate * 100)}% collected` : 'No sales this month yet', 'dash-stats')}>
        <Grid variant="2">
          <div>
            <KeyValueTable rows={[
              ['Average rate / kg', '₹' + fm(M.kg ? M.amt / M.kg : 0)], ['Average kg / bill', fm(M.n ? M.kg / M.n : 0)], ['Average bill value', '₹' + fm(M.n ? M.amt / M.n : 0)],
              ['Collection vs billed', <Badge key="c" tone={!M.amt || collRate >= .8 ? 'success' : collRate >= .5 ? 'warning' : 'danger'}>{M.amt ? Math.round(collRate * 100) : 0}%</Badge>],
              ['Crates issued', fm(M.cr)], ['Crates with customers', fm(crOut(D))],
              ...D.prod.map(p => ['Stock — ' + p.name, <Badge key={p.id} tone={stk(D, p.id) < 0 ? 'danger' : 'success'}>{fm(stk(D, p.id))} kg</Badge>]),
            ]} />
          </div>
          <div>
            <h3 className="ds-overline" style={{ marginBottom: 'var(--space-2)' }}>Top customers</h3>
            {top.length ? <KeyValueTable rows={top.map(([id, v], i) => [
              <div key={id}>{custName(D, id)}<div className="app-bar"><i style={{ width: Math.round(v / top[0][1] * 100) + '%', background: BAR[i] }} /></div></div>, '₹' + fm(v)])} />
              : <p className="app-hint">No sales this month yet.</p>}
          </div>
        </Grid>
      </Card>

      <Card flush title="Balance collection" {...section('collect', cs.length ? `${cs.length} customer${cs.length == 1 ? '' : 's'} · ₹${fm(total)}` : 'No pending balances', 'dash-collect')}>
        {cs.length ? <DataTable rows={cs} rowKey={x => x.c.id} columns={[
          { key: 'n', header: 'Customer', render: x => <>{x.c.name}<br /><small className="ds-muted">{x.c.due}</small></> },
          { key: 's', header: 'Status', render: x => <DueBadge days={x.days} /> },
          { key: 'b', header: 'Balance', num: true, render: x => '₹' + fm(x.b) },
          { key: 'a', header: '', actions: true, render: x => <>
            <Button size="sm" onClick={() => openPay(x.c.id)}>Pay</Button>
            {x.c.mob && <LinkButton size="sm" variant="ghost" icon="message" href={waLink(x.c.mob, balanceMessage(D, x.c, x.b))}>WhatsApp</LinkButton>}
          </> },
        ]} /> : <EmptyState icon="check" title="No pending balances">Every customer is fully paid.</EmptyState>}
      </Card>
    </div>
  );
}

const VIEWS = [{ value: 'sales', label: 'Sales', icon: 'trend' }, { value: 'inventory', label: 'Inventory', icon: 'box' }];
const VKEY = 'dash_view';
const loadView = () => { try { return localStorage.getItem(VKEY) == 'inventory' ? 'inventory' : 'sales'; } catch { return 'sales'; } };

/** Dashboard with a Sales / Inventory toggle (the choice is remembered in this browser). */
export function Dashboard() {
  const { D } = useStore();
  const { U } = useApp();
  const canStock = can(D, U, 'stock');
  const [view, setView] = useState(loadView);
  const pick = v => { setView(v); try { localStorage.setItem(VKEY, v); } catch { /* storage blocked */ } };
  return (
    <div className="app-section">
      {canStock && <Toolbar><Segmented label="Dashboard view" items={VIEWS} value={view} onChange={pick} /></Toolbar>}
      {view == 'inventory' && canStock ? <InventoryDashboard /> : <SalesDashboard />}
    </div>
  );
}
