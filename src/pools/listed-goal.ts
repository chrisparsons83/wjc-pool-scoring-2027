import { desc, eq } from "drizzle-orm";
import { goals, iihfPlayers } from "../db/schema.ts";
import type { Edge } from "../edge.ts";
import { withoutCapitals, withoutNotes } from "../matching/player-name.ts";
import { listedName } from "./listed-pick.ts";
import { type Pool, POOLS } from "./pool.ts";
import type { rosterReader } from "./stored-rosters.ts";

/** A Player who scored a goal or assisted one. */
export interface GoalPlayer {
  name: string;
  /** The Manager who drafted them in this Pool, as its sheet spells it. Null if nobody did. */
  handle: string | null;
}

/** A goal as a Pool's page for its Game lists it. */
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
  /** Null until IIHF says who scored it. */
  scorer: GoalPlayer | null;
  assists: GoalPlayer[];
}

/** One Game's goals, newest first, with the names and Handles one Pool's viewers know the Players by. */
export function listGoals(
  { db }: Pick<Edge, "db">,
  { pool, gameNumber, readRosters }: { pool: Pool; gameNumber: number; readRosters: ReturnType<typeof rosterReader> },
): ListedGoal[] {
  const drafted = draftedIn(readRosters, pool);
  const draftedElsewhere = POOLS.filter((other) => other !== pool).map((other) => draftedIn(readRosters, other));
  const iihfNames = new Map(
    db
      .select()
      .from(iihfPlayers)
      .all()
      .map(({ id, givenName, familyName }) => [id, withoutCapitals(`${givenName} ${familyName}`)]),
  );

  const toPlayer = (playerId: string): GoalPlayer => {
    const here = drafted.get(playerId);
    if (here) return here;
    const elsewhere = draftedElsewhere.find((players) => players.has(playerId))?.get(playerId);
    const name = elsewhere ? withoutNotes(elsewhere.name) : iihfNames.get(playerId);
    return { name: name ?? "Unknown player", handle: null };
  };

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
      scorer: scorerId === null ? null : toPlayer(scorerId),
      assists: assistIds.map(toPlayer),
    }));
}

/** The matched skaters drafted in a Pool, by IIHF's id, as its lists of Picks name them. */
function draftedIn(readRosters: ReturnType<typeof rosterReader>, pool: Pool): Map<string, GoalPlayer> {
  return new Map(
    readRosters(pool).flatMap(({ handle, picks }) =>
      picks.flatMap(({ pick, match }) =>
        match.kind === "player" ? [[match.playerId, { name: listedName(pick), handle }] as const] : [],
      ),
    ),
  );
}

const PERIOD_SECONDS = 20 * 60;
const PERIODS_BEFORE: Record<string, number> = { "1": 0, "2": 1, "3": 2 };

function timeIntoPeriod(period: string, gameSeconds: number): string {
  // Any other period is overtime, which follows the three of regulation.
  const seconds = gameSeconds - (PERIODS_BEFORE[period] ?? 3) * PERIOD_SECONDS;
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
