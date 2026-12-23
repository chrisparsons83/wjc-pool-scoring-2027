import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import BetterSqlite3 from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";

/** Opens the SQLite file (or ":memory:") and brings its tables up to date. */
export function openDatabase(path: string) {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const client = new BetterSqlite3(path);
  client.pragma("journal_mode = WAL");
  const db = drizzle({ client });
  // Relative to the working directory: the bundled server has no stable path to the source tree.
  migrate(db, { migrationsFolder: "drizzle" });
  return db;
}

export type Database = ReturnType<typeof openDatabase>;
