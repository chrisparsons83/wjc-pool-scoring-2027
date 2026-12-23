import { eq } from "drizzle-orm";
import { picks } from "../db/schema.ts";
import type { Edge } from "../edge.ts";
import { POSITIONS, type Pool, type Position } from "./pool.ts";

export interface RosterPick {
  draftPick: number;
  /** The Player's name as the sheet spells it, or "Canada Goaltending" for a G Pick. */
  player: string;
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

  const rows = [...rosters]
    .sort(([a], [b]) => byName(a, b))
    .map(([handle, roster]) => ({
      // Nothing scores yet, so every Manager is level.
      rank: "T-1",
      handle,
      total: 0,
      roster: roster.map(toRosterPick).sort(byPosThenDraftPick),
    }));
  return { pool, rows };
}

function toRosterPick({ draftPick, player, pos, country }: typeof picks.$inferSelect): RosterPick {
  return { draftPick, player: pos === "G" ? `${country} Goaltending` : player, pos, country };
}

function byPosThenDraftPick(a: RosterPick, b: RosterPick): number {
  return POSITIONS.indexOf(a.pos) - POSITIONS.indexOf(b.pos) || a.draftPick - b.draftPick;
}
