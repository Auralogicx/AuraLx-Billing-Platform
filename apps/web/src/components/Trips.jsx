/* Transport details: the four-section trip form (vehicle, expenses, employee advances, summary) and trip tables. */
import { useState } from 'react';
import { Card, DataTable, ConfirmButton, Button, Grid, TextField, Field, Select, Input } from '@auralx/design-system';
import {
  productTypes, EXPENSE_FIELDS, tripExpense, tripAdvances, tripBalance, tripSummary, tripPeople, tripHelpers, blankAdvance, nowLocal,
  fmtDateTime, tripSuggestions, employeeNames, listTrips, fm, custName,
} from '../domain/index.js';
import { useStore } from '../data/store.js';
import { useApp } from '../app/AppContext.js';
import { Datalist } from './common.jsx';

/** Suggestion lists used by trip forms. */
export function TripDatalists() {
  const { D } = useStore();
  return <>
    <Datalist id="dl-vtype" values={tripSuggestions(D, 'vtype', ['Truck', 'Tempo', 'Pickup', 'Auto'])} />
    <Datalist id="dl-vno" values={tripSuggestions(D, 'vno')} />
    <Datalist id="dl-driver" values={tripSuggestions(D, 'driver', employeeNames(D, 'Driver'))} />
    <Datalist id="dl-sales" values={tripSuggestions(D, 'sales', employeeNames(D, 'Sales Person'))} />
    <Datalist id="dl-helper" values={[...new Set([...D.emp.map(e => e.name), ...D.trip.flatMap(t => t.helpers || [])].filter(Boolean))]} />
  </>;
}

/** Product type / name and supplier suggestion lists. */
export function ProductDatalists() {
  const { D } = useStore();
  return <>
    <Datalist id="dl-ptype" values={productTypes(D)} />
    <Datalist id="dl-pname" values={D.prod.map(p => p.name)} />
    <Datalist id="dl-sup" values={D.sup.map(s => s.name)} />
  </>;
}

const money = v => '₹' + fm(Math.abs(v));
/** +₹120 / −₹80 / ₹0 */
const signed = v => (v > 0 ? '+' : v < 0 ? '−' : '') + money(v);

/** Boxed section of the trip form; `collapsible` turns the heading into a disclosure button. */
function Section({ id, title, note, summary, collapsible, open, onToggle, children }) {
  return (
    <section className="trip-section" aria-labelledby={id}>
      <h3 className="trip-section__title" id={id}>
        {collapsible
          ? <button type="button" className="trip-section__toggle" aria-expanded={open} onClick={() => onToggle(!open)}>
            <span aria-hidden="true" className="trip-section__chev">{open ? '▾' : '▸'}</span>{title}{!open && summary && <span className="trip-section__summary">{summary}</span>}
          </button>
          : title}
      </h3>
      {note && <p className="app-hint trip-section__note">{note}</p>}
      {(!collapsible || open) && children}
    </section>
  );
}

/** Trip expense summary: cash given, each expense, balance (+ left / − overspent) and advances. */
export function TripSummary({ trip }) {
  const { D } = useStore();
  const s = tripSummary(trip, D.cfg);
  const tone = s.balance < 0 ? 'ds-text-danger' : s.balance > 0 ? 'ds-text-success' : undefined;
  return (
    <dl className="trip-summary" aria-label="Trip expense summary">
      <div><dt>Trip expense cash</dt><dd>{money(s.cash)}</dd></div>
      {s.lines.map(x => <div key={x.k}><dt>{x.label}</dt><dd>− {money(x.amt)}</dd></div>)}
      <div className="trip-summary__total"><dt>Total trip expenses</dt><dd>{money(s.expense)}</dd></div>
      <div className="trip-summary__total"><dt>Balance cash ({s.status == 'overspent' ? 'overspent' : s.status == 'unspent' ? 'to return' : 'nothing left'})</dt><dd className={tone} data-testid="trip-balance"><b>{signed(s.balance)}</b></dd></div>
      <div><dt>Employee advances given on the trip</dt><dd>{money(s.advances)}</dd></div>
    </dl>
  );
}

/**
 * Transport details (controlled). `value` is the form state from blankTrip(); `onChange` receives the new state.
 * Section 1 vehicle details, 2 trip expenses, 3 employee advances during the trip (collapsed), 4 expense summary.
 */
