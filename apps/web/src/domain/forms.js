/*
 * Configurable forms. Each form has a built-in definition (sections and fields) below; Settings → Forms stores the
 * user's changes in cfg.forms[formId] and resolveForm() merges the two. Built-in fields keep their ids and input
 * names, so the business logic never changes: users can relabel, hide, require, reorder and move them between sections.
 * Custom fields (text, number, date, date and time, choice, tick box, note, calculated) are stored on the record in
 * `x` = { fieldId: value } and can be shown as a column in the register.
 *
 * cfg.forms[formId] = { sections: [{ id, title }], layout: { sectionId: [fieldId] }, fields: { id: { label, hint, placeholder, required, hidden, showInList } }, custom: { id: definition } }
 * A form with no saved entry uses the built-in layout. Only forms that were changed are stored.
 */
import { ev } from './formula.js';
import { validateFormula } from './formulas.js';

const F = (label, type = 'text', more = {}) => ({ label, type, ...more });

/** Built-in forms. `core` fields cannot be hidden (the business logic needs them). `props` go onto the input. */
export const FORM_DEFS = {
  inward: {
    title: 'Inward stock (purchase)', where: 'Stock → Inward stock', list: 'Inward register',
    sections: [{ id: 'main', title: '', fields: ['date', 'type', 'name', 'kg', 'crates', 'rate', 'supplier', 'route', 'phone', 'addr', 'paid'] }],
    fields: {
      date: F('Date', 'date', { core: true }), type: F('Product type', 'text', { props: { list: 'dl-ptype', placeholder: 'Banana, Papaya…' } }),
      name: F('Product name', 'text', { core: true, props: { list: 'dl-pname', placeholder: 'Small Banana…' } }), kg: F('KGs', 'number', { core: true }),
      crates: F('Crates', 'number'), rate: F('Purchase price / kg', 'number'), supplier: F('Supplier name', 'text', { core: true, props: { list: 'dl-sup' } }),
      route: F('Route', 'select', { options: 'routes' }), phone: F('Phone number'), addr: F('Address'), paid: F('Amount paid', 'number'),
    },
  },
  outward: {
    title: 'Outward invoice (start of day)', where: 'Stock → Outward stock', list: 'Outward register',
    sections: [{ id: 'main', title: '', fields: ['date', 'route', 'type', 'name', 'lc', 'lg', 'note'] }],
    fields: {
      date: F('Date', 'date', { core: true }), route: F('Route', 'select', { options: 'routes' }), type: F('Product type', 'text', { props: { list: 'dl-ptype', placeholder: 'Banana, Papaya…' } }),
      name: F('Product name', 'text', { core: true, domId: 'out-name', props: { list: 'dl-pname', placeholder: 'Small Banana…' } }),
      lc: F('Loaded crates', 'number', { core: true, domId: 'out-lc' }), lg: F('Loaded gross kg', 'number'), note: F('Remarks'),
    },
  },
  employee: {
    title: 'Employee', where: 'Employees → Add employee', list: 'Employees table',
    sections: [{ id: 'main', title: '', fields: ['name', 'phone', 'idt', 'idn', 'addr', 'role', 'desig', 'doj', 'annual', 'monthly', 'pin'] }],
    fields: {
      name: F('Name', 'text', { core: true, domId: 'emp-name' }), phone: F('Phone number'), idt: F('ID type', 'select', { options: 'idTypes' }), idn: F('ID number'), addr: F('Address'),
      role: F('Role', 'select', { core: true, options: 'roles', domId: 'emp-role' }), desig: F('Designation'), annual: F('Annual salary', 'number', { core: true }),
      monthly: F('Monthly salary', 'number', { core: true }), doj: F('Date of joining', 'date', { noDefault: true }), pin: F('Login password (optional)', 'password', { core: true, domId: 'emp-pin', hint: 'At least 6 characters. They choose their own at first sign-in.', props: { autoComplete: 'new-password' } }),
    },
  },
  trip: {
    title: 'Transport details (inward and outward)', where: 'Stock → Inward stock and Outward stock', list: 'Inward and outward registers',
    sections: [
      { id: 's1', title: '1. Vehicle details', fields: ['vtype', 'vno', 'dep', 'arr', 'driver', 'sales', 'cash', 'helpers'] },
      { id: 's2', title: '2. Transport / trip expenses', note: 'These are deducted from the trip expense cash in the summary below.', fields: ['fuel', 'toll', 'load', 'bata', 'food', 'misc', 'comments'] },
      { id: 's3', title: '3. Employee advance payment during trip', fixed: true, fields: [] },
      { id: 's4', title: '4. Trip expense summary', fixed: true, fields: [] },
    ],
    fields: {
      vtype: F('Vehicle type', 'text', { props: { list: 'dl-vtype', placeholder: 'Truck, Tempo…' } }), vno: F('Vehicle number', 'text', { core: true, props: { list: 'dl-vno' } }),
      dep: F('Departed date & time', 'datetime'), arr: F('Stock arrival date & time', 'datetime'), driver: F('Driver name', 'text', { props: { list: 'dl-driver' } }),
      sales: F('Sales representative', 'text', { props: { list: 'dl-sales' } }), cash: F('Trip expense cash', 'number', { hint: 'Cash in Hand for Trip Expenses' }),
      helpers: F('Helper / labour names', 'special', { core: true }),
      fuel: F('Trip fuel charges', 'number'), toll: F('Trip toll charges', 'number'), load: F('Loading & unloading charges', 'number'), bata: F('Driver trip bata', 'number'),
      food: F('Trip food allowance', 'number'), misc: F('Other miscellaneous charges', 'number'), comments: F('Comments'),
    },
  },
};
export const FORM_IDS = Object.keys(FORM_DEFS);

