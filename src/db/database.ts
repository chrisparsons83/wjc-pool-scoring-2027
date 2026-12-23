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

/** Opens the file the site, the poller and the commands all share. */
export function openSharedDatabase() {
  return openDatabase(process.env.DATABASE_PATH ?? "data/wjc.sqlite");
}

export type Database = ReturnType<typeof openDatabase>;
