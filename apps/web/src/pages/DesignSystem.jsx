/*
 * Theme Studio (route #/design-system). Edit design tokens and see the whole app restyle live.
 * Edits are stored as overrides in cfg.theme ({ global, light, dark } maps of dotted token path -> value),
 * applied as one <style> element by App, saved with the rest of the config, and included in backups.
 * Export writes a full tokens.json (Tokens Studio / Figma format) so changes can be made permanent in code.
 */
import { useState } from 'react';
import baseTokens from '@auralx/design-system/tokens.json';
import {
  Card, Grid, Button, ConfirmButton, Badge, Segmented, Tabs, TabPanel, Input, Select, CommitInput, Toolbar, Field, EmptyState,
  flatten, valueMap, resolve, isRef, isHex, isSafeValue, generateScale, contrast, countOverrides, overridesToCss, applyOverrides, diffTokens,
  emptyOverrides, safeOverrides,
} from '@auralx/design-system';
import { useStore } from '../data/store.js';
import { useApp } from '../app/AppContext.js';
import { ComponentGallery } from '../components/ComponentGallery.jsx';
import { download } from '../components/common.jsx';

/* ---------- static lookups from the built-in tokens ---------- */
const BASE = Object.fromEntries(['global', 'light', 'dark'].map(s => [s, Object.fromEntries(flatten(baseTokens[s]).map(t => [t.path, t.value]))]));
const META = Object.fromEntries(['global', 'light', 'dark'].flatMap(s => flatten(baseTokens[s]).map(t => [s + ':' + t.path, t])));
const PRIMS = flatten(baseTokens.global).filter(t => t.path.startsWith('color.') && t.type === 'color');
const SCALES = [...new Set(PRIMS.map(t => t.path.split('.')[1]))].map(name => ({ name, steps: PRIMS.filter(t => t.path.split('.')[1] === name && t.path.split('.').length === 3) })).filter(s => s.steps.length > 1);
const SCALE_LABEL = { blue: 'Brand (blue)', slate: 'Neutrals (slate)', navy: 'Dark theme surfaces (navy)', charcoal: 'Title band and menu (charcoal)', green: 'Success (green)', amber: 'Warning (amber)', red: 'Danger (red)' };
const GENERATABLE = new Set(['blue', 'slate', 'green', 'amber', 'red', 'charcoal']);
const REF_BY_TYPE = {};
[...flatten(baseTokens.global), ...flatten(baseTokens.light)].filter(t => !t.path.startsWith('component.') && t.type !== 'color' && t.type !== 'fontFamilies')
  .forEach(t => (REF_BY_TYPE[t.type] ||= []).push(t.path));
