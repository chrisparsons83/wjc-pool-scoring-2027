import { asc, eq } from "drizzle-orm";
import { games } from "../db/schema.ts";
import type { Edge } from "../edge.ts";
import type { GameStatus, ShownGame } from "./game.ts";

/** A Game in play, as a page shows it. */
export interface LiveGame {
  number: number;
  home: string;
  guest: string;
  homeScore: number;
  guestScore: number;
  period: ShownGame["period"];
}

/** The schedule's order: by start, then by number where two start together. */
export const SCHEDULE_ORDER = [asc(games.start), asc(games.number)];

/** Whether the schedule has a Game by that number. */
export function isGame({ db }: Pick<Edge, "db">, number: number): boolean {
  return db.select({ number: games.number }).from(games).where(eq(games.number, number)).get() !== undefined;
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
    .orderBy(...SCHEDULE_ORDER)
    .all();
}

/** Whether its own payload has it completed. The schedule saying so isn't enough, as it carries no stats. */
export function isCompleted({ status, synced }: { status: GameStatus; synced: boolean }): boolean {
  return synced && status === "completed";
}

/** False before the schedule is known. */
export function isEveryGameCompleted({ db }: Pick<Edge, "db">): boolean {
  const stored = db.select({ status: games.status, synced: games.synced }).from(games).all();
  return stored.length > 0 && stored.every(isCompleted);
}

/**
 * A page's `refreshFrom` when it's due already. It's long past on any viewer's clock, so a slow one
 * can't hold the page back.
 */
export const DUE_NOW = new Date(0);

/**
 * From when a page going by these Games reads its data again every minute: the earliest scheduled
 * start of those not completed, or already if one of them is in play. Null once all are completed.
 * A page with something to show before a start gives its own `from`.
 */
export function refreshFromOf(
  pageGames: { status: GameStatus; synced: boolean; start: Date }[],
  from: (game: { start: Date }) => Date = ({ start }) => start,
): Date | null {
  const pending = pageGames.filter((game) => !isCompleted(game));
  if (pending.some(({ status }) => status === "inPlay")) return DUE_NOW;
  return pending.length > 0 ? new Date(Math.min(...pending.map((game) => from(game).getTime()))) : null;
}

/** How long before a Game's scheduled start its lineups may be posted. */
const LINEUPS_LEAD_MS = 2 * 60 * 60_000;

/** From when a Game's lineups are looked for. */
export function lineupsFrom({ start }: { start: Date }): Date {
  return new Date(start.getTime() - LINEUPS_LEAD_MS);
}

/** `refreshFromOf` every Game. Null too before the schedule is known. */
export function getRefreshFrom({ db }: Pick<Edge, "db">): Date | null {
  return refreshFromOf(db.select().from(games).all());
}

/** True too before the schedule is known. */
export function isBeforeFirstGame({ db, now }: Pick<Edge, "db" | "now">): boolean {
  const first = firstGameStart(db);
  return !first || now() < first;
}

/** When the first Game starts. Null once that has passed, and before the schedule is known. */
export function getUpcomingFirstGameStart({ db, now }: Pick<Edge, "db" | "now">): Date | null {
  const first = firstGameStart(db);
  return first && now() < first ? first : null;
}

function firstGameStart(db: Edge["db"]): Date | null {
  return db.select({ start: games.start }).from(games).orderBy(asc(games.start)).limit(1).get()?.start ?? null;
}
