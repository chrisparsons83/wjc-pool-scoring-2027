import { matchKey } from "../matching/player-matcher.ts";
import type { PlayerWithPicks } from "./drafted-player.ts";
import { type ScoredPick, toListedPick } from "./listed-pick.ts";
import { POOLS } from "./pool.ts";

/**
 * Brings together the Picks of each Player: those with one match, or with one name and Country while unmatched.
 * Each comes with the first of its Picks, in Pool order, which is the one it's named from.
 */
export function playersWithPicks<P extends ScoredPick>(scored: P[]): { player: PlayerWithPicks; firstPick: P }[] {
  const inPoolOrder = scored
    .map((one) => ({ listed: toListedPick(one), one }))
    .sort(
      ({ listed: a }, { listed: b }) =>
        POOLS.indexOf(a.pool) - POOLS.indexOf(b.pool) || a.draftPick - b.draftPick,
    );
  const byPlayer = Map.groupBy(
    inPoolOrder,
    ({ listed: { matchedTo, name, country } }) => matchedTo ?? matchKey(name, country),
  );
  return [...byPlayer.values()].map((theirs) => {
    const { listed, one: firstPick } = theirs[0]!;
    const { pool, draftPick, ...player } = listed;
    return {
      player: {
        ...player,
        id: matchKey(player.name, player.country),
        picks: theirs.map(({ listed: { pool, draftPick }, one }) => ({ pool, draftPick, handle: one.pick.handle })),
      },
      firstPick,
    };
  });
}
