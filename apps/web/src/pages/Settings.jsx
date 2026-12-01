/* Settings (v8 set, routeCard, chartCard, lblCard, ed, logo, expB, impB). */
import { useState } from 'react';
import { Card, Grid, Field, CommitInput, Input, Button, ConfirmButton, Select, Toolbar, Badge, Tabs, TabPanel } from '@auralx/design-system';
import { useStore } from '../data/store.js';
import { useApp } from '../app/AppContext.js';
import { CORE, LD, LG, chartCfg, routeColor, exportBackup, importBackup, uid } from '../domain/index.js';
import { download } from '../components/common.jsx';
import { SettingsFormulas } from './SettingsFormulas.jsx';
import { SettingsForms } from './SettingsForms.jsx';
import { demoForced, setDemoMode } from '../data/adapters.js';

function Company() {
  const { D, commit, store } = useStore();
  const { toast } = useApp();
  const c = D.cfg.co;
  const f = (label, k) => <Field label={label} key={k}><CommitInput value={c[k] || ''} onCommit={v => { c[k] = v; commit(['cfg']); }} /></Field>;
  const logo = e => {
    const file = e.target.files[0]; if (!file) return;
    const r = new FileReader();
    r.onload = () => {
      const i = new Image();
      i.onload = () => {
        const h = Math.min(120, i.height), cv = document.createElement('canvas');
        cv.height = h; cv.width = i.width * h / i.height; cv.getContext('2d').drawImage(i, 0, 0, cv.width, h);
        c.logo = cv.toDataURL('image/png'); commit(['cfg']); toast('Logo updated');
      };
      i.src = r.result;
    };
    r.readAsDataURL(file);
  };
  return (
    <Card title="Company & numbering">
      <Grid variant="form">
        {f('Company name', 'name')}{f('Address', 'addr')}{f('Mobile', 'mob')}{f('Owner WhatsApp no.', 'own')}{f('Bill title', 'title')}{f('Subtitle under company name', 'sub')}
        <Field label="Bill no. prefix"><CommitInput value={D.cfg.pre} onCommit={v => { D.cfg.pre = v; commit(['cfg']); }} /></Field>
        <Field label="Next bill number"><CommitInput type="number" value={D.cfg.next} onCommit={v => { D.cfg.next = +v; commit(['cfg']); }} /></Field>
      </Grid>
      <Toolbar style={{ marginTop: 'var(--space-3)' }}>
        {c.logo && <img src={c.logo} height="40" alt="Company logo" />}
        <Field label="Logo"><Input type="file" accept="image/*" onChange={logo} /></Field>
        {c.logo && <Button variant="ghost" onClick={() => { c.logo = ''; commit(['cfg']); }}>Remove logo</Button>}
      </Toolbar>
      <p className="app-hint" style={{ marginTop: 'var(--space-2)' }}>Data is saved {store.adapter.live ? 'to the server' : 'in this browser'}. Keep a backup (below) before clearing browser data.</p>
    </Card>
  );
}

function Routes() {
  const { D, commit } = useStore();
  const { toast } = useApp();
  const [n, setN] = useState('');
  const rs = D.cfg.routes;
  const mv = (i, d) => { if (rs[i + d]) { [rs[i], rs[i + d]] = [rs[i + d], rs[i]]; commit(['cfg']); } };
  const add = e => { e.preventDefault(); if (!n.trim()) return toast('Enter a route name'); rs.push({ id: 'r' + uid().slice(0, 5), name: n.trim() }); setN(''); commit(['cfg']); };
  return (
    <Card title="Routes" subtitle="Routes appear on inward and outward invoices, and the dashboard sales chart can be split by route.">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1-5)' }}>
        {rs.map((r, i) => <div className="app-edit-row" key={r.id}>
          <Input type="color" aria-label={`${r.name} colour`} value={routeColor(D.cfg, r.id)} onChange={e => { r.color = e.target.value; commit(['cfg']); }} />
          <CommitInput aria-label="Route name" value={r.name} onCommit={v => { if (v.trim()) { r.name = v.trim(); commit(['cfg']); toast('Route renamed'); } }} />
          <Button size="sm" icon="arrowUp" label="Move up" onClick={() => mv(i, -1)} /><Button size="sm" icon="arrowDown" label="Move down" onClick={() => mv(i, 1)} />
          <ConfirmButton label={`Delete ${r.name}`} onConfirm={() => { D.cfg.routes = rs.filter(x => x.id != r.id); commit(['cfg']); }} />
        </div>)}
      </div>
      <form onSubmit={add} className="ds-toolbar" style={{ marginTop: 'var(--space-3)' }}>
        <Input id="new-route" placeholder="New route name" value={n} onChange={e => setN(e.target.value)} /><Button type="submit" icon="plus">Add route</Button>
      </form>
    </Card>
  );
}

