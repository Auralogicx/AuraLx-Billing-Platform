/* Settings → Forms: change the labels, sections, fields, field types, formulas and order of the app's forms without code changes. */
import { useState } from 'react';
import { Card, Button, ConfirmButton, CommitInput, Select, Input, Badge, Field, Toolbar, Grid } from '@auralx/design-system';
import { useStore } from '../data/store.js';
import { useApp } from '../app/AppContext.js';
import {
  FORM_DEFS, FORM_IDS, CUSTOM_TYPES, resolveForm, numericIds, isFormCustomised, setFieldProp, addField, removeField, moveField, moveFieldToSection,
  addSection, renameSection, moveSection, removeSection, resetForm,
} from '../domain/index.js';
import { FieldInput } from '../components/ConfiguredForm.jsx';

const TYPE_NAME = Object.fromEntries([...CUSTOM_TYPES, ['password', 'Password'], ['special', 'Special']]);
const SECTION_TYPES = CUSTOM_TYPES.map(([value, label]) => ({ value, label }));

function FieldRow({ f, sections, formId, act, first, last }) {
  const { D } = useStore();
  const [open, setOpen] = useState(false);
  const set = (prop, v) => act(setFieldProp(D.cfg, formId, f.id, prop, v));
  const ids = numericIds(D.cfg, formId, f.id);
  return (
    <li className={'formcfg-field' + (f.hidden ? ' is-hidden' : '')}>
      <div className="formcfg-field__main">
        <CommitInput aria-label={`Label of ${f.id}`} value={f.label} onCommit={v => set('label', v)} />
        <Badge plain>{f.custom ? 'Custom · ' : ''}{TYPE_NAME[f.type] || f.type}</Badge>
        <label className="formcfg-check"><input type="checkbox" aria-label={`Show ${f.id}`} checked={!f.hidden} disabled={f.core} onChange={e => set('hidden', !e.target.checked)} /> Show</label>
        {f.type != 'formula' && f.type != 'special' && <label className="formcfg-check"><input type="checkbox" aria-label={`Require ${f.id}`} checked={!!f.required} disabled={f.core} onChange={e => set('required', e.target.checked)} /> Required</label>}
        {f.custom && <label className="formcfg-check"><input type="checkbox" aria-label={`List ${f.id}`} checked={!!f.showInList} onChange={e => set('showInList', e.target.checked)} /> In register</label>}
        <Button size="sm" icon="arrowUp" label={`Move ${f.id} up`} disabled={first} onClick={() => act(moveField(D.cfg, formId, f.id, -1))} />
        <Button size="sm" icon="arrowDown" label={`Move ${f.id} down`} disabled={last} onClick={() => act(moveField(D.cfg, formId, f.id, 1))} />
        <Select aria-label={`Section of ${f.id}`} value={f.section} onChange={e => act(moveFieldToSection(D.cfg, formId, f.id, e.target.value))} options={sections.filter(s => !s.fixed).map(s => ({ value: s.id, label: s.title || 'Main' }))} />
        {f.type != 'special' && <Button size="sm" variant="ghost" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Close' : 'Details'}</Button>}
        {f.custom && <ConfirmButton label={`Delete ${f.label}`} onConfirm={() => act(removeField(D.cfg, formId, f.id))} />}
      </div>
      {open && <div className="formcfg-field__more">
        <Field label="Help text under the field"><CommitInput aria-label={`Hint of ${f.id}`} value={f.hint || ''} onCommit={v => set('hint', v)} /></Field>
        {f.type != 'select' && f.type != 'checkbox' && f.type != 'formula' && <Field label="Placeholder"><CommitInput aria-label={`Placeholder of ${f.id}`} value={f.placeholder || ''} onCommit={v => set('placeholder', v)} /></Field>}
        {f.custom && <>
          <Field label="Field type"><Select aria-label={`Type of ${f.id}`} value={f.type} onChange={e => set('type', e.target.value)} options={SECTION_TYPES} /></Field>
          {f.type == 'select' && <Field label="Choices (comma separated)"><CommitInput aria-label={`Choices of ${f.id}`} value={(f.options || []).join(', ')} onCommit={v => set('options', v)} /></Field>}
          {f.type == 'formula' && <Field label="Formula" hint={`Names you can use: ${ids.join(', ') || 'none yet. Add number fields first'}`}><CommitInput aria-label={`Formula of ${f.id}`} value={f.formula || ''} onCommit={v => set('formula', v)} /></Field>}
          {f.type != 'formula' && f.type != 'checkbox' && <Field label="Default value"><CommitInput aria-label={`Default of ${f.id}`} value={f.def ?? ''} onCommit={v => set('def', v)} /></Field>}
          {(f.type == 'number' || f.type == 'formula') && <Field label="Unit (shown beside the label)"><CommitInput aria-label={`Unit of ${f.id}`} value={f.unit || ''} onCommit={v => set('unit', v)} /></Field>}
        </>}
      </div>}
    </li>
  );
}

function FormEditor({ formId }) {
  const { D, commit } = useStore();
  const { toast } = useApp();
  const act = r => { if (r.error) toast(r.error); else { if (r.keys && r.keys.length) commit(r.keys); if (r.message) toast(r.message); } return r; };
  const form = resolveForm(D.cfg, formId, { all: true }), def = FORM_DEFS[formId];
  const editable = form.sections.filter(s => !s.fixed);
  const [nf, setNf] = useState({ label: '', type: 'text', section: '', options: '', formula: '' });
  const [ns, setNs] = useState('');
  const ids = numericIds(D.cfg, formId);
  const addF = e => { e.preventDefault(); const r = act(addField(D.cfg, formId, { ...nf, section: nf.section || editable[0].id })); if (r.ok) setNf({ ...nf, label: '', options: '', formula: '' }); };
  const addS = e => { e.preventDefault(); const r = act(addSection(D.cfg, formId, ns)); if (r.ok) setNs(''); };
  const custom = isFormCustomised(D.cfg, formId);
  return (
    <div className="app-section" data-form={formId}>
      <Card title={def.title} subtitle={`Used in ${def.where}. Built-in fields can be relabelled, reordered, moved, hidden or required; the ones marked as needed cannot be hidden. Custom fields are saved with each record${def.list ? ` and can be shown in the ${def.list}` : ''}.`}
        actions={custom && <ConfirmButton label="Reset this form to its default layout" onConfirm={() => { commit(resetForm(D.cfg, formId)); toast('Form reset'); }} />}>
        {form.sections.map((s, i) => (
          <section key={s.id} className="formcfg-section" aria-label={`Section ${s.title || 'Main'}`}>
            <div className="formcfg-section__head">
              <CommitInput aria-label={`Name of section ${s.id}`} placeholder="Section name (empty = no heading)" value={s.title} onCommit={v => act(renameSection(D.cfg, formId, s.id, v))} />
              {s.fixed && <Badge plain>Fixed block</Badge>}
              <Button size="sm" icon="arrowUp" label={`Move section ${s.id} up`} disabled={i == 0} onClick={() => act(moveSection(D.cfg, formId, s.id, -1))} />
              <Button size="sm" icon="arrowDown" label={`Move section ${s.id} down`} disabled={i == form.sections.length - 1} onClick={() => act(moveSection(D.cfg, formId, s.id, 1))} />
              {!def.sections.some(d => d.id == s.id) && <ConfirmButton label={`Delete section ${s.title || s.id}`} onConfirm={() => act(removeSection(D.cfg, formId, s.id))} />}
            </div>
            {s.fixed ? <p className="app-hint">This block (advances / summary) is built into the app. You can rename it and move it up or down.</p>
              : <ul className="formcfg-fields">{s.fields.map((f, j) => <FieldRow key={f.id} f={f} sections={form.sections} formId={formId} act={act} first={j == 0} last={j == s.fields.length - 1} />)}
                {!s.fields.length && <li className="app-hint">No fields in this section.</li>}</ul>}
          </section>
        ))}
        <form className="formcfg-add" onSubmit={addS}>
          <Input aria-label="New section name" placeholder="New section name" value={ns} onChange={e => setNs(e.target.value)} />
          <Button type="submit" icon="plus">Add section</Button>
        </form>
      </Card>

      <Card title="Add a field">
        <form className="formcfg-add formcfg-add--field" onSubmit={addF}>
          <Field label="Label"><Input aria-label="New field label" value={nf.label} onChange={e => setNf({ ...nf, label: e.target.value })} placeholder="e.g. Loading charge" /></Field>
          <Field label="Type"><Select aria-label="New field type" value={nf.type} onChange={e => setNf({ ...nf, type: e.target.value })} options={SECTION_TYPES} /></Field>
          <Field label="Section"><Select aria-label="New field section" value={nf.section || editable[0].id} onChange={e => setNf({ ...nf, section: e.target.value })} options={editable.map(s => ({ value: s.id, label: s.title || 'Main' }))} /></Field>
          {nf.type == 'select' && <Field label="Choices (comma separated)"><Input aria-label="New field choices" value={nf.options} onChange={e => setNf({ ...nf, options: e.target.value })} /></Field>}
          {nf.type == 'formula' && <Field label="Formula" hint={`Names: ${ids.join(', ') || 'none'}`}><Input aria-label="New field formula" value={nf.formula} onChange={e => setNf({ ...nf, formula: e.target.value })} placeholder="e.g. kg*rate" /></Field>}
          <Button type="submit" variant="primary" icon="plus">Add field</Button>
        </form>
      </Card>

      <Card title="Preview" subtitle="How the form looks now. This preview is not live data.">
        <fieldset disabled className="formcfg-preview">
          {resolveForm(D.cfg, formId).sections.map(s => (
            <div key={s.id} className="cfg-section">
              {s.title && <h3 className="ds-overline cfg-section__title">{s.title}</h3>}
              {s.fixed ? <p className="app-hint">(built-in block)</p> : <Grid variant="form">{s.fields.filter(f => f.type != 'special').map(f => <FieldInput key={f.id} f={f} options={Array.isArray(f.options) ? f.options : []} result={0} />)}</Grid>}
            </div>
          ))}
        </fieldset>
      </Card>
    </div>
  );
}

const PICK = [...FORM_IDS.map(id => ({ value: id, label: FORM_DEFS[id].title })), { value: 'bill', label: 'New bill sheet' }];

export function SettingsForms({ bill }) {
  const [id, setId] = useState('inward');
  return (
    <div className="app-section">
      <p className="app-hint">Choose a form, then change what it asks for. Changes apply to the form straight away, with no code changes. Calculated fields use the same formula rules as Settings → Formulas.</p>
      <Toolbar><Select aria-label="Form to configure" value={id} onChange={e => setId(e.target.value)} options={PICK} /></Toolbar>
      {id == 'bill'
        ? <><p className="app-hint">The bill sheet's header fields, item columns (types, labels, order, formulas) and totals are configured here. Calculated columns and totals can also be edited in the Formulas tab.</p>{bill}</>
        : <FormEditor key={id} formId={id} />}
    </div>
  );
}
