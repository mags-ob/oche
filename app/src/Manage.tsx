import type { Season } from '@oche/rules';
import { type FormEvent, useState } from 'react';
import { MatchRow, namesIn } from './MatchRow.tsx';
import { type Answer, ask, useFetched } from './server.ts';
import { stateOf, thisDevice } from './store.ts';
import type { Sync } from './sync.ts';

const day = (time: string) => new Date(time).toLocaleDateString(undefined, { dateStyle: 'medium' });

interface Access {
  devices: { id: string; name: string; tablet: 0 | 1; lastSeen: string }[];
  managers: { id: string; name: string }[];
}

export function Manage({ seasons, sync }: { seasons: Season[]; sync: Sync }) {
  const [answer, setAnswer] = useState<Answer>();
  const [busy, setBusy] = useState(false);
  const [ending, setEnding] = useState(false);
  const [shown, setShown] = useState(12);

  async function run(...request: Parameters<typeof ask>): Promise<boolean> {
    setBusy(true);
    const result = await ask(...request);
    setBusy(false);
    setAnswer(result);
    return result.done;
  }

  /** Sends a form's fields, and clears it if that worked. */
  const submit = (send: (fields: Record<string, string>) => Promise<boolean>) => async (event: FormEvent) => {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const fields = Object.fromEntries(new FormData(form)) as Record<string, string>;
    if (!busy && (await send(fields))) form.reset();
  };

  const { data: access } = useFetched<Access>('/api/access', sync.version);
  const players = (sync.players ?? []).filter((person) => !person.guest);
  const running = seasons.find((season) => !season.endedAt);
  const guests = (sync.players ?? []).filter((person) => person.guest);
  const finished = sync.shared.map((match) => ({ match, state: stateOf(match) })).filter(({ state }) => state.ending);
  const lastPlayed = (id: string) => sync.shared.find((match) => match.setup.sides.flat().includes(id));

  return (
    <>
      <h1>Manage</h1>
      <p className={`notice said ${answer?.done ? '' : 'problem'}`} role="status">
        {answer?.message ?? (sync.online === false ? "Can't reach the server, so nothing here can be changed." : '')}
      </p>

      <h2>Season</h2>
      {running ? (
        <div className="row">
          <span>
            {running.name}
            <span className="small muted">
              Started {day(running.startedAt)}. Ranked after {running.minimumMatches}{' '}
              {running.minimumMatches === 1 ? 'match' : 'matches'}.
            </span>
          </span>
          {ending ? (
            <span className="pair">
              <button onClick={() => setEnding(false)}>Keep it running</button>
              <button
                className="side-a"
                disabled={busy}
                onClick={() => {
                  setEnding(false);
                  void run('POST', `/api/seasons/${running.id}/end`);
                }}
              >
                End it for good
              </button>
            </span>
          ) : (
            <button onClick={() => setEnding(true)}>End season</button>
          )}
        </div>
      ) : (
        <form
          className="fields"
          onSubmit={submit(({ name, minimum }) =>
            run('POST', '/api/seasons', { name, minimumMatches: Number(minimum) }),
          )}
        >
          <label>
            Season name
            <input name="name" required maxLength={30} pattern=".*\S.*" autoComplete="off" />
          </label>
          <label>
            Matches before someone is ranked
            <input name="minimum" type="number" min={1} max={100} defaultValue={5} required />
          </label>
          <button disabled={busy}>Start season</button>
        </form>
      )}

      <h2>Add a player</h2>
      <form className="fields" onSubmit={submit(({ name, email }) => run('POST', '/api/players', { name, email }))}>
        <label>
          Name
          <input name="name" required maxLength={30} pattern=".*\S.*" autoComplete="off" />
        </label>
        <label>
          Email address
          <input name="email" type="email" required maxLength={254} autoComplete="off" />
        </label>
        <button disabled={busy}>Add player</button>
      </form>

      <h2>Turn guests into players</h2>
      {guests.length === 0 && (
        <p className="muted">No guests yet. Add one while setting up a match, then give them an email address here.</p>
      )}
      {guests.map(({ id, name }) => {
        const last = lastPlayed(id);
        return (
          <div className="row" key={id}>
            <span>
              {name}
              {last && <span className="small muted">Last played {day(last.startedAt)}</span>}
            </span>
            <form className="find" onSubmit={submit(({ email }) => run('PUT', `/api/players/${id}/email`, { email }))}>
              <input
                name="email"
                type="email"
                required
                maxLength={254}
                autoComplete="off"
                placeholder="Email address"
                aria-label={`Email address for ${name}`}
              />
              <button disabled={busy} aria-label={`Make ${name} a player`}>
                Add
              </button>
            </form>
          </div>
        );
      })}

      <h2>Correct a match</h2>
      {finished.length === 0 && <p className="muted">Finished matches appear here.</p>}
      {finished.slice(0, shown).map(({ match, state }) => (
        <MatchRow key={match.id} match={match} state={state} nameOf={namesIn(match)}>
          {match.type === 'season' ? (
            <button
              className="link"
              disabled={busy}
              onClick={() => void run('PUT', `/api/matches/${match.id}/type`, { type: 'casual' })}
            >
              Change to casual
            </button>
          ) : match.type === 'tournament' || state.ending === 'no contest' ? null : match.guestPlayed ? (
            <span className="small muted">Guest played, stays casual</span>
          ) : (
            <button
              className="link"
              disabled={busy}
              onClick={() => void run('PUT', `/api/matches/${match.id}/type`, { type: 'season' })}
            >
              Count for season
            </button>
          )}
        </MatchRow>
      ))}
      {finished.length > shown && (
        <button className="link" onClick={() => setShown(shown + 20)}>
          Show older matches
        </button>
      )}

      <h2>Shared tablets</h2>
      <p className="muted">A shared tablet can start and score matches for anyone, but it can't manage.</p>
      <form className="fields" onSubmit={submit(({ name }) => run('POST', '/api/tablets', { name }))}>
        <label>
          Tablet name, such as Board 1
          <input name="name" required maxLength={30} pattern=".*\S.*" autoComplete="off" />
        </label>
        <button disabled={busy}>Get a tablet code</button>
      </form>

      <h2>Signed-in devices</h2>
      {access?.devices.map((device) => (
        <div className="row" key={device.id}>
          <span>
            {device.name}
            <span className="small muted">
              {device.id === thisDevice().id
                ? 'This device'
                : `${device.tablet ? 'Shared tablet. ' : ''}Last connected ${day(device.lastSeen)}`}
            </span>
          </span>
          {device.id !== thisDevice().id && (
            <button
              className="link"
              disabled={busy}
              aria-label={`Sign out ${device.name}`}
              onClick={() => void run('POST', `/api/devices/${device.id}/sign-out`)}
            >
              Sign out
            </button>
          )}
        </div>
      ))}

      <h2>Managers</h2>
      {access?.managers.map(({ id, name }) => (
        <div className="row" key={id}>
          <span>{name}</span>
          {access.managers.length > 1 && (
            <button
              className="link"
              disabled={busy}
              aria-label={`Remove ${name} as a manager`}
              onClick={() => void run('PUT', `/api/players/${id}/manager`, { manager: false })}
            >
              Remove
            </button>
          )}
        </div>
      ))}
      <form
        className="fields"
        onSubmit={submit(({ player }) => run('PUT', `/api/players/${player}/manager`, { manager: true }))}
      >
        <label>
          New manager
          <select name="player" required defaultValue="">
            <option value="" disabled>
              Choose a player
            </option>
            {players
              .filter(({ id }) => !access?.managers.some((manager) => manager.id === id))
              .map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
          </select>
        </label>
        <button disabled={busy}>Make manager</button>
      </form>

      <h2>Change an email address</h2>
      <p className="muted">The player is signed out everywhere, and signs in again with the new address.</p>
      <form
        className="fields"
        onSubmit={submit(({ player, email }) => run('PUT', `/api/players/${player}/new-email`, { email }))}
      >
        <label>
          Player
          <select name="player" required defaultValue="">
            <option value="" disabled>
              Choose a player
            </option>
            {players.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          New email address
          <input name="email" type="email" required maxLength={254} autoComplete="off" />
        </label>
        <button disabled={busy}>Change address</button>
      </form>
    </>
  );
}