export const CUSTOM_TYPES = [['text', 'Text'], ['number', 'Number'], ['date', 'Date'], ['datetime', 'Date and time'], ['select', 'Choice (drop-down)'], ['checkbox', 'Tick box'], ['textarea', 'Long text'], ['formula', 'Calculated']];

const clone = o => JSON.parse(JSON.stringify(o));
const slug = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').replace(/^(\d)/, '_$1').slice(0, 24) || 'field';

function stored(cfg, formId) { return cfg && cfg.forms && cfg.forms[formId]; }

/**
 * The form as it should be shown: sections with their resolved fields.
 * Field = { id, label, type, core, custom, hidden, required, hint, placeholder, showInList, options, def, formula, unit, props, domId, section }.
 * Hidden fields are left out unless opts.all (the editor needs them).
 */
export function resolveForm(cfg, formId, { all = false } = {}) {
  const D = FORM_DEFS[formId], S = stored(cfg, formId);
  const custom = (S && S.custom) || {}, ov = (S && S.fields) || {};
  const sections = (S ? S.sections : D.sections).map(s => {
    const base = D.sections.find(d => d.id == s.id) || {};
    return { id: s.id, title: s.title ?? base.title ?? '', note: base.note, fixed: !!base.fixed, ids: (S ? (S.layout[s.id] || []) : base.fields).slice() };
  });
  const known = new Set(sections.flatMap(s => s.ids));
  Object.keys(D.fields).forEach(id => { if (!known.has(id)) { const home = D.sections.find(d => d.fields.includes(id)); (sections.find(s => s.id == (home && home.id)) || sections.find(s => !s.fixed)).ids.push(id); } });
  const one = (id, section) => {
    const b = D.fields[id], c = custom[id];
    if (!b && !c) return null;
    const f = { ...(b || { type: 'text' }), ...(c || {}), ...(ov[id] || {}), id, custom: !b, core: !!(b && b.core), section };
    if (f.core) f.hidden = false;
    return f;
  };
  return {
    id: formId, title: D.title,
    sections: sections.map(s => ({ ...s, fields: s.ids.map(id => one(id, s.id)).filter(f => f && (all || !f.hidden)) })),
  };
}
export const allFields = (cfg, formId) => resolveForm(cfg, formId, { all: true }).sections.flatMap(s => s.fields);

/** Ids of the numeric fields of a form (the names a calculated field can use). */
export const numericIds = (cfg, formId, except) => allFields(cfg, formId).filter(f => (f.type == 'number') && f.id != except).map(f => f.id);

/* ---------- editing (all return { error } or { ok, keys, message? }) ---------- */

