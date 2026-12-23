import { asc, eq } from "drizzle-orm";
import { games } from "../db/schema.ts";
import type { Edge } from "../edge.ts";

/** A Game in play, as a page shows it. */
export interface LiveGame {
  number: number;
  home: string;
  guest: string;
  homeScore: number;
  guestScore: number;
  /** As IIHF names it: "1", "2", "3", "OT" or "GWS" (the shootout). Null if it hasn't said. */
  period: string | null;
}

/** The Games in play, the earliest started first. */
export function getLiveGames({ db }: Pick<Edge, "db">): LiveGame[] {
  return db
    .select({
      number: games.number,
      home: games.home,
      guest: games.guest,
      homeScore: games.homeScore,
      guestScore: games.guestScore,
      period: games.period,
    })
    .from(games)
    .where(eq(games.status, "inPlay"))
    .orderBy(asc(games.start), asc(games.number))
    .all();
}

/** When the first Game starts. Null once that has passed, and before the schedule is known. */
export function getUpcomingFirstGameStart({ db, now }: Pick<Edge, "db" | "now">): Date | null {
  const first = db.select({ start: games.start }).from(games).orderBy(asc(games.start)).limit(1).get();
  return first && now() < first.start ? first.start : null;
}
