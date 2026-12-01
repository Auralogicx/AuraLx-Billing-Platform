/* Live component gallery: every design-system component rendered with the real CSS. Used as the Theme Studio preview. */
import { useState } from 'react';
import {
  Card, Grid, Button, ConfirmButton, LinkButton, TextField, SelectField, SearchInput, Badge, Segmented, Tabs, DataTable, KeyValueTable,
  StatCard, EmptyState, Modal, Toolbar, Icon, ICONS, useToast,
} from '@auralx/design-system';

export function ComponentGallery() {
  const toast = useToast();
  const [seg, setSeg] = useState('d'), [fold, setFold] = useState(false), [tile, setTile] = useState(false), [tab, setTab] = useState('a'), [modal, setModal] = useState(false);
  return (
    <div className="app-section" id="gallery">
      <Card title="Buttons">
        <Toolbar>
          <Button variant="primary" icon="check">Save bill</Button><Button icon="print">Print</Button><Button variant="ghost">Cancel</Button>
          <Button variant="danger">Delete</Button><Button size="sm">Small</Button><Button size="lg" variant="primary">Large</Button>
          <Button icon="plus" label="Add" /><ConfirmButton onConfirm={() => toast('Confirmed')} /><LinkButton icon="message" href="#/design-system">Link button</LinkButton>
          <Button disabled>Disabled</Button>
        </Toolbar>
      </Card>
      <Card title="Form controls">
        <Grid variant="form">
          <TextField label="Customer name" placeholder="e.g. Sridevi" /><TextField label="Amount received" type="number" hint="Up to the amount due" />
          <SelectField label="Route" placeholder="— select —" options={['Route 1', 'Route 2']} /><TextField label="Invalid" invalid defaultValue="Required" />
        </Grid>
        <div style={{ marginTop: 'var(--space-3)' }}><SearchInput placeholder="Search customer by name or phone" /></div>
      </Card>
      <Card title="Status, navigation and feedback">
        <Toolbar><Badge tone="success">Approved</Badge><Badge tone="warning">Due today</Badge><Badge tone="danger">Overdue 3d</Badge><Badge tone="info">Editing</Badge><Badge>No date</Badge></Toolbar>
        <Toolbar style={{ marginTop: 'var(--space-3)' }}>
          <Segmented label="Period" value={seg} onChange={setSeg} items={[{ value: 'd', label: 'Daily' }, { value: 'w', label: 'Weekly' }, { value: 'm', label: 'Monthly' }]} />
          <Button onClick={() => toast('Bill saved')}>Show toast</Button><Button onClick={() => setModal(true)}>Open dialog</Button>
        </Toolbar>
        <div style={{ marginTop: 'var(--space-3)' }}><Tabs label="Example" value={tab} onChange={setTab} items={[{ value: 'a', label: 'Overview' }, { value: 'b', label: 'Inward stock' }, { value: 'c', label: 'Outward stock' }]} /></div>
        <Modal open={modal} title="Receive payment · bill 1924" onClose={() => setModal(false)} footer={<><Button onClick={() => setModal(false)}>Cancel</Button><Button variant="primary">Save payment</Button></>}>
          <TextField label="Amount received" type="number" />
        </Modal>
      </Card>
      <Grid variant="stats">
        <StatCard label="Today" caption="Sat, 29 Nov 2026" icon="clock" value="₹48,250" meta="2,140 kg · 18 bills" trend={{ pct: 12.4, label: 'vs yesterday' }} progress={{ value: 0.64, label: 'Collected ₹31,000' }} onClick={() => toast('Drill-down')} linkLabel="View report ›" splitOpen={tile} onSplitToggle={setTile} split={[['Yet to collect', '₹17,250', 'warning'], ['Prev. bal collected', '₹6,400', 'success']]} />
        <StatCard label="Outstanding" caption="As of today" icon="cash" tone="danger" value="₹2,14,900" meta="27 customers to collect from" trend={{ pct: -5.2, label: 'vs last month' }} progress={{ value: 0.23, label: 'Overdue ₹49,300' }} splitLabel="This month" split={[['Yet to collect', '₹17,250', 'warning'], ['Prev. bal collected', '₹6,400', 'success']]} />
        <StatCard label="Pending approval" icon="check" tone="brand" value="3" />
        <StatCard label="Approved" icon="register" tone="success" value="12" />
      </Grid>
      <Card title="Collapsible card" collapsible open={fold} onToggle={setFold} summary="3 customers · ₹12,400">
        <p className="app-hint">Cards can start collapsed with a one-line summary. The header is a button, so it works with the keyboard and screen readers.</p>
      </Card>
      <Card flush title="Data table">
        <DataTable rows={[{ id: 1, no: '1924', c: 'SRIDEVI', kg: 230, am: 4600 }, { id: 2, no: '1925', c: 'K R S', kg: 100, am: 2500 }]} foot={['Total', '', '330', '7,100']}
          columns={[{ key: 'no', header: 'Bill' }, { key: 'c', header: 'Customer' }, { key: 'kg', header: 'Kg', num: true }, { key: 'am', header: 'Amount', num: true }]} />
      </Card>
      <Grid variant="2">
        <Card title="Key / value"><KeyValueTable rows={[['Opening balance', '₹0'], ['Total billed (4 bills)', '₹18,400'], [<b key="r">Remaining balance</b>, <b key="v">₹3,250</b>, 'danger']]} /></Card>
        <Card><EmptyState title="No bills yet" action={<Button variant="primary" icon="plus">New bill</Button>}>Bills you save appear here.</EmptyState></Card>
      </Grid>
      <Card title="Icons">
        <Toolbar>{Object.keys(ICONS).map(n => <span key={n} title={n} style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: 4, width: 76, fontSize: 'var(--font-size-xs)' }} className="ds-muted"><Icon name={n} size={20} />{n}</span>)}</Toolbar>
      </Card>
    </div>
  );
}
