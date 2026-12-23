import type { Database } from "./db/database.ts";
import type { PlayerOverride } from "./matching/player-matcher.ts";

/** Everything outside the program that sync functions and page queries touch. */
export interface Edge {
  db: Database;
  fetch: typeof fetch;
  now: () => Date;
  /** The entries of the checked-in override file, player-overrides.json. */
  playerOverrides: PlayerOverride[];
}
