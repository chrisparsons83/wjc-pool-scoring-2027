import { eq } from "drizzle-orm";
import { picks, poolHandles } from "../db/schema.ts";
import type { Edge } from "../edge.ts";
import { getPickMatcher } from "../matching/stored-players.ts";
import type { PickMatch } from "../scoring/scoring.ts";
import type { Pool } from "./pool.ts";

/** A Pick with who it scores from. */
export interface MatchedPick {
  pick: typeof picks.$inferSelect;
  match: PickMatch;
  country: string;
}

/**
 * Reads what Picks are matched from, once, and gives back a function that loads every Manager's
 * Roster in a Pool, each Pick with who it scores from.
 */
export function rosterReader({ db, playerOverrides }: Pick<Edge, "db" | "playerOverrides">) {
  const matchPick = getPickMatcher({ db, playerOverrides });

  return (pool: Pool) => {
    const poolPicks = db.select().from(picks).where(eq(picks.pool, pool)).all();
    const picksByHandle = Map.groupBy(poolPicks, (pick) => pick.handle);

    const named = db.select().from(poolHandles).where(eq(poolHandles.pool, pool)).all();
    // A Pick's Handle is kept even if the Draftboard doesn't name it, so no Pick goes missing.
    const handles = new Set([...named.map(({ handle }) => handle), ...picksByHandle.keys()]);

    return [...handles].map((handle) => ({
      pool,
      handle,
      picks: (picksByHandle.get(handle) ?? []).map((pick): MatchedPick => ({ pick, match: matchPick(pick), country: pick.country })),
    }));
  };
}
