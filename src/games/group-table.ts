export const GROUPS = ["A", "B"] as const;
/** The tournament's two Groups, by letter. */
export type Group = (typeof GROUPS)[number];

/** One Country's row in its Group table, from its completed Games. */
export interface GroupTableRow {
  group: Group;
  /** Its place in the Group, as IIHF ranks it. */
  rank: number;
  country: string;
  gamesPlayed: number;
  /** In regulation, as are `losses`. */
  wins: number;
  overtimeWins: number;
  overtimeLosses: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
}
