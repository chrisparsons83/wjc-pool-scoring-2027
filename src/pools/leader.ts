import type { LeaderboardRow } from "./pool-leaderboard.ts";

/** Whether a ranked Roster is highlighted: it's first, or tied for first, with something scored. */
export function isLeader({ rank, total }: Pick<LeaderboardRow, "rank" | "total">): boolean {
  return total > 0 && (rank === "1" || rank === "T-1");
}
