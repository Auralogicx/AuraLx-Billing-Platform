/* First run: nobody can sign in yet, so the first page asks for the administrator account. After this the sign-in screen is always the first page. */
import { useState } from 'react';
import { Card, Field, Input, Button } from '@auralx/design-system';
import { useStore } from '../data/store.js';
import { createFirstAdmin, passwordProblem, MIN_PASSWORD } from '../domain/index.js';
import { PasswordInput } from './Login.jsx';

export function Setup({ onSignIn }) {
  const { D, commit } = useStore();
  const [name, setName] = useState(''), [user, setUser] = useState(''), [pw, setPw] = useState(''), [again, setAgain] = useState('');
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const co = D.cfg.co;
  const submit = async e => {
    e.preventDefault(); setErr('');
    if (pw !== again) { setErr('The two passwords are not the same'); return; }
    const early = passwordProblem(pw, user.trim() || name.trim()); if (early) { setErr(early); return; }
    setBusy(true);
    const r = await createFirstAdmin(D, { name, username: user, password: pw });
    setBusy(false);
    if (r.error) { setErr(r.error); return; }
    commit(r.keys); onSignIn(r.user);
  };
  return (
    <Card className="login-card">
      <div className="login-brand"><span aria-hidden="true" className="login-brand__mark">{co.logo ? <img src={co.logo} alt="" /> : '🍌'}</span><div><h1 className="login-brand__name">Welcome to {co.name}</h1><p className="app-hint">Create the administrator account to get started</p></div></div>
      <p className="app-hint">The administrator manages users, roles and settings. After this step the app opens on the sign-in screen, and you add the rest of your team in Users &amp; Access.</p>
      <form onSubmit={submit} noValidate aria-label="Create administrator account">
        <div className="login-fields">
          <Field label="Your name"><Input id="setup-name" value={name} onChange={e => setName(e.target.value)} autoComplete="name" autoFocus /></Field>
          <Field label="Username (optional)" hint="What you type to sign in. Leave empty to use your name."><Input id="setup-username" value={user} onChange={e => setUser(e.target.value)} autoComplete="username" autoCapitalize="off" spellCheck={false} /></Field>
          <PasswordInput id="setup-password" label="Password" value={pw} onChange={e => setPw(e.target.value)} autoComplete="new-password" describedBy="setup-rules" />
          <PasswordInput id="setup-again" label="Type the password again" value={again} onChange={e => setAgain(e.target.value)} autoComplete="new-password" />
          <p id="setup-rules" className="app-hint">At least {MIN_PASSWORD} characters. Keep it safe: if it is lost, the data can only be opened by restoring a backup.</p>
          {err && <p className="ds-text-danger login-error" role="alert">{err}</p>}
          <Button type="submit" variant="primary" block disabled={busy}>{busy ? 'Creating…' : 'Create account and continue'}</Button>
        </div>
      </form>
    </Card>
  );
}
