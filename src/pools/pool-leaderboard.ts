import { inArray } from "drizzle-orm";
import { picks, poolHandles } from "../db/schema.ts";
import type { Edge } from "../edge.ts";
import { getLiveGames, getUpcomingFirstGameStart, type LiveGame } from "../games/stored-games.ts";
import { getLastFetch } from "../iihf/last-fetch.ts";
import { getPickMatcher } from "../matching/stored-players.ts";
import { type PickMatch, rankRosters, type Tally } from "../scoring/scoring.ts";
import { getScoringFacts } from "../scoring/stored-facts.ts";
import { POSITIONS, type Pool, type Position } from "./pool.ts";

export interface RosterPick {
  draftPick: number;
  /** The Player as the sheet spells it, or "Canada Goaltending" for a G Pick. */
  name: string;
  pos: Position;
  country: string;
  /** No IIHF Player was found for it, so its 0s say nothing about how that Player has played. */
  unmatched: boolean;
  /** Goals and assists are null for Goaltending, wins and shutouts for a skater. */
  goals: number | null;
  assists: number | null;
  wins: number | null;
  shutouts: number | null;
  total: number;
}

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
  roster: RosterPick[];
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
  const matchPick = getPickMatcher({ db, playerOverrides });
  const facts = getScoringFacts({ db, now });

  return (pools) => {
    const wanted = [...pools];
    const poolPicks = db.select().from(picks).where(inArray(picks.pool, wanted)).all();
    const named = db.select().from(poolHandles).where(inArray(poolHandles.pool, wanted)).all();

    const rosters = wanted.flatMap((pool) => {
      const picksByHandle = Map.groupBy(
        poolPicks.filter((pick) => pick.pool === pool),
        (pick) => pick.handle,
      );
      // A Pick's Handle is kept even if the Draftboard doesn't name it, so no Pick goes missing.
      const handles = new Set([
        ...named.filter((row) => row.pool === pool).map(({ handle }) => handle),
        ...picksByHandle.keys(),
      ]);
      return [...handles].map((handle) => ({
        pool,
        handle,
        picks: (picksByHandle.get(handle) ?? []).map((pick) => ({ pick, match: matchPick(pick) })),
      }));
    });

    return rankRosters(rosters, facts).map(
      ({ rank, pool, handle, goals, assists, wins, shutouts, today, total, picks: scoredPicks }) => ({
        rank,
        pool,
        handle,
        goals,
        assists,
        wins,
        shutouts,
        today,
        total,
        roster: scoredPicks.sort(byPosThenPoints).map(toRosterPick),
      }),
    );
  };
}

type ScoredPick = Tally & { pick: typeof picks.$inferSelect; match: PickMatch };

function toRosterPick({ pick, match, goals, assists, wins, shutouts, total }: ScoredPick): RosterPick {
  const { draftPick, player, pos, country } = pick;
  const shared = { draftPick, pos, country, unmatched: match.kind === "unmatched", total };
  if (match.kind !== "goaltending") return { ...shared, name: player, goals, assists, wins: null, shutouts: null };
  return { ...shared, name: `${country} Goaltending`, goals: null, assists: null, wins, shutouts };
}

function byPosThenPoints(a: ScoredPick, b: ScoredPick): number {
  return (
    POSITIONS.indexOf(a.pick.pos) - POSITIONS.indexOf(b.pick.pos) ||
    b.total - a.total ||
    a.pick.draftPick - b.pick.draftPick
  );
}