export function TripFields({ value: t, onChange }) {
  const [advOpen, setAdvOpen] = useState(false);
  const set = patch => onChange({ ...t, ...patch });
  const txt = (k, label, props = {}) => <TextField id={'trip-' + k} label={label} value={t[k] ?? ''} onChange={e => set({ [k]: e.target.value })} {...props} />;
  const helpers = t.helpers?.length ? t.helpers : [''];
  const setHelper = (i, v) => set({ helpers: helpers.map((h, j) => j == i ? v : h) });
  const advs = t.advs || [], people = tripPeople(t);
  const setAdv = (i, patch) => set({ advs: advs.map((a, j) => j == i ? { ...a, ...patch } : a) });
  const advTotal = tripAdvances({ advs });
  return (
    <div className="trip-fields">
      <TripDatalists />
      <Section id="trip-s1" title="1. Vehicle details">
        <Grid variant="form">
          {txt('vtype', 'Vehicle type', { list: 'dl-vtype', placeholder: 'Truck, Tempo…' })}
          {txt('vno', 'Vehicle number', { list: 'dl-vno' })}
          {txt('dep', 'Departed date & time', { type: 'datetime-local' })}
          {txt('arr', 'Stock arrival date & time', { type: 'datetime-local' })}
          {txt('driver', 'Driver name', { list: 'dl-driver' })}
          {txt('sales', 'Sales representative', { list: 'dl-sales' })}
          {txt('cash', 'Trip expense cash', { type: 'number', step: 'any', min: 0, hint: 'Cash in Hand for Trip Expenses' })}
        </Grid>
        <fieldset className="trip-helpers">
          <legend>Helper / labour names</legend>
          {helpers.map((h, i) => (
            <div key={i} className="ds-toolbar">
              <Input aria-label={`Helper ${i + 1} name`} list="dl-helper" value={h} onChange={e => setHelper(i, e.target.value)} placeholder="Helper name" />
              {helpers.length > 1 && <Button size="sm" variant="ghost" icon="x" label={`Remove helper ${i + 1}`} onClick={() => set({ helpers: helpers.filter((_, j) => j != i) })} />}
            </div>
          ))}
          <Button size="sm" icon="plus" onClick={() => set({ helpers: [...helpers, ''] })}>Add helper</Button>
        </fieldset>
      </Section>

      <Section id="trip-s2" title="2. Transport / trip expenses" note="These are deducted from the trip expense cash in the summary below.">
        <Grid variant="form">
          {EXPENSE_FIELDS.map(([k, l]) => txt(k, l, { type: 'number', step: 'any', min: 0 }))}
          {txt('comments', 'Comments')}
        </Grid>
      </Section>

      <Section id="trip-s3" title="3. Employee advance payment during trip" collapsible open={advOpen} onToggle={setAdvOpen}
        summary={advs.length ? `${advs.length} advance${advs.length > 1 ? 's' : ''} · ${money(advTotal)}` : 'none'}>
        {advs.map((a, i) => (
          <div key={i} className="trip-adv">
            <Field label="Employee">
              <Select aria-label={`Advance ${i + 1} employee`} value={a.emp} onChange={e => setAdv(i, { emp: e.target.value })} placeholder="— select —" options={people.map(p => ({ value: p, label: p }))} />
            </Field>
            <TextField label="Amount" type="number" step="any" min={0} value={a.amt} onChange={e => setAdv(i, { amt: e.target.value })} />
            <TextField label="Date & time" type="datetime-local" value={a.at} onChange={e => setAdv(i, { at: e.target.value })} />
            <TextField label="Comments" value={a.note} onChange={e => setAdv(i, { note: e.target.value })} />
            <Button size="sm" variant="ghost" icon="x" label={`Remove advance ${i + 1}`} onClick={() => set({ advs: advs.filter((_, j) => j != i) })} />
          </div>
        ))}
        {!people.length && <p className="app-hint">Enter the driver, sales representative or helper names in section 1 to choose an employee here.</p>}
        <Button size="sm" icon="plus" onClick={() => set({ advs: [...advs, { ...blankAdvance(), at: nowLocal() }] })}>Add advance</Button>
        <p className="app-hint">Advances are recovered from the employee's salary on pay day (Employees → Monthly payroll).</p>
      </Section>

      <Section id="trip-s4" title="4. Trip expense summary"><TripSummary trip={t} /></Section>
    </div>
  );
}

