import { isCountryName } from "../games/country.ts";
import { pickNumber } from "../pools/draft-order.ts";
import { listedName } from "../pools/listed-pick.ts";
import type { PickConflict } from "../sheets/sync-sheets.ts";
import { poolName } from "../pools/pool.ts";
import type { CheckPage, CheckPlayer } from "./check-page.ts";

export function CheckPageView({ page }: { page: CheckPage }) {
  const { unpublished, anyAwaiting, checkName, probablyCut, conflicts } = page;
  return (
    <main className="check-page">
      <h1>Check</h1>

      {unpublished.length > 0 && (
        <p>
          IIHF hasn't published the squads of {unpublished.join(", ")}. Their skater picks are awaiting squad, so they
          aren't listed here yet.
        </p>
      )}
      {!anyAwaiting && checkName.length === 0 && probablyCut.length === 0 && <p>Every drafted pick is matched.</p>}

      {checkName.length > 0 && (
        <>
          <h2>Check the name</h2>
          <p>
            Paste each entry you've confirmed into the array in <code>src/matching/player-overrides.json</code>, with a
            comma between entries. It applies from the next deploy.
          </p>
          <PlayerTable label="Check the name" players={checkName} showSuggestions />
        </>
      )}

      {probablyCut.length > 0 && (
        <>
          <h2>Probably cut</h2>
          <p>
            Nobody in that country's squad has a similar name. The managers may need a replacement before the first
            game.
          </p>
          {probablyCut.some((player) => !isCountryName(player.country)) && (
            <p>A country that isn't in the tournament is a mistake in the sheet's Team column. Fix it there.</p>
          )}
          <PlayerTable label="Probably cut" players={probablyCut} />
        </>
      )}

      <h2>Conflicts</h2>
      {conflicts.length === 0 ? (
        <p>No draft pick is claimed twice.</p>
      ) : (
        <>
          <p>Nothing is scored for these until the sheet is fixed.</p>
          {conflicts.map((conflict) => (
            <ConflictBlock key={`${conflict.pool}-${conflict.draftPick}`} conflict={conflict} />
          ))}
        </>
      )}
    </main>
  );
}

/** One list's table. `showSuggestions` adds their column, for the list that has any. */
function PlayerTable({
  label,
  players,
  showSuggestions = false,
}: {
  label: string;
  players: CheckPlayer[];
  showSuggestions?: boolean;
}) {
  return (
    // Takes focus, so a keyboard can scroll the table where it is wider than the screen.
    <div className="scroller" role="region" aria-label={label} tabIndex={0}>
      <table className="check">
        <thead>
          <tr>
            <th scope="col">Player</th>
            <th scope="col">Pos</th>
            <th scope="col">Country</th>
            <th scope="col">Picks</th>
            {showSuggestions && <th scope="col">Suggestions</th>}
          </tr>
        </thead>
        <tbody>
          {players.map((player) => (
            <tr key={`${player.country}|${player.name}`}>
              <td>{player.name}</td>
              <td>{player.positions.join(", ")}</td>
              <td>{player.country}</td>
              <td>
                <ul className="check-picks">
                  {player.picks.map(({ pool, draftPick, handle }) => (
                    <li key={`${pool}-${draftPick}`}>
                      {poolName(pool)}, pick {pickNumber(pool, draftPick)}, {handle}
                    </li>
                  ))}
                </ul>
              </td>
              {showSuggestions && (
                <td>
                  <Suggestions player={player} />
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Suggestions({ player: { country, offSquadPlayerId, suggestions } }: { player: CheckPlayer }) {
  return (
    <>
      {offSquadPlayerId !== null && (
        <p>
          Its override names IIHF player {offSquadPlayerId}, who isn't in the {country} squad.
        </p>
      )}
      <ul className="suggestions">
        {suggestions.map(({ playerId, name, birthDate, club, override }) => (
          <li key={playerId}>
            <code>{JSON.stringify(override)}</code> (
            {[name, birthDate && `born ${birthDate}`, club].filter(Boolean).join(", ")})
          </li>
        ))}
      </ul>
    </>
  );
}

function ConflictBlock({ conflict }: { conflict: PickConflict }) {
  return (
    <section>
      <h3>
        {poolName(conflict.pool)}, pick {pickNumber(conflict.pool, conflict.draftPick)}
      </h3>
      <ul>
        {conflict.claims.map((claim, index) => (
          <li key={index}>
            {claim.handle}: {listedName(claim)} ({claim.pos}, {claim.country})
          </li>
        ))}
      </ul>
    </section>
  );
}
