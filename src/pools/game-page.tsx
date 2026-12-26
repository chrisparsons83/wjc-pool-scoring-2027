import { useId, useState } from "react";
import { playerFigure } from "../changes/changes.ts";
import { SideName } from "../ui/country.tsx";
import { GameState, Matchup } from "../ui/game-summary.tsx";
import { LiveGames } from "../ui/live-games.tsx";
import { AllHeader } from "./all-header.tsx";
import { pickNumber } from "./draft-order.ts";
import type { DraftedPlayer, PoolPick } from "./drafted-player.ts";
import type { CountryPlayers, GameView } from "./game-view.ts";
import { GoalList } from "./goal-list.tsx";
import { PlayerCells, PlayerColumns, StatCells, StatColumns } from "./pick-table.tsx";
import { gamePath, type Pool, POOLS } from "./pool.ts";

export function GamePage({ page }: { page: GameView }) {
  const { game, previousGameNumber, nextGameNumber, goals, countries, updatedAt, liveGames } = page;
  return (
    <>
      <AllHeader page="schedule" isSubpage title={`Game ${game.number}`} updatedAt={updatedAt}>
        {/* This Game's own score is right below. */}
        <LiveGames games={liveGames.filter(({ number }) => number !== game.number)} />
      </AllHeader>
      <main>
        <nav className="game-neighbours" aria-label="Previous and next games">
          {previousGameNumber !== null && <a href={gamePath(previousGameNumber)}>Previous game</a>}
          {nextGameNumber !== null && (
            <a className="next" href={gamePath(nextGameNumber)}>
              Next game
            </a>
          )}
        </nav>
        <section className="game-summary">
          <h2>
            <Matchup game={game} />
          </h2>
          <p>
            <GameState game={game} />
          </p>
          <p className="stage">{game.stage}</p>
        </section>
        {goals && <GoalList game={game} goals={goals} />}
        {countries ? <DraftedPlayers countries={countries} /> : <p>Matchup not yet decided.</p>}
      </main>
    </>
  );
}

/**
 * On a narrow screen a pair of buttons chooses which Country's Players show, and a checkbox whether
 * each has a line of who drafted them. A wide one has both tables, with a column for each Pool instead.
 * The server's HTML is the same for every viewer, so the stylesheet picks one.
 */
function DraftedPlayers({ countries }: { countries: CountryPlayers[] }) {
  const [chosen, setChosen] = useState(0);
  const [showManagers, setShowManagers] = useState(true);
  const id = useId();
  const listId = (index: number) => `${id}-${index}`;
  return (
    <>
      <div className="country-choice" role="group" aria-label="Country">
        {countries.map(({ country }, index) => (
          <button
            key={country}
            type="button"
            aria-pressed={index === chosen}
            aria-controls={listId(index)}
            onClick={() => setChosen(index)}
          >
            <SideName side={country} />
          </button>
        ))}
      </div>
      <label className="show-managers">
        {/* Without autocomplete off, Firefox brings back an unticked box on a reload. */}
        <input
          type="checkbox"
          autoComplete="off"
          checked={showManagers}
          onChange={(event) => setShowManagers(event.target.checked)}
        />
        Show managers
      </label>
      <div className={showManagers ? undefined : "hide-managers"}>
        {countries.map((side, index) => (
          <CountryTable key={side.country} id={listId(index)} side={side} chosen={index === chosen} />
        ))}
      </div>
    </>
  );
}

function CountryTable({
  id,
  side: { country, players, awaitingLineup },
  chosen,
}: {
  id: string;
  side: CountryPlayers;
  chosen: boolean;
}) {
  const headingId = `${id}-heading`;
  return (
    <section id={id} className={chosen ? "country-players chosen" : "country-players"} aria-labelledby={headingId}>
      <h2 id={headingId}>
        <SideName side={country} />
      </h2>
      {awaitingLineup && <p>Lineup not posted yet.</p>}
      {players.length === 0 ? (
        <p>No players drafted from {country}.</p>
      ) : (
        <div className="scroller">
          <table className="picks">
            <thead>
              <tr>
                <PlayerColumns />
                <StatColumns />
                {POOLS.map((pool) => (
                  <th key={pool} scope="col" className="in-pool">
                    <span className="visually-hidden">Pool </span>
                    {pool.toUpperCase()}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {players.map((player) => (
                <PlayerRow key={player.id} player={player} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/** A Scratched Player is dimmed as an Eliminated Pick is, and tagged. */
function PlayerRow({ player }: { player: DraftedPlayer }) {
  const { picks, scratched } = player;
  return (
    <tr className={scratched ? "scratched" : undefined}>
      <PlayerCells player={player}>
        {scratched && <span className="scratched-tag">Scratched</span>}
        <DraftedBy picks={picks} />
      </PlayerCells>
      <StatCells player={player} figureName={(figure) => playerFigure(player, figure)} />
      {POOLS.map((pool) => (
        <PoolCell key={pool} pool={pool} picks={picks} />
      ))}
    </tr>
  );
}

/** "A tgmills 1.08, B zodiac 2.01", for a narrow screen. */
function DraftedBy({ picks }: { picks: PoolPick[] }) {
  return (
    <span className="drafted-by">
      {picks.map(({ pool, handle, draftPick }, index) => (
        // The space is between the entries, so that a line breaks there first.
        <span key={`${pool} ${draftPick}`}>
          <span className="entry">
            <strong>{pool.toUpperCase()}</strong> {handle} {pickNumber(pool, draftPick)}
            {index < picks.length - 1 && ","}
          </span>{" "}
        </span>
      ))}
    </span>
  );
}

/** Who has the Player in one Pool, for a wide screen. */
function PoolCell({ pool, picks }: { pool: Pool; picks: PoolPick[] }) {
  const here = picks.filter((pick) => pick.pool === pool);
  return (
    <td className="in-pool">
      {here.length === 0
        ? "–"
        : here.map(({ handle, draftPick }) => (
            <span key={draftPick} className="pool-pick">
              {handle} <span className="number">{pickNumber(pool, draftPick)}</span>
            </span>
          ))}
    </td>
  );
}
