import type { DraftedPlayer, PoolPick } from "../src/pools/drafted-player.ts";
import type { ListedPick } from "../src/pools/listed-pick.ts";
import type { LeaderboardRow, RosterPick } from "../src/pools/pool-leaderboard.ts";

/** A skater's Pick in Pool A, matched, with nothing scored unless `given` says so. */
export function skater(name: string, given: Partial<RosterPick> = {}): RosterPick {
  return {
    pool: "a",
    draftPick: 1,
    name,
    pos: "F",
    country: "Canada",
    unmatched: false,
    matchedTo: `player ${name}`,
    goals: 0,
    assists: 0,
    wins: null,
    shutouts: null,
    total: (given.goals ?? 0) + (given.assists ?? 0),
    eliminated: false,
    gamesPlayed: 0,
    gamesInProgress: 0,
    ...given,
  };
}

/** A Country's Goaltending as a Pick in Pool A. */
export function goaltending(country: string, given: Partial<RosterPick> = {}): RosterPick {
  return {
    ...skater(`Team G ${country}`),
    pos: "G",
    country,
    matchedTo: `goaltending ${country}`,
    wins: 0,
    shutouts: 0,
    total: (given.goals ?? 0) + (given.assists ?? 0) + (given.wins ?? 0) + (given.shutouts ?? 0),
    ...given,
  };
}

/** A Player's row on a Game page, from what a Pick of them has scored in it. */
export function drafted(of: ListedPick, picks: PoolPick[]): DraftedPlayer {
  const { pool, draftPick, ...player } = of;
  return { ...player, id: `${player.country}|${player.name}`, picks, scratched: false };
}

/** A Roster's row in Pool A, its figures added up from its Picks. */
export function roster(handle: string, picks: RosterPick[], given: Partial<LeaderboardRow> = {}): LeaderboardRow {
  const sum = (figure: "goals" | "assists" | "wins" | "shutouts" | "total" | "gamesPlayed" | "gamesInProgress") =>
    picks.reduce((total, pick: RosterPick) => total + (pick[figure] ?? 0), 0);
  return {
    pool: "a",
    rank: "1",
    handle,
    goals: sum("goals"),
    assists: sum("assists"),
    wins: sum("wins"),
    shutouts: sum("shutouts"),
    today: sum("total"),
    total: sum("total"),
    gamesPlayed: sum("gamesPlayed"),
    gamesInProgress: sum("gamesInProgress"),
    left: null,
    alsoIn: null,
    roster: picks,
    ...given,
  };
}
