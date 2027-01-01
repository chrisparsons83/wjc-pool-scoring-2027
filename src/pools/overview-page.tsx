import { useEffect } from "react";
import { poolFigure, rosterFigure } from "../changes/changes.ts";
import { useHighlight } from "../changes/live-changes.tsx";
import { SlidingRows } from "../ui/sliding-rows.tsx";
import type { Overview, OverviewRow, PoolTotals } from "./all-pools.ts";
import { AllHeader } from "./all-header.tsx";
import { rememberStandings } from "./last-standings.ts";
import { isLeader } from "./leader.ts";
import { showsLeft } from "./leaderboard.tsx";
import { formatName, formatOf, type Pool, poolName, standingsPath } from "./pool.ts";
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
              {pools.map(({ pool, rows, totals }) => (
                <section key={pool}>
                  <h3>
                    <a href={standingsPath(pool)}>{poolName(pool)}</a>
                  </h3>
                  {rows.length === 0 ? (
                    <p>No managers yet.</p>
                  ) : (
                    <CompactTable pool={pool} rows={rows} totals={totals} />
                  )}
                </section>
              ))}
            </div>
          </section>
        ))}
      </main>
    </>
  );
}

function CompactTable({ pool, rows, totals }: { pool: Pool; rows: OverviewRow[]; totals: PoolTotals }) {
  const highlight = useHighlight();
  const showLeft = showsLeft(formatOf(pool), rows);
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
        {/* Outside the rows that slide, as it's no ranked Roster and stays put. */}
        <tfoot>
          <tr>
            <td className="rank" />
            <th scope="row" className="name">
              Pool total
            </th>
            {showLeft && <td className="number">{totals.left}</td>}
            <td className="number" {...highlight(poolFigure(pool, "today"))}>
              {totals.today}
            </td>
            <td className="number total" {...highlight(poolFigure(pool, "total"))}>
              {totals.total}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
