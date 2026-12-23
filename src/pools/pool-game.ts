import { eq } from "drizzle-orm";
import { games } from "../db/schema.ts";
import type { Edge } from "../edge.ts";
import type { ShownGame } from "../games/game.ts";
import { getLiveGames, type LiveGame, refreshFromOf } from "../games/stored-games.ts";
import { getLastFetch } from "../iihf/last-fetch.ts";
import { rankRosters } from "../scoring/scoring.ts";
import { getScoringFacts } from "../scoring/stored-facts.ts";
import { type ListedPick, type ScoredPick, toListedPick } from "./listed-pick.ts";
import { playingIn } from "./playing-in.ts";
import { type Pool, POSITIONS } from "./pool.ts";
import { rosterReader } from "./stored-rosters.ts";

/** A Pick playing in the Game, with what it has scored in it. */
export interface GamePick extends ListedPick {
  /** The Manager who drafted it, as this Pool's sheet spells it. */
  handle: string;
}

export interface PoolGame {
  pool: Pool;
  game: ShownGame;
  /**
   * The Pool's Picks playing in it, by points in the Game, then F, D, G, then draft number. Null until
   * both Countries are decided.
   */
  picks: GamePick[] | null;
  /** The last successful IIHF fetch. Null before the first. */
  updatedAt: Date | null;
  /** Every Game in play, this one included. */
  liveGames: LiveGame[];
  /** Goes by this Game alone. */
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
    updatedAt: getLastFetch({ db }),
    liveGames: getLiveGames({ db }),
    refreshFrom: refreshFromOf([stored]),
  };
  const isPlaying = playingIn(game);
  if (!isPlaying) return { ...page, picks: null };

  const rosters = rosterReader({ db, playerOverrides })(pool).map(({ handle, picks }) => ({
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

  return { ...page, picks: gamePicks };
}

function byPointsThenPos(a: ScoredPick, b: ScoredPick): number {
  return (
    b.total - a.total ||
    POSITIONS.indexOf(a.pick.pos) - POSITIONS.indexOf(b.pick.pos) ||
    a.pick.draftPick - b.pick.draftPick
  );
}