function ensure(cfg, formId) {
  cfg.forms = cfg.forms || {};
  if (!cfg.forms[formId]) {
    const r = resolveForm(cfg, formId, { all: true });
    cfg.forms[formId] = { sections: r.sections.map(s => ({ id: s.id, title: s.title })), layout: Object.fromEntries(r.sections.map(s => [s.id, s.fields.map(f => f.id)])), fields: {}, custom: {} };
  }
  const S = cfg.forms[formId]; S.fields = S.fields || {}; S.custom = S.custom || {};
  return S;
}
const ok = (message) => ({ ok: true, keys: ['cfg'], ...(message ? { message } : {}) });
const findSection = (S, id) => S.layout[id];
const sectionOf = (S, fid) => Object.keys(S.layout).find(k => S.layout[k].includes(fid));
const STYLE = new Set(['label', 'hint', 'placeholder', 'required', 'hidden', 'showInList']);
const CUSTOM_PROPS = new Set(['type', 'options', 'def', 'formula', 'unit']);

/** Change one property of a field. Built-in: label, hint, placeholder, required, hidden. Custom: also type, options, default, formula. */
export function setFieldProp(cfg, formId, id, prop, value) {
  const cur = allFields(cfg, formId).find(f => f.id == id);
  if (!cur) return { error: 'Field not found' };
  if (!STYLE.has(prop) && !(cur.custom && CUSTOM_PROPS.has(prop))) return { error: 'This property cannot be changed for a built-in field' };
  if (prop == 'label' && !String(value).trim()) return { error: 'Enter a label' };
  if (prop == 'hidden' && value && cur.core) return { error: 'This field is needed by the app and cannot be hidden' };
  if (prop == 'showInList' && !cur.custom) return { error: 'Built-in fields already have their own columns' };
  const S = ensure(cfg, formId), target = cur.custom ? (S.custom[id] = S.custom[id] || {}) : (S.fields[id] = S.fields[id] || {});
  if (prop == 'formula') { const e = validateFormula(value, numericIds(cfg, formId, id)); if (e) return { error: e }; }
  if (prop == 'options') value = String(value).split(/[\n,]/).map(x => x.trim()).filter(Boolean);
  if (prop == 'type' && value == 'formula' && !target.formula) target.formula = '';
  target[prop] = typeof value == 'string' && prop != 'formula' ? value.trim() : value;
  return ok();
}

/** Add a custom field to a section. */
export function addField(cfg, formId, { label, type = 'text', section, options, formula }) {
  const name = String(label || '').trim();
  if (!name) return { error: 'Enter a label for the new field' };
  if (!CUSTOM_TYPES.some(([t]) => t == type)) return { error: 'Choose a field type' };
  const all = allFields(cfg, formId), used = new Set(all.map(f => f.id));
  let id = slug(name), n = 2; while (used.has(id)) id = slug(name).slice(0, 20) + '_' + n++;
  const S = ensure(cfg, formId), sec = section && findSection(S, section) && !FORM_DEFS[formId].sections.find(d => d.id == section && d.fixed) ? section : S.sections.find(s => !(FORM_DEFS[formId].sections.find(d => d.id == s.id) || {}).fixed).id;
  const def = { label: name, type };
  if (type == 'select') def.options = String(options || '').split(/[\n,]/).map(x => x.trim()).filter(Boolean);
  if (type == 'select' && !def.options.length) return { error: 'Enter the choices, separated by commas' };
  if (type == 'formula') { const e = validateFormula(formula, numericIds(cfg, formId)); if (e) return { error: e }; def.formula = String(formula).trim(); }
  S.custom[id] = def; S.layout[sec].push(id);
  return { ...ok('Field added'), id };
}

export function removeField(cfg, formId, id) {
  const S = ensure(cfg, formId);
  if (!S.custom[id]) return { error: 'Built-in fields cannot be deleted. Hide them instead' };
  delete S.custom[id]; Object.keys(S.layout).forEach(k => { S.layout[k] = S.layout[k].filter(x => x != id); });
  return ok();
}

/** Move a field up or down inside its section (dir -1 / +1). */
export function moveField(cfg, formId, id, dir) {
  const S = ensure(cfg, formId), k = sectionOf(S, id);
  if (!k) return { error: 'Field not found' };
  const a = S.layout[k], i = a.indexOf(id), j = i + dir;
  if (j < 0 || j >= a.length) return { ok: true, keys: [] };
  [a[i], a[j]] = [a[j], a[i]];
  return ok();
}

export function moveFieldToSection(cfg, formId, id, section) {
  const S = ensure(cfg, formId), k = sectionOf(S, id);
  if (!k || !S.layout[section]) return { error: 'Section not found' };
  if ((FORM_DEFS[formId].sections.find(d => d.id == section) || {}).fixed) return { error: 'This section shows a fixed block and cannot hold fields' };
  if (k == section) return { ok: true, keys: [] };
  S.layout[k] = S.layout[k].filter(x => x != id); S.layout[section].push(id);
  return ok();
}

