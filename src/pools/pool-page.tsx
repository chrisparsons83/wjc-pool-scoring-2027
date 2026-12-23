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
        <td className="number">{row.goals}</td>
        <td className="number">{row.assists}</td>
        <td className="number">{row.wins}</td>
        <td className="number">{row.shutouts}</td>
        <td className="number">{row.today}</td>
        <td className="number">{row.total}</td>
      </tr>
      <tr id={rosterId} hidden={!expanded}>
        <td colSpan={8} className="drill-in">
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
            Pts
          </th>
        </tr>
      </thead>
      <tbody>
        {picks.map((pick) => (
          <RosterRow key={pick.draftPick} pick={pick} />
        ))}
      </tbody>
    </table>
  );
}

function RosterRow({ pick }: { pick: RosterPick }) {
  // "–" where the column doesn't apply, and "—" where an unmatched Pick's number isn't known.
  const formatStat = (value: number | null) => (value === null ? "–" : pick.unmatched ? "—" : value);
  return (
    <tr>
      <td>
        {pick.name}
        {pick.unmatched && <span className="not-matched">not matched</span>}
      </td>
      <td>{pick.pos}</td>
      <td>{pick.country}</td>
      <td className="number">{formatStat(pick.goals)}</td>
      <td className="number">{formatStat(pick.assists)}</td>
      <td className="number">{formatStat(pick.wins)}</td>
      <td className="number">{formatStat(pick.shutouts)}</td>
      <td className="number">{formatStat(pick.total)}</td>
    </tr>
  );
}
