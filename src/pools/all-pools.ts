import type { Edge } from "../edge.ts";
import { type Freshness, getFreshness, type LeaderboardRow, rosterRanker } from "./pool-leaderboard.ts";
import { FORMAT_POOLS, type Pool, POOL_FORMATS, type PoolFormat } from "./pool.ts";

/** Every Roster of one Pool format, ranked together. */
export interface FormatRanking extends Freshness {
  format: PoolFormat;
  rows: LeaderboardRow[];
}

export function getFormatRanking(
  edge: Pick<Edge, "db" | "now" | "playerOverrides">,
  format: PoolFormat,
): FormatRanking {
  return { format, rows: rosterRanker(edge)(FORMAT_POOLS[format]), ...getFreshness(edge) };
}

/** A Roster's line in a Pool's table on the overview. */
export type OverviewRow = Pick<LeaderboardRow, "rank" | "handle" | "left" | "today" | "total">;

/** Each Pool's own standings, grouped by Pool format. */
export interface Overview extends Freshness {
  formats: { format: PoolFormat; pools: { pool: Pool; rows: OverviewRow[] }[] }[];
}

export function getOverview(edge: Pick<Edge, "db" | "now" | "playerOverrides">): Overview {
  const rankPools = rosterRanker(edge);
  const formats = POOL_FORMATS.map((format) => ({
    format,
    pools: FORMAT_POOLS[format].map((pool) => ({
      pool,
      rows: rankPools([pool]).map(({ rank, handle, left, today, total }) => ({ rank, handle, left, today, total })),
    })),
  }));
  return { formats, ...getFreshness(edge) };
}