export function addSection(cfg, formId, title) {
  const t = String(title || '').trim();
  if (!t) return { error: 'Enter a section name' };
  const S = ensure(cfg, formId);
  let id = 'sec_' + slug(t).slice(0, 12), n = 2; while (S.layout[id]) id = 'sec_' + slug(t).slice(0, 10) + '_' + n++;
  S.sections.push({ id, title: t }); S.layout[id] = [];
  return { ...ok('Section added'), id };
}

export function renameSection(cfg, formId, id, title) {
  const S = ensure(cfg, formId), s = S.sections.find(x => x.id == id);
  if (!s) return { error: 'Section not found' };
  s.title = String(title ?? '').trim();   // an empty name shows the fields without a heading
  return ok();
}

export function moveSection(cfg, formId, id, dir) {
  const S = ensure(cfg, formId), i = S.sections.findIndex(x => x.id == id), j = i + dir;
  if (i < 0) return { error: 'Section not found' };
  if (j < 0 || j >= S.sections.length) return { ok: true, keys: [] };
  [S.sections[i], S.sections[j]] = [S.sections[j], S.sections[i]];
  return ok();
}

/** Delete a custom section; its fields move to the first other section that can hold fields. */
export function removeSection(cfg, formId, id) {
  const S = ensure(cfg, formId);
  if (FORM_DEFS[formId].sections.some(d => d.id == id)) return { error: 'Built-in sections cannot be deleted. Rename or move them instead' };
  const to = S.sections.find(s => s.id != id && !(FORM_DEFS[formId].sections.find(d => d.id == s.id) || {}).fixed);
  if (!to) return { error: 'A form needs at least one section' };
  S.layout[to.id].push(...(S.layout[id] || [])); delete S.layout[id]; S.sections = S.sections.filter(s => s.id != id);
  return ok();
}

export function resetForm(cfg, formId) { if (cfg.forms) delete cfg.forms[formId]; return ['cfg']; }
export const isFormCustomised = (cfg, formId) => !!stored(cfg, formId);

/* ---------- using the configuration when saving and listing ---------- */

const empty = v => v === undefined || v === null || String(v).trim() === '';
const fieldValue = (values, f) => f.custom ? values['x_' + f.id] : values[f.id];

/** Values for the custom fields from a form's values (built-in values by id, custom ones as x_<id>). Calculated fields are computed now. */
export function extrasFrom(cfg, formId, values) {
  const fields = allFields(cfg, formId).filter(f => !f.hidden), x = {};
  const nums = Object.fromEntries(fields.filter(f => f.type == 'number').map(f => [f.id, +fieldValue(values, f) || 0]));
  fields.filter(f => f.custom).forEach(f => {
    const raw = values['x_' + f.id];
    if (f.type == 'formula') { if (f.formula && !validateFormula(f.formula, Object.keys(nums))) x[f.id] = ev(f.formula, nums, () => 0); }
    else if (f.type == 'checkbox') { if (raw === true || raw === 'on' || raw === 'true') x[f.id] = true; }
    else if (f.type == 'number') { if (!empty(raw)) x[f.id] = +raw || 0; }
    else if (!empty(raw)) x[f.id] = String(raw).trim();
  });
  return Object.keys(x).length ? x : undefined;
}

/** First problem with a form's required fields, or '' when all are filled. */
export function requiredError(cfg, formId, values) {
  const f = allFields(cfg, formId).find(f => !f.hidden && f.required && f.type != 'formula' && f.type != 'special' && (f.type == 'checkbox' ? !(values['x_' + f.id] || values[f.id]) : empty(fieldValue(values, f))));
  return f ? `${f.label} is required` : '';
}

/** Custom fields shown as a column in the register: [{ id, label, type }]. */
export const listFields = (cfg, formId) => allFields(cfg, formId).filter(f => f.custom && f.showInList && !f.hidden);

/** Display text of a custom field value stored on a record. */
export function showValue(f, v) {
  if (v === undefined || v === null || v === '') return '';
  if (f.type == 'checkbox') return v ? 'Yes' : '';
  if (f.type == 'number' || f.type == 'formula') return Number(v).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  if (f.type == 'datetime') return String(v).replace('T', ' ');
  return String(v);
}

export const formClone = clone;
