export type Stage =
  | "Group A"
  | "Group B"
  | "Relegation game"
  | "Quarterfinal"
  | "Semifinal"
  | "Bronze medal game"
  | "Gold medal game";

export type GameStatus = "scheduled" | "inPlay" | "completed";

export interface Game {
  number: number;
  stage: Stage;
  status: GameStatus;
  start: Date;
}

/** The tournament is played in Alberta, so its days are Mountain Time days. */
const dayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Edmonton", dateStyle: "short" });

/** The Mountain Time day an instant falls on, as "2026-12-26". */
export function tournamentDay(instant: Date): string {
  return dayFormat.format(instant);
}
