import "@tanstack/react-start/server-only";
import { siteDatabase } from "./db/site-database.ts";
import managerLinks from "./managers/manager-links.json";
import playerOverrides from "./matching/player-overrides.json";
import type { StandingsEdge } from "./pools/pool-leaderboard.ts";

/** What a page query reads from on the site. */
export function siteEdge(): StandingsEdge {
  return { db: siteDatabase(), now: () => new Date(), playerOverrides, managerLinks };
}
