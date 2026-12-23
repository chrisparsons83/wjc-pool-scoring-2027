import { useId, useState } from "react";
import { SideName } from "../ui/country.tsx";
import { GameState, Matchup } from "../ui/game-summary.tsx";
import { LiveGames } from "../ui/live-games.tsx";
import { plural } from "../ui/plural.ts";
import { GoalList } from "./goal-list.tsx";
import { PickColumns, PickRow } from "./pick-table.tsx";
import type { CountryPicks, PoolGame } from "./pool-game.ts";
import { PoolHeader } from "./pool-header.tsx";
import { gamePath, poolName, type Pool } from "./pool.ts";

export function GamePage({
  page: { pool, game, goals, picksByCountry, updatedAt, liveGames },
}: {
  page: PoolGame;
}) {
  return (
    <>
      <PoolHeader pool={pool} view="schedule" subpagePathIn={(other) => gamePath(other, game.number)} updatedAt={updatedAt}>
        {/* This Game's own score is right below. */}
        <LiveGames pool={pool} games={liveGames.filter(({ number }) => number !== game.number)} />
      </PoolHeader>
      <main>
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
        {picksByCountry ? (
          <PicksByCountry pool={pool} picksByCountry={picksByCountry} />
        ) : (
          <p>Matchup not yet decided.</p>
        )}
      </main>
    </>
  );
}

/**
 * On a narrow screen a pair of buttons chooses which Country's Picks show. A wide one has both lists
 * side by side and no buttons. The server's HTML is the same for every viewer, so the stylesheet
 * picks one.
 */
function PicksByCountry({ pool, picksByCountry }: { pool: Pool; picksByCountry: CountryPicks[] }) {
  const [chosen, setChosen] = useState(0);
  const id = useId();
  const listId = (index: number) => `${id}-${index}`;
  return (
    <>
      <div className="country-choice" role="group" aria-label="Country">
        {picksByCountry.map((side, index) => (
          <button
            key={side.country}
            type="button"
            aria-pressed={index === chosen}
            aria-controls={listId(index)}
            onClick={() => setChosen(index)}
          >
            <PickCount {...side} />
          </button>
        ))}
      </div>
      <div className="picks-by-country">
        {picksByCountry.map((side, index) => (
          <CountryList key={side.country} id={listId(index)} pool={pool} side={side} chosen={index === chosen} />
        ))}
      </div>
    </>
  );
}

function CountryList({
  id,
  pool,
  side: { country, picks },
  chosen,
}: {
  id: string;
  pool: Pool;
  side: CountryPicks;
  chosen: boolean;
}) {
  const inPool = poolName(pool);
  const headingId = `${id}-heading`;
  return (
    <section id={id} className={chosen ? "country-picks chosen" : "country-picks"} aria-labelledby={headingId}>
      <h2 id={headingId}>
        <PickCount country={country} picks={picks} />
      </h2>
      {picks.length === 0 ? (
        <p>
          No players from {inPool} on {country}.
        </p>
      ) : (
        <div className="scroller">
          <table className="picks">
            <thead>
              <PickColumns showCountry={false} />
            </thead>
            <tbody>
              {picks.map((pick) => (
                <PickRow
                  key={pick.draftPick}
                  pick={pick}
                  draftedBy={`${pick.handle}, ${inPool}`}
                  showCountry={false}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/** "Canada, 5 picks", with the flag. */
function PickCount({ country, picks }: CountryPicks) {
  return (
    <>
      <SideName side={country} />, {picks.length} {plural(picks.length, "pick")}
    </>
  );
}
