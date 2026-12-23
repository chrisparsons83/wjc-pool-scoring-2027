import { eq } from "drizzle-orm";
import { games } from "../db/schema.ts";
import type { Edge } from "../edge.ts";
import type { ShownGame } from "../games/game.ts";
import { refreshFromOf } from "../games/stored-games.ts";
import { rankRosters } from "../scoring/scoring.ts";
import { getScoringFacts } from "../scoring/stored-facts.ts";
import { type ListedGoal, listGoals } from "./listed-goal.ts";
import { type ListedPick, type ScoredPick, toListedPick } from "./listed-pick.ts";
import { getLiveData, type LiveData } from "./live-data.ts";
import { playingIn } from "./playing-in.ts";
import { type Pool, POSITIONS } from "./pool.ts";
import { rosterReader } from "./stored-rosters.ts";

/** A Pick playing in the Game, with what it has scored in it. */
export interface GamePick extends ListedPick {
  /** The Manager who drafted it, as this Pool's sheet spells it. */
  handle: string;
}

/** One Country's side of a Game, as one Pool drafted it. */
export interface CountryPicks {
  country: string;
  /** By points in the Game, then F, D, G, then draft number. */
  picks: GamePick[];
}

export interface PoolGame extends LiveData {
  pool: Pool;
  game: ShownGame;
  /**
   * The Pool's Picks playing in it: the first Country the matchup names, then the other. Null until
   * both are decided.
   */
  picksByCountry: CountryPicks[] | null;
  /** Newest first. Null until the Game has started and both Countries are decided. */
  goals: ListedGoal[] | null;
  /** Goes by this Game alone, unlike `liveGames`, which has every Game in play. */
  refreshFrom: Date | null;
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
  const page = {
    pool,
    game,
    ...getLiveData({ db, now }),
    refreshFrom: refreshFromOf([stored]),
  };
  const isPlaying = playingIn(game);
  if (!isPlaying) return { ...page, picksByCountry: null, goals: null };

  const readRosters = rosterReader({ db, playerOverrides });
  const rosters = readRosters(pool).map(({ handle, picks }) => ({
    handle,
    picks: picks.filter(({ pick }) => isPlaying(pick)),
  }));
  // Scored on this Game's stat lines alone, so every total is what was scored in it.
  const facts = getScoringFacts({ db, now });
  const ofThisGame = (line: { gameNumber: number }) => line.gameNumber === number;
  const ranked = rankRosters(rosters, {
    ...facts,
    playerLines: facts.playerLines.filter(ofThisGame),
    goaltendingLines: facts.goaltendingLines.filter(ofThisGame),
  });

  const gamePicks = ranked
    .flatMap(({ handle, picks }) => picks.map((pick) => ({ ...pick, handle })))
    .sort(byPointsThenPos)
    .map((pick) => ({ ...toListedPick(pick), handle: pick.handle }));

  return {
    ...page,
    picksByCountry: [game.home, game.guest].map((country) => ({
      country,
      picks: gamePicks.filter((pick) => pick.country === country),
    })),
    goals: game.status === "scheduled" ? null : listGoals({ db }, { pool, gameNumber: number, readRosters }),
  };
}

function byPointsThenPos(a: ScoredPick, b: ScoredPick): number {
  return (
    b.total - a.total ||
    POSITIONS.indexOf(a.pick.pos) - POSITIONS.indexOf(b.pick.pos) ||
    a.pick.draftPick - b.pick.draftPick
  );
}
