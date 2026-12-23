import { eq } from "drizzle-orm";
import { picks, poolHandles } from "../db/schema.ts";
import type { Edge } from "../edge.ts";
import { getLastFetch } from "../iihf/last-fetch.ts";
import { type PickMatch, rankRosters, type Tally } from "../scoring/scoring.ts";
import { getScoringFacts } from "../scoring/stored-facts.ts";
import { POSITIONS, type Pool, type Position } from "./pool.ts";

export interface RosterPick {
  draftPick: number;
  /** The Player as the sheet spells it, or "Canada Goaltending" for a G Pick. */
  name: string;
  pos: Position;
  country: string;
  /** Null for a skater, who can't have one. */
  wins: number | null;
  shutouts: number | null;
  /** Null for a skater, who isn't matched to an IIHF Player yet. */
  total: number | null;
}

export interface LeaderboardRow {
  /** "1", or "T-1" when shared. */
  rank: string;
  /** As this Pool's sheet spells it. */
  handle: string;
  wins: number;
  shutouts: number;
  /** The part of `total` from Games on the current tournament day. */
  today: number;
  total: number;
  roster: RosterPick[];
}

export interface PoolLeaderboard {
  pool: Pool;
  rows: LeaderboardRow[];
  /** The last successful IIHF fetch. Null before the first. */
  updatedAt: Date | null;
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
      .sort(byPosThenDraftPick)
      .map((pick) => ({ pick, match: toMatch(pick) })),
  }));

  const ranked = rankRosters(rosters, getScoringFacts({ db, now }));
  const rows = ranked.map(({ rank, handle, wins, shutouts, today, total, picks: scoredPicks }) => ({
    rank,
    handle,
    wins,
    shutouts,
    today,
    total,
    roster: scoredPicks.map(({ pick, ...tally }) => toRosterPick(pick, tally)),
  }));
  return { pool, rows, updatedAt: getLastFetch({ db }) };
}

type StoredPick = typeof picks.$inferSelect;

/** Skaters aren't matched to IIHF Players yet. */
function toMatch({ pos, country }: StoredPick): PickMatch {
  return pos === "G" ? { kind: "goaltending", country } : { kind: "unmatched" };
}

function toRosterPick({ draftPick, player, pos, country }: StoredPick, { wins, shutouts, total }: Tally): RosterPick {
  if (pos !== "G") return { draftPick, name: player, pos, country, wins: null, shutouts: null, total: null };
  return { draftPick, name: `${country} Goaltending`, pos, country, wins, shutouts, total };
}

function byPosThenDraftPick(a: StoredPick, b: StoredPick): number {
  return POSITIONS.indexOf(a.pos) - POSITIONS.indexOf(b.pos) || a.draftPick - b.draftPick;
}
