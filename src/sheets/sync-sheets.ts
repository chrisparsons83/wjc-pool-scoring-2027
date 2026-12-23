import { picks } from "../db/schema.ts";
import type { Edge } from "../edge.ts";
import { POOLS, type Pool } from "../pools/pool.ts";
import { details, type PickChange, type PickDetails, pickChanges } from "./pick-changes.ts";
import { readSheet } from "./sheet-reader.ts";

/** Several drafted rows claiming one Draft Pick. None is stored: a person has to fix the sheet. */
export interface PickConflict {
  pool: Pool;
  draftPick: number;
  claims: PickDetails[];
}

export interface SyncSheetsResult {
  changes: PickChange[];
  conflicts: PickConflict[];
}

/** Reads all five sheets and replaces every stored Pick with what they say now. */
export async function syncSheets({ db, fetch }: Pick<Edge, "db" | "fetch">): Promise<SyncSheetsResult> {
  // Every sheet is read before anything is written, so a failed read leaves the stored Picks alone.
  const sheets = await Promise.all(
    POOLS.map(async (pool) => ({ pool, sheet: await readSheet(fetch, pool) })),
  );

  const conflicts = sheets.flatMap(({ pool, sheet }) =>
    sheet.conflicts.map((claims) => ({
      pool,
      draftPick: claims[0]!.draftPick,
      claims: claims.map(details),
    })),
  );

  return db.transaction((tx) => {
    const stored = tx.select().from(picks).all();
    tx.delete(picks).run();
    const changes = sheets.flatMap(({ pool, sheet }) => {
      for (const pick of sheet.picks) tx.insert(picks).values({ pool, ...pick }).run();
      return pickChanges(pool, stored.filter((pick) => pick.pool === pool), sheet);
    });
    return { changes, conflicts };
  });
}
