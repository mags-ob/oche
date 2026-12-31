import { type Season, type Standing, wear } from '@oche/rules';
import { useState } from 'react';
import { useFetched } from './server.ts';
import type { Sync } from './sync.ts';
import { Choice, Swatch, paint } from './ui.tsx';

const signed = (legs: number) => `${legs > 0 ? '+' : legs < 0 ? '−' : ''}${Math.abs(legs)}`;

export function Standings({ seasons, sync }: { seasons: Season[]; sync: Sync }) {
  const [perSide, setPerSide] = useState<1 | 2>(1);
  const [picked, setPicked] = useState<string>();
  const season = seasons.find(({ id }) => id === picked) ?? seasons[0];
  const { data, failed } = useFetched<{ rows: (Standing & { name: string; guest: boolean })[] }>(
    season && `/api/seasons/${season.id}/standings?players=${perSide}`,
    sync.version,
  );
  if (!season) {
    return (
      <>
        <h1>Season standings</h1>
        <p className="muted spaced">No season has been started yet. Start one from Manage.</p>
      </>
    );
  }
  const colorOf = (id: string) => wear([[id]], sync.players ?? [])[0];
  return (
    <>
      <h1>Season standings</h1>
      {seasons.length > 1 ? (
        <select aria-label="Season" value={season.id} onChange={(event) => setPicked(event.target.value)}>
          {seasons.map(({ id, name, endedAt }) => (
            <option key={id} value={id}>
              {name}
              {endedAt && ' (ended)'}
            </option>
          ))}
        </select>
      ) : (
        <p className="muted spaced">{season.name}</p>
      )}
      <Choice
        className="segments short"
        label="Table"
        value={perSide}
        onChange={setPerSide}
        options={[
          [1, 'Singles'],
          [2, 'Doubles'],
        ]}
      />
      {failed && (
        <p className="notice" role="status">
          Can't reach the server{data ? ', so this may be out of date' : ' to get the standings'}.
        </p>
      )}
      {data &&
        (data.rows.length ? (
          <>
            {data.rows
              .filter(({ rank }) => rank === 1)
              .map((row) => (
                <section className="leader" key={row.player} style={paint(colorOf(row.player))}>
                  <div>
                    <p>{season.endedAt ? 'Won the season' : 'Leading'}</p>
                    <h2>{row.name}</h2>
                    <p>
                      {row.won} won of {row.played}, legs {signed(row.legDifference)}
                    </p>
                  </div>
                  <div>
                    <p>Points a match</p>
                    <p className="num">{row.pointsPerMatch.toFixed(2)}</p>
                  </div>
                </section>
              ))}
            <table className="standings">
              <thead>
                <tr>
                  <th className="name">
                    <span aria-hidden="true">#</span>
                    <span className="unseen">Rank</span>
                  </th>
                  <th className="name">Player</th>
                  <th>Played</th>
                  <th>Won</th>
                  <th>Points a match</th>
                  <th>Legs</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => (
                  <tr key={row.player}>
                    <td className="name">{row.rank ?? '–'}</td>
                    <td className="name">
                      <Swatch color={colorOf(row.player)} />
                      {row.name}
                      {row.guest && <span className="small muted"> (guest)</span>}
                    </td>
                    <td>{row.played}</td>
                    <td>{row.won}</td>
                    <td>{row.pointsPerMatch.toFixed(2)}</td>
                    <td>{signed(row.legDifference)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : (
          <p className="muted spaced">
            No {perSide === 1 ? 'singles' : 'doubles'} matches finished this season. Finish one and it shows up here.
          </p>
        ))}
      {season.minimumMatches > 1 && (
        <p className="small muted spaced">Players are ranked after {season.minimumMatches} season matches.</p>
      )}
    </>
  );
}
