import { playerFigure } from "../changes/changes.ts";
import { LiveGames } from "../ui/live-games.tsx";
import { TipHeading } from "../ui/tip-heading.tsx";
import { AllHeader } from "./all-header.tsx";
import type { CountryRow, CountryView } from "./country-view.ts";
import { DraftedBy, ManagersToggle, PoolCells, PoolColumns } from "./drafted-by.tsx";
import {
  EliminatedTag,
  GAMES_PLAYED_TIPS,
  GamesPlayedCell,
  PlayerCells,
  PlayerColumns,
  StatCells,
  StatColumns,
} from "./pick-table.tsx";

/** One Country's whole squad, drafted or not. */
export function CountryPage({ page }: { page: CountryView }) {
  const { country, place, eliminated, isSquadPublished, players, updatedAt, liveGames } = page;
  return (
    <>
      <AllHeader page="countries" isSubpage title={country} updatedAt={updatedAt}>
        <LiveGames games={liveGames} />
      </AllHeader>
      <main>
        {(place || eliminated) && (
          <p className="country-place">
            {place && `${ordinal(place.rank)} in Group ${place.group}`} {eliminated && <EliminatedTag />}
          </p>
        )}
        {!isSquadPublished && <p>Squad not published yet.</p>}
        <ManagersToggle>
          <div className="scroller">
            <table className="picks squad">
              <thead>
                <tr>
                  <PlayerColumns />
                  <TipHeading heading="GP" tip={GAMES_PLAYED_TIPS.picks} />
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
        </ManagersToggle>
      </main>
    </>
  );
}

function PlayerRow({ player }: { player: CountryRow }) {
  return (
    <tr>
      <PlayerCells player={player}>
        <DraftedBy picks={player.picks} />
      </PlayerCells>
      <GamesPlayedCell player={player} />
      <StatCells player={player} figureName={(figure) => playerFigure(player, figure)} />
      <PoolCells picks={player.picks} />
    </tr>
  );
}

/** "2nd", for a place in a Group of five. */
function ordinal(rank: number): string {
  return `${rank}${["st", "nd", "rd"][rank - 1] ?? "th"}`;
}
