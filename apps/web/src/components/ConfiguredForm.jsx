/* Renders a form from its configuration (domain/forms.js): sections, fields, labels, required, custom fields and calculated fields. */
import { useEffect, useRef, useState } from 'react';
import { Grid, Field, Input, Select } from '@auralx/design-system';
import { useStore } from '../data/store.js';
import { resolveForm, validateFormula, ev, fm, ld, ROLES, ID_TYPES } from '../domain/index.js';

const LISTS = { roles: ROLES, idTypes: ID_TYPES };

/** One input for a resolved field. Controlled when `value`/`onChange` are given, otherwise a plain named input (read with FormData). */
export function FieldInput({ f, options, id, value, onChange, result }) {
  const controlled = onChange !== undefined, name = f.custom ? 'x_' + f.id : f.id;
  const common = { id, name: controlled ? undefined : name, 'aria-required': f.required ? true : undefined };   // checked by requiredError so the message is the same everywhere
  const bind = type => controlled ? { value: value ?? '', onChange: e => onChange(type == 'checkbox' ? e.target.checked : e.target.value) } : {};
  const label = f.label + (f.unit ? ` (${f.unit})` : '');
  const props = f.props || {};
  const placeholder = f.placeholder || props.placeholder;
  const dflt = controlled ? {} : { defaultValue: f.custom ? (f.def ?? '') : f.type == 'date' && !f.noDefault ? ld() : undefined };
  switch (f.type) {
    case 'formula':
      return <Field label={label} hint={f.hint}><output className="ds-input cfg-output" id={id} aria-live="polite">{fm(result)}</output></Field>;
    case 'checkbox':
      return <label className="ds-field cfg-check"><span className="ds-field__label">{label}</span><input type="checkbox" id={id} name={controlled ? undefined : name} {...(controlled ? { checked: !!value, onChange: e => onChange(e.target.checked) } : { defaultChecked: !!f.def })} />{f.hint && <span className="ds-field__hint">{f.hint}</span>}</label>;
    case 'select':
      return <Field label={label} hint={f.hint}><Select {...common} {...bind('select')} {...(controlled ? {} : { defaultValue: f.def ?? '' })} placeholder="— select —" options={options || []} /></Field>;
    case 'textarea':
      return <Field label={label} hint={f.hint}><textarea className="ds-input" rows={3} {...common} {...bind('textarea')} {...(controlled ? {} : { defaultValue: f.def ?? '' })} placeholder={placeholder} /></Field>;
    default: {
      const type = f.type == 'datetime' ? 'datetime-local' : f.type;
      return <Field label={label} hint={f.hint}><Input {...props} {...common} type={type} step={f.type == 'number' ? 'any' : undefined} placeholder={placeholder} {...bind(type)} {...dflt} /></Field>;
    }
  }
}

const split = fields => fields.reduce((runs, f) => {
  if (f.type == 'special') runs.push({ special: f }); else if (runs.length && !runs[runs.length - 1].special) runs[runs.length - 1].fields.push(f); else runs.push({ fields: [f] });
  return runs;
}, []);

/**
 * formId: key in FORM_DEFS.
 * controlled: { values, onChange(field, value) } for forms held in React state (the trip form); otherwise inputs are plain named inputs.
 * special: { fieldId or sectionId: (item) => element } for fields and fixed blocks the generic renderer cannot draw.
 * renderSection(section, body): wraps each section (default: heading + body). idFor(field): DOM id.
 */
export function ConfiguredForm({ formId, controlled, special = {}, renderSection, idFor = f => f.domId || (f.custom ? `f-${formId}-${f.id}` : undefined) }) {
  const { D } = useStore();
  const form = resolveForm(D.cfg, formId);
  const root = useRef();
  const [dom, setDom] = useState({});
  useEffect(() => {
    const fe = root.current && root.current.closest('form');
    if (!fe || controlled) return undefined;
    const read = () => setDom(Object.fromEntries(new FormData(fe).entries()));
    const reset = () => setTimeout(read);
    fe.addEventListener('input', read); fe.addEventListener('reset', reset); read();
    return () => { fe.removeEventListener('input', read); fe.removeEventListener('reset', reset); };
  }, [controlled]);

  const all = form.sections.flatMap(s => s.fields);
  const get = f => controlled ? (f.custom ? (controlled.values.x || {})[f.id] : controlled.values[f.id]) : dom[f.custom ? 'x_' + f.id : f.id];
  const nums = Object.fromEntries(all.filter(f => f.type == 'number').map(f => [f.id, +get(f) || 0]));
  const result = f => f.formula && !validateFormula(f.formula, Object.keys(nums)) ? ev(f.formula, nums, () => 0) : 0;
  const optionsOf = f => Array.isArray(f.options) ? f.options : f.options == 'routes' ? (D.cfg.routes || []).map(r => ({ value: r.id, label: r.name })) : LISTS[f.options];

  const input = f => <FieldInput key={f.id} f={f} id={idFor(f)} options={optionsOf(f)} result={result(f)}
    {...(controlled ? { value: get(f), onChange: v => controlled.onChange(f, v) } : {})} />;

  return (
    <div ref={root} className="cfg-form">
      {form.sections.map(sec => {
        const body = sec.fixed ? (special[sec.id] ? special[sec.id](sec) : null)
          : split(sec.fields).map((run, i) => run.special ? <div key={run.special.id}>{special[run.special.id] && special[run.special.id](run.special)}</div> : <Grid key={i} variant="form">{run.fields.map(input)}</Grid>);
        if (renderSection) return <div key={sec.id}>{renderSection(sec, body)}</div>;
        return <div key={sec.id} className="cfg-section">{sec.title && <h3 className="ds-overline cfg-section__title">{sec.title}</h3>}{sec.note && <p className="app-hint">{sec.note}</p>}{body}</div>;
      })}
    </div>
  );
}
