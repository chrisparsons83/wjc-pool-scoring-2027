import type { Edge } from "../edge.ts";
import { getLiveGames, getUpcomingFirstGameStart, type LiveGame } from "../games/stored-games.ts";
import { getLastFetch } from "../iihf/last-fetch.ts";
import { eliminatedCountries } from "../scoring/elimination.ts";
import { rankRosters } from "../scoring/scoring.ts";
import { getScoringFacts } from "../scoring/stored-facts.ts";
import { type ListedPick, type ScoredPick, toListedPick } from "./listed-pick.ts";
import { POSITIONS, type Pool } from "./pool.ts";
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
  roster: RosterPick[];
}

/** A Pick in a Roster's drill-in. */
export interface RosterPick extends ListedPick {
  /** Its Country has no more Games to play. It keeps its points. */
  eliminated: boolean;
}

/** What every standings page says about how current it is. */
export interface Freshness {
  /** The last successful IIHF fetch. Null before the first. */
  updatedAt: Date | null;
  liveGames: LiveGame[];
  /** The first Game's start, until it has passed. Null too before the schedule is known. */
  firstGameStart: Date | null;
}

export interface PoolLeaderboard extends Freshness {
  pool: Pool;
  rows: LeaderboardRow[];
}

type StandingsEdge = Pick<Edge, "db" | "now" | "playerOverrides">;

export function getPoolLeaderboard(edge: StandingsEdge, pool: Pool): PoolLeaderboard {
  return { pool, rows: rosterRanker(edge)([pool]), ...getFreshness(edge) };
}

export function getFreshness({ db, now }: Pick<Edge, "db" | "now">): Freshness {
  return {
    updatedAt: getLastFetch({ db }),
    liveGames: getLiveGames({ db }),
    firstGameStart: getUpcomingFirstGameStart({ db, now }),
  };
}

/**
 * Reads what points are worked out from, once, and gives back a function that ranks the Rosters of
 * any Pools together.
 */
export function rosterRanker({ db, now, playerOverrides }: StandingsEdge): (pools: readonly Pool[]) => LeaderboardRow[] {
  const rostersIn = rosterReader({ db, playerOverrides });
  const facts = getScoringFacts({ db, now });
  const showLeft = eliminatedCountries(facts.games).size > 0;

  return (pools) => {
    const rosters = pools.flatMap(rostersIn);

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
        left: showLeft ? left : null,
        roster: scoredPicks
          .sort(byPosThenPoints)
          .map((pick) => ({ ...toListedPick(pick), eliminated: pick.eliminated })),
      }),
    );
  };
}

function byPosThenPoints(a: ScoredPick, b: ScoredPick): number {
  return (
    POSITIONS.indexOf(a.pick.pos) - POSITIONS.indexOf(b.pick.pos) ||
    b.total - a.total ||
    a.pick.draftPick - b.pick.draftPick
  );
}
