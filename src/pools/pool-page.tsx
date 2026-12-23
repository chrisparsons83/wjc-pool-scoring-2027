import { Fragment, useId, useState } from "react";
import type { LeaderboardRow, PoolLeaderboard, RosterPick } from "./pool-leaderboard.ts";

export function PoolPage({ leaderboard }: { leaderboard: PoolLeaderboard }) {
  return (
    <main>
      <h1>Pool {leaderboard.pool.toUpperCase()}</h1>
      {leaderboard.rows.length === 0 ? (
        <p>No Managers yet.</p>
      ) : (
        <table className="leaderboard">
          <thead>
            <tr>
              <th scope="col">Rank</th>
              <th scope="col">Manager</th>
              <th scope="col" className="number">
                W
              </th>
              <th scope="col" className="number">
                SO
              </th>
              <th scope="col" className="number">
                Today
              </th>
              <th scope="col" className="number">
                Total
              </th>
            </tr>
          </thead>
          <tbody>
            {leaderboard.rows.map((row) => (
              <ManagerRow key={row.handle} row={row} />
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}

function ManagerRow({ row }: { row: LeaderboardRow }) {
  const [expanded, setExpanded] = useState(false);
  const rosterId = useId();

  return (
    <Fragment>
      {/* The whole row takes a tap; the button inside it is what a keyboard or screen reader uses. */}
      <tr className="manager" onClick={() => setExpanded(!expanded)}>
        <td>{row.rank}</td>
        <td>
          <button type="button" aria-expanded={expanded} aria-controls={rosterId}>
            {row.handle}
          </button>
        </td>
        <td className="number">{row.wins}</td>
        <td className="number">{row.shutouts}</td>
        <td className="number">{row.today}</td>
        <td className="number">{row.total}</td>
      </tr>
      <tr id={rosterId} hidden={!expanded}>
        <td colSpan={6} className="drill-in">
          <Roster picks={row.roster} />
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
        <tr>
          <th scope="col">Player</th>
          <th scope="col">Pos</th>
          <th scope="col">Country</th>
          <th scope="col" className="number">
            W
          </th>
          <th scope="col" className="number">
            SO
          </th>
          <th scope="col" className="number">
            Pts
          </th>
        </tr>
      </thead>
      <tbody>
        {picks.map((pick) => (
          <tr key={pick.draftPick}>
            <td>{pick.name}</td>
            <td>{pick.pos}</td>
            <td>{pick.country}</td>
            <td className="number">{pick.wins ?? "–"}</td>
            <td className="number">{pick.shutouts ?? "–"}</td>
            <td className="number">{pick.points ?? "–"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
