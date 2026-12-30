import type { picks } from "../db/schema.ts";
import type { PickMatch, Tally } from "../scoring/scoring.ts";
import type { Pool, Position } from "./pool.ts";

/** Whoever a Pick is of, as a page lists them, with what they have scored. */
export interface ListedPlayer {
  /** The Player as the sheet spells it, or "Team G Canada" for a G Pick. */
  name: string;
  pos: Position;
  country: string;
  /**
   * No IIHF Player is in its Country's published squad for it, so its 0s say nothing about how that
   * Player has played. False for a Pick awaiting its squad.
   */
  unmatched: boolean;
  /**
   * Who it scores from: one IIHF Player or a Country's Goaltending, the same however each sheet spells
   * the name. Null while nobody is matched.
   */
  matchedTo: string | null;
  /** For Goaltending, its Country's goalies' goals and assists together. */
  goals: number;
  assists: number;
  /** Null for a skater, as is `shutouts`. */
  wins: number | null;
  shutouts: number | null;
  total: number;
}

/** A Pick as a page lists it, with what it has scored. */
export interface ListedPick extends ListedPlayer {
  /** With `draftPick`, what the pick number a viewer sees is worked out from. */
  pool: Pool;
  draftPick: number;
}

/** What a page calls a Pick. A G Pick goes by its Country's full name, however the sheet spells it. */
export function listedName({ player, pos, country }: { player: string; pos: Position; country: string }): string {
  return pos === "G" ? `Team G ${country}` : player;
}

export type ScoredPick = Tally & { pick: typeof picks.$inferSelect; match: PickMatch };

export function toListedPick({ pick, match, ...tally }: ScoredPick): ListedPick {
  const { pool, draftPick, pos, country } = pick;
  return { pool, draftPick, name: listedName(pick), pos, country, ...scoredFrom(match, tally) };
}

/** Who a Player's row scores from, and what they have scored. */
export function scoredFrom(
  match: PickMatch,
  { goals, assists, wins, shutouts, total }: Pick<Tally, "goals" | "assists" | "wins" | "shutouts" | "total">,
): Omit<ListedPlayer, "name" | "pos" | "country"> {
  const shared = {
    unmatched: match.kind === "unmatched",
    matchedTo: matchedTo(match),
    goals,
    assists,
    total,
  };
  if (match.kind !== "goaltending") return { ...shared, wins: null, shutouts: null };
  return { ...shared, wins, shutouts };
}

/** Names who a match is to, as `ListedPlayer` has it. */
export function matchedTo(match: PickMatch): string | null {
  switch (match.kind) {
    case "player":
      return `player ${match.playerId}`;
    case "goaltending":
      return `goaltending ${match.country}`;
    case "unmatched":
    case "awaiting":
      return null;
  }
}
