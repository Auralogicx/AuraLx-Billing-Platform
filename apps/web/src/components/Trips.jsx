/* Transport details form block and trip tables (v8 tripFields, tripTable, tpc). */
import { useState } from 'react';
import { Card, DataTable, ConfirmButton, Grid, TextField } from '@auralx/design-system';
import { productTypes, TRIP_FIELDS, EXPENSE_KEYS, tripExpense, fmtDateTime, nowLocal, tripSuggestions, employeeNames, listTrips, fm, custName } from '../domain/index.js';
import { useStore } from '../data/store.js';
import { useApp } from '../app/AppContext.js';
import { Datalist } from './common.jsx';

/** Suggestion lists used by trip and outward forms. */
export function TripDatalists() {
  const { D } = useStore();
  return <>
    <Datalist id="dl-vtype" values={tripSuggestions(D, 'vtype', ['Truck', 'Tempo', 'Pickup', 'Auto'])} />
    <Datalist id="dl-vno" values={tripSuggestions(D, 'vno')} />
    <Datalist id="dl-driver" values={tripSuggestions(D, 'driver', employeeNames(D, 'Driver'))} />
    <Datalist id="dl-sales" values={tripSuggestions(D, 'sales', employeeNames(D, 'Sales Person'))} />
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

/** Transport fields inside a parent <form>. Field names are prefixed with `trip_`. */
export function TripFields() {
  const [exp, setExp] = useState(0);
  const onInput = e => {
    const f = e.currentTarget;
    setExp(EXPENSE_KEYS.reduce((a, k) => a + (+f.querySelector(`[name="trip_${k}"]`)?.value || 0), 0));
  };
  return (
    <div onInput={onInput}>
      <TripDatalists />
      <h4 className="ds-overline" style={{ margin: 'var(--space-4) 0 var(--space-2)' }}>Transport details</h4>
      <Grid variant="form">
        {TRIP_FIELDS.map(([k, l, props]) =>
          <TextField key={k} name={'trip_' + k} label={l} {...props} defaultValue={k == 'dep' ? nowLocal() : undefined} />)}
      </Grid>
      <p className="app-hint" style={{ marginTop: 'var(--space-2)' }}>Trip expense (food + fuel + bata): <b>₹{fm(exp)}</b> · advances are deducted in the employee ledger</p>
    </div>
  );
}

/** Pull trip_* values out of a form's values object. */
export const tripValues = v => Object.fromEntries(TRIP_FIELDS.map(([k]) => [k, v['trip_' + k] || '']));

/** Seven trip columns appended to the inward register (v8 tpc). */
export const tripColumns = getTrip => [
  { key: 'tv', header: 'Vehicle', render: r => { const t = getTrip(r); return t ? <>{t.vtype}<br /><small className="ds-muted">{t.vno}</small></> : ''; } },
  { key: 'td', header: 'Driver', render: r => getTrip(r)?.driver || '' },
  { key: 'ts', header: 'Sales person', render: r => getTrip(r)?.sales || '' },
  { key: 'tdep', header: 'Departed', render: r => fmtDateTime(getTrip(r)?.dep) },
  { key: 'tarr', header: 'Arrived', render: r => fmtDateTime(getTrip(r)?.arr) },
  { key: 'texp', header: 'Trip exp.', num: true, render: r => { const t = getTrip(r); return t ? fm(tripExpense(t)) : ''; } },
  { key: 'tadv', header: 'Advances', num: true, render: r => { const t = getTrip(r); return t ? fm((+t.dadv || 0) + (+t.sadv || 0)) : ''; } },
];

/** dir: 'in' | 'out' | undefined (all). unlinked: only trips not linked to an entry. */
export function TripTable({ dir, unlinked, title }) {
  const { D, commit } = useStore();
  const { full } = useApp();
  const L = listTrips(D, dir, unlinked).slice(0, 80);
  const s = k => L.reduce((a, t) => a + (+t[k] || 0), 0);
  const ref = t => { const b = D.bills.find(b => b.id == t.link); return b ? 'Bill #' + b.no + ' · ' + custName(D, b.cust) : t.ref || ''; };
  const cols = [
    !dir && { key: 'dir', header: 'Type', render: t => t.dir == 'in' ? 'Inward' : 'Outward' },
    { key: 'v', header: 'Vehicle', render: t => <>{t.vtype}<br /><small className="ds-muted">{t.vno}</small></> },
    { key: 'driver', header: 'Driver' }, { key: 'sales', header: 'Sales person' },
    { key: 'dep', header: 'Departed', render: t => fmtDateTime(t.dep) }, { key: 'arr', header: 'Arrived', render: t => fmtDateTime(t.arr) },
    ...['food', 'fuel', 'bata', 'dadv', 'sadv'].map((k, i) => ({ key: k, header: ['Food', 'Fuel', 'Bata', 'Driver adv.', 'Sales adv.'][i], num: true, render: t => fm(t[k]) })),
    { key: 'exp', header: 'Expense', num: true, render: t => <b>{fm(tripExpense(t))}</b> },
    { key: 'ref', header: 'Ref', render: ref },
    { key: 'x', header: '', actions: true, render: t => full && <ConfirmButton onConfirm={() => { D.trip = D.trip.filter(x => x.id != t.id); commit(['trip']); }} /> },
  ].filter(Boolean);
  const lead = dir ? 5 : 6;
  const foot = [<b key="t">Total ({L.length})</b>, ...Array(lead - 1).fill(''), fm(s('food')), fm(s('fuel')), fm(s('bata')), fm(s('dadv')), fm(s('sadv')), <b key="e">{fm(L.reduce((a, t) => a + tripExpense(t), 0))}</b>, '', ''];
  return (
    <Card title={title || (unlinked ? 'Other inward trips (not linked to an entry)' : dir == 'out' ? 'Outward trips' : 'Transport details')} flush>
      <DataTable columns={cols} rows={L} foot={foot} empty="No trips recorded yet" />
    </Card>
  );
}
