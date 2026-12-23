import { and, eq, isNotNull } from "drizzle-orm";
import { pickConflicts, poolHandles, sheetReads } from "../db/schema.ts";
import type { Edge } from "../edge.ts";
import { isBeforeFirstGame } from "../games/stored-games.ts";
import { rankRosters } from "../scoring/scoring.ts";
import { getScoringFacts } from "../scoring/stored-facts.ts";
import { snakeRounds } from "./draft-order.ts";
import { getLiveData, type LiveData } from "./live-data.ts";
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
export interface DraftBoard extends LiveData {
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
  /** Until the first Game, the last successful read of this Pool's sheets, then IIHF's as elsewhere. Null before that. */
  updatedAt: Date | null;
}

export function getDraftBoard(edge: Pick<Edge, "db" | "now" | "playerOverrides">, pool: Pool): DraftBoard {
  const { db } = edge;
  const live = getLiveData(edge);
  const page = {
    pool,
    draftLive: isDraftLive(edge, pool),
    ...live,
    // The Picks change until the first Game, and from then on only their points. Not the later of the two
    // times, as IIHF's would hide a sheet that can no longer be read.
    updatedAt: isBeforeFirstGame(edge) ? getSheetReadAt(edge, pool) : live.updatedAt,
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

/** When this Pool's sheets were last read successfully. Null if they haven't been. */
function getSheetReadAt({ db }: Pick<Edge, "db">, pool: Pool): Date | null {
  return db.select().from(sheetReads).where(eq(sheetReads.pool, pool)).get()?.readAt ?? null;
}
