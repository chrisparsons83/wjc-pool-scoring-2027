import { asc, eq } from "drizzle-orm";
import { games, picks } from "../db/schema.ts";
import type { Edge } from "../edge.ts";
import { isCountryName } from "../games/country.ts";
import { type GameDetails, tournamentDay } from "../games/game.ts";
import { getLiveGames, type LiveGame } from "../games/stored-games.ts";
import { getLastFetch } from "../iihf/last-fetch.ts";
import { getPickMatcher } from "../matching/stored-players.ts";
import { pointsByGame } from "../scoring/scoring.ts";
import { getScoringFacts } from "../scoring/stored-facts.ts";
import type { Pool } from "./pool.ts";

/** A Game as one Pool's schedule shows it. */
export interface ScheduleGame extends GameDetails {
  /** As IIHF names it: "1", "2", "3", "OT" or "GWS" (the shootout). Null if it hasn't said. */
  period: string | null;
  /** How many of this Pool's Picks are playing in it. Null until both Countries are decided. */
  picks: number | null;
  /** What this Pool's Picks have scored in it. Null before it starts. */
  points: number | null;
}

export interface ScheduleDay {
  /** The Mountain Time day, as "2026-12-26". */
  day: string;
  games: ScheduleGame[];
}

export interface PoolSchedule {
  pool: Pool;
  days: ScheduleDay[];
  /**
   * The day the page opens at: today, or the next one with Games, or the last one once they're all
   * past. Null before the schedule is known.
   */
  openingDay: string | null;
  /** The last successful IIHF fetch. Null before the first. */
  updatedAt: Date | null;
  liveGames: LiveGame[];
}

export function getPoolSchedule(
  { db, now, playerOverrides }: Pick<Edge, "db" | "now" | "playerOverrides">,
  pool: Pool,
): PoolSchedule {
  const poolPicks = db.select().from(picks).where(eq(picks.pool, pool)).all();
  const matchPick = getPickMatcher({ db, playerOverrides });
  const points = pointsByGame(poolPicks.map(matchPick), getScoringFacts({ db, now }));

  const stored = db.select().from(games).orderBy(asc(games.start), asc(games.number)).all();
  const scheduleGames = stored.map(({ synced, ...game }): ScheduleGame => {
    const { number, status, home, guest } = game;
    const decided = isCountryName(home) && isCountryName(guest);
    // By the sheet's Country, so an unmatched Pick counts too.
    const playing = poolPicks.filter(({ country }) => country === home || country === guest);
    return {
      ...game,
      picks: decided ? playing.length : null,
      points: status === "scheduled" ? null : (points.get(number) ?? 0),
    };
  });
  const byDay = Map.groupBy(scheduleGames, (game) => tournamentDay(game.start));
  const days = [...byDay].map(([day, dayGames]) => ({ day, games: dayGames }));

  const today = tournamentDay(now());
  // Days are written year first, so they compare as text.
  const openingDay = (days.find(({ day }) => day >= today) ?? days.at(-1))?.day ?? null;

  return { pool, days, openingDay, updatedAt: getLastFetch({ db }), liveGames: getLiveGames({ db }) };
}
