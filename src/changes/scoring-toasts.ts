import type { GamePick } from "../pools/pool-game.ts";
import { pickKey } from "../pools/pool.ts";
import { plural } from "../ui/plural.ts";

/** News of one Player, or one Country's Goaltending: new points, or a Pick of them. */
export interface Toast {
  /** The Player's, or "Team G Canada", as the first Roster on the page to have them lists it. */
  name: string;
  /** What follows the name: "2 goals and 1 assist, +3 for chrisp" or "picked by chrisp, 2.04". */
  text: string;
}

/** The toasts from one read of a page's data. */
export interface ToastBatch {
  /** What the list is of, for a screen reader. */
  label: "Points scored" | "Picks made";
  shown: Toast[];
  /** How many more there would have been. */
  more: number;
}

const MOST_SHOWN = 3;

/** What a Pick scores from, in the order a page lists them. */
export const STATS = ["goals", "assists", "wins", "shutouts"] as const;

const NOUNS: Record<(typeof STATS)[number], string> = {
  goals: "goal",
  assists: "assist",
  wins: "win",
  shutouts: "shutout",
};

type Gain = { pick: GamePick; points: number; did: string };

/**
 * A toast for everyone whose Picks gained points, the biggest gain for a Roster first. Null if nobody's
 * did. A Pick that has just been matched, or gone to another Player, isn't somebody scoring.
 */
export function scoringToasts(before: GamePick[], after: GamePick[]): ToastBatch | null {
  const was = new Map(before.map((pick) => [pickKey(pick), pick]));
  const gains = after.flatMap((pick): Gain[] => {
    const earlier = was.get(pickKey(pick));
    if (!pick.matchedTo || earlier?.matchedTo !== pick.matchedTo) return [];
    const points = pick.total - earlier.total;
    return points > 0 ? [{ pick, points, did: whatTheyDid(earlier, pick) }] : [];
  });
  if (gains.length === 0) return null;

  const toasts = [...Map.groupBy(gains, ({ pick }) => pick.matchedTo).values()]
    .sort((a, b) => b[0]!.points - a[0]!.points)
    .map((theirs): Toast => {
      const { pick, points, did } = theirs[0]!;
      // A Manager's page can have two of their Rosters, under one Handle.
      const handles = [...new Set(theirs.map((gain) => gain.pick.handle))];
      return { name: pick.name, text: `${did}, +${points} for ${nameSome(handles)}` };
    });
  return toastBatch("Points scored", toasts);
}

/** The first few of these, in the order given, and a count of the rest. */
export function toastBatch(label: ToastBatch["label"], toasts: Toast[]): ToastBatch {
  return { label, shown: toasts.slice(0, MOST_SHOWN), more: Math.max(0, toasts.length - MOST_SHOWN) };
}

/** "goal", "win and shutout" or "2 goals and 1 assist": numbered once there's more than one of anything. */
function whatTheyDid(before: GamePick, after: GamePick): string {
  const added = STATS.map((stat) => ({ stat, count: (after[stat] ?? 0) - (before[stat] ?? 0) })).filter(
    ({ count }) => count > 0,
  );
  const isNumbered = added.some(({ count }) => count > 1);
  return added
    .map(({ stat, count }) => (isNumbered ? `${count} ${plural(count, NOUNS[stat])}` : NOUNS[stat]))
    .join(" and ");
}

/** "chrisp", "chrisp and tgmills" or "chrisp, tgmills and 2 more". */
function nameSome(handles: string[]): string {
  if (handles.length <= 2) return handles.join(" and ");
  return `${handles.slice(0, 2).join(", ")} and ${handles.length - 2} more`;
}
