import { games } from "../db/schema.ts";
import type { Edge } from "../edge.ts";
import { type ShownGame, tournamentDay } from "../games/game.ts";
import { SCHEDULE_ORDER } from "../games/stored-games.ts";
import { getLiveData, type LiveData } from "./live-data.ts";

export interface ScheduleDay {
  /** The Mountain Time day, as "2026-12-26". */
  day: string;
  games: ShownGame[];
}

/** Every Game, the same for every Pool. */
export interface Schedule extends LiveData {
  days: ScheduleDay[];
  /** The Mountain Time day it is now, as "2026-12-26". */
  currentDay: string;
  /**
   * The day the page opens at: today, or the next one with Games, or the last one once they're all
   * past. Null before the schedule is known.
   */
  openingDay: string | null;
}

export function getSchedule({ db, now }: Pick<Edge, "db" | "now">): Schedule {
  const stored = db.select().from(games).orderBy(...SCHEDULE_ORDER).all();
  const shown = stored.map(({ synced, ...game }): ShownGame => game);
  const byDay = Map.groupBy(shown, (game) => tournamentDay(game.start));
  const days = [...byDay].map(([day, dayGames]) => ({ day, games: dayGames }));

  const currentDay = tournamentDay(now());
  // Days are written year first, so they compare as text.
  const openingDay = (days.find(({ day }) => day >= currentDay) ?? days.at(-1))?.day ?? null;

  return { days, currentDay, openingDay, ...getLiveData({ db, now }) };
}
