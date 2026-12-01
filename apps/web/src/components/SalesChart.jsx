/* Dashboard sales chart (v8 bars, legend, chartMeta, cnt). Inline SVG, one shared y-scale. */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Badge, Card, Segmented, Select } from '@auralx/design-system';
import { series, segKeys, ma3, trend, chartCfg, routeColor, routeLabel, UNITS, fm, fm2 } from '../domain/index.js';
import { useStore } from '../data/store.js';
import { useScoped } from '../app/useScoped.js';

/** Width of an element in CSS px, kept up to date. The chart is drawn at this width so its text is never scaled down. */
const useWidth = () => {
  const ref = useRef(), [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const read = () => setW(Math.round(el.getBoundingClientRect().width));
    read();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(read) : null;
    ro && ro.observe(el);
    addEventListener('resize', read);
    return () => { ro && ro.disconnect(); removeEventListener('resize', read); };
  }, []);
  return [ref, w];
};

function Bars({ o, mode, W }) {
  const { D } = useStore();
  const n = o.length, w = W / n, rm = mode == 'route', ks = segKeys(D, o), f = chartCfg(D.cfg);
  const mt = ma3(o.map(x => x.s)), mk = ks.map(k => ma3(o.map(x => x.br[k] || 0)));
  const mx = Math.max(1, ...(rm ? [...o.flatMap(x => ks.map(k => x.br[k] || 0)), ...mk.flat()] : o.map(x => x.s)));
  const B0 = 186, MH = 110, py = v => B0 - v / mx * MH, px = i => i * w + w / 2, st = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(W / 64))));   // about one label per 64px
  const col = k => routeColor(D.cfg, k);
  const lab = (x, i) => (n - 1 - i) % st ? null : <text x={px(i)} y={B0 + 17} fontSize="12" textAnchor="middle" fill="var(--color-text-secondary)">{x.l}</text>;
  const amt = (v, x0, y0, rot) => v > 0 && (rot
    ? <text transform={`translate(${x0 + 3} ${y0 - 4}) rotate(-90)`} fontSize="12" fill="var(--color-text-primary)" stroke="var(--color-bg-surface)" strokeWidth="3" paintOrder="stroke">{fm(v)}</text>
    : <text x={x0} y={y0 - 4} fontSize="12" textAnchor="middle" fill="var(--color-text-primary)" stroke="var(--color-bg-surface)" strokeWidth="3" paintOrder="stroke">{fm(v)}</text>);

  return (
    <svg viewBox={`0 0 ${W} 212`} width={W} height="212" role="img" aria-label="Sales chart">
      {[0, .5, 1].map(q => <line key={q} x1="0" x2={W} y1={B0 - MH * q} y2={B0 - MH * q} stroke="var(--color-border)" strokeDasharray="3 4" />)}
      {o.map((x, i) => {
        if (rm) {
          const bw = (w - 8) / Math.max(ks.length, 1);
          return <g key={i}>{ks.map((k, j) => {
            const t = Math.max(x.br[k] || 0, 0), c = Math.min(Math.max(x.bc[k] || 0, 0), t), r = t - c, hr = r / mx * MH, hc = c / mx * MH, xx = i * w + 4 + j * bw, bwd = Math.max(bw - 1, 1);
            const tip = `${x.l} · ${routeLabel(D.cfg, k)}: sales ₹${fm2(t)} · received ₹${fm2(r)} · balance to collect ₹${fm2(c)}`;
            return <g key={k}>
              {hr > 0 && <rect x={xx} y={B0 - hr} width={bwd} height={hr} fill={col(k)} rx="1.5"><title>{tip}</title></rect>}
              {hc > 0 && <rect x={xx} y={B0 - hr - hc} width={bwd} height={hc} fill={col(k)} fillOpacity=".35" rx="1.5"><title>{tip}</title></rect>}
              {amt(t, xx + bwd / 2 - 1, B0 - hr - hc, true)}
            </g>;
          })}{lab(x, i)}</g>;
        }
        let y0 = B0;
        const segs = [['Received with bills', x.recv, f.recv], ['Credit given', x.credit, f.credit]].filter(g => g[1] > 0).map(g => {
          const h = g[1] / mx * MH; y0 -= h;
          return <rect key={g[0]} x={i * w + 5} y={y0} width={w - 10} height={h} fill={g[2]} rx="2"><title>{`${x.l} · ${g[0]}: ₹${fm2(g[1])}`}</title></rect>;
        });
        return <g key={i}>{segs}
          <rect x={i * w + 5} y={B0 - MH} width={w - 10} height={MH} fill="transparent"><title>{`${x.l}: sales ₹${fm2(x.s)} · received with bills ₹${fm2(x.recv)} · credit ₹${fm2(x.credit)} · total collected incl. old balances ₹${fm2(x.coll)}`}</title></rect>
          {lab(x, i)}{amt(x.s, px(i), y0, w < 80)}</g>;
      })}
      {rm ? ks.map((k, j) => <polyline key={k} points={mk[j].map((v, i) => px(i) + ',' + py(v)).join(' ')} fill="none" stroke={col(k)} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />)
        : <>
          <polyline points={mt.map((v, i) => px(i) + ',' + py(v)).join(' ')} fill="none" stroke="var(--color-text-primary)" strokeOpacity=".7" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          {mt.map((v, i) => <circle key={i} cx={px(i)} cy={py(v)} r="3" fill="var(--color-bg-surface)" stroke="var(--color-text-primary)" strokeOpacity=".8" strokeWidth="1.6"><title>{`Trend ${o[i].l}: ₹${fm2(v)}`}</title></circle>)}
        </>}
    </svg>
  );
}

