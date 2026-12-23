import type { Edge } from "../edge.ts";
import { getLiveGames, getUpcomingFirstGameStart, type LiveGame } from "../games/stored-games.ts";
import { getLastFetch } from "../iihf/last-fetch.ts";
import { rankRosters } from "../scoring/scoring.ts";
import { getScoringFacts } from "../scoring/stored-facts.ts";
import { POSITIONS, type Pool } from "./pool.ts";
import { type RosterPick, type ScoredPick, toRosterPick } from "./roster-pick.ts";
import { getPoolRosters } from "./stored-rosters.ts";

export interface LeaderboardRow {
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
  roster: RosterPick[];
}

export interface PoolLeaderboard {
  pool: Pool;
  rows: LeaderboardRow[];
  /** The last successful IIHF fetch. Null before the first. */
  updatedAt: Date | null;
  liveGames: LiveGame[];
  /** The first Game's start, until it has passed. Null too before the schedule is known. */
  firstGameStart: Date | null;
}

export function getPoolLeaderboard(
  { db, now, playerOverrides }: Pick<Edge, "db" | "now" | "playerOverrides">,
  pool: Pool,
): PoolLeaderboard {
  const rosters = getPoolRosters({ db, playerOverrides }, pool);

  const ranked = rankRosters(rosters, getScoringFacts({ db, now }));
  const rows = ranked.map(({ rank, handle, goals, assists, wins, shutouts, today, total, picks: scoredPicks }) => ({
    rank,
    handle,
    goals,
    assists,
    wins,
    shutouts,
    today,
    total,
    roster: scoredPicks.sort(byPosThenPoints).map(toRosterPick),
  }));
  return {
    pool,
    rows,
    updatedAt: getLastFetch({ db }),
    liveGames: getLiveGames({ db }),
    firstGameStart: getUpcomingFirstGameStart({ db, now }),
  };
}

function byPosThenPoints(a: ScoredPick, b: ScoredPick): number {
  return (
    POSITIONS.indexOf(a.pick.pos) - POSITIONS.indexOf(b.pick.pos) ||
    b.total - a.total ||
    a.pick.draftPick - b.pick.draftPick
  );
}
