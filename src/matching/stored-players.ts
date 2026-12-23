import { iihfPlayers } from "../db/schema.ts";
import type { Edge } from "../edge.ts";
import { createPickMatcher } from "./player-matcher.ts";

/** A matcher over the IIHF Players stored now, so every page read matches afresh. */
export function getPickMatcher({ db, playerOverrides }: Pick<Edge, "db" | "playerOverrides">) {
  return createPickMatcher(db.select().from(iihfPlayers).all(), playerOverrides);
}
