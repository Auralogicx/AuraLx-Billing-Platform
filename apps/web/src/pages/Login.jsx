/* Sign-in screen: username and password, with show/hide, caps-lock warning, clear errors and a lock after too many wrong tries. */
import { useEffect, useRef, useState } from 'react';
import { Card, Field, Input, Button } from '@auralx/design-system';
import { useStore } from '../data/store.js';
import { login, DEMO_USERS, DEMO_PASSWORD } from '../domain/index.js';

const LOCKS = 'login_locks', LAST = 'login_last';
const read = () => { try { return JSON.parse(localStorage.getItem(LOCKS) || '{}'); } catch { return {}; } };
/** Failed-attempt counters kept in this browser (see domain/auth.js). */
const locks = { get: k => read()[k], set: (k, v) => { try { const m = read(); if (v) m[k] = v; else delete m[k]; localStorage.setItem(LOCKS, JSON.stringify(m)); } catch { /* storage blocked */ } } };
const lastUser = () => { try { return localStorage.getItem(LAST) || ''; } catch { return ''; } };

export function PasswordInput({ id, label, value, onChange, autoComplete = 'current-password', onKeyUp, invalid, describedBy, inputRef }) {
  const [show, setShow] = useState(false);
  return (
    <Field label={label}>
      <span className="pw-row">
        <Input ref={inputRef} id={id} type={show ? 'text' : 'password'} value={value} onChange={onChange} autoComplete={autoComplete} onKeyUp={onKeyUp} invalid={invalid} aria-describedby={describedBy} autoCapitalize="off" spellCheck={false} />
        <Button type="button" variant="ghost" aria-pressed={show} aria-controls={id} onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}<span className="ds-sr"> password</span></Button>
      </span>
    </Field>
  );
}

export function Login({ onSignIn }) {
  const { D, store, commit } = useStore();
  const [user, setUser] = useState(lastUser);
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [caps, setCaps] = useState(false);
  const userRef = useRef(), pwRef = useRef();
  useEffect(() => { (user ? pwRef : userRef).current?.focus(); }, []);   // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async (e, as) => {
    e && e.preventDefault();
    if (busy) return;
    const [u, p] = as || [user, pw];
    setBusy(true); setErr('');
    const r = await login(D, u, p, { locks });
    setBusy(false);
    if (r.error) {
      setErr(r.error + (r.triesLeft && r.triesLeft <= 3 ? ` ${r.triesLeft} ${r.triesLeft == 1 ? 'try' : 'tries'} left.` : ''));
      setPw(''); pwRef.current?.focus(); return;
    }
    try { localStorage.setItem(LAST, u.trim()); } catch { /* storage blocked */ }
    if (r.upgraded) commit(['emp']);
    onSignIn(r.user);
  };
  const co = D.cfg.co;
  return (
    <Card className="login-card">
      <div className="login-brand"><span aria-hidden="true" className="login-brand__mark">{co.logo ? <img src={co.logo} alt="" /> : '🍌'}</span><div><h1 className="login-brand__name">{co.name}</h1><p className="app-hint">Sign in to continue</p></div></div>
      <form onSubmit={submit} noValidate aria-label="Sign in">
        <div className="login-fields">
          <Field label="Username"><Input id="login-username" ref={userRef} value={user} onChange={e => setUser(e.target.value)} autoComplete="username" autoCapitalize="off" spellCheck={false} aria-describedby={err ? 'login-error' : undefined} invalid={!!err} /></Field>
          <div onKeyUp={e => setCaps(!!(e.getModifierState && e.getModifierState('CapsLock')))}>
            <PasswordInput inputRef={pwRef} id="login-password" label="Password" value={pw} onChange={e => setPw(e.target.value)} invalid={!!err} describedBy={err ? 'login-error' : undefined} />
          </div>
          {caps && <p className="app-hint login-caps" role="status">Caps Lock is on.</p>}
          {err && <p id="login-error" className="ds-text-danger login-error" role="alert">{err}</p>}
          <Button type="submit" variant="primary" block disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</Button>
        </div>
      </form>
      {store.adapter.demo && <div className="login-demo">
        <p className="app-hint"><b>Demo logins</b> (password <code>{DEMO_PASSWORD}</code>). Choose a role to see what that person sees:</p>
        <div className="login-demo__list">{DEMO_USERS.map(u => <Button key={u.user} size="sm" disabled={busy} onClick={() => submit(null, [u.user, DEMO_PASSWORD])}>{u.role}</Button>)}</div>
      </div>}
      <details className="login-help"><summary>Forgot your password?</summary><p className="app-hint">Ask your System Admin to set a new password for you (Users &amp; Access). You will be asked to choose your own the next time you sign in.</p></details>
    </Card>
  );
}
