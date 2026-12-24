import { desc, eq } from "drizzle-orm";
import { goals, iihfPlayers } from "../db/schema.ts";
import type { Edge } from "../edge.ts";
import { inOrdinaryCase, withoutNotes } from "../matching/player-name.ts";
import type { MatchedPick } from "./stored-rosters.ts";

/** A goal as its Game's page lists it. */
export interface ListedGoal {
  /** IIHF's own id for the event. */
  id: number;
  country: string;
  /** The score once it was scored. */
  homeScore: number;
  guestScore: number;
  /** As IIHF names it: "1", "2", "3" or "OT". */
  period: string;
  /** Into the period, as "14:06". */
  time: string;
  /** The Player's name. Null until IIHF says who scored it. */
  scorer: string | null;
  /** The names of the Players who assisted. */
  assists: string[];
}

/**
 * One Game's goals, newest first. A Player goes by the first name for them in `drafted`, or IIHF's if
 * they aren't there.
 */
export function listGoals(
  { db }: Pick<Edge, "db">,
  { gameNumber, drafted }: { gameNumber: number; drafted: MatchedPick[] },
): ListedGoal[] {
  const sheetNames = new Map<string, string>();
  for (const { pick, match } of drafted) {
    if (match.kind !== "player" || sheetNames.has(match.playerId)) continue;
    sheetNames.set(match.playerId, withoutNotes(pick.player));
  }
  const iihfNames = new Map(
    db
      .select()
      .from(iihfPlayers)
      .all()
      .map(({ id, givenName, familyName }) => [id, inOrdinaryCase(`${givenName} ${familyName}`)]),
  );

  const nameOf = (playerId: string) => sheetNames.get(playerId) ?? iihfNames.get(playerId) ?? "Unknown player";

  return db
    .select()
    .from(goals)
    .where(eq(goals.gameNumber, gameNumber))
    .orderBy(desc(goals.gameSeconds), desc(goals.id))
    .all()
    .map(({ id, country, homeScore, guestScore, period, gameSeconds, scorerId, assistIds }) => ({
      id,
      country,
      homeScore,
      guestScore,
      period,
      time: timeIntoPeriod(period, gameSeconds),
      scorer: scorerId === null ? null : nameOf(scorerId),
      assists: assistIds.map(nameOf),
    }));
}

const PERIOD_SECONDS = 20 * 60;
const PERIODS_BEFORE: Record<string, number> = { "1": 0, "2": 1, "3": 2 };

function timeIntoPeriod(period: string, gameSeconds: number): string {
  // Any other period is overtime, which follows the three of regulation.
  const seconds = gameSeconds - (PERIODS_BEFORE[period] ?? 3) * PERIOD_SECONDS;
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