const COMPONENTS = [...new Set(flatten(baseTokens.global).filter(t => t.path.startsWith('component.')).map(t => t.path.split('.')[1]))];
const hex6 = h => { h = String(h || '').trim(); return /^#[0-9a-f]{3}$/i.test(h) ? '#' + [...h.slice(1)].map(c => c + c).join('') : /^#[0-9a-f]{6}$/i.test(h) ? h : '#000000'; };
const cap = s => { const t = String(s).replace(/([A-Z])/g, ' $1').toLowerCase(); return t.charAt(0).toUpperCase() + t.slice(1); };

/* ---------- state hook ---------- */
function useTheme(mode) {
  const { D, commit } = useStore();
  const { toast } = useApp();
  const ov = D.cfg.theme ? safeOverrides(D.cfg.theme) : emptyOverrides();
  const map = valueMap(baseTokens, ov, mode);
  const write = next => { if (countOverrides(next)) D.cfg.theme = next; else delete D.cfg.theme; commit(['cfg']); };
  const set = (s, path, value) => {
    const cur = safeOverrides(D.cfg.theme);
    if (value === null || String(value) === String(BASE[s][path])) delete cur[s][path];
    else if (!isSafeValue(value)) return toast('That value is not allowed in a theme.');
    else cur[s][path] = String(value);
    write(cur);
  };
  const setMany = (s, entries) => {
    const cur = safeOverrides(D.cfg.theme);
    Object.entries(entries).forEach(([p, v]) => { if (String(v) === String(BASE[s][p])) delete cur[s][p]; else cur[s][p] = String(v); });
    write(cur);
  };
  const raw = (s, path) => ov[s][path] ?? BASE[s][path];
  return { D, ov, map, set, setMany, raw, changed: (s, p) => p in ov[s], reset: () => write(emptyOverrides()), count: countOverrides(ov), toast, write };
}

/* ---------- editors ---------- */
function Row({ label, hint, changed, onReset, children }) {
  return (
    <div className="tok-row">
      <div className="tok-row__label"><span>{label}</span>{hint && <small className="ds-muted">{hint}</small>}</div>
      <div className="tok-row__edit">{children}</div>
      <Button size="sm" variant="ghost" icon="x" label={`Reset ${label}`} disabled={!changed} style={{ visibility: changed ? 'visible' : 'hidden' }} onClick={onReset} />
    </div>
  );
}

const SEMANTIC = flatten(baseTokens.light).filter(t => t.path.startsWith('color.') && t.type === 'color' && !t.path.startsWith('color.chart'));
const ColorRefOptions = ({ semantic }) => <>
  <option value="__custom">Custom colour…</option>
  {semantic && <optgroup label="Theme colours">{SEMANTIC.map(t => <option key={t.path} value={`{${t.path}}`}>{t.path.replace('color.', '')}</option>)}</optgroup>}
  {SCALES.map(sc => <optgroup key={sc.name} label={SCALE_LABEL[sc.name] || sc.name}>{sc.steps.map(t => <option key={t.path} value={`{${t.path}}`}>{t.path.replace('color.', '')}</option>)}</optgroup>)}
  <optgroup label="Base">{PRIMS.filter(t => t.path.split('.').length === 2 || t.path.startsWith('color.ink')).map(t => <option key={t.path} value={`{${t.path}}`}>{t.path.replace('color.', '')}</option>)}</optgroup>
</>;

function ColorEditor({ T, set: s, path, label }) {
  const raw = T.raw(s, path), res = resolve(T.map, raw), ref = isRef(raw);
  return (
    <Row label={label || path.replace(/^component\./, '').replace(/^color\./, '')} hint={META[s + ':' + path]?.description} changed={T.changed(s, path)} onReset={() => T.set(s, path, null)}>
      <span className="tok-swatch" style={{ background: res || 'transparent' }} />
      <Select aria-label={`${path} reference`} value={ref ? raw : '__custom'} onChange={e => T.set(s, path, e.target.value === '__custom' ? hex6(res) : e.target.value)}><ColorRefOptions semantic={path.startsWith('component.')} /></Select>
      <Input type="color" aria-label={`${path} colour`} data-token={s + ':' + path} value={hex6(res)} disabled={!isHex(res)} onChange={e => T.set(s, path, e.target.value)} />
      <code>{res}</code>
    </Row>
  );
}

function ShapeEditor({ T, set: s, path, type }) {
  const raw = T.raw(s, path), ref = isRef(raw), res = resolve(T.map, raw), opts = REF_BY_TYPE[type] || [];
  return (
    <Row label={path.split('.').slice(2).map(cap).join(' ')} changed={T.changed(s, path)} onReset={() => T.set(s, path, null)}>
      <Select aria-label={`${path} reference`} value={ref ? raw : '__custom'} onChange={e => T.set(s, path, e.target.value === '__custom' ? res : e.target.value)}>
        <option value="__custom">Custom value…</option>
        {opts.map(p => <option key={p} value={`{${p}}`}>{p} · {resolve(T.map, `{${p}}`)}</option>)}
      </Select>
      {!ref ? <CommitInput aria-label={`${path} value`} value={raw} onCommit={v => T.set(s, path, v.trim())} style={{ width: 120 }} /> : <code>{res}</code>}
    </Row>
  );
}

/* ---------- tabs ---------- */
function ScaleEditor({ T, scale }) {
  const keys = scale.steps.map(t => t.path.split('.')[2]);
  const has500 = keys.includes('500');
  const cur500 = has500 ? resolve(T.map, T.raw('global', `color.${scale.name}.500`)) : '#888888';
  const [base, setBase] = useState('');
  const picked = hex6(base || cur500);
  const gen = generateScale(picked, keys.map(k => +k));
  return (
    <Card title={SCALE_LABEL[scale.name] || scale.name} subtitle={GENERATABLE.has(scale.name) ? 'Pick a base colour (step 500) and generate every shade, or edit single steps.' : 'Edit steps individually.'}
      actions={GENERATABLE.has(scale.name) && <>
        <Input type="color" aria-label={`${scale.name} base colour`} data-scale-base={scale.name} value={picked} onChange={e => setBase(e.target.value)} />
        <Button variant="primary" data-scale-apply={scale.name} onClick={() => { T.setMany('global', Object.fromEntries(keys.map(k => [`color.${scale.name}.${k}`, gen[k]]))); setBase(''); }}>Generate shades</Button>
      </>}>
      {GENERATABLE.has(scale.name) && base && <div className="scale scale--preview" aria-label="Preview of generated shades">{keys.map(k => <span key={k} style={{ background: gen[k] }} title={`${k}: ${gen[k]}`} />)}</div>}
      <div className="scale">
        {scale.steps.map(t => { const k = t.path.split('.')[2], v = resolve(T.map, T.raw('global', t.path)); return (
          <label key={t.path} className={'scale__step' + (T.changed('global', t.path) ? ' is-changed' : '')}>
            <input type="color" aria-label={`${scale.name} ${k}`} data-token={'global:' + t.path} value={hex6(v)} onChange={e => T.set('global', t.path, e.target.value)} />
            <b>{k}</b><small>{v}</small>
          </label>); })}
      </div>
    </Card>
  );
}

const PAIRS = [['color.text.primary', 'color.bg.surface', 'Body text'], ['color.text.secondary', 'color.bg.surface', 'Secondary text'], ['color.text.on-brand', 'color.brand.default', 'Primary button text'],
  ['color.brand.text', 'color.bg.surface', 'Links and active menu'], ['color.success.text', 'color.bg.surface', 'Success text'], ['color.warning.text', 'color.bg.surface', 'Warning text'], ['color.danger.text', 'color.bg.surface', 'Error text'],
  ['component.topbar.text', 'component.topbar.from', 'Title band text'], ['component.topbar.textMuted', 'component.topbar.from', 'Title band subtitle'], ['component.nav.text', 'component.sidebar.from', 'Menu item text'], ['component.nav.groupLabel', 'component.sidebar.from', 'Menu section names'],
  ['color.text.primary', 'component.canvas.to', 'Text on the page background'], ['color.text.secondary', 'component.canvas.to', 'Secondary text on the page background'],
  ['color.text.secondary', 'component.card.to', 'Secondary text on cards'], ['color.danger.text', 'component.card.to', 'Error text on cards']];

function Accessibility({ T }) {
  return (
    <Card title="Contrast check" subtitle="WCAG AA needs 4.5 : 1 for normal text. Updates as you edit.">
      <div className="a11y">
        {PAIRS.map(([fg, bg, name]) => {
          const f = resolve(T.map, T.map[fg]), b = resolve(T.map, T.map[bg]);
          const r = isHex(f) && isHex(b) ? contrast(f, b) : 0;
          return <div key={fg} className="a11y__row" data-contrast={fg.replace(/^color\./, '')}>
            <span className="a11y__sample" style={{ color: f, background: b }}>Aa</span><span>{name}</span><b>{r ? r + ' : 1' : '—'}</b>
            <Badge tone={r >= 4.5 ? 'success' : r >= 3 ? 'warning' : 'danger'}>{r >= 4.5 ? 'AA pass' : r >= 3 ? 'Large text only' : 'Fails'}</Badge>
          </div>;
        })}
      </div>
    </Card>
  );
}

function SemanticColours({ T, mode }) {
  const groups = {};
  flatten(baseTokens[mode]).filter(t => t.path.startsWith('color.') && t.type === 'color').forEach(t => (groups[t.path.split('.')[1]] ||= []).push(t));
  return <>
    <Accessibility T={T} />
    {Object.entries(groups).map(([g, list]) => (
      <Card key={g} title={cap(g)} subtitle={g == 'chart' ? 'Chart series colours' : undefined}>{list.map(t => <ColorEditor key={t.path} T={T} set={mode} path={t.path} label={t.path.split('.').slice(2).join(' ') || 'default'} />)}</Card>
    ))}
  </>;
}

function ComponentStyles({ T, mode }) {
  const [c, setC] = useState(COMPONENTS[0]);
  const shape = flatten(baseTokens.global).filter(t => t.path.startsWith(`component.${c}.`));
  const roles = flatten(baseTokens[mode]).filter(t => t.path.startsWith(`component.${c}.`));
  return <>
    <Toolbar>
      <Select aria-label="Component" value={c} onChange={e => setC(e.target.value)} options={COMPONENTS.map(x => ({ value: x, label: cap(x) }))} />
      <span className="app-hint">Pick a component, then change its size, radius, spacing or colours. The preview and the whole app update live.</span>
    </Toolbar>
    <Card title={`${cap(c)} · shape & size`}>{shape.map(t => <ShapeEditor key={t.path} T={T} set="global" path={t.path} type={t.type} />)}</Card>
    {roles.length > 0 && <Card title={`${cap(c)} · colours and effects (${mode} theme)`}>{roles.map(t => t.type === 'color'
      ? <ColorEditor key={t.path} T={T} set={mode} path={t.path} label={t.path.split('.').slice(2).map(cap).join(' ')} />
      : <ShapeEditor key={t.path} T={T} set={mode} path={t.path} type={t.type} />)}</Card>}
  </>;
}

function RawTokens({ T, mode }) {
  const cats = {};
  flatten(baseTokens.global).filter(t => t.type !== 'color' && !t.path.startsWith('component.')).forEach(t => (cats[t.path.split('.')[0]] ||= []).push({ ...t, set: 'global' }));
  flatten(baseTokens[mode]).filter(t => t.type === 'boxShadow').forEach(t => (cats.shadow ||= []).push({ ...t, set: mode }));
  return Object.entries(cats).map(([g, list]) => (
    <Card key={g} title={cap(g)} subtitle={g == 'shadow' ? `Elevation (${mode} theme)` : undefined}>
      {list.map(t => <Row key={t.set + t.path} label={t.path.split('.').slice(1).join(' ')} hint={t.description} changed={T.changed(t.set, t.path)} onReset={() => T.set(t.set, t.path, null)}>
        <CommitInput aria-label={t.path} value={T.raw(t.set, t.path)} onCommit={v => T.set(t.set, t.path, v.trim())} style={{ minWidth: 220 }} />
      </Row>)}
    </Card>
  ));
}

function SaveShare({ T }) {
  const css = overridesToCss(T.ov);
  const imp = e => {
    const f = e.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const j = JSON.parse(r.result);
        if (!j || !j.global) throw new Error('shape');
        const d = diffTokens(baseTokens, j);
        if (!countOverrides(d)) T.toast('No differences from the built-in tokens.');
        else { T.write(safeOverrides(d)); T.toast(`Imported ${countOverrides(d)} change${countOverrides(d) == 1 ? '' : 's'}.`); }
      } catch { T.toast('Not a valid tokens.json file.'); }
      e.target.value = '';
    };
    r.readAsText(f);
  };
  return <>
    <Card title="Save & share" subtitle="Your changes are already saved with this app's settings and included in backups. Use these to move them to Figma or into the code.">
      <Toolbar>
        <Button variant="primary" icon="download" onClick={() => download('tokens.json', JSON.stringify(applyOverrides(baseTokens, T.ov), null, 2) + '\n', 'application/json')}>Download tokens.json</Button>
        <Field label="Import tokens.json"><Input type="file" accept=".json,application/json" onChange={imp} /></Field>
      </Toolbar>
      <ol className="app-hint" style={{ marginTop: 'var(--space-3)', paddingLeft: 'var(--space-4)' }}>
        <li><b>Figma:</b> load the downloaded file with the Tokens Studio plugin.</li>
        <li><b>Make permanent in code:</b> replace <code>packages/design-system/tokens/tokens.json</code> with it, then run <code>npm run tokens</code>.</li>
      </ol>
    </Card>
    <Card title="Changes as CSS" subtitle={`${T.count} token${T.count == 1 ? '' : 's'} changed from the built-in design.`}
      actions={<ConfirmButton icon="x" label="Reset all changes" confirmLabel="Click again to reset" size="md" disabled={!T.count} onConfirm={T.reset}>Reset all changes</ConfirmButton>}>
      {css ? <pre style={{ maxHeight: 260, overflow: 'auto' }}>{css}</pre> : <EmptyState icon="palette" title="Nothing changed yet">Edit a colour, shade or component and the CSS appears here.</EmptyState>}
    </Card>
  </>;
}

