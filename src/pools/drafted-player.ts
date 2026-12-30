import { byName } from "../by-name.ts";
import type { ListedPick, ListedPlayer } from "./listed-pick.ts";
import { POSITIONS } from "./pool.ts";

// Apart from `game-view.ts`, as the browser sorts these too and mustn't load the database's code.

/** One Pool's Pick of a Player, and the Manager who made it, as that Pool's sheet spells them. */
export type PoolPick = Pick<ListedPick, "pool" | "draftPick"> & { handle: string };

/**
 * A Player, or a Country's Goaltending, as one row however many Pools drafted them. Where sheets spell the name
 * differently, it's as the first Pool to draft them has it.
 */
export interface PlayerWithPicks extends ListedPlayer {
  /** Tells this Player from every other on the page, and stays the same once they're matched. */
  id: string;
  /** Who drafted them, in Pool order. */
  picks: PoolPick[];
}

/** One drafted in any Pool, with what they have scored in one Game. */
export interface DraftedPlayer extends PlayerWithPicks {
  /** In their Country's squad but not in its lineup for this Game, and without a point in it. */
  scratched: boolean;
}

/** The most points first, then F, D, G. */
export function byPointsThenPosition(a: ListedPlayer, b: ListedPlayer): number {
  return b.total - a.total || POSITIONS.indexOf(a.pos) - POSITIONS.indexOf(b.pos);
}

/** Orders one Game's Players: the Scratched last, then by points in it, then F, D, G, then how many Pools drafted them, then name. */
export function inGamePageOrder(a: DraftedPlayer, b: DraftedPlayer): number {
  return (
    Number(a.scratched) - Number(b.scratched) ||
    byPointsThenPosition(a, b) ||
    poolCount(b) - poolCount(a) ||
    byName(a.name, b.name)
  );
}

/** A Pool whose sheet has one Player under two names can have two Picks of them. */
function poolCount({ picks }: DraftedPlayer): number {
  return new Set(picks.map(({ pool }) => pool)).size;
}
