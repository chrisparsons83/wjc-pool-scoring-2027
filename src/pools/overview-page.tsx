import { useEffect } from "react";
import { rosterFigure } from "../changes/changes.ts";
import { useHighlight } from "../changes/live-changes.tsx";
import { SlidingRows } from "../ui/sliding-rows.tsx";
import type { Overview, OverviewRow } from "./all-pools.ts";
import { AllHeader } from "./all-header.tsx";
import { rememberStandings } from "./last-standings.ts";
import { isLeader } from "./leader.ts";
import { showsLeft } from "./leaderboard.tsx";
import { formatName, type Pool, poolName, standingsPath } from "./pool.ts";
import { StandingsStatus } from "./standings-status.tsx";

export function OverviewPage({ overview }: { overview: Overview }) {
  const { formats, updatedAt } = overview;
  useEffect(() => rememberStandings("all"), []);

  return (
    <>
      <AllHeader
        page="all"
        title={
          <>
            All <span>Pools</span>
          </>
        }
        updatedAt={updatedAt}
      >
        <StandingsStatus {...overview} />
      </AllHeader>
      <main>
        {formats.map(({ format, pools }) => (
          <section key={format} className="format">
            <h2>
              <a href={standingsPath(format)}>{formatName(format)}</a>
            </h2>
            <div className="pools">
              {pools.map(({ pool, rows }) => (
                <section key={pool}>
                  <h3>
                    <a href={standingsPath(pool)}>{poolName(pool)}</a>
                  </h3>
                  {rows.length === 0 ? <p>No managers yet.</p> : <CompactTable pool={pool} rows={rows} />}
                </section>
              ))}
            </div>
          </section>
        ))}
      </main>
    </>
  );
}

function CompactTable({ pool, rows }: { pool: Pool; rows: OverviewRow[] }) {
  const highlight = useHighlight();
  const showLeft = showsLeft(rows);
  return (
    <div className="scroller">
      <table className="compact">
        <thead>
          <tr>
            <th scope="col" className="rank">
              Rank
            </th>
            <th scope="col">Manager</th>
            {showLeft && (
              <th scope="col" className="number">
                Left
              </th>
            )}
            <th scope="col" className="number">
              Today
            </th>
            <th scope="col" className="number total">
              Total
            </th>
          </tr>
        </thead>
        <SlidingRows order={rows.map(({ handle }) => handle)}>
          {rows.map((row) => (
            <tr key={row.handle} className={isLeader(row) ? "leader" : undefined}>
              <td className="rank">{row.rank}</td>
              <td className="name">{row.handle}</td>
              {showLeft && <td className="number">{row.left}</td>}
              <td className="number" {...highlight(rosterFigure({ pool, handle: row.handle }, "today"))}>
                {row.today}
              </td>
              <td className="number total" {...highlight(rosterFigure({ pool, handle: row.handle }, "total"))}>
                {row.total}
              </td>
            </tr>
          ))}
        </SlidingRows>
      </table>
    </div>
  );
}
