import { GameState, Matchup } from "../ui/game-summary.tsx";
import { PickColumns, PickRow } from "./pick-table.tsx";
import type { GameStake, PoolGame } from "./pool-game.ts";
import { PoolHeader } from "./pool-header.tsx";
import { gamePath } from "./pool.ts";

export function GamePage({ page: { pool, game, stake, updatedAt } }: { page: PoolGame }) {
  return (
    <main>
      <PoolHeader pool={pool} view="schedule" pathIn={(other) => gamePath(other, game.number)} updatedAt={updatedAt} />
      <section className="game-summary">
        <p className="quiet">{game.stage}</p>
        <h2>
          <Matchup game={game} />
        </h2>
        <p>
          <GameState game={game} />
        </p>
      </section>
      {stake ? <Stake stake={stake} /> : <p>Matchup not yet decided.</p>}
    </main>
  );
}

/** One table, so the columns line up from one Manager to the next. */
function Stake({ stake: { managers, noPicks } }: { stake: GameStake }) {
  return (
    <>
      {managers.length > 0 && (
        <table className="roster">
          <thead>
            <PickColumns />
          </thead>
          {managers.map(({ handle, points, picks }) => (
            <tbody key={handle}>
              <tr>
                <th scope="rowgroup" colSpan={8} className="manager-heading">
                  {handle}
                  <span className="manager-points">
                    {points} {points === 1 ? "pt" : "pts"}
                  </span>
                </th>
              </tr>
              {picks.map((pick) => (
                <PickRow key={pick.draftPick} pick={pick} />
              ))}
            </tbody>
          ))}
        </table>
      )}
      {noPicks.length > 0 && <p className="quiet">No picks: {noPicks.join(", ")}</p>}
    </>
  );
}
