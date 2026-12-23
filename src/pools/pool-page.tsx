import { Fragment, useEffect, useId, useState } from "react";
import { LiveChips } from "../ui/live-chips.tsx";
import { LocalTime } from "../ui/local-time.tsx";
import { rememberPool } from "./last-pool.ts";
import { PickColumns, PickRow } from "./pick-table.tsx";
import type { LeaderboardRow, PoolLeaderboard } from "./pool-leaderboard.ts";
import type { RosterPick } from "./roster-pick.ts";
import { PoolHeader } from "./pool-header.tsx";

export function PoolPage({ leaderboard }: { leaderboard: PoolLeaderboard }) {
  const { pool, rows, updatedAt, liveGames, firstGameStart } = leaderboard;
  useEffect(() => rememberPool(pool), [pool]);

  return (
    <main>
      <PoolHeader pool={pool} view="standings" updatedAt={updatedAt} />
      <LiveChips pool={pool} games={liveGames} />
      {firstGameStart && (
        <p>
          No Games yet. The first one starts <LocalTime at={firstGameStart} />.
        </p>
      )}
      {rows.length === 0 ? <p>No Managers yet.</p> : <Leaderboard rows={rows} />}
    </main>
  );
}

function Leaderboard({ rows }: { rows: LeaderboardRow[] }) {
  return (
    <>
      <div className="scroller">
        <table className="leaderboard">
          <thead>
            <tr>
              <th scope="col" className="rank">
                Rank
              </th>
              <th scope="col" className="name">
                Manager
              </th>
              <th scope="col" className="number">
                G
              </th>
              <th scope="col" className="number">
                A
              </th>
              <th scope="col" className="number">
                W
              </th>
              <th scope="col" className="number">
                SO
              </th>
              <th scope="col" className="number">
                Today
              </th>
              <th scope="col" className="number total">
                Total
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <ManagerRow key={row.handle} row={row} />
            ))}
          </tbody>
        </table>
      </div>
      <p className="legend">G goals · A assists · W wins · SO shutouts</p>
    </>
  );
}

function ManagerRow({ row }: { row: LeaderboardRow }) {
  const [expanded, setExpanded] = useState(false);
  const rosterId = useId();

  return (
    <Fragment>
      {/* The whole row takes a tap; the button inside it is what a keyboard or screen reader uses. */}
      <tr className="manager" onClick={() => setExpanded(!expanded)}>
        <td className="rank">{row.rank}</td>
        <td className="name">
          <button type="button" aria-expanded={expanded} aria-controls={rosterId}>
            {row.handle}
          </button>
        </td>
        <td className="number">{row.goals}</td>
        <td className="number">{row.assists}</td>
        <td className="number">{row.wins}</td>
        <td className="number">{row.shutouts}</td>
        <td className="number">{row.today}</td>
        <td className="number total">{row.total}</td>
      </tr>
      <tr id={rosterId} hidden={!expanded}>
        <td colSpan={8} className="drill-in">
          {/* Stays in view while the columns around it scroll sideways. */}
          <div className="drill-in-panel">
            <Roster picks={row.roster} />
          </div>
        </td>
      </tr>
    </Fragment>
  );
}

function Roster({ picks }: { picks: RosterPick[] }) {
  if (picks.length === 0) return <p>No Picks yet.</p>;
  return (
    <table className="roster">
      <thead>
        <PickColumns />
      </thead>
      <tbody>
        {picks.map((pick) => (
          <PickRow key={pick.draftPick} pick={pick} />
        ))}
      </tbody>
    </table>
  );
}
