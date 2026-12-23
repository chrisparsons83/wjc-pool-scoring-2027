import type { Edge } from "../edge.ts";
import { getLiveGames, getRefreshFrom, getUpcomingFirstGameStart, type LiveGame } from "../games/stored-games.ts";
import { getLastFetch } from "../iihf/last-fetch.ts";
import { linkManagers } from "../managers/manager-linker.ts";
import { rankRosters } from "../scoring/scoring.ts";
import { getScoringFacts } from "../scoring/stored-facts.ts";
import { type ListedPick, type ScoredPick, toListedPick } from "./listed-pick.ts";
import { isDraftLive } from "./live-draft.ts";
import { type Pool, POOLS, POSITIONS, rosterKey } from "./pool.ts";
import { rosterReader } from "./stored-rosters.ts";

export interface LeaderboardRow {
  /** The Pool the Roster was drafted in. */
  pool: Pool;
  /** "1", or "T-1" when shared. */
  rank: string;
  /** As this Pool's sheet spells it. */
  handle: string;
  goals: number;
  assists: number;
  wins: number;
  shutouts: number;
  /** The part of `total` from Games on the current tournament day. */
  today: number;
  total: number;
  /** How many Picks have a Country still playing. Null until any Country is Eliminated. */
  left: number | null;
  /** The other Pools this Manager has a Roster in, and their page. Null when they have just the one. */
  alsoIn: { pools: Pool[]; slug: string } | null;
  roster: RosterPick[];
}

/** A Pick in a Roster's drill-in. */
export interface RosterPick extends ListedPick {
  /** Its Country has no more Games to play. It keeps its points. */
  eliminated: boolean;
}

export function toRosterPick(pick: ScoredPick & { eliminated: boolean }): RosterPick {
  return { ...toListedPick(pick), eliminated: pick.eliminated };
}

/** What every standings page says about how current it is. */
export interface Freshness {
  /** The last successful IIHF fetch. Null before the first. */
  updatedAt: Date | null;
  liveGames: LiveGame[];
  /** The first Game's start, until it has passed. Null too before the schedule is known. */
  firstGameStart: Date | null;
  /** From when its Games have the page read its data every minute, by the viewer's clock. Null if they won't. */
  refreshFrom: Date | null;
}

export interface PoolLeaderboard extends Freshness {
  pool: Pool;
  /** Whether this Pool is still drafting. The page refreshes itself while it is. */
  draftLive: boolean;
  rows: LeaderboardRow[];
}

export type StandingsEdge = Pick<Edge, "db" | "now" | "playerOverrides" | "managerLinks">;

export function getPoolLeaderboard(edge: StandingsEdge, pool: Pool): PoolLeaderboard {
  return { pool, draftLive: isDraftLive(edge, pool), rows: readStandings(edge).rankPools([pool]), ...getFreshness(edge) };
}

export function getFreshness({ db, now }: Pick<Edge, "db" | "now">): Freshness {
  return {
    updatedAt: getLastFetch({ db }),
    liveGames: getLiveGames({ db }),
    firstGameStart: getUpcomingFirstGameStart({ db, now }),
    refreshFrom: getRefreshFrom({ db }),
  };
}

/**
 * Reads every Roster and what points are worked out from, once. Gives back who the Managers are, and
 * a function that ranks the Rosters of any Pools together.
 */
export function readStandings({ db, now, playerOverrides, managerLinks }: StandingsEdge) {
  const rostersIn = rosterReader({ db, playerOverrides });
  // All five, as who a Manager is depends on every Pool.
  const rostersByPool = new Map(POOLS.map((pool) => [pool, rostersIn(pool)]));
  const facts = getScoringFacts({ db, now });
  const managers = linkManagers([...rostersByPool.values()].flat(), managerLinks);
  const managerOf = new Map(
    managers.flatMap((manager) => manager.handles.map((roster) => [rosterKey(roster), manager] as const)),
  );
  const alsoIn = (pool: Pool, handle: string): LeaderboardRow["alsoIn"] => {
    const { slug, handles } = managerOf.get(rosterKey({ pool, handle }))!;
    const others = handles.filter((other) => other.pool !== pool);
    return others.length > 0 ? { pools: others.map((other) => other.pool), slug } : null;
  };

  const rankPools = (pools: readonly Pool[]): LeaderboardRow[] => {
    const rosters = pools.flatMap((pool) => rostersByPool.get(pool)!);

    return rankRosters(rosters, facts).map(
      ({ rank, pool, handle, goals, assists, wins, shutouts, today, total, left, picks: scoredPicks }) => ({
        rank,
        pool,
        handle,
        goals,
        assists,
        wins,
        shutouts,
        today,
        total,
        left,
        alsoIn: alsoIn(pool, handle),
        roster: scoredPicks
          .sort(byPosThenPoints)
          .map(toRosterPick),
      }),
    );
  };

  return { managers, rankPools };
}

function byPosThenPoints(a: ScoredPick, b: ScoredPick): number {
  return (
    POSITIONS.indexOf(a.pick.pos) - POSITIONS.indexOf(b.pick.pos) ||
    b.total - a.total ||
    a.pick.draftPick - b.pick.draftPick
  );
}