/** Trip columns appended to the inward and outward registers. */
export const tripColumns = (getTrip, cfg) => [
  { key: 'tv', header: 'Vehicle', render: r => { const t = getTrip(r); return t ? <>{t.vtype}<br /><small className="ds-muted">{t.vno}</small></> : ''; } },
  { key: 'td', header: 'Driver', render: r => getTrip(r)?.driver || '' },
  { key: 'ts', header: 'Sales rep.', render: r => getTrip(r)?.sales || '' },
  { key: 'th', header: 'Helpers', render: r => { const t = getTrip(r); return t ? tripHelpers(t).join(', ') : ''; } },
  { key: 'tdep', header: 'Departed', render: r => fmtDateTime(getTrip(r)?.dep) },
  { key: 'tarr', header: 'Arrived', render: r => fmtDateTime(getTrip(r)?.arr) },
  { key: 'tcash', header: 'Trip cash', num: true, render: r => { const t = getTrip(r); return t ? fm(t.cash) : ''; } },
  { key: 'texp', header: 'Trip exp.', num: true, render: r => { const t = getTrip(r); return t ? fm(tripExpense(t, cfg)) : ''; } },
  { key: 'tbal', header: 'Cash balance', num: true, render: r => { const t = getTrip(r); if (!t) return ''; const b = tripBalance(t, cfg); return <span className={b < 0 ? 'ds-text-danger' : undefined}>{signed(b).replace('₹', '')}</span>; } },
  { key: 'tadv', header: 'Advances', num: true, render: r => { const t = getTrip(r); return t ? fm(tripAdvances(t)) : ''; } },
];

/** dir: 'in' | 'out' | undefined (all). unlinked: only trips not linked to an entry. */
export function TripTable({ dir, unlinked, title }) {
  const { D, commit } = useStore();
  const { full } = useApp();
  const L = listTrips(D, dir, unlinked).slice(0, 80);
  const ref = t => { const b = D.bills.find(b => b.id == t.link); return b ? 'Bill #' + b.no + ' · ' + custName(D, b.cust) : (t.dir == 'out' && D.out.find(o => o.id == t.link)?.no) || t.ref || ''; };
  const cols = [
    !dir && { key: 'dir', header: 'Type', render: t => t.dir == 'in' ? 'Inward' : 'Outward' },
    ...tripColumns(t => t, D.cfg).filter(c => !['tbal', 'tadv', 'tcash', 'texp'].includes(c.key)),
    ...EXPENSE_FIELDS.map(([k, l]) => ({ key: k, header: l.replace('Trip ', '').replace(' charges', '').replace('Other miscellaneous', 'Misc.').replace('Loading & unloading', 'Load / unload'), num: true, total: L.reduce((a, t) => a + (+t[k] || 0), 0), render: t => fm(t[k]) })),
    { key: 'cash', header: 'Trip cash', num: true, total: L.reduce((a, t) => a + (+t.cash || 0), 0), render: t => fm(t.cash) },
    { key: 'exp', header: 'Expense', num: true, total: L.reduce((a, t) => a + tripExpense(t, D.cfg), 0), render: t => <b>{fm(tripExpense(t, D.cfg))}</b> },
    { key: 'bal', header: 'Cash balance', num: true, total: L.reduce((a, t) => a + tripBalance(t, D.cfg), 0), render: t => <span className={tripBalance(t, D.cfg) < 0 ? 'ds-text-danger' : undefined}>{fm(tripBalance(t, D.cfg))}</span> },
    { key: 'adv', header: 'Advances', num: true, total: L.reduce((a, t) => a + tripAdvances(t), 0), render: t => fm(tripAdvances(t)) },
    { key: 'ref', header: 'Ref', render: ref },
    { key: 'x', header: '', actions: true, render: t => full && <ConfirmButton onConfirm={() => { D.trip = D.trip.filter(x => x.id != t.id); commit(['trip']); }} /> },
  ].filter(Boolean);
  const foot = cols.map((c, i) => i == 0 ? <b key="t">Total ({L.length})</b> : c.total !== undefined ? fm(c.total) : '');
  return (
    <Card title={title || (unlinked ? 'Other inward trips (not linked to an entry)' : dir == 'out' ? 'Outward trips' : 'Transport details')} flush>
      <DataTable columns={cols} rows={L} foot={foot} empty="No trips recorded yet" />
    </Card>
  );
}
