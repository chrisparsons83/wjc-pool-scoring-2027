import type { picks } from "../db/schema.ts";
import type { PickMatch, Tally } from "../scoring/scoring.ts";
import { type Pool, POSITIONS, type Position } from "./pool.ts";

/** A Pick as a page lists it, with what it has scored. */
export interface ListedPick {
  /** With `draftPick`, what the pick number a viewer sees is worked out from. */
  pool: Pool;
  draftPick: number;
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
  /** Goals and assists are null for Goaltending, wins and shutouts for a skater. */
  goals: number | null;
  assists: number | null;
  wins: number | null;
  shutouts: number | null;
  total: number;
}

/** Orders one Game's Picks: by points in it, then F, D, G, then draft number. */
export function byPointsThenPos(a: ListedPick, b: ListedPick): number {
  return b.total - a.total || POSITIONS.indexOf(a.pos) - POSITIONS.indexOf(b.pos) || a.draftPick - b.draftPick;
}

/** What a page calls a Pick. A G Pick goes by its Country's full name, however the sheet spells it. */
export function listedName({ player, pos, country }: { player: string; pos: Position; country: string }): string {
  return pos === "G" ? `Team G ${country}` : player;
}

export type ScoredPick = Tally & { pick: typeof picks.$inferSelect; match: PickMatch };

export function toListedPick({ pick, match, goals, assists, wins, shutouts, total }: ScoredPick): ListedPick {
  const { pool, draftPick, pos, country } = pick;
  const shared = {
    pool,
    draftPick,
    name: listedName(pick),
    pos,
    country,
    unmatched: match.kind === "unmatched",
    matchedTo: matchedTo(match),
    total,
  };
  if (match.kind !== "goaltending") return { ...shared, goals, assists, wins: null, shutouts: null };
  return { ...shared, goals: null, assists: null, wins, shutouts };
}

function matchedTo(match: PickMatch): string | null {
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
