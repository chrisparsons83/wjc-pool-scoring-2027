import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { POOLS, POSITIONS } from "../pools/pool.ts";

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
