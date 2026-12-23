import "@tanstack/react-start/server-only";
import { type Database, openSharedDatabase } from "./database.ts";

let database: Database | undefined;

/** The site's one connection to the SQLite file it shares with the poller. */
export function siteDatabase(): Database {
  database ??= openSharedDatabase();
  return database;
}
