import type { Database } from "./db/database.ts";
import type { ManagerLink } from "./managers/manager-linker.ts";
import type { PlayerOverride } from "./matching/player-matcher.ts";

/** Everything outside the program that sync functions and page queries touch. */
export interface Edge {
  db: Database;
  fetch: typeof fetch;
  now: () => Date;
  /** The entries of the checked-in override file, player-overrides.json. */
  playerOverrides: PlayerOverride[];
  /** The entries of the checked-in links file, manager-links.json. */
  managerLinks: ManagerLink[];
}

/** What a sync needs. Players and Managers are matched as a page is read, so no sync needs overrides or links. */
export type SyncEdge = Pick<Edge, "db" | "fetch" | "now">;
