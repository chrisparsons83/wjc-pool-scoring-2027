export const STAGES = [
  "Group A",
  "Group B",
  "Relegation game",
  "Quarterfinal",
  "Semifinal",
  "Bronze medal game",
  "Gold medal game",
] as const;
export type Stage = (typeof STAGES)[number];

export const GAME_STATUSES = ["scheduled", "inPlay", "completed"] as const;
export type GameStatus = (typeof GAME_STATUSES)[number];

export interface Game {
  number: number;
  stage: Stage;
  status: GameStatus;
  start: Date;
}

export const EXTRA_TIMES = ["OT", "SO"] as const;
export type ExtraTime = (typeof EXTRA_TIMES)[number];

/** A Game with who plays in it and how it stands. */
export interface GameDetails extends Game {
  /** A Country's name, or IIHF's placeholder text (like "A5" or "QF") until it's decided. */
  home: string;
  guest: string;
  /** 0–0 before the Game starts. A shootout counts as one goal to its winner. */
  homeScore: number;
  guestScore: number;
  /** How far past regulation the Game went, if it did. */
  extraTime: ExtraTime | null;
}

/** The tournament is played in Alberta, so its days are Mountain Time days. */
const dayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Edmonton", dateStyle: "short" });

/** The Mountain Time day an instant falls on, as "2026-12-26". */
export function tournamentDay(instant: Date): string {
  return dayFormat.format(instant);
}
