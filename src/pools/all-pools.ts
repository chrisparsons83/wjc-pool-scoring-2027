import { isAnyDraftLive } from "./live-draft.ts";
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
  const draftLive = isAnyDraftLive(edge, pools);
  return { format, draftLive, rows: readStandings(edge).rankPools(pools), ...getFreshness(edge) };
}

/** A Roster's line in a Pool's table on the overview. */
export type OverviewRow = Pick<LeaderboardRow, "rank" | "handle" | "left" | "today" | "total">;

/** The sums of a Pool's Rosters. A Player drafted in two Pools counts in both. */
export type PoolTotals = Pick<OverviewRow, "left" | "today" | "total">;

/** Each Pool's own standings, grouped by Pool format. */
export interface Overview extends Freshness {
  formats: { format: PoolFormat; pools: { pool: Pool; rows: OverviewRow[]; totals: PoolTotals }[] }[];
}

export function getOverview(edge: StandingsEdge): Overview {
  const { rankPools } = readStandings(edge);
  const formats = POOL_FORMATS.map((format) => ({
    format,
    pools: FORMAT_POOLS[format].map((pool) => {
      const rows = rankPools([pool]).map(({ rank, handle, left, today, total }) => ({
        rank,
        handle,
        left,
        today,
        total,
      }));
      return { pool, rows, totals: totalsOf(rows) };
    }),
  }));
  return { formats, ...getFreshness(edge) };
}

function totalsOf(rows: OverviewRow[]): PoolTotals {
  return rows.reduce<PoolTotals>(
    (sums, { left, today, total }) => ({
      // Null for every Roster until any Country is Eliminated.
      left: left === null ? sums.left : (sums.left ?? 0) + left,
      today: sums.today + today,
      total: sums.total + total,
    }),
    { left: null, today: 0, total: 0 },
  );
}
