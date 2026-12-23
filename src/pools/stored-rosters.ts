import { eq } from "drizzle-orm";
import { picks, poolHandles } from "../db/schema.ts";
import type { Edge } from "../edge.ts";
import { getPickMatcher } from "../matching/stored-players.ts";
import type { Pool } from "./pool.ts";

/** Every Manager's Roster in a Pool, each Pick with who it scores from. */
export function getPoolRosters({ db, playerOverrides }: Pick<Edge, "db" | "playerOverrides">, pool: Pool) {
  const poolPicks = db.select().from(picks).where(eq(picks.pool, pool)).all();
  const picksByHandle = Map.groupBy(poolPicks, (pick) => pick.handle);

  const named = db.select().from(poolHandles).where(eq(poolHandles.pool, pool)).all();
  // A Pick's Handle is kept even if the Draftboard doesn't name it, so no Pick goes missing.
  const handles = new Set([...named.map(({ handle }) => handle), ...picksByHandle.keys()]);

  const matchPick = getPickMatcher({ db, playerOverrides });
  return [...handles].map((handle) => ({
    handle,
    picks: (picksByHandle.get(handle) ?? []).map((pick) => ({ pick, match: matchPick(pick) })),
  }));
}
