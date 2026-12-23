import { isDraftLive } from "./live-draft.ts";
import {
  type Freshness,
  getFreshness,
  type LeaderboardRow,
  readStandings,
  type StandingsEdge,
} from "./pool-leaderboard.ts";
import { FORMAT_POOLS, type Pool, POOL_FORMATS, type PoolFormat } from "./pool.ts";

/** Every Roster of one Pool format, ranked together. */
export interface FormatRanking extends Freshness {
  format: PoolFormat;
  /** Whether any Pool in the format is still drafting. The page refreshes itself while one is. */
  draftLive: boolean;
  rows: LeaderboardRow[];
}

export function getFormatRanking(edge: StandingsEdge, format: PoolFormat): FormatRanking {
  const pools = FORMAT_POOLS[format];
  const draftLive = pools.some((pool) => isDraftLive(edge, pool));
  return { format, draftLive, rows: readStandings(edge).rankPools(pools), ...getFreshness(edge) };
}

/** A Roster's line in a Pool's table on the overview. */
export type OverviewRow = Pick<LeaderboardRow, "rank" | "handle" | "left" | "today" | "total">;

/** Each Pool's own standings, grouped by Pool format. */
export interface Overview extends Freshness {
  formats: { format: PoolFormat; pools: { pool: Pool; rows: OverviewRow[] }[] }[];
}

export function getOverview(edge: StandingsEdge): Overview {
  const { rankPools } = readStandings(edge);
  const formats = POOL_FORMATS.map((format) => ({
    format,
    pools: FORMAT_POOLS[format].map((pool) => ({
      pool,
      rows: rankPools([pool]).map(({ rank, handle, left, today, total }) => ({ rank, handle, left, today, total })),
    })),
  }));
  return { formats, ...getFreshness(edge) };
}
