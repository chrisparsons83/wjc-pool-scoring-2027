import type { picks } from "../db/schema.ts";
import type { PickMatch, Tally } from "../scoring/scoring.ts";
import type { Position } from "./pool.ts";

/** A Pick as a page lists it, with what it has scored. */
export interface ListedPick {
  draftPick: number;
  /** The Player as the sheet spells it, or "Canada Goaltending" for a G Pick. */
  name: string;
  pos: Position;
  country: string;
  /**
   * No IIHF Player is in its Country's published squad for it, so its 0s say nothing about how that
   * Player has played. False for a Pick awaiting its squad.
   */
  unmatched: boolean;
  /** Goals and assists are null for Goaltending, wins and shutouts for a skater. */
  goals: number | null;
  assists: number | null;
  wins: number | null;
  shutouts: number | null;
  total: number;
}

export type ScoredPick = Tally & { pick: typeof picks.$inferSelect; match: PickMatch };

export function toListedPick({ pick, match, goals, assists, wins, shutouts, total }: ScoredPick): ListedPick {
  const { draftPick, player, pos, country } = pick;
  const shared = { draftPick, pos, country, unmatched: match.kind === "unmatched", total };
  if (match.kind !== "goaltending") return { ...shared, name: player, goals, assists, wins: null, shutouts: null };
  return { ...shared, name: `${country} Goaltending`, goals: null, assists: null, wins, shutouts };
}
