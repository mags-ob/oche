import type { Season } from '@oche/rules';
import { type FormEvent, Fragment, useState } from 'react';
import { MatchRow, namesIn } from './MatchRow.tsx';
import { type Answer, ask, useFetched } from './server.ts';
import { stateOf, thisDevice } from './store.ts';
import type { Sync } from './sync.ts';
import { type Device, Icon } from './ui.tsx';

const day = (time: string) => new Date(time).toLocaleDateString(undefined, { dateStyle: 'medium' });

interface Access {
  devices: { id: string; name: string; tablet: 0 | 1; lastSeen: string }[];
  managers: { id: string; name: string }[];
}

type Section = 'season' | 'players' | 'guests' | 'matches' | 'devices' | 'managers';

interface Question {
  id: string;
  title: string;
  text: string;
  no: string;
  yes: string;
  request: Parameters<typeof ask>;
}

export function Manage({ device, seasons, sync }: { device: Device; seasons: Season[]; sync: Sync }) {
  const [answer, setAnswer] = useState<Answer>();
  const [busy, setBusy] = useState(false);
  const [section, setSection] = useState<Section>();
  /** What's waiting for a yes. */
  const [asking, setAsking] = useState<string>();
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

  const count = (list: unknown[], one: string, many: string) => `${list.length} ${list.length === 1 ? one : many}`;
  const sections = {
    season: ['Season', running?.name ?? 'None running'],
    players: ['Players', count(players, 'player', 'players')],
    guests: ['Guests', guests.length ? count(guests, 'to turn into a player', 'to turn into players') : 'No guests'],
    matches: ['Matches', 'Correct a match'],
    devices: ['Devices', access ? `${access.devices.length} signed in` : ''],
    managers: ['Managers', access?.managers.map(({ name }) => name).join(', ') ?? ''],
  } as const;
  const wide = device === 'landscape';
  const shownSection = section ?? (wide ? 'season' : undefined);
  const open = (next?: Section) => {
    setSection(next);
    setAsking(undefined);
    setAnswer(undefined);
  };

  /** Asks before doing something that's hard to take back. */
  const confirm = ({ id, title, text, no, yes, request }: Question) =>
    asking === id && (
      <div className="ask" role="group" aria-label={title}>
        <strong>{title}</strong>
        <p>{text}</p>
        <span className="pair">
          <button onClick={() => setAsking(undefined)}>{no}</button>
          <button
            className="danger"
            disabled={busy}
            onClick={() => {
              setAsking(undefined);
              void run(...request);
            }}
          >
            {yes}
          </button>
        </span>
      </div>
    );

  return (
    <>
      <h1>Manage</h1>
      <div className="split">
        {(wide || !section) && (
          <div className="list" role="group" aria-label="Sections">
            {(Object.keys(sections) as Section[]).map((key) => (
              <button key={key} aria-current={key === shownSection ? 'true' : undefined} onClick={() => open(key)}>
                <span>
                  {sections[key][0]} <small>{sections[key][1]}</small>
                </span>
              </button>
            ))}
          </div>
        )}
        <div>
          {!wide && section && (
            <button className="back" onClick={() => open()}>
              <Icon name="back" />
              All sections
            </button>
          )}
          <p className={`notice said ${answer?.done ? '' : 'problem'}`} role="status">
            {answer?.message ??
              (sync.online === false ? "Can't reach the server, so nothing here can be changed." : '')}
          </p>

          {shownSection === 'season' && (
            <>
              <h2>Season</h2>
              {running ? (
                <>
                  <div className="row">
                    <span>
                      {running.name}
                      <span className="small muted">
                        Started {day(running.startedAt)}. Ranked after {running.minimumMatches}{' '}
                        {running.minimumMatches === 1 ? 'match' : 'matches'}.
                      </span>
                    </span>
                    <button onClick={() => setAsking('season')}>End season</button>
                  </div>
                  {confirm({
                    id: 'season',
                    title: `End ${running.name}?`,
                    text: "Its standings are kept, but nothing more counts for it. This can't be undone.",
                    no: 'Keep it running',
                    yes: 'End it for good',
                    request: ['POST', `/api/seasons/${running.id}/end`],
                  })}
                </>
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
            </>
          )}
          {shownSection === 'players' && (
            <>
              <h2>Add a player</h2>
              <form
                className="fields"
                onSubmit={submit(({ name, email }) => run('POST', '/api/players', { name, email }))}
              >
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

              <h2>Give a player a code</h2>
              <p className="muted">
                For someone who has no password yet, or has forgotten it. They use the code to choose a new one.
              </p>
              <form
                className="fields"
                onSubmit={submit(({ player, password }) => run('POST', `/api/players/${player}/code`, { password }))}
              >
                <label>
                  Player who needs a code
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
                  Your own password
                  <input name="password" type="password" required maxLength={200} autoComplete="current-password" />
                </label>
                <button disabled={busy}>Get a code</button>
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
          )}
          {shownSection === 'guests' && (
            <>
              <h2>Turn guests into players</h2>
              {guests.length === 0 && (
                <p className="muted">
                  No guests yet. Add one while setting up a match, then give them an email address here.
                </p>
              )}
              {guests.map(({ id, name }) => {
                const last = lastPlayed(id);
                return (
                  <div className="row" key={id}>
                    <span>
                      {name}
                      {last && <span className="small muted">Last played {day(last.startedAt)}</span>}
                    </span>
                    <form
                      className="find"
                      onSubmit={submit(({ email }) => run('PUT', `/api/players/${id}/email`, { email }))}
                    >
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
            </>
          )}
          {shownSection === 'matches' && (
            <>
              <h2>Correct a match</h2>
              {finished.length === 0 && <p className="muted">Finished matches appear here.</p>}
              {finished.slice(0, shown).map(({ match, state }) => (
                <Fragment key={match.id}>
                  <MatchRow match={match} state={state} nameOf={namesIn(match)}>
                    {match.type !== 'tournament' && state.ending !== 'no contest' && (
                      <button disabled={busy} onClick={() => setAsking(match.id)}>
                        {match.type === 'season' ? 'Change to casual' : 'Count for season'}
                      </button>
                    )}
                  </MatchRow>
                  {confirm(
                    match.type === 'season'
                      ? {
                          id: match.id,
                          title: 'Change this match to casual?',
                          text: "It'll be taken out of the standings.",
                          no: 'Leave it as it is',
                          yes: 'Make it casual',
                          request: ['PUT', `/api/matches/${match.id}/type`, { type: 'casual' }],
                        }
                      : {
                          id: match.id,
                          title: 'Count this match for the season?',
                          text: "It'll be added to the standings.",
                          no: 'Leave it as it is',
                          yes: 'Count it',
                          request: ['PUT', `/api/matches/${match.id}/type`, { type: 'season' }],
                        },
                  )}
                </Fragment>
              ))}
              {finished.length > shown && (
                <button className="link" onClick={() => setShown(shown + 20)}>
                  Show older matches
                </button>
              )}
            </>
          )}
          {shownSection === 'devices' && (
            <>
              <h2>Signed-in devices</h2>
              {access?.devices.map((device) => (
                <Fragment key={device.id}>
                  <div className="row">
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
                        disabled={busy}
                        aria-label={`Sign out ${device.name}`}
                        onClick={() => setAsking(device.id)}
                      >
                        Sign out
                      </button>
                    )}
                  </div>
                  {confirm({
                    id: device.id,
                    title: `Sign out ${device.name}?`,
                    text: device.tablet
                      ? "It'll need a new code from here before anyone can score on it again."
                      : 'Its owner can sign in again with their password.',
                    no: 'Keep it signed in',
                    yes: 'Sign it out',
                    request: ['POST', `/api/devices/${device.id}/sign-out`],
                  })}
                </Fragment>
              ))}

              <h2>Shared tablets</h2>
              <p className="muted">A shared tablet can start and score matches for anyone, but it can't manage.</p>
              <form className="fields" onSubmit={submit(({ name }) => run('POST', '/api/tablets', { name }))}>
                <label>
                  Tablet name, such as Board 1
                  <input name="name" required maxLength={30} pattern=".*\S.*" autoComplete="off" />
                </label>
                <button disabled={busy}>Get a tablet code</button>
              </form>
            </>
          )}
          {shownSection === 'managers' && (
            <>
              <h2>Managers</h2>
              {access?.managers.map(({ id, name }) => (
                <Fragment key={id}>
                  <div className="row">
                    <span>{name}</span>
                    {access.managers.length > 1 && (
                      <button disabled={busy} aria-label={`Remove ${name} as a manager`} onClick={() => setAsking(id)}>
                        Remove
                      </button>
                    )}
                  </div>
                  {confirm({
                    id,
                    title: `Remove ${name} as a manager?`,
                    text: "They stay a player, but can't change anything here.",
                    no: 'Keep as manager',
                    yes: 'Remove manager',
                    request: ['PUT', `/api/players/${id}/manager`, { manager: false }],
                  })}
                </Fragment>
              ))}
              <h2>Add a manager</h2>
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
            </>
          )}
        </div>
      </div>
    </>
  );
}
