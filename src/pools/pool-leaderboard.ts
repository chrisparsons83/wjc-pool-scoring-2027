import { eq } from "drizzle-orm";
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
  const poolPicks = db.select().from(picks).where(eq(picks.pool, pool)).all();
  const picksByHandle = Map.groupBy(poolPicks, (pick) => pick.handle);

  const named = db.select().from(poolHandles).where(eq(poolHandles.pool, pool)).all();
  // A Pick's Handle is kept even if the Draftboard doesn't name it, so no Pick goes missing.
  const handles = new Set([...named.map(({ handle }) => handle), ...picksByHandle.keys()]);

  const matchPick = getPickMatcher({ db, playerOverrides });
  const rosters = [...handles].map((handle) => ({
    handle,
    picks: (picksByHandle.get(handle) ?? []).map((pick) => ({ pick, match: matchPick(pick) })),
  }));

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
