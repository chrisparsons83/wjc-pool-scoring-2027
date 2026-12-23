import { isCountryName } from "../games/country.ts";
import { type GameDetails, type Stage, STAGES } from "../games/game.ts";

/** The Countries with no more Games to play. None, before the schedule is known. */
export function eliminatedCountries(games: GameDetails[]): Set<string> {
  const countries = games.flatMap(({ home, guest }) => [home, guest]).filter(isCountryName);
  return new Set(countries.filter((country) => !isStillPlaying(country, games)));
}

function isStillPlaying(country: string, games: GameDetails[]): boolean {
  const unfinished = games.filter((game) => game.status !== "completed");
  if (unfinished.some(isGroupGame)) return true;

  const listed = games.filter(({ home, guest }) => home === country || guest === country);
  if (listed.some((game) => game.status !== "completed")) return true;

  const knockouts = listed.filter((game) => !isGroupGame(game));
  // After its group, every Country plays in the Relegation game or a Quarterfinal. Until it has, an
  // undecided side of one of those may be its own, as IIHF can be slow to name them.
  if (knockouts.length === 0) {
    return unfinished.some(
      ({ stage, home, guest }) =>
        (stage === "Relegation game" || stage === "Quarterfinal") && !(isCountryName(home) && isCountryName(guest)),
    );
  }
  // Nothing follows a medal Game, even for the Bronze medal game's two while the Gold is still to come.
  if (knockouts.some(({ stage }) => stage === "Bronze medal game" || stage === "Gold medal game")) return false;
  // A Semifinal's loser won a Quarterfinal, so is still playing until the Bronze medal game.
  return knockouts.some(
    (played) =>
      (played.stage === "Quarterfinal" || played.stage === "Semifinal") &&
      winner(played) === country &&
      unfinished.some((game) => isLater(game.stage, played.stage)),
  );
}

function isGroupGame({ stage }: GameDetails): boolean {
  return stage === "Group A" || stage === "Group B";
}

/** A completed Game's score includes the shootout winner, so it's never level. */
function winner({ home, guest, homeScore, guestScore }: GameDetails): string {
  return homeScore > guestScore ? home : guest;
}

function isLater(stage: Stage, than: Stage): boolean {
  return STAGES.indexOf(stage) > STAGES.indexOf(than);
}
