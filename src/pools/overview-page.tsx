import { useEffect } from "react";
import type { Overview, OverviewRow } from "./all-pools.ts";
import { AllHeader } from "./all-header.tsx";
import { rememberStandings } from "./last-standings.ts";
import { LEFT_LEGEND, showsLeft } from "./leaderboard.tsx";
import { formatName, poolName, standingsPath } from "./pool.ts";
import { StandingsStatus } from "./standings-status.tsx";

export function OverviewPage({ overview }: { overview: Overview }) {
  const { formats, updatedAt } = overview;
  useEffect(() => rememberStandings("all"), []);

  return (
    <main>
      <AllHeader page="all" title="All Pools" updatedAt={updatedAt} />
      <StandingsStatus {...overview} />
      {formats.map(({ format, pools }) => (
        <section key={format} className="format">
          <h2>
            <a href={standingsPath(format)}>{formatName(format)}</a>
          </h2>
          {pools.map(({ pool, rows }) => (
            <section key={pool}>
              <h3>
                <a href={standingsPath(pool)}>{poolName(pool)}</a>
              </h3>
              {rows.length === 0 ? <p>No Managers yet.</p> : <CompactTable rows={rows} />}
            </section>
          ))}
        </section>
      ))}
      {formats.some(({ pools }) => pools.some(({ rows }) => showsLeft(rows))) && (
        <p className="legend">{LEFT_LEGEND}</p>
      )}
    </main>
  );
}

function CompactTable({ rows }: { rows: OverviewRow[] }) {
  const showLeft = showsLeft(rows);
  return (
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
      <tbody>
        {rows.map(({ rank, handle, left, today, total }) => (
          <tr key={handle}>
            <td className="rank">{rank}</td>
            <td className="name">{handle}</td>
            {showLeft && <td className="number">{left}</td>}
            <td className="number">{today}</td>
            <td className="number total">{total}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
