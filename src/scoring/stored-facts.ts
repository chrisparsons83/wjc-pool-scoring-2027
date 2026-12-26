import { games, goaltendingStatLines, lineupPlayers, playerStatLines } from "../db/schema.ts";
import type { Edge } from "../edge.ts";
import type { ScoringFacts } from "./scoring.ts";

/** Everything stored that points and games played are worked out from. */
export function getScoringFacts({ db, now }: Pick<Edge, "db" | "now">): ScoringFacts {
  return {
    games: db.select().from(games).all(),
    playerLines: db.select().from(playerStatLines).all(),
    goaltendingLines: db.select().from(goaltendingStatLines).all(),
    lineups: db.select().from(lineupPlayers).all(),
    now: now(),
  };
}
