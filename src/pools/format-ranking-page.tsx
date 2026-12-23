import { useEffect } from "react";
import type { FormatRanking } from "./all-pools.ts";
import { AllHeader } from "./all-header.tsx";
import { rememberStandings } from "./last-standings.ts";
import { Leaderboard } from "./leaderboard.tsx";
import { formatName } from "./pool.ts";
import { StandingsStatus } from "./standings-status.tsx";

export function FormatRankingPage({ ranking }: { ranking: FormatRanking }) {
  const { format, rows, updatedAt } = ranking;
  useEffect(() => rememberStandings(format), [format]);

  return (
    <>
      <AllHeader page={format} title={`${formatName(format)} combined ranking`} updatedAt={updatedAt}>
        <StandingsStatus {...ranking} />
      </AllHeader>
      <main>
        {rows.length === 0 ? <p>No managers yet.</p> : <Leaderboard rows={rows} showPool />}
      </main>
    </>
  );
}
