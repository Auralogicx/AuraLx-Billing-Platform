import { Card, SelectField, TextField, Button, Stack } from '@auralx/design-system';
import { useStore } from '../data/store.js';
import { useApp } from '../app/AppContext.js';
import { checkPin } from '../domain/index.js';
import { formValues } from '../components/common.jsx';

export function Login({ onSignIn }) {
  const { D } = useStore();
  const { toast } = useApp();
  const users = D.emp.filter(e => e.pin);
  const submit = e => {
    e.preventDefault();
    const v = formValues(e.currentTarget), u = checkPin(D, v.user, v.pin);
    if (u) onSignIn(u); else toast('Wrong PIN. Check the PIN and try again.');
  };
  return (
    <Card title="Sign in" subtitle="Choose your name and enter your PIN.">
      <form onSubmit={submit}>
        <Stack gap="var(--space-3)">
          <SelectField id="login-user" name="user" label="Employee" options={users.map(e => ({ value: e.id, label: `${e.name} (${e.role})` }))} />
          <TextField id="login-pin" name="pin" label="PIN" type="password" inputMode="numeric" autoComplete="current-password" />
          <Button type="submit" variant="primary" block>Sign in</Button>
        </Stack>
      </form>
    </Card>
  );
}
