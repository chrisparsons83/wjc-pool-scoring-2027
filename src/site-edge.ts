import "@tanstack/react-start/server-only";
import { siteDatabase } from "./db/site-database.ts";
import type { Edge } from "./edge.ts";
import playerOverrides from "./matching/player-overrides.json";

/** What a page query reads from on the site. */
export function siteEdge(): Pick<Edge, "db" | "now" | "playerOverrides"> {
  return { db: siteDatabase(), now: () => new Date(), playerOverrides };
}