/* ---------- page ---------- */
const TABS = [{ value: 'shades', label: 'Shades' }, { value: 'colours', label: 'Colours' }, { value: 'components', label: 'Components' }, { value: 'tokens', label: 'Other tokens' }, { value: 'save', label: 'Save & share' }];

export function DesignSystem() {
  const { theme, setTheme } = useApp();
  const [tab, setTab] = useState('shades');
  const [mode, setMode] = useState(() => theme == 'dark' || (theme == 'auto' && matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light');
  const T = useTheme(mode);
  const pickMode = m => { setMode(m); setTheme(m); };
  return (
    <div className="app-section">
      <div className="studio">
        <div className="studio__editor" role="region" aria-label="Theme editor">
          <Toolbar>
            <Segmented label="Theme being edited" value={mode} onChange={pickMode} items={[{ value: 'light', label: 'Light', icon: 'sun' }, { value: 'dark', label: 'Dark', icon: 'moon' }]} />
            <Badge tone={T.count ? 'info' : 'neutral'}>{T.count} change{T.count == 1 ? '' : 's'}</Badge>
          </Toolbar>
          <Tabs label="Editor sections" idPrefix="studio" items={TABS} value={tab} onChange={setTab} />
          <TabPanel idPrefix="studio" value={tab} active className="studio__panel">
            {tab == 'shades' && SCALES.map(sc => <ScaleEditor key={sc.name} T={T} scale={sc} />)}
            {tab == 'colours' && <SemanticColours T={T} mode={mode} />}
            {tab == 'components' && <ComponentStyles T={T} mode={mode} />}
            {tab == 'tokens' && <RawTokens T={T} mode={mode} />}
            {tab == 'save' && <SaveShare T={T} />}
          </TabPanel>
        </div>
        <section className="studio__preview" aria-label="Live preview">
          <p className="app-hint">Live preview. This is the real component set, and every screen in the app uses your changes too. Source of truth: <code>packages/design-system/tokens/tokens.json</code>.</p>
          <ComponentGallery />
        </section>
      </div>
    </div>
  );
}
