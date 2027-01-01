import type { Me } from '@oche/rules';
import { type FormEvent, useEffect, useState } from 'react';
import { BullPicture } from './Board.tsx';
import { NewPassword } from './Password.tsx';
import { type Whoami, ask, getJson } from './server.ts';

interface Props {
  /** Matches saved here that the server doesn't have yet. */
  waiting: number;
  onSignedIn: (me: Me) => void;
  /** The way back to a match that's still being scored. */
  onBack?: () => void;
}

type Step = 'password' | 'code' | 'tablet';

export function SignIn({ waiting, onSignedIn, onBack }: Props) {
  const [server, setServer] = useState<Whoami>();
  const [unreachable, setUnreachable] = useState(false);
  const [step, setStep] = useState<Step>('password');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (server) return;
    let again: ReturnType<typeof setTimeout>;
    let stopped = false;
    const reach = () =>
      getJson<Whoami>('/api/me').then(
        (answer) => {
          if (stopped) return;
          if (answer.me) onSignedIn(answer.me);
          else setServer(answer);
        },
        () => {
          if (stopped) return;
          setUnreachable(true);
          again = setTimeout(reach, 3000);
        },
      );
    void reach();
    return () => {
      stopped = true;
      clearTimeout(again);
    };
  }, [server, onSignedIn]);

  const submit = (url: string) => async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget as HTMLFormElement));
    setBusy(true);
    setNotice('');
    const answer = await ask<Whoami>('POST', url, fields);
    setBusy(false);
    if (answer.done && answer.me) return onSignedIn(answer.me);
    setNotice(answer.message);
  };
  const go = (to: Step) => {
    setNotice('');
    setStep(to);
  };

  const code = (label: string, hint: string) => (
    <label>
      {label}
      <input
        key={step}
        name="code"
        required
        maxLength={20}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
      />
      <span className="small">{hint}</span>
    </label>
  );
  const email = (
    <label>
      Email address
      <input name="email" type="email" required maxLength={254} autoComplete="username" />
    </label>
  );

  let form;
  if (!server) {
    form = (
      <p className="muted" role="status">
        {unreachable ? "Can't reach the server. Trying again." : 'Connecting.'}
      </p>
    );
  } else if (!server.isSetUp) {
    form = (
      <form className="sign-in" onSubmit={submit('/api/setup')}>
        <p>Nobody has set this up yet. You'll be its first manager.</p>
        {code('Setup code', "It's in the server's log, where the server was started.")}
        <label>
          Your name
          <input name="name" required maxLength={30} pattern=".*\S.*" autoComplete="name" />
        </label>
        {email}
        <NewPassword />
        <button className="primary" disabled={busy}>
          Set up Oche
        </button>
      </form>
    );
  } else if (step === 'password') {
    form = (
      <>
        <form className="sign-in" onSubmit={submit('/api/sign-in')}>
          <p>Use the email address your manager added you with.</p>
          {email}
          <label>
            Password
            <input name="password" type="password" required maxLength={200} autoComplete="current-password" />
          </label>
          <button className="primary" disabled={busy}>
            Sign in
          </button>
        </form>
        <p>
          <button className="link" onClick={() => go('code')}>
            First time here, or forgot your password?
          </button>
        </p>
        <button className="link" onClick={() => go('tablet')}>
          This is a shared tablet
        </button>
      </>
    );
  } else if (step === 'code') {
    form = (
      <>
        <form className="sign-in" onSubmit={submit('/api/sign-in/code')}>
          <p>Ask a manager for a code, then choose your own password.</p>
          {email}
          {code('Code', 'A manager gets one under Manage, Players.')}
          <NewPassword />
          <button className="primary" disabled={busy}>
            Save and sign in
          </button>
        </form>
        <button className="link" onClick={() => go('password')}>
          Sign in with a password instead
        </button>
      </>
    );
  } else {
    form = (
      <>
        <form className="sign-in" onSubmit={submit('/api/sign-in/tablet')}>
          <p>Everyone at the board can use a shared tablet to start and score matches.</p>
          {code('Tablet code', 'A manager gets one under Manage, Devices.')}
          <button className="primary" disabled={busy}>
            Sign in tablet
          </button>
        </form>
        <button className="link" onClick={() => go('password')}>
          Sign in as a player instead
        </button>
      </>
    );
  }

  return (
    <div className="page">
      <div className="inner sign-in-page">
        <BullPicture />
        <h1>{server && !server.isSetUp ? 'Set up Oche' : 'Sign in to Oche'}</h1>
        {waiting > 0 && (
          <p className="muted spaced">
            {waiting === 1 ? '1 match' : `${waiting} matches`} saved here will be sent after you sign in.
          </p>
        )}
        <p className="notice problem" role="alert">
          {notice}
        </p>
        {form}
        {onBack && (
          <p>
            <button className="link" onClick={onBack}>
              Back to the match
            </button>
          </p>
        )}
      </div>
    </div>
  );
}
