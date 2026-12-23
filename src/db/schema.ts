import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { POOLS, POSITIONS } from "../pools/pool.ts";

/** Every Manager's Handle in each Pool, whether or not they have a Pick yet. Every sync replaces them all. */
export const poolHandles = sqliteTable(
  "pool_handles",
  {
    pool: text({ enum: POOLS }).notNull(),
    handle: text().notNull(),
  },
  (table) => [primaryKey({ columns: [table.pool, table.handle] })],
);

/** The Picks as the sheets last had them. Every sync replaces them all. */
export const picks = sqliteTable(
  "picks",
  {
    pool: text({ enum: POOLS }).notNull(),
    draftPick: integer("draft_pick").notNull(),
    handle: text().notNull(),
    /** As the sheet spells it. A Goaltending Pick reads like "Team G Switz". */
    player: text().notNull(),
    pos: text({ enum: POSITIONS }).notNull(),
    country: text().notNull(),
  },
  (table) => [primaryKey({ columns: [table.pool, table.draftPick] })],
);
