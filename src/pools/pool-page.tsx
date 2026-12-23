import { useEffect } from "react";
import { rememberStandings } from "./last-standings.ts";
import { Leaderboard } from "./leaderboard.tsx";
import type { PoolLeaderboard } from "./pool-leaderboard.ts";
import { PoolHeader } from "./pool-header.tsx";
import { StandingsStatus } from "./standings-status.tsx";

export function PoolPage({ leaderboard }: { leaderboard: PoolLeaderboard }) {
  const { pool, rows, updatedAt } = leaderboard;
  useEffect(() => rememberStandings(pool), [pool]);

  return (
    <>
      <PoolHeader pool={pool} view="standings" updatedAt={updatedAt}>
        <StandingsStatus {...leaderboard} />
      </PoolHeader>
      <main>
        {rows.length === 0 ? <p>No managers yet.</p> : <Leaderboard rows={rows} />}
      </main>
    </>
  );
}
