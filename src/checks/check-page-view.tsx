import { pickNumber } from "../pools/draft-order.ts";
import { listedName } from "../pools/listed-pick.ts";
import { poolName } from "../pools/pool.ts";
import type { PickConflict } from "../sheets/sync-sheets.ts";
import type { CheckPage, UnmatchedView } from "./check-page.ts";

export function CheckPageView({ page }: { page: CheckPage }) {
  return (
    <main className="check-page">
      <h1>Check</h1>

      <h2>Unmatched picks</h2>
      {page.unmatched.length === 0 ? (
        <p>Every drafted pick is matched.</p>
      ) : (
        <>
          <p>
            Paste each entry you've confirmed into the array in <code>src/matching/player-overrides.json</code>, with a
            comma between entries. It applies from the next deploy.
          </p>
          {/* Takes focus, so a keyboard can scroll the table where it is wider than the screen. */}
          <div className="scroller" role="region" aria-label="Unmatched picks" tabIndex={0}>
            <table className="check">
              <thead>
                <tr>
                  <th scope="col">Pool</th>
                  <th scope="col">Pick</th>
                  <th scope="col">Manager</th>
                  <th scope="col">Player</th>
                  <th scope="col">Pos</th>
                  <th scope="col">Country</th>
                  <th scope="col">Suggestions</th>
                </tr>
              </thead>
              <tbody>
                {page.unmatched.map((pick) => (
                  <UnmatchedRow key={`${pick.pool}-${pick.draftPick}`} pick={pick} />
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <h2>Conflicts</h2>
      {page.conflicts.length === 0 ? (
        <p>No draft pick is claimed twice.</p>
      ) : (
        <>
          <p>Nothing is scored for these until the sheet is fixed.</p>
          {page.conflicts.map((conflict) => (
            <ConflictBlock key={`${conflict.pool}-${conflict.draftPick}`} conflict={conflict} />
          ))}
        </>
      )}
    </main>
  );
}

function UnmatchedRow({ pick }: { pick: UnmatchedView }) {
  return (
    <tr>
      <td>{pick.pool.toUpperCase()}</td>
      <td>{pickNumber(pick.pool, pick.draftPick)}</td>
      <td>{pick.handle}</td>
      <td>{pick.player}</td>
      <td>{pick.pos}</td>
      <td>{pick.country}</td>
      <td>
        {pick.offRosterPlayerId !== null && (
          <p>
            Its override names IIHF player {pick.offRosterPlayerId}, who isn't on the {pick.country} roster.
          </p>
        )}
        {pick.suggestions.length === 0 ? (
          "None close enough"
        ) : (
          <ul>
            {pick.suggestions.map((suggestion) => (
              <li key={suggestion.playerId}>
                <code>{JSON.stringify(suggestion.override)}</code> ({suggestion.name})
              </li>
            ))}
          </ul>
        )}
      </td>
    </tr>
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
