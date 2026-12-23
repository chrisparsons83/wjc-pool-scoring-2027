import { LiveChips } from "../ui/live-chips.tsx";
import { LocalTime } from "../ui/local-time.tsx";
import type { Freshness } from "./pool-leaderboard.ts";

/** What's happening above any standings: the Games in play, or when the first one starts. */
export function StandingsStatus({ liveGames, firstGameStart }: Pick<Freshness, "liveGames" | "firstGameStart">) {
  return (
    <>
      <LiveChips games={liveGames} />
      {firstGameStart && (
        <p>
          No Games yet. The first one starts <LocalTime at={firstGameStart} />.
        </p>
      )}
    </>
  );
}
