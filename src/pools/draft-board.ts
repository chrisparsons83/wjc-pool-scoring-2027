import { and, eq, isNotNull } from "drizzle-orm";
import { pickConflicts, poolHandles } from "../db/schema.ts";
import type { Edge } from "../edge.ts";
import { getLiveGames, getRefreshFrom, type LiveGame } from "../games/stored-games.ts";
import { getLastFetch } from "../iihf/last-fetch.ts";
import { rankRosters } from "../scoring/scoring.ts";
import { getScoringFacts } from "../scoring/stored-facts.ts";
import { snakeRounds } from "./draft-order.ts";
import { isDraftLive } from "./live-draft.ts";
import { type RosterPick, toRosterPick } from "./pool-leaderboard.ts";
import type { Pool } from "./pool.ts";
import { rosterReader } from "./stored-rosters.ts";

/** One Pick's place on the draft board. */
export type DraftCell = { draftPick: number } & (
  | { kind: "undrafted" }
  /** More than one sheet row claims it, so it has no Player until the sheet is fixed. */
  | { kind: "conflict" }
  | {
      kind: "pick";
      pick: RosterPick;
      /** The Handle that has the Pick, when it isn't its column's Manager. */
      pickedBy: string | null;
    }
);

/** A Pool's Picks laid out by Manager and Draft round. */
export interface DraftBoard {
  pool: Pool;
  /**
   * Every column's Handle, in draft order. Null for a column the sheet names nobody for. Empty until
   * the draft order is known.
   */
  managers: (string | null)[];
  /** Every Draft round's cells, a column each. Empty until the draft order is known. */
  rounds: DraftCell[][];
  /** Whether Picks are still being made. The page refreshes itself while they are. */
  draftLive: boolean;
  /** The last successful IIHF fetch. Null before the first. */
  updatedAt: Date | null;
  liveGames: LiveGame[];
  /** From when its Games have the page read its data every minute, by the viewer's clock. Null if they won't. */
  refreshFrom: Date | null;
}

export function getDraftBoard(edge: Pick<Edge, "db" | "now" | "playerOverrides">, pool: Pool): DraftBoard {
  const { db } = edge;
  const page = {
    pool,
    draftLive: isDraftLive(edge, pool),
    updatedAt: getLastFetch({ db }),
    liveGames: getLiveGames({ db }),
    refreshFrom: getRefreshFrom({ db }),
  };
  const ordered = db
    .select()
    .from(poolHandles)
    .where(and(eq(poolHandles.pool, pool), isNotNull(poolHandles.draftOrder)))
    .all();
  if (ordered.length === 0) return { ...page, managers: [], rounds: [] };

  const rounds = snakeRounds(pool);
  const managers = rounds.map((_, column) => ordered.find(({ draftOrder }) => draftOrder === column + 1)?.handle ?? null);

  const claims = db.select().from(pickConflicts).where(eq(pickConflicts.pool, pool)).all();
  const conflicts = new Set(claims.map((claim) => claim.draftPick));
  const rosters = rankRosters(rosterReader(edge)(pool), getScoringFacts(edge));
  const made = new Map(
    rosters.flatMap(({ handle, picks }) => picks.map((pick) => [pick.pick.draftPick, { handle, pick }] as const)),
  );

  const toCell = (draftPick: number, column: number): DraftCell => {
    if (conflicts.has(draftPick)) return { kind: "conflict", draftPick };
    const found = made.get(draftPick);
    if (!found) return { kind: "undrafted", draftPick };
    const { handle, pick } = found;
    return {
      kind: "pick",
      draftPick,
      pick: toRosterPick(pick),
      pickedBy: handle === managers[column] ? null : handle,
    };
  };
  return { ...page, managers, rounds: rounds.map((draftPicks) => draftPicks.map(toCell)) };
}
