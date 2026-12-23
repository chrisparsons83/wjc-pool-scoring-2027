import { eq } from "drizzle-orm";
import { games } from "../db/schema.ts";
import type { Edge } from "../edge.ts";
import { isCountryName } from "../games/country.ts";
import type { ShownGame } from "../games/game.ts";
import { getLiveGames, type LiveGame } from "../games/stored-games.ts";
import { getLastFetch } from "../iihf/last-fetch.ts";
import { rankRosters } from "../scoring/scoring.ts";
import { getScoringFacts } from "../scoring/stored-facts.ts";
import { type Pool, POSITIONS } from "./pool.ts";
import { type RosterPick, type ScoredPick, toRosterPick } from "./roster-pick.ts";
import { getPoolRosters } from "./stored-rosters.ts";

/** A Manager with Picks in the Game. */
export interface GameManager {
  handle: string;
  /** What their Picks have scored in this Game. */
  points: number;
  picks: RosterPick[];
}

/** What one Pool has in a Game. */
export interface GameStake {
  managers: GameManager[];
  /** The Handles of the Managers with no Pick in the Game, alphabetically. */
  noPicks: string[];
}

export interface PoolGame {
  pool: Pool;
  game: ShownGame;
  /** Null until both Countries are decided. */
  stake: GameStake | null;
  /** The last successful IIHF fetch. Null before the first. */
  updatedAt: Date | null;
  /** This Game while it's in play, which is when the page refreshes itself. */
  liveGames: LiveGame[];
}

/** One Pool's view of one Game. Null if there's no Game by that number. */
export function getPoolGame(
  { db, now, playerOverrides }: Pick<Edge, "db" | "now" | "playerOverrides">,
  pool: Pool,
  number: number,
): PoolGame | null {
  const stored = db.select().from(games).where(eq(games.number, number)).get();
  if (!stored) return null;
  const { synced, ...game } = stored;
  const { home, guest } = game;
  const page = {
    pool,
    game,
    updatedAt: getLastFetch({ db }),
    liveGames: getLiveGames({ db }).filter((live) => live.number === number),
  };
  if (!isCountryName(home) || !isCountryName(guest)) return { ...page, stake: null };

  // By the sheet's Country, so an unmatched Pick is listed too.
  const rosters = getPoolRosters({ db, playerOverrides }, pool).map(({ handle, picks }) => ({
    handle,
    picks: picks.filter(({ pick }) => pick.country === home || pick.country === guest),
  }));
  // Ranked on this Game's stat lines alone, so every total is what was scored in it.
  const facts = getScoringFacts({ db, now });
  const ofThisGame = (line: { gameNumber: number }) => line.gameNumber === number;
  const ranked = rankRosters(rosters, {
    ...facts,
    playerLines: facts.playerLines.filter(ofThisGame),
    goaltendingLines: facts.goaltendingLines.filter(ofThisGame),
  });

  const playing = ranked.filter(({ picks }) => picks.length > 0);
  // The ranking is by points and then Handle, which is the order once the Game has started. Before
  // that everyone is on 0, so sorting by Picks leaves ties alphabetical.
  if (game.status === "scheduled") playing.sort((a, b) => b.picks.length - a.picks.length);
  const managers = playing.map(({ handle, total, picks }) => ({
    handle,
    points: total,
    picks: picks.sort(byPointsThenPos).map(toRosterPick),
  }));
  const noPicks = ranked.filter(({ picks }) => picks.length === 0).map(({ handle }) => handle);

  return { ...page, stake: { managers, noPicks } };
}

function byPointsThenPos(a: ScoredPick, b: ScoredPick): number {
  return (
    b.total - a.total ||
    POSITIONS.indexOf(a.pick.pos) - POSITIONS.indexOf(b.pick.pos) ||
    a.pick.draftPick - b.pick.draftPick
  );
}
