import { inArray } from "drizzle-orm";
import { pickConflicts, picks, poolHandles, sheetReads } from "../db/schema.ts";
import type { SyncEdge } from "../edge.ts";
import { POOLS, type Pool } from "../pools/pool.ts";
import { details, type PickChange, type PickDetails, pickChanges } from "./pick-changes.ts";
import { readSheet } from "./sheet-reader.ts";

/**
 * Several drafted rows claiming one Draft Pick. None is stored as the Pick: a person has to fix the
 * sheet. The claims are kept for the check page.
 */
export interface PickConflict {
  pool: Pool;
  draftPick: number;
  claims: PickDetails[];
}

export interface SyncSheetsResult {
  changes: PickChange[];
  conflicts: PickConflict[];
}

/**
 * Reads the given Pools' sheets, all five if none are given, and replaces those Pools' stored Handles,
 * Picks and conflicts with what the sheets say now, and notes when those Pools were read. Nothing
 * stored for any other Pool is touched.
 */
export async function syncSheets(
  { db, fetch, now }: SyncEdge,
  pools: readonly Pool[] = POOLS,
): Promise<SyncSheetsResult> {
  // Every sheet is read before anything is written, so a failed read changes nothing stored.
  const sheets = await Promise.all(
    pools.map(async (pool) => ({ pool, sheet: await readSheet(fetch, pool) })),
  );

  const readAt = now();

  const conflicts = sheets.flatMap(({ pool, sheet }) =>
    sheet.conflicts.map(({ draftPick, claims }) => ({ pool, draftPick, claims: claims.map(details) })),
  );

  return db.transaction((tx) => {
    const stored = tx.select().from(picks).where(inArray(picks.pool, pools)).all();
    tx.delete(picks).where(inArray(picks.pool, pools)).run();
    tx.delete(poolHandles).where(inArray(poolHandles.pool, pools)).run();
    tx.delete(pickConflicts).where(inArray(pickConflicts.pool, pools)).run();
    const changes = sheets.flatMap(({ pool, sheet }) => {
      tx.insert(sheetReads)
        .values({ pool, readAt })
        .onConflictDoUpdate({ target: sheetReads.pool, set: { readAt } })
        .run();
      for (const named of sheet.handles) tx.insert(poolHandles).values({ pool, ...named }).run();
      for (const pick of sheet.picks) tx.insert(picks).values({ pool, ...pick }).run();
      for (const { claims } of sheet.conflicts) {
        for (const claim of claims) tx.insert(pickConflicts).values({ pool, ...claim }).run();
      }
      return pickChanges(pool, stored.filter((pick) => pick.pool === pool), sheet);
    });
    return { changes, conflicts };
    // The poller and the sync-sheets command can both be writing. Taking the write lock before
    // reading what's stored makes the second one wait, where it would otherwise fail.
  }, { behavior: "immediate" });
}
