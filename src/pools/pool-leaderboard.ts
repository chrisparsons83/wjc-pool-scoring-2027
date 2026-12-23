import { eq } from "drizzle-orm";
import { picks, poolHandles } from "../db/schema.ts";
import type { Edge } from "../edge.ts";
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

const byName = new Intl.Collator("en").compare;

export function getPoolLeaderboard({ db }: Pick<Edge, "db">, pool: Pool): PoolLeaderboard {
  const poolPicks = db.select().from(picks).where(eq(picks.pool, pool)).all();
  const rosters = Map.groupBy(poolPicks, (pick) => pick.handle);

  const named = db.select().from(poolHandles).where(eq(poolHandles.pool, pool)).all();
  // A Pick's Handle is kept even if the Draftboard doesn't name it, so no Pick goes missing.
  const handles = new Set([...named.map(({ handle }) => handle), ...rosters.keys()]);

  const rows = [...handles]
    .sort(byName)
    .map((handle) => ({
      // Nothing scores yet, so every Manager is level.
      rank: "T-1",
      handle,
      total: 0,
      roster: (rosters.get(handle) ?? []).map(toRosterPick).sort(byPosThenDraftPick),
    }));
  return { pool, rows };
}

function toRosterPick({ draftPick, player, pos, country }: typeof picks.$inferSelect): RosterPick {
  return { draftPick, name: pos === "G" ? `${country} Goaltending` : player, pos, country };
}

function byPosThenDraftPick(a: RosterPick, b: RosterPick): number {
  return POSITIONS.indexOf(a.pos) - POSITIONS.indexOf(b.pos) || a.draftPick - b.draftPick;
}
