/* Outward register (v8 outReg, opanel, addO, saveRet, appr): start-of-day dispatch, returns, reconciliation, approval. */
import { useRef, useState } from 'react';
import { Card, DataTable, Button, ConfirmButton, Grid, TextField, Field, Select, Input, Badge, StatCard, Toolbar } from '@auralx/design-system';
import { useStore } from '../data/store.js';
import { useApp } from '../app/AppContext.js';
import {
  recon, statusKey, statusBadges, reconMessage, STATUS_FILTERS, addOutward, saveReturns, approveOutward, reopenOutward, deleteOutward,
  outwardRows, prodName, routeName, custName, employeeNames, TOL, CTOL, fm, ld,
} from '../domain/index.js';
import { formValues, Datalist } from '../components/common.jsx';
import { TripDatalists, ProductDatalists } from '../components/Trips.jsx';

const Badges = ({ o, r }) => <span className="ds-toolbar" style={{ gap: 4 }}>{statusBadges(o, r).map(b => <Badge key={b.label} tone={b.tone}>{b.label}</Badge>)}</span>;

function Panel({ o, onClose }) {
  const { D, commit } = useStore();
  const { U, L, run } = useApp();
  const form = useRef();
  const r = recon(D, o), lk = !!o.ap, tol = TOL(D.cfg);
  const msg = reconMessage(D, o, r);
  const v = () => formValues(form.current);
  const cell = (val, bad) => <span className={bad ? 'ds-text-danger' : undefined}>{val}</span>;
  const kv = (rows) => <DataTable rowKey={(x, i) => i} rows={rows.map(([l, a, b]) => ({ l, a, b }))} columns={[
    { key: 'l', header: '' }, { key: 'a', header: rows.cols?.[0] ?? '', num: true }, ...(rows.cols?.[1] ? [{ key: 'b', header: rows.cols[1], num: true }] : []),
  ]} />;
  const stockRows = Object.assign([
    ['Loaded', fm(o.lc), fm(o.lg)], ['Returned', fm(o.rc), fm(o.rg)], ['Damage', '—', fm(o.dmg)],
    ['Expected sold', fm(r.exC), fm(r.exG)], [`Sold per bills (${r.bl.length})`, fm(r.sc), fm(r.sg)],
    [<b key="d">Difference</b>, cell(<b>{fm(r.dc)}</b>, r.dc), cell(<b>{fm(r.dg)}</b>, Math.abs(r.dg) > tol)],
  ], { cols: ['Crates', 'Gross kg'] });
  const cashRows = Object.assign([
    ['Cash collected — reported', o.rdone ? fm(o.ccol) : '—'], [`Cash collected — saved bills (${r.bl.length})`, fm(r.col)],
    [<b key="c">Collection difference</b>, cell(o.rdone ? <b>{fm(r.dcol)}</b> : '—', o.rdone && !r.ccok)],
    ['Cash given to salesman', fm(o.cih)], ['+ Collected per saved bills', fm(r.col)], ['− Expenses from cash', fm(o.cex)],
    ['Expected cash back', fm(r.exCash)], ['Cash returned', o.rdone ? fm(o.cret) : '—'],
    [<b key="d">Difference</b>, cell(o.rdone ? <b>{fm(r.dm)}</b> : '—', o.rdone && !r.cok)],
  ], { cols: ['₹'] });
  const num = (name, label, val, step) => <TextField key={name} name={name} label={label} type="number" step={step ? 'any' : undefined} defaultValue={val ?? ''} disabled={lk} />;

  return (
    <Card id="outward-panel" title={`${o.no} · ${o.vno} · ${o.sales}`} actions={<><Badges o={o} r={r} /><Button variant="ghost" icon="x" label="Close" onClick={onClose} /></>}
      subtitle={`${o.date} · ${prodName(D, o.prod)} · Loaded ${fm(o.lc)} crates / ${fm(o.lg)} kg · Cash given to salesman ₹${fm(o.cih)}${routeName(D.cfg, o.route) ? ' · Route ' + routeName(D.cfg, o.route) : ''}${o.driver ? ' · Driver ' + o.driver : ''}${o.note ? ' · ' + o.note : ''} · created by ${o.by || ''}`}>
      <div className="app-split">
        <form ref={form} key={o.id + (o.rt || '') + (lk ? 'l' : '')} onSubmit={e => e.preventDefault()} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
          <h4 className="ds-overline">End-of-day returns</h4>
          <Grid variant="form" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))' }}>
            {num('rc', 'Returned crates', o.rc)}{num('rg', 'Returned kg', o.rg, 1)}{num('dmg', 'Damage kg', o.dmg, 1)}
            {num('ccol', 'Cash collected (₹)', o.ccol, 1)}{num('cret', 'Cash returned (₹)', o.cret, 1)}{num('cex', 'Expenses from cash (₹)', o.cex, 1)}
          </Grid>
          <TextField id="outward-comment" name="comment" label={'Accountant comment' + (r.ok || !o.rdone ? ' (optional)' : ' (required to approve a mismatch)')} defaultValue={o.rcom || ''} disabled={lk} />
          <Toolbar className="np">
            {lk ? <Button onClick={() => commit(reopenOutward(D, o.id))}>{L('reopen')}</Button> : <>
              <Button onClick={() => run(saveReturns(D, U, o.id, v()))}>{L('saveRet')}</Button>
              <Button variant="primary" icon="check" onClick={() => run(approveOutward(D, U, o.id, v().comment))}>{o.rdone && !r.ok ? L('approveVar') : L('approve')}</Button>
            </>}
          </Toolbar>
          {lk ? <p className="app-hint">Approved by {o.ap.by} on {o.ap.at}{o.ap.variance ? ' with variance' : ''}.</p>
            : o.rby && <p className="app-hint">Returns entered by {o.rby} · {o.rt}</p>}
        </form>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
          <h4 className="ds-overline">Reconciliation</h4>
          {kv(stockRows)}{kv(cashRows)}
          <p className={msg.tone == 'muted' ? 'app-hint' : `ds-text-${msg.tone}`} style={{ margin: 0 }}><b>{msg.text}</b></p>
        </div>
      </div>
      <h4 className="ds-overline" style={{ margin: 'var(--space-5) 0 var(--space-2)' }}>Sales bills linked to this entry</h4>
      <DataTable rows={r.bl} empty={`No bills linked yet. The sales person must pick this entry (${o.no}) on the bill.`} columns={[
        { key: 'no', header: 'Bill' }, { key: 'c', header: 'Customer', render: b => custName(D, b.cust) },
        { key: 'cr', header: 'Crates', num: true, render: b => fm(b.cr) }, { key: 'gw', header: 'Gross kg', num: true, render: b => fm(b.rows.reduce((x, y) => x + (+y.gw || 0), 0)) },
        { key: 'kg', header: 'Net kg', num: true, render: b => fm(b.kg) }, { key: 'am', header: 'Amount', num: true, render: b => fm(b.billed) },
        { key: 'pd', header: 'Cash received', num: true, render: b => fm(b.paid) },
      ]} />
    </Card>
  );
}

