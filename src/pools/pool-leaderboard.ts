import { eq } from "drizzle-orm";
import { picks, poolHandles } from "../db/schema.ts";
import type { Edge } from "../edge.ts";
import { type PickMatch, rankRosters, type ScoringFacts } from "../scoring/scoring.ts";
import { POSITIONS, type Pool, type Position } from "./pool.ts";

export interface RosterPick {
  draftPick: number;
  /** The Player as the sheet spells it, or "Canada Goaltending" for a G Pick. */
  name: string;
  pos: Position;
  country: string;
}

export interface LeaderboardRow {
  /** "1", or "T-1" when shared. */
  rank: string;
  /** As this Pool's sheet spells it. */
  handle: string;
  total: number;
  roster: RosterPick[];
}

export interface PoolLeaderboard {
  pool: Pool;
  rows: LeaderboardRow[];
}

export function getPoolLeaderboard({ db, now }: Pick<Edge, "db" | "now">, pool: Pool): PoolLeaderboard {
  const poolPicks = db.select().from(picks).where(eq(picks.pool, pool)).all();
  const picksByHandle = Map.groupBy(poolPicks, (pick) => pick.handle);

  const named = db.select().from(poolHandles).where(eq(poolHandles.pool, pool)).all();
  // A Pick's Handle is kept even if the Draftboard doesn't name it, so no Pick goes missing.
  const handles = new Set([...named.map(({ handle }) => handle), ...picksByHandle.keys()]);

  const rosters = [...handles].map((handle) => ({
    handle,
    picks: (picksByHandle.get(handle) ?? [])
      .map(toRosterPick)
      .sort(byPosThenDraftPick)
      .map((pick) => ({ pick, match: toMatch(pick) })),
  }));
  // No Games or stat lines are stored yet, so every Manager is level on 0.
  const facts: ScoringFacts = { games: [], playerLines: [], goaltendingLines: [], now: now() };

  const rows = rankRosters(rosters, facts).map(({ rank, handle, total, picks: scoredPicks }) => ({
    rank,
    handle,
    total,
    roster: scoredPicks.map(({ pick }) => pick),
  }));
  return { pool, rows };
}

/** Skaters aren't matched to IIHF Players yet. */
function toMatch({ pos, country }: RosterPick): PickMatch {
  return pos === "G" ? { kind: "goaltending", country } : { kind: "unmatched" };
}

function toRosterPick({ draftPick, player, pos, country }: typeof picks.$inferSelect): RosterPick {
  return { draftPick, name: pos === "G" ? `${country} Goaltending` : player, pos, country };
}

function byPosThenDraftPick(a: RosterPick, b: RosterPick): number {
  return POSITIONS.indexOf(a.pos) - POSITIONS.indexOf(b.pos) || a.draftPick - b.draftPick;
}
