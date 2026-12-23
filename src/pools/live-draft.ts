import { and, count, eq, lte } from "drizzle-orm";
import { picks } from "../db/schema.ts";
import type { Edge } from "../edge.ts";
import { isBeforeFirstGame } from "../games/stored-games.ts";
import { draftSize } from "./draft-order.ts";
import type { Pool } from "./pool.ts";

/**
 * Whether a Pool is still drafting: until every Pick is filled, or the first Game starts. A Pick in
 * conflict isn't stored as a Pick, so it counts as unfilled.
 */
export function isDraftLive(edge: Pick<Edge, "db" | "now">, pool: Pool): boolean {
  if (!isBeforeFirstGame(edge)) return false;
  const pickCount = draftSize(pool) ** 2;
  const filled = edge.db
    .select({ count: count() })
    .from(picks)
    .where(and(eq(picks.pool, pool), lte(picks.draftPick, pickCount)))
    .get();
  return (filled?.count ?? 0) < pickCount;
}

/** Whether any of these Pools is still drafting. */
export function isAnyDraftLive(edge: Pick<Edge, "db" | "now">, pools: readonly Pool[]): boolean {
  return pools.some((pool) => isDraftLive(edge, pool));
}
