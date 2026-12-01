/* Settings → Formulas: every calculation the app makes can be changed here. Invalid formulas are refused, and Reset restores the default. */
import { useState } from 'react';
import { Card, Button, CommitInput, Badge } from '@auralx/design-system';
import { useStore } from '../data/store.js';
import { useApp } from '../app/AppContext.js';
import { FORMULAS, FORMULA_GROUPS, formulaExpr, isCustomFormula, setFormula, resetFormula, validateFormula, sampleResult, fm } from '../domain/index.js';

const show = (vars, sample) => vars.map(x => `${x.id} = ${fm(sample[x.id])}`).join(', ');

function Row({ f, err, onSave, onReset, custom, expr }) {
  const sampleVars = f.vars.map(x => ({ ...x }));
  return (
    <div className="formula-row">
      <div className="formula-row__head">
        <b>{f.label}</b> {custom && <Badge tone="info">Changed</Badge>}
        <code className="formula-row__id">{f.id}</code>
      </div>
      <div className="formula-row__edit">
        <CommitInput aria-label={`Formula for ${f.label}`} aria-invalid={!!err} value={expr} onCommit={onSave} />
        <Button size="sm" variant="ghost" disabled={!custom} onClick={onReset}>Reset</Button>
      </div>
      {err ? <p className="formula-row__err ds-text-danger" role="alert">{err}</p>
        : <p className="app-hint formula-row__hint">Example: {show(sampleVars, f.sample)} → <b>{fm(sampleResult(expr, f.id))}</b></p>}
      <p className="app-hint formula-row__vars">Names you can use: {f.vars.map(x => <span key={x.id}><code>{x.id}</code> {x.label}; </span>)}</p>
    </div>
  );
}

function BillFormulas() {
  const { D, commit } = useStore();
  const { toast } = useApp();
  const [errs, setErrs] = useState({});
  const ids = [...D.cfg.cols.map(c => c.id), ...D.cfg.foot.map(c => c.id)];
  const save = (x, part) => v => {
    const e = validateFormula(v, ids, { allowSum: true });
    setErrs(o => ({ ...o, [part + x.id]: e }));
    if (e) { toast(e); return; }
    x.f = v.trim(); commit(['cfg']); toast('Formula saved');
  };
  const rows = [['cols', 'Bill item columns', 'Calculated per row. Use column ids, for example nw*rt.'], ['foot', 'Bill totals', 'Use sum(column id) to total a column, for example sum(am).']];
  return <>
    {rows.map(([part, title, note]) => {
      const L = D.cfg[part].filter(x => x.t == 'f');
      return <Card key={part} title={title} subtitle={note}>
        {!L.length ? <p className="ds-muted">No calculated fields. Add one in General → bill layout.</p> : L.map(x => (
          <div key={x.id} className="formula-row">
            <div className="formula-row__head"><b>{x.label}</b> <code className="formula-row__id">{x.id}</code></div>
            <div className="formula-row__edit"><CommitInput aria-label={`Formula for ${x.label}`} aria-invalid={!!errs[part + x.id]} value={x.f} onCommit={save(x, part)} /></div>
            {errs[part + x.id] && <p className="formula-row__err ds-text-danger" role="alert">{errs[part + x.id]}</p>}
          </div>))}
      </Card>;
    })}
  </>;
}

export function SettingsFormulas() {
  const { D, commit } = useStore();
  const { toast } = useApp();
  const [errs, setErrs] = useState({});
  const save = f => v => {
    const r = setFormula(D.cfg, f.id, v);
    setErrs(o => ({ ...o, [f.id]: r.error || '' }));
    if (r.error) { toast(r.error); return; }
    commit(r.keys); toast(r.message);
  };
  return (
    <div className="app-section">
      <p className="app-hint">Every calculation can be changed here. Use <code>+ − * /</code>, brackets, <code>min(a, b)</code>, <code>max(a, b)</code>, <code>abs(a)</code> and the names listed under each formula. A formula that is not valid is not saved, and <b>Reset</b> brings back the default.</p>
      {FORMULA_GROUPS.map(g => (
        <Card key={g} title={g}>
          {FORMULAS.filter(f => f.group == g).map(f => (
            <Row key={f.id} f={f} err={errs[f.id]} expr={formulaExpr(D.cfg, f.id)} custom={isCustomFormula(D.cfg, f.id)} onSave={save(f)}
              onReset={() => { commit(resetFormula(D.cfg, f.id)); setErrs(o => ({ ...o, [f.id]: '' })); toast('Default restored'); }} />
          ))}
        </Card>
      ))}
      <BillFormulas />
    </div>
  );
}
