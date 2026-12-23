import type { Database } from "./db/database.ts";

/** Everything outside the program that sync functions and page queries touch. */
export interface Edge {
  db: Database;
  fetch: typeof fetch;
  now: () => Date;
}