function Chart() {
  const { D, commit } = useStore();
  const c = chartCfg(D.cfg);
  const setC = (k, v) => { D.cfg.chart = { ...chartCfg(D.cfg), [k]: v }; commit(['cfg']); };
  const n = (k, l, mn, mx) => <Field key={k} label={l}><CommitInput type="number" min={mn} max={mx} value={c[k]} onCommit={v => setC(k, Math.min(mx, Math.max(mn, +v || c[k])))} /></Field>;
  const cl = (k, l) => <Field key={k} label={l}><Input type="color" value={c[k]} onChange={e => setC(k, e.target.value)} /></Field>;
  return (
    <Card title="Sales chart" subtitle="How much history the dashboard chart shows and which colours it uses. Route colours are set in Routes."
      actions={<Button variant="ghost" onClick={() => { delete D.cfg.chart; commit(['cfg']); }}>Reset</Button>}>
      <Grid variant="form">
        {n('days', 'Days in daily view', 3, 90)}{n('weeks', 'Weeks in weekly view', 2, 26)}{n('months', 'Months in monthly view', 2, 24)}
        {cl('recv', 'Received colour')}{cl('credit', 'Balance to collect colour')}{cl('store', 'In-store / warehouse colour')}{cl('none', 'No route colour')}
      </Grid>
    </Card>
  );
}

function Labels() {
  const { D, commit } = useStore();
  const lbl = D.cfg.lbl || {};
  const setL = (k, v) => { v = v.trim(); if ((lbl[k] || '') === v) return; (D.cfg.lbl = D.cfg.lbl || {})[k] = v; commit(['cfg']); };
  return (
    <Card title="Button & menu labels" subtitle="Rename any menu item or button. Leave a box empty to keep the default name."
      actions={<Button variant="ghost" onClick={() => { D.cfg.lbl = {}; commit(['cfg']); }}>Reset all</Button>}>
      {LG.map(([g, ks]) => <div key={g} style={{ marginBottom: 'var(--space-3)' }}>
        <h3 className="ds-overline" style={{ margin: 'var(--space-3) 0 var(--space-1-5)' }}>{g}</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1-5)' }}>
          {ks.map(k => <div className="app-label-row" key={k}><span className="ds-muted">{LD[k]}</span>
            <CommitInput aria-label={`Label for ${LD[k]}`} value={lbl[k] || ''} placeholder={LD[k]} onCommit={v => setL(k, v)} /></div>)}
        </div>
      </div>)}
    </Card>
  );
}

function DemoMode() {
  const { store } = useStore();
  const on = store.adapter.demo, forced = demoForced();
  return (
    <Card title="Demo mode" subtitle={on ? 'This copy is running on temporary sample data, kept in this browser tab only.' : 'Try the app with sample data, kept apart from your real data and gone when the tab closes. Your real data is not touched.'}>
      {forced ? <p className="app-hint">This is a demo site: demo mode cannot be switched off here.</p>
        : <Button onClick={() => { setDemoMode(!on); location.reload(); }}>{on ? 'Go back to real data' : 'Switch to demo mode'}</Button>}
    </Card>
  );
}

