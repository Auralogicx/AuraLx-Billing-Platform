/* Change your password. `forced`: a System Admin set a temporary password, so choosing a new one is the only way into the app. */
import { useState } from 'react';
import { Card, Button } from '@auralx/design-system';
import { useStore } from '../data/store.js';
import { useApp } from '../app/AppContext.js';
import { setPassword, changeOwnPassword, passwordProblem, loginName, MIN_PASSWORD } from '../domain/index.js';
import { PasswordInput } from '../pages/Login.jsx';

export function ChangePassword({ forced }) {
  const { D, commit } = useStore();
  const { U, toast, signOut } = useApp();
  const [cur, setCur] = useState(''), [pw, setPw] = useState(''), [again, setAgain] = useState('');
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const e = U && D.emp.find(x => x.id == U.id);
  if (!e) return null;
  const submit = async ev => {
    ev.preventDefault(); setErr('');
    const bad = passwordProblem(pw, loginName(e)) || (pw !== again ? 'The two new passwords are not the same' : '');
    if (bad) { setErr(bad); return; }
    setBusy(true);
    const r = forced ? await setPassword(D, e.id, pw) : await changeOwnPassword(D, e.id, cur, pw);
    setBusy(false);
    if (r.error) { setErr(r.error); return; }
    commit(r.keys); toast('Password changed'); setCur(''); setPw(''); setAgain('');
  };
  const body = (
    <form onSubmit={submit} noValidate aria-label={forced ? 'Choose a new password' : 'Change password'}>
      <div className="login-fields">
        {!forced && <PasswordInput id="pw-current" label="Current password" value={cur} onChange={x => setCur(x.target.value)} />}
        <PasswordInput id="pw-new" label="New password" value={pw} onChange={x => setPw(x.target.value)} autoComplete="new-password" describedBy="pw-rules" />
        <PasswordInput id="pw-again" label="Type the new password again" value={again} onChange={x => setAgain(x.target.value)} autoComplete="new-password" />
        <p id="pw-rules" className="app-hint">At least {MIN_PASSWORD} characters. Do not reuse your username.</p>
        {err && <p className="ds-text-danger login-error" role="alert">{err}</p>}
        <Button type="submit" variant="primary" block disabled={busy}>{busy ? 'Saving…' : forced ? 'Save and continue' : 'Change password'}</Button>
        {forced && <Button type="button" variant="ghost" block onClick={signOut}>Sign out instead</Button>}
      </div>
    </form>
  );
  return forced
    ? <Card className="login-card" title="Choose a new password" subtitle="Your System Admin gave you a temporary password. Choose one only you know before you continue.">{body}</Card>
    : <Card title="Change password" subtitle="Use a password only you know.">{body}</Card>;
}
