/* Users & access: who can sign in, what each role can open (System Admin), and extra screens for individuals (System Admin, Proprietary, Accountant). */
import { useState } from 'react';
import { Card, DataTable, Button, ConfirmButton, CommitInput, Select, Badge, Toolbar } from '@auralx/design-system';
import { useStore } from '../data/store.js';
import { useApp } from '../app/AppContext.js';
import {
  ROLES, PERMS, ADMIN_ONLY, normRole, can, roleConfig, grantable, setGrant, setRole, resetRoles, setActive, updateEmployee, loginRequired, userViews, hasCredential, loginName, setUsername, setPassword, clearPassword, isLastSuperAdmin,
} from '../domain/index.js';

const SCREENS = PERMS.filter(p => !['users', 'access'].includes(p[0]));
const label = id => (PERMS.find(p => p[0] == id) || [])[1] || id;

function People({ admin }) {
  const { D, commit } = useStore();
  const { U, toast } = useApp();
  const [open, setOpen] = useState('');
  const act = r => { if (r.error) toast(r.error); else if (r.keys && r.keys.length) commit(r.keys); return r; };
  const mine = grantable(D, U), adminUser = !loginRequired(D) || normRole(U && U.role) == 'System Admin';
  const canGive = e => admin || adminUser || ['Driver', 'Labour/Helper'].includes(normRole(e.role));
  return (
    <Card flush title="People" subtitle={admin ? 'Add people in Employees. Here you choose their role, switch their login on or off, set a PIN, and give extra screens.' : 'Give a Driver or Labour/Helper extra screens they need. They keep seeing only their own data.'}>
      <DataTable rows={D.emp} rowKey={e => e.id} empty="No employees yet" columns={[
        { key: 'n', header: 'Name', render: e => <b>{e.name}</b> },
        { key: 'r', header: 'Role', render: e => admin ? <Select aria-label={`Role of ${e.name}`} value={normRole(e.role)} onChange={ev => { const r = updateEmployee(D, e.id, 'role', ev.target.value); if (r.error) toast(r.error); commit(r.keys || []); }} options={ROLES} /> : normRole(e.role) },
        { key: 'u', header: 'Username', render: e => admin ? <CommitInput aria-label={`Username of ${e.name}`} value={loginName(e)} onCommit={v => act(setUsername(D, e.id, v))} /> : loginName(e) },
        { key: 'p', header: 'Password', render: e => {
          const state = !hasCredential(e) ? ['neutral', 'No login'] : e.mustChange ? ['warning', 'Must change'] : ['success', 'Password set'];
          return admin
            ? <span className="login-cell"><Badge tone={state[0]}>{state[1]}</Badge>
              <CommitInput type="password" autoComplete="new-password" aria-label={`New password for ${e.name}`} placeholder="Set a new password" value="" onCommit={async v => {
                const r = await setPassword(D, e.id, v.trim(), { temp: true });
                if (r.error) toast(r.error); else { commit(r.keys); toast('Password set. They choose their own at the next sign-in.'); } }} />
              {hasCredential(e) && <ConfirmButton label={`Remove login of ${e.name}`} onConfirm={() => { if (isLastSuperAdmin(D, e)) return toast('Keep at least one System Admin who can sign in'); act(clearPassword(D, e.id)); }} />}</span>
            : <Badge tone={state[0]}>{state[1]}</Badge>; } },
        { key: 'a', header: 'Active', render: e => admin ? <label className="formcfg-check"><input type="checkbox" aria-label={`Active ${e.name}`} checked={e.active !== false} onChange={ev => act(setActive(D, e.id, ev.target.checked))} /> {e.active === false ? 'Off' : 'On'}</label> : (e.active === false ? 'Off' : 'On') },
        { key: 'x', header: 'Extra screens', render: e => <>{(e.grant || []).length ? (e.grant || []).map(label).join(', ') : <span className="ds-muted">None</span>}</> },
        { key: 'g', header: '', actions: true, render: e => canGive(e) && <Button size="sm" aria-expanded={open == e.id} onClick={() => setOpen(open == e.id ? '' : e.id)}>{open == e.id ? 'Close' : 'Access'}</Button> },
      ]} />
      {open && (() => { const e = D.emp.find(x => x.id == open); return e && (
        <div className="access-panel">
          <b>Extra screens for {e.name}</b> <span className="ds-muted">on top of what the {normRole(e.role)} role opens</span>
          <div className="access-panel__grid">
            {SCREENS.filter(p => !ADMIN_ONLY.includes(p[0]) && p[0] != 'me').map(([id, name]) => {
              const base = roleConfig(D, e.role).views.includes(id), allowed = mine.includes(id) && (adminUser || ['Driver', 'Labour/Helper'].includes(normRole(e.role)));
              return <label key={id} className="formcfg-check"><input type="checkbox" aria-label={`Extra access ${name} for ${e.name}`} checked={base || (e.grant || []).includes(id)} disabled={base || !allowed}
                onChange={ev => act(setGrant(D, U, e.id, id, ev.target.checked))} /> {name}{base ? ' (role)' : ''}</label>;
            })}
          </div>
          <p className="app-hint">You can give the screens you have yourself. Settings and Users stay with the System Admin.</p>
        </div>); })()}
    </Card>
  );
}

function RoleMatrix() {
  const { D, commit } = useStore();
  const { U, toast } = useApp();
  const act = r => { if (r.error) toast(r.error); else commit(r.keys || []); };
  const roles = ROLES.filter(r => r != 'System Admin');
  return (
    <Card title="What each role can open" subtitle="Tick the screens a role can open. 'Own data only' limits a role to its own bills, customers, entries and trips. The System Admin always has everything."
      actions={<ConfirmButton label="Reset all roles to the defaults" onConfirm={() => { commit(resetRoles(D)); toast('Roles reset'); }} />}>
      <div className="ds-table-wrap" role="region" aria-label="Role permissions" tabIndex={0}>
        <table className="ds-table role-matrix">
          <thead><tr><th scope="col">Role</th>{PERMS.filter(p => !ADMIN_ONLY.includes(p[0])).map(([id, name]) => <th key={id} scope="col">{name}</th>)}<th scope="col">Data</th></tr></thead>
          <tbody>
            <tr><th scope="row">System Admin</th>{PERMS.filter(p => !ADMIN_ONLY.includes(p[0])).map(([id]) => <td key={id}><input type="checkbox" checked disabled aria-label={`System Admin can open ${label(id)}`} /></td>)}<td>All data</td></tr>
            {roles.map(r => { const c = roleConfig(D, r); return (
              <tr key={r}><th scope="row">{r}</th>
                {PERMS.filter(p => !ADMIN_ONLY.includes(p[0])).map(([id, name]) => <td key={id}><input type="checkbox" aria-label={`${r} can open ${name}`} checked={c.views.includes(id)}
                  onChange={e => act(setRole(D, U, r, { views: e.target.checked ? [...c.views, id] : c.views.filter(v => v != id) }))} /></td>)}
                <td><Select aria-label={`Data scope of ${r}`} value={c.scope} onChange={e => act(setRole(D, U, r, { scope: e.target.value }))} options={[{ value: 'all', label: 'All data' }, { value: 'own', label: 'Own data only' }]} /></td></tr>); })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

export function UsersAccess() {
  const { D } = useStore();
  const { U } = useApp();
  const admin = can(D, U, 'users');
  return (
    <div className="app-section">
      <People admin={admin} />
      {admin && <RoleMatrix />}
    </div>
  );
}