function Legend({ o, mode, unit }) {
  const { D } = useStore();
  const ks = segKeys(D, o), sum = g => o.reduce((a, x) => a + g(x), 0), f = chartCfg(D.cfg);
  const Item = ({ color, name, lines, line }) => (
    <div className="chart__item">
      <i className={line ? 'chart__swatch chart__swatch--line' : 'chart__swatch'} style={line ? undefined : { background: color }} />
      <div><b>{name}</b>{lines.map((l, i) => <small key={i}>{l}</small>)}</div>
    </div>
  );
  const head = <h3 className="ds-overline" style={{ marginBottom: 'var(--space-2)' }}>{mode == 'route' ? 'Routes' : 'Collection'} · last {o.length} {unit}</h3>;
  if (mode == 'route') return <>{head}
    {ks.map(k => {
      const s = sum(x => x.br[k] || 0), c = sum(x => Math.min(Math.max(x.bc[k] || 0, 0), Math.max(x.br[k] || 0, 0)));
      return <Item key={k} color={routeColor(D.cfg, k)} name={routeLabel(D.cfg, k)} lines={[<>Sales <b>₹{fm2(s)}</b></>, <>Received <b>₹{fm2(s - c)}</b></>, <>To collect <b>₹{fm2(c)}</b></>]} />;
    })}
    <div className="chart__item chart__total"><b>Total sales ₹{fm2(sum(x => x.s))}</b></div>
    <p className="app-hint">Solid part = received. Lighter top = balance to collect. Lines = 3-period trend per route.</p>
  </>;
  return <>{head}
    <Item color={f.recv} name="Received with bills" lines={[<b key="r">₹{fm2(sum(x => x.recv))}</b>]} />
    <Item color={f.credit} name="Credit given" lines={[<b key="c">₹{fm2(sum(x => x.credit))}</b>]} />
    <Item line name="Trend" lines={['3-period average of all sales']} />
    <div className="chart__item chart__total"><div><b>Total sales ₹{fm2(sum(x => x.s))}</b><small>Collected incl. old balances ₹{fm2(sum(x => x.coll))}</small></div></div>
  </>;
}

export function SalesChart({ section }) {
  const { D, commit } = useStore();
  const { view: sv } = useScoped();
  const [ch, setCh] = useState('d');
  const [mode, setMode] = useState('route');
  const [plot, plotW] = useWidth();
  const o = series(sv, ch), unit = UNITS[ch], cur = chartCfg(D.cfg)[unit];
  const counts = [...new Set([...({ d: [7, 14, 21, 30, 45, 60], w: [4, 8, 12, 26], m: [3, 6, 12] }[ch]), cur])].sort((a, b) => a - b);
  const t = trend(o), per = { d: 'day', w: 'week', m: 'month' }[ch];
  const setCount = v => { D.cfg.chart = { ...chartCfg(D.cfg), [unit]: +v }; commit(['cfg']); };
  return (
    <Card title="Sales chart" subtitle={`Last ${cur} ${unit}`} {...section} actions={<>
      <Segmented label="Period" value={ch} onChange={setCh} items={[{ value: 'd', label: 'Daily' }, { value: 'w', label: 'Weekly' }, { value: 'm', label: 'Monthly' }]} />
      <Select aria-label={`How many ${unit} to show`} value={cur} onChange={e => setCount(e.target.value)} options={counts.map(n => ({ value: n, label: `${n} ${unit}` }))} />
      <Segmented label="Chart mode" value={mode} onChange={setMode} items={[{ value: 'route', label: 'By route' }, { value: 'recv', label: 'Sales vs received' }]} />
    </>}>
      <div className="ds-toolbar" style={{ marginBottom: 'var(--space-2)' }}>
        {t.mean > 0 && <Badge tone={t.dir == 'up' ? 'success' : t.dir == 'down' ? 'danger' : 'warning'}>
          {t.dir == 'up' ? '▲ Rising' : t.dir == 'down' ? '▼ Falling' : '► Steady'} · {t.pct > 0 ? '+' : ''}{t.pct.toFixed(1)}% per {per} (all sales)</Badge>}
        {t.prev > 0 && <span className="app-hint">Latest vs previous: <b className={t.last >= t.prev ? 'ds-text-success' : 'ds-text-danger'}>{t.last >= t.prev ? '+' : ''}{Math.round((t.last - t.prev) / t.prev * 100)}%</b></span>}
      </div>
      <div className="chart">
        <div className="chart__plot" ref={plot}><Bars o={o} mode={mode} W={Math.max(260, plotW || 600)} /></div>
        <div className="chart__legend"><Legend o={o} mode={mode} unit={unit} /></div>
      </div>
    </Card>
  );
}
