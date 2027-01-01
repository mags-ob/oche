import { type FormEvent, useEffect, useState } from 'react';
import { type Answer, ask, getJson } from './server.ts';

/** A box for choosing a password, which can be shown to check it. */
export function NewPassword() {
  const [shown, setShown] = useState(false);
  return (
    <div className="new-password">
      <label>
        New password
        <input
          name="password"
          type={shown ? 'text' : 'password'}
          required
          minLength={8}
          maxLength={200}
          autoComplete="new-password"
          autoCapitalize="none"
          spellCheck={false}
        />
        <span className="small">At least 8 characters.</span>
      </label>
      <button type="button" className="link" onClick={() => setShown(!shown)}>
        {shown ? 'Hide password' : 'Show password'}
      </button>
    </div>
  );
}

/** Changes the password of whoever is signed in, or chooses their first. */
export function ChangePassword() {
  const [chosen, setChosen] = useState<boolean>();
  const [answer, setAnswer] = useState<Answer>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let current = true;
    getJson<{ chosen: boolean }>('/api/password').then(
      (found) => current && setChosen(found.chosen),
      () =>
        current && setAnswer({ done: false, message: "Can't reach the server, so your password can't be changed." }),
    );
    return () => {
      current = false;
    };
  }, []);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget as HTMLFormElement;
    setBusy(true);
    const result = await ask('PUT', '/api/password', Object.fromEntries(new FormData(form)));
    setBusy(false);
    setAnswer(result);
    if (!result.done) return;
    form.reset();
    setChosen(true);
  };

  return (
    <>
      {chosen !== undefined && (
        <form className="sign-in" onSubmit={save}>
          <strong>{chosen ? 'Change your password' : 'Choose a password'}</strong>
          {!chosen && <p>You don't have one yet. You'll need it to sign in again.</p>}
          {chosen && (
            <label>
              Current password
              <input name="current" type="password" required maxLength={200} autoComplete="current-password" />
            </label>
          )}
          <NewPassword />
          <button disabled={busy}>Save password</button>
        </form>
      )}
      <p className={answer?.done ? '' : 'problem'} role="status">
        {answer?.message}
      </p>
    </>
  );
}
