import { GameState, Matchup } from "../ui/game-summary.tsx";
import { LiveGames } from "../ui/live-games.tsx";
import { PickColumns, PickRow } from "./pick-table.tsx";
import type { GamePick, PoolGame } from "./pool-game.ts";
import { PoolHeader } from "./pool-header.tsx";
import { gamePath, type Pool } from "./pool.ts";

export function GamePage({ page: { pool, game, picks, updatedAt, liveGames } }: { page: PoolGame }) {
  return (
    <>
      <PoolHeader pool={pool} view="schedule" subpagePathIn={(other) => gamePath(other, game.number)} updatedAt={updatedAt}>
        {/* This Game's own score is right below. */}
        <LiveGames pool={pool} games={liveGames.filter(({ number }) => number !== game.number)} />
      </PoolHeader>
      <main>
        <div className="game">
          <section className="game-summary">
            <h2>
              <Matchup game={game} />
            </h2>
            <p>
              <GameState game={game} />
            </p>
            <p className="stage">{game.stage}</p>
          </section>
          {picks ? <Picks pool={pool} picks={picks} /> : <p>Matchup not yet decided.</p>}
        </div>
      </main>
    </>
  );
}

function Picks({ pool, picks }: { pool: Pool; picks: GamePick[] }) {
  const poolName = `Pool ${pool.toUpperCase()}`;
  if (picks.length === 0) return <p>No players from {poolName} in this game.</p>;
  return (
    <div className="scroller">
      <table className="picks">
        <thead>
          <PickColumns />
        </thead>
        <tbody>
          {picks.map((pick) => (
            <PickRow key={pick.draftPick} pick={pick} draftedBy={`${pick.handle}, ${poolName}`} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
