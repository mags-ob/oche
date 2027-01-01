import type { Me } from '@oche/rules';
import { useState } from 'react';
import { ChangePassword } from './Password.tsx';

/** Says who's signed in, and lets them sign out or change their password. */
export function Account({
  me,
  waiting,
  onSignOut,
}: {
  me: Me;
  waiting: number;
  onSignOut: () => Promise<string | undefined>;
}) {
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<string>();
  if (!asking) {
    return (
      <button className="link small account" onClick={() => setAsking(true)}>
        {me.kind === 'player' ? `Signed in as ${me.name}` : `Shared tablet, ${me.name}`}
      </button>
    );
  }
  return (
    <div className="account-panel">
      <p>
        Sign out of this device?
        {waiting > 0 &&
          ` ${waiting === 1 ? "1 match hasn't" : `${waiting} matches haven't`} been sent yet, and will wait here until someone signs in.`}
        {me.kind === 'tablet' && ' A manager has to sign it in again.'}
      </p>
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
      <span className="pair">
        <button onClick={() => setAsking(false)}>Stay signed in</button>
        <button onClick={async () => setProblem(await onSignOut())}>Sign out</button>
      </span>
      {me.kind === 'player' && <ChangePassword />}
    </div>
  );
}
