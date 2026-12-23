import { desc } from "drizzle-orm";
import { games, goaltendingStatLines, iihfFetches, playerStatLines } from "../db/schema.ts";
import type { Edge } from "../edge.ts";
import type { ScoringFacts } from "./scoring.ts";

/** Everything stored that points are worked out from. */
export function getScoringFacts({ db, now }: Pick<Edge, "db" | "now">): ScoringFacts {
  return {
    games: db.select().from(games).all(),
    playerLines: db.select().from(playerStatLines).all(),
    goaltendingLines: db.select().from(goaltendingStatLines).all(),
    now: now(),
  };
}

/** When IIHF last answered successfully, whether or not anything had changed. */
export function getLastFetch({ db }: Pick<Edge, "db">): Date | null {
  return db.select().from(iihfFetches).orderBy(desc(iihfFetches.fetchedAt)).limit(1).get()?.fetchedAt ?? null;
}
