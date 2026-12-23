import { LEFT_LEGEND, RosterStanding, showsLeft } from "../pools/leaderboard.tsx";
import { PoolSwitcher } from "../pools/pool-switcher.tsx";
import { poolName, rosterKey, standingsPath } from "../pools/pool.ts";
import { StandingsStatus } from "../pools/standings-status.tsx";
import { PageHeader } from "../ui/page-header.tsx";
import type { ManagerPage } from "./manager-page.ts";

export function ManagerPageView({ page }: { page: ManagerPage }) {
  const { name, rosters, updatedAt } = page;

  return (
    <>
      <PageHeader size="strip" title={name} switcher={<PoolSwitcher pathIn={standingsPath} />} updatedAt={updatedAt}>
        <StandingsStatus {...page} />
      </PageHeader>
      <main>
        <div className="rosters">
          {rosters.map((row) => (
            <section key={rosterKey(row)} className="roster-section">
              <h2>
                <a href={standingsPath(row.pool)}>{poolName(row.pool)}</a>
              </h2>
              <RosterStanding row={row} />
            </section>
          ))}
        </div>
        {showsLeft(rosters) && <p className="legend">{LEFT_LEGEND}</p>}
      </main>
    </>
  );
}
