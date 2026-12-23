import { LiveGames } from "../ui/live-games.tsx";
import { LocalTime } from "../ui/local-time.tsx";
import type { Freshness } from "./pool-leaderboard.ts";
import type { Pool } from "./pool.ts";

type Props = Pick<Freshness, "liveGames" | "firstGameStart"> & {
  /** Set on a Pool's standings. */
  pool?: Pool;
};

/** What's happening above any standings: the Games in play, or when the first one starts. */
export function StandingsStatus({ pool, liveGames, firstGameStart }: Props) {
  return (
    <>
      <LiveGames pool={pool} games={liveGames} />
      {firstGameStart && (
        <p className="first-game">
          No Games yet. The first one starts <LocalTime at={firstGameStart} />.
        </p>
      )}
    </>
  );
}
