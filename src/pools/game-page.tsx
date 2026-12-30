import { useId, useState } from "react";
import { playerFigure } from "../changes/changes.ts";
import { SideName } from "../ui/country.tsx";
import { GameState, Matchup } from "../ui/game-summary.tsx";
import { LiveGames } from "../ui/live-games.tsx";
import { AllHeader } from "./all-header.tsx";
import { DraftedBy, ManagersToggle, PoolCells, PoolColumns } from "./drafted-by.tsx";
import type { DraftedPlayer } from "./drafted-player.ts";
import type { CountryPlayers, GameView } from "./game-view.ts";
import { GoalList } from "./goal-list.tsx";
import { PlayerCells, PlayerColumns, StatCells, StatColumns } from "./pick-table.tsx";
import { gamePath } from "./pool.ts";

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
            <Matchup game={game} linksCountries />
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
 * On a narrow screen a pair of buttons chooses which Country's Players show. A wide one has both tables. The
 * server's HTML is the same for every viewer, so the stylesheet picks one.
 */
function DraftedPlayers({ countries }: { countries: CountryPlayers[] }) {
  const [chosen, setChosen] = useState(0);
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
      <ManagersToggle>
        {countries.map((side, index) => (
          <CountryTable key={side.country} id={listId(index)} side={side} chosen={index === chosen} />
        ))}
      </ManagersToggle>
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
                <PoolColumns />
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
      <PoolCells picks={picks} />
    </tr>
  );
}
