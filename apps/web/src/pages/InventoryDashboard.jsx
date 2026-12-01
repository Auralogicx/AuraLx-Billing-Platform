/* Inventory dashboard: stock on hand, inward and outward movement, supplier payables, crates, outward entries and trips. */
import { useMemo, useState } from 'react';
import { Grid, StatCard, Card, DataTable, Badge, Progress } from '@auralx/design-system';
import { useStore } from '../data/store.js';
import { useApp } from '../app/AppContext.js';
import { inventorySummary, pctChange, prodName, fm, shortDate } from '../domain/index.js';

/* Which tiles are expanded is remembered in this browser (collapsed by default, like the Sales tiles). */
const TILES = ['stock', 'in', 'out', 'pay'], TKEY = 'inv_tiles';
const loadTiles = () => { try { const o = JSON.parse(localStorage.getItem(TKEY) || '{}'); return Object.fromEntries(TILES.map(k => [k, !!o[k]])); } catch { return Object.fromEntries(TILES.map(k => [k, false])); } };

const TONE = { negative: 'danger', out: 'danger', low: 'warning' }, FLAG = { negative: 'Negative', out: 'Out of stock', low: 'Low stock' };

export function InventoryDashboard() {
  const { D, store } = useStore();
  const { go } = useApp();
  const v = useMemo(() => inventorySummary(D), [D, store.version]);
  const [tiles, setTiles] = useState(loadTiles);
  const fold = k => ({ splitToggleLabel: 'Product type details', splitOpen: tiles[k], onSplitToggle: o => setTiles(t => { const n = { ...t, [k]: o }; try { localStorage.setItem(TKEY, JSON.stringify(n)); } catch { /* storage blocked */ } return n; }) });
  const m = v.month, cmp = v.labels.month;
  const bt = v.byType;
  const alerts = v.negative.length + v.empty.length + v.lowProducts.length;
  const lowTypes = v.types.filter(x => x.status != 'ok').length, tileTone = v.types.some(x => x.status == 'negative' || x.status == 'out') ? 'danger' : lowTypes ? 'warning' : 'brand';
  const maxMove = Math.max(1, ...v.movement.map(x => Math.max(x.in, x.out)));
  return (
    <div className="app-section">
      <Grid variant="stats">
        <StatCard {...fold('stock')} label="Stock by product type" caption={`Available kg · As of ${shortDate()}`} icon="box" tone={tileTone} value={fm(v.onHand) + ' kg'}
          onClick={() => go('stock', 'overview')} linkLabel="View stock ›" trend={{ pct: null }}
          meta={lowTypes ? `${lowTypes} type${lowTypes == 1 ? '' : 's'} below the alert level` : 'All types above their alert level'}
          split={v.types.map(x => [x.type + (FLAG[x.status] ? ' · ' + FLAG[x.status] : ''), fm(x.avail) + ' kg', TONE[x.status], x.attention.length ? x.attention.map(i => `${prodName(D, i.p.id)}: ${fm(i.avail)} kg${i.status == 'low' ? ` (alert below ${fm(i.low)})` : ''}`).join(' · ') : undefined])} />
        <StatCard {...fold('in')} label="Inward this month" caption={`${m.in.n} purchase${m.in.n == 1 ? '' : 's'}`} icon="plus" tone="success" value={fm(m.in.kg) + ' kg'}
          onClick={() => go('stock', 'inward')} linkLabel="View inward ›" trend={{ pct: pctChange(m.in.kg, v.prev.in.kg), label: cmp }} meta={`${fm(m.in.cr)} crates · ₹${fm(m.in.amt)} purchased`}
          split={bt.inward.map(x => [x.type, fm(x.kg) + ' kg', undefined, x.n ? `${fm(x.cr)} crates · ₹${fm(x.amt)}` : undefined])} />
        <StatCard {...fold('out')} label="Outward this month" caption="Net weight on bills" icon="trend" tone="violet" value={fm(m.out) + ' kg'}
          onClick={() => go('stock', 'outward')} linkLabel="View outward ›" trend={{ pct: pctChange(m.out, v.prev.out), label: cmp }} meta={m.waste ? `${fm(m.waste)} kg wastage returned` : 'No wastage recorded'}
          split={bt.outward.map(x => [x.type, fm(x.kg) + ' kg', undefined, x.waste ? `${fm(x.waste)} kg wastage` : undefined])} />
        <StatCard {...fold('pay')} label="Payable to suppliers" caption={`${v.payables.length} supplier${v.payables.length == 1 ? '' : 's'} to pay`} icon="cash" tone={v.payable > 0 ? 'warning' : 'success'} value={'₹' + fm(v.payable)}
          onClick={() => go('stock', 'inward')} linkLabel="View suppliers ›" trend={{ pct: null }} meta={v.payable > 0 ? 'Balance owed on purchases' : 'All suppliers paid'}
          split={bt.payable.map(x => [x.type, '₹' + fm(x.amt), x.amt > 0 ? 'warning' : undefined])} />
      </Grid>

      {alerts > 0 && <Card tone="warning" title="Stock needing attention">
        <ul className="inv-alerts">
          {v.negative.map(x => <li key={x.p.id}><Badge tone="danger">Negative</Badge> {prodName(D, x.p.id)} is at {fm(x.avail)} kg. More has been sold than received; check the inward entries.</li>)}
          {v.lowProducts.map(x => <li key={x.p.id}><Badge tone="warning">Low stock</Badge> {prodName(D, x.p.id)} has {fm(x.avail)} kg, below its alert level of {fm(x.low)} kg.</li>)}
          {v.empty.map(x => <li key={x.p.id}><Badge tone="warning">Out of stock</Badge> {prodName(D, x.p.id)} has no stock left.</li>)}
        </ul>
      </Card>}

      <Card flush title="Stock by product" subtitle="Available = inward kg − sold net kg. The bar compares each product with the largest inward quantity.">
        <DataTable rows={v.products} rowKey={x => x.p.id} empty="No products yet" columns={[
          { key: 'n', header: 'Product', render: x => prodName(D, x.p.id) },
          { key: 'i', header: 'Inward kg', num: true, render: x => fm(x.in) }, { key: 'o', header: 'Outward kg', num: true, render: x => fm(x.out) },
          { key: 'a', header: 'Available kg', num: true, render: x => <b className={x.status == 'negative' || x.status == 'out' ? 'ds-text-danger' : x.status == 'low' ? 'ds-text-warning' : undefined}>{fm(x.avail)}</b> },
          { key: 'l', header: 'Alert below kg', num: true, render: x => x.low ? fm(x.low) : '—' },
          { key: 's', header: 'Level', render: x => <div className="inv-level"><Progress value={x.share} label={x.status == 'negative' ? 'Negative' : x.status == 'out' ? 'Out of stock' : x.status == 'low' ? 'Low stock' : 'In stock'} tone={x.status == 'ok' ? 'success' : x.status == 'low' ? 'warning' : 'danger'} /></div> },
        ]} />
      </Card>

      <div className="app-split">
        <Card flush title="Last 14 days: inward and outward" subtitle="Kilograms per day">
          <DataTable rows={v.movement.slice().reverse()} rowKey={x => x.d} columns={[
            { key: 'd', header: 'Date' },
            { key: 'i', header: 'Inward kg', num: true, render: x => <span className="inv-bar" style={{ '--w': x.in / maxMove, '--c': 'var(--color-chart-2)' }}>{fm(x.in)}</span> },
            { key: 'o', header: 'Outward kg', num: true, render: x => <span className="inv-bar" style={{ '--w': x.out / maxMove, '--c': 'var(--color-chart-5)' }}>{fm(x.out)}</span> },
          ]} />
        </Card>
        <div className="app-section">
          <Card flush title="Supplier payables" subtitle={`Total ₹${fm(v.payable)}`}>
            <DataTable rows={v.payables} rowKey={x => x.s.id} empty="No supplier balance to pay" columns={[
              { key: 's', header: 'Supplier', render: x => x.s.name }, { key: 'b', header: 'Balance', num: true, render: x => <b>₹{fm(x.bal)}</b> },
            ]} />
          </Card>
          <Card title="Trips this month">
            <p className="ds-muted" style={{ margin: 0 }}>{v.trips.n ? `${v.trips.n} trip${v.trips.n == 1 ? '' : 's'} · expenses ₹${fm(v.trips.expense)}` : 'No trips recorded this month'}
              {v.trips.overspent > 0 && <> · <span className="ds-text-danger">{v.trips.overspent} overspent the trip cash</span></>}</p>
          </Card>
        </div>
      </div>
    </div>
  );
}
