import { Fragment, useEffect, useId, useState } from "react";
import { LiveChips } from "../ui/live-chips.tsx";
import { LocalTime, UpdatedAgo } from "../ui/local-time.tsx";
import { rememberPool } from "./last-pool.ts";
import type { LeaderboardRow, PoolLeaderboard, RosterPick } from "./pool-leaderboard.ts";
import { PoolSwitcher } from "./pool-switcher.tsx";

export function PoolPage({ leaderboard }: { leaderboard: PoolLeaderboard }) {
  const { pool, rows, updatedAt, liveGames, firstGameStart } = leaderboard;
  useEffect(() => rememberPool(pool), [pool]);

  return (
    <main>
      <PoolSwitcher current={pool} />
      <h1>Pool {pool.toUpperCase()}</h1>
      {updatedAt && (
        <p className="quiet">
          <UpdatedAgo at={updatedAt} />
        </p>
      )}
      <LiveChips games={liveGames} />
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