function Backup() {
  const { D, commit } = useStore();
  const { L, run } = useApp();
  const imp = e => {
    const f = e.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = () => { run(importBackup(D, r.result)); e.target.value = ''; };
    r.readAsText(f);
  };
  return (
    <Card title="Backup & restore" subtitle="Export a backup to keep a copy, or import one into another copy of the app. Backups from the previous single-file version (v8) import unchanged.">
      <Toolbar>
        <Button icon="download" onClick={() => download('billing-backup.json', exportBackup(D), 'application/json')}>{L('expBk')}</Button>
        <Field label="Import backup"><Input type="file" accept=".json,application/json" onChange={imp} /></Field>
      </Toolbar>
    </Card>
  );
}

const LAYOUT = {
  hdr: { title: 'Header section', types: [['txt', 'Text field'], ['date', 'Date field']] },
  cols: { title: 'Item table columns', types: [['num', 'Number input'], ['txt', 'Text'], ['f', 'Formula'], ['prod', 'Product']] },
  foot: { title: 'Totals section', types: [['in', 'Number input'], ['f', 'Formula']] },
};

function LayoutEditor({ part }) {
  const { D, commit } = useStore();
  const { toast } = useApp();
  const [t, setT] = useState(LAYOUT[part].types[0][0]);
  const a = D.cfg[part];
  const set = (x, k) => v => { x[k] = v; commit(['cfg']); toast('Saved'); };
  const mv = (i, d) => { if (a[i + d]) { [a[i], a[i + d]] = [a[i + d], a[i]]; commit(['cfg']); } };
  const add = () => { const x = { id: 'x' + uid().slice(0, 4), label: 'New field', t }; if (t == 'f') x.f = '0'; a.push(x); commit(['cfg']); };
  return (
    <Card title={LAYOUT[part].title}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1-5)' }}>
        {a.map((x, i) => <div className="app-edit-row" key={x.id}>
          <CommitInput aria-label="Label" value={x.label} onCommit={set(x, 'label')} />
          <code>{x.id}</code>
          {x.t == 'f' ? <CommitInput aria-label={`Formula for ${x.id}`} value={x.f} placeholder="formula" onCommit={set(x, 'f')} /> : <Badge plain>{x.t}</Badge>}
          <Button size="sm" icon="arrowUp" label="Move up" onClick={() => mv(i, -1)} /><Button size="sm" icon="arrowDown" label="Move down" onClick={() => mv(i, 1)} />
          {!CORE.includes(x.id) && <ConfirmButton label={`Remove ${x.label}`} onConfirm={() => { a.splice(i, 1); commit(['cfg']); }} />}
        </div>)}
      </div>
      <Toolbar style={{ marginTop: 'var(--space-3)' }}>
        <Select aria-label="Field type" value={t} onChange={e => setT(e.target.value)} options={LAYOUT[part].types.map(([value, label]) => ({ value, label }))} />
        <Button icon="plus" onClick={add}>Add</Button>
      </Toolbar>
    </Card>
  );
}

const TABS = [{ value: 'general', label: 'General' }, { value: 'forms', label: 'Forms' }, { value: 'formulas', label: 'Formulas' }];

export function Settings() {
  const { go, route } = useApp();
  const tab = TABS.some(t => t.value == route.sub) ? route.sub : 'general';
  return (
    <div className="app-section">
      <Tabs label="Settings sections" idPrefix="settings" items={TABS} value={tab} onChange={v => go('set', v == 'general' ? '' : v)} />
      <TabPanel idPrefix="settings" value={tab} active className="app-section">
        {tab == 'formulas' ? <SettingsFormulas /> : tab == 'forms' ? <SettingsForms bill={<><LayoutEditor part="hdr" /><LayoutEditor part="cols" /><LayoutEditor part="foot" /></>} /> : <>
          <Company /><Routes /><Chart /><Labels /><Backup /><DemoMode />
          <LayoutEditor part="hdr" /><LayoutEditor part="cols" /><LayoutEditor part="foot" />
          <p className="app-hint">Formulas for the bill columns and totals can also be changed in the <b>Formulas</b> tab, together with every other calculation in the app.</p>
          <Card title="Theme Studio" subtitle="Change colours, shades, tokens and component styles. Changes apply to the whole app instantly.">
            <Button icon="palette" onClick={() => go('ds')}>Open Theme Studio</Button>
          </Card>
        </>}
      </TabPanel>
    </div>
  );
}
