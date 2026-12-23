import { pickConflicts, picks, poolHandles } from "../db/schema.ts";
import type { Edge } from "../edge.ts";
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

/** Reads all five sheets and replaces every stored Handle, Pick and conflict with what they say now. */
export async function syncSheets({ db, fetch }: Pick<Edge, "db" | "fetch">): Promise<SyncSheetsResult> {
  // Every sheet is read before anything is written, so a failed read changes nothing stored.
  const sheets = await Promise.all(
    POOLS.map(async (pool) => ({ pool, sheet: await readSheet(fetch, pool) })),
  );

  const conflicts = sheets.flatMap(({ pool, sheet }) =>
    sheet.conflicts.map(({ draftPick, claims }) => ({ pool, draftPick, claims: claims.map(details) })),
  );

  return db.transaction((tx) => {
    const stored = tx.select().from(picks).all();
    tx.delete(picks).run();
    tx.delete(poolHandles).run();
    tx.delete(pickConflicts).run();
    const changes = sheets.flatMap(({ pool, sheet }) => {
      for (const handle of sheet.handles) tx.insert(poolHandles).values({ pool, handle }).run();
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