export function OutwardRegister({ embedded }) {
  const { D, commit } = useStore();
  const { U, L, run } = useApp();
  const [openId, setOpenId] = useState('');
  const [date, setDate] = useState('');
  const [status, setStatus] = useState('all');
  const t = ld();
  const all = outwardRows(D), count = k => all.filter(x => statusKey(x.o, x.r) == k).length;
  const rows = outwardRows(D, { date, status }).slice(0, 120);
  const unlinked = D.bills.filter(b => b.date == t && !b.out).length;
  const op = D.out.find(o => o.id == openId);
  const routes = (D.cfg.routes || []).map(r => ({ value: r.id, label: r.name }));
  const create = e => { e.preventDefault(); const f = e.currentTarget; if (run(addOutward(D, U, formValues(f)))) f.reset(); };
  const openPanel = id => { setOpenId(id); setTimeout(() => document.getElementById('outward-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0); };
  const dash = (o, v) => o.rdone ? fm(v) : '—';
  const bad = (cond, v) => <span className={cond ? 'ds-text-danger' : undefined}>{v}</span>;

  return (
    <div className="app-section">
      {!embedded && <><TripDatalists /><ProductDatalists /></>}
      <Datalist id="dl-out-vno" values={[...new Set([...D.out.map(o => o.vno), ...D.trip.map(x => x.vno)].filter(Boolean))]} />
      <Datalist id="dl-out-sales" values={[...new Set([...employeeNames(D, 'Sales Person'), ...D.out.map(o => o.sales)])]} />
      <Grid variant="stats">
        <StatCard label="Awaiting returns" value={count('awaiting')} icon="clock" tone="warning" onClick={() => setStatus('awaiting')} />
        <StatCard label="Pending approval" value={count('pending')} icon="check" tone="brand" onClick={() => setStatus('pending')} />
        <StatCard label="Mismatches" value={count('mismatch')} icon="alert" tone="danger" onClick={() => setStatus('mismatch')} />
        <StatCard label="Approved" value={count('approved')} icon="register" tone="success" onClick={() => setStatus('approved')} />
      </Grid>
      {unlinked > 0 && <Card tone="warning"><b className="ds-text-warning">{unlinked} bill(s) today are not linked to an outward entry.</b> <span className="ds-muted">They will not count in any reconciliation.</span></Card>}
      <Card title="Outward invoice — start of day">
        <form onSubmit={create}>
          <Grid variant="form">
            <TextField name="date" label="Date" type="date" defaultValue={t} />
            <Field label="Route"><Select name="route" placeholder="— select —" options={routes} /></Field>
            <TextField name="type" label="Product type" list="dl-ptype" placeholder="Banana, Papaya…" />
            <TextField id="out-name" name="name" label="Product name" list="dl-pname" placeholder="Small Banana…" />
            <TextField id="out-vno" name="vno" label="Vehicle number" list="dl-out-vno" />
            <TextField id="out-sales" name="sales" label="Sales person" list="dl-out-sales" />
            <TextField name="driver" label="Driver (optional)" list="dl-driver" />
            <TextField id="out-lc" name="lc" label="Loaded crates" type="number" />
            <TextField name="lg" label="Loaded gross kg" type="number" step="any" />
            <TextField name="cih" label="Cash in hand to salesman (₹)" type="number" step="any" />
            <TextField name="note" label="Remarks" />
          </Grid>
          <Button type="submit" variant="primary" icon="plus" style={{ marginTop: 'var(--space-3)' }}>{L('createOut')}</Button>
        </form>
      </Card>
      {op && <Panel o={op} onClose={() => setOpenId('')} />}
      <Card flush title="Outward register" actions={<>
        <Input type="date" aria-label="Filter by date" value={date} onChange={e => setDate(e.target.value)} />
        <Select aria-label="Filter by status" value={status} onChange={e => setStatus(e.target.value)} options={STATUS_FILTERS.map(([value, label]) => ({ value, label }))} />
        {date && <Button variant="ghost" onClick={() => setDate('')}>Clear date</Button>}
        <Field inline label="Weight tolerance (kg)"><Input type="number" step="any" defaultValue={TOL(D.cfg)} onChange={e => { D.cfg.tol = +e.target.value || 0; commit(['cfg']); }} /></Field>
        <Field inline label="Cash tolerance (₹)"><Input type="number" step="any" defaultValue={CTOL(D.cfg)} onChange={e => { D.cfg.ctol = +e.target.value || 0; commit(['cfg']); }} /></Field>
      </>}>
        <DataTable rows={rows} rowKey={x => x.o.id} rowTone={x => statusKey(x.o, x.r) == 'mismatch' ? 'danger' : undefined} empty="No outward entries yet" columns={[
          { key: 'no', header: 'Entry', render: ({ o }) => <b>{o.no}</b> }, { key: 'd', header: 'Date', render: ({ o }) => o.date },
          { key: 'rt', header: 'Route', render: ({ o }) => routeName(D.cfg, o.route) || '—' }, { key: 'p', header: 'Product', render: ({ o }) => prodName(D, o.prod) },
          { key: 'v', header: 'Vehicle', render: ({ o }) => o.vno }, { key: 's', header: 'Sales person', render: ({ o }) => o.sales },
          { key: 'lc', header: 'Loaded cr', num: true, render: ({ o }) => fm(o.lc) }, { key: 'lg', header: 'Loaded kg', num: true, render: ({ o }) => fm(o.lg) },
          { key: 'rc', header: 'Returned cr', num: true, render: ({ o }) => dash(o, o.rc) }, { key: 'rg', header: 'Returned kg', num: true, render: ({ o }) => dash(o, o.rg) },
          { key: 'dmg', header: 'Damage', num: true, render: ({ o }) => dash(o, o.dmg) },
          { key: 'sc', header: 'Sold cr', num: true, render: ({ r }) => fm(r.sc) }, { key: 'sg', header: 'Sold kg', num: true, render: ({ r }) => fm(r.sg) },
          { key: 'dc', header: 'Diff cr', num: true, render: ({ o, r }) => bad(o.rdone && r.dc, dash(o, r.dc)) },
          { key: 'dg', header: 'Diff kg', num: true, render: ({ o, r }) => bad(o.rdone && Math.abs(r.dg) > TOL(D.cfg), dash(o, r.dg)) },
          { key: 'cih', header: 'Cash given', num: true, render: ({ o }) => fm(o.cih) }, { key: 'cc', header: 'Cash reported', num: true, render: ({ o }) => dash(o, o.ccol) },
          { key: 'col', header: 'Cash per bills', num: true, render: ({ o, r }) => bad(o.rdone && !r.ccok, fm(r.col)) },
          { key: 'cr', header: 'Cash returned', num: true, render: ({ o }) => dash(o, o.cret) },
          { key: 'dm', header: 'Cash diff', num: true, render: ({ o, r }) => bad(o.rdone && !r.cok, dash(o, r.dm)) },
          { key: 'st', header: 'Status', render: ({ o, r }) => <Badges o={o} r={r} /> },
          { key: 'a', header: '', actions: true, render: ({ o }) => <>
            <Button size="sm" onClick={() => openPanel(o.id)}>{o.rdone ? L('review') : L('updRet')}</Button>
            <ConfirmButton label={`Delete ${o.no}`} onConfirm={() => { commit(deleteOutward(D, o.id)); if (openId == o.id) setOpenId(''); }} />
          </> },
        ]} />
      </Card>
    </div>
  );
}
