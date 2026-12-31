import type { Me } from '@oche/rules';
import { type FormEvent, useEffect, useState } from 'react';
import { BullPicture } from './Board.tsx';
import { type Whoami, ask, getJson } from './server.ts';

interface Props {
  /** Matches saved here that the server doesn't have yet. */
  waiting: number;
  onSignedIn: (me: Me) => void;
  /** The way back to a match that's still being scored. */
  onBack?: () => void;
}

type Step = 'email' | 'code' | 'tablet';

export function SignIn({ waiting, onSignedIn, onBack }: Props) {
  const [server, setServer] = useState<Whoami>();
  const [unreachable, setUnreachable] = useState(false);
  const [step, setStep] = useState<Step>('email');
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

  const submit = (url: string, next?: Step) => async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget as HTMLFormElement));
    setBusy(true);
    setNotice('');
    const answer = await ask<Whoami>('POST', url, fields);
    setBusy(false);
    if (answer.done && answer.me) return onSignedIn(answer.me);
    if (answer.done && next) return go(next);
    setNotice(answer.message);
  };
  const go = (to: Step) => {
    setNotice('');
    setStep(to);
  };

  const code = (label: string, hint: string, numbers = false) => (
    <label>
      {label}
      <input
        key={step}
        name="code"
        required
        autoFocus
        maxLength={20}
        autoComplete={numbers ? 'one-time-code' : 'off'}
        inputMode={numbers ? 'numeric' : 'text'}
        autoCapitalize="characters"
        spellCheck={false}
      />
      <span className="small">{hint}</span>
    </label>
  );
  const email = (
    <label>
      Email address
      <input name="email" type="email" required maxLength={254} autoComplete="email" />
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
        <button className="primary" disabled={busy}>
          Set up Oche
        </button>
      </form>
    );
  } else if (step === 'email') {
    form = (
      <>
        <form className="sign-in" onSubmit={submit('/api/sign-in', 'code')}>
          <p>Use the email address your manager added you with.</p>
          {email}
          <button className="primary" disabled={busy}>
            Get a code
          </button>
        </form>
        <button className="link" onClick={() => go('tablet')}>
          This is a shared tablet
        </button>
      </>
    );
  } else if (step === 'code') {
    form = (
      <>
        <form className="sign-in" onSubmit={submit('/api/sign-in/code')}>
          <p>If a player has that address, there's a code for them. It works for 10 minutes.</p>
          {code(
            '6-digit code',
            server.sendsEmail ? 'Check your email.' : "Email isn't set up yet, so the code is in the server's log.",
            true,
          )}
          <button className="primary" disabled={busy}>
            Sign in
          </button>
        </form>
        <button className="link" onClick={() => go('email')}>
          Use another address or get a new code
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
        <button className="link" onClick={() => go('email')}>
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
