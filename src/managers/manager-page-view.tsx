import { LEFT_LEGEND, RosterStanding, showsLeft } from "../pools/leaderboard.tsx";
import { PoolSwitcher } from "../pools/pool-switcher.tsx";
import { poolName, standingsPath } from "../pools/pool.ts";
import { StandingsStatus } from "../pools/standings-status.tsx";
import { PageTitle } from "../ui/page-title.tsx";
import type { ManagerPage } from "./manager-page.ts";

export function ManagerPageView({ page }: { page: ManagerPage }) {
  const { name, rosters, updatedAt } = page;

  return (
    <main>
      <PoolSwitcher pathIn={standingsPath} />
      <PageTitle title={name} updatedAt={updatedAt} />
      <StandingsStatus {...page} />
      {rosters.map((row) => (
        <section key={`${row.pool} ${row.handle}`} className="roster-section">
          <h2>
            <a href={standingsPath(row.pool)}>{poolName(row.pool)}</a>
          </h2>
          <RosterStanding row={row} />
        </section>
      ))}
      {showsLeft(rosters) && <p className="legend">{LEFT_LEGEND}</p>}
    </main>
  );
}
