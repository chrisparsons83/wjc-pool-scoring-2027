import { Fragment, useId, useState } from "react";
import { isLeader } from "./leader.ts";
import { PickColumns, PickRow } from "./pick-table.tsx";
import type { LeaderboardRow, RosterPick } from "./pool-leaderboard.ts";
import { managerPath, poolName, poolPath, rosterKey } from "./pool.ts";

type Figure = { key: "goals" | "assists" | "wins" | "shutouts" | "today" | "left"; heading: string };

export const LEFT_LEGEND = "Left = Picks whose Country is still playing";

/** Whether rows have a Left column: they do once any Country is Eliminated. */
export function showsLeft(rows: Pick<LeaderboardRow, "left">[]): boolean {
  return rows.some((row) => row.left !== null);
}

const TODAY: Figure = { key: "today", heading: "Today" };
const LEFT: Figure = { key: "left", heading: "Left" };

/** The figures that scroll sideways between Manager and Total. */
function figuresShown(showPool: boolean, showLeft: boolean): Figure[] {
  const stats: Figure[] = [
    { key: "goals", heading: "G" },
    { key: "assists", heading: "A" },
    { key: "wins", heading: "W" },
    { key: "shutouts", heading: "SO" },
  ];
  const left: Figure[] = showLeft ? [LEFT] : [];
  // A ranking across Pools has Left ahead of Today, as the overview does.
  return showPool ? [...stats, ...left, TODAY] : [...stats, TODAY, ...left];
}

/**
 * Ranked Rosters, each row expanding to its Picks. `showPool` adds each Roster's Pool, for a ranking
 * across Pools.
 */
export function Leaderboard({ rows, showPool = false }: { rows: LeaderboardRow[]; showPool?: boolean }) {
  const showLeft = showsLeft(rows);
  return (
    <>
      <RankedTable rows={rows} showPool={showPool} figures={figuresShown(showPool, showLeft)} highlightLeaders showAlsoIn />
      <p className="legend">
        G goals · A assists · W wins · SO shutouts{showLeft && ` · ${LEFT_LEGEND}`}
      </p>
    </>
  );
}

/**
 * One Roster's standing in its Pool without the breakdown by stat, expanding to its Picks. It's for
 * the Manager's own page.
 */
export function RosterStanding({ row }: { row: LeaderboardRow }) {
  const figures: Figure[] = [...(showsLeft([row]) ? [LEFT] : []), TODAY];
  return <RankedTable rows={[row]} figures={figures} />;
}

interface TableProps {
  rows: LeaderboardRow[];
  figures: Figure[];
  showPool?: boolean;
  /** Left out for a Roster shown away from the rest of its standings. */
  highlightLeaders?: boolean;
  /** Has each drill-in point to the Manager's page, if they're in another Pool too. */
  showAlsoIn?: boolean;
}

function RankedTable({
  rows,
  figures,
  showPool = false,
  highlightLeaders = false,
  showAlsoIn = false,
}: TableProps) {
  return (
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
            {showPool && <th scope="col">Pool</th>}
            {figures.map(({ key, heading }) => (
              <th key={key} scope="col" className="number">
                {heading}
              </th>
            ))}
            <th scope="col" className="number total">
              Total
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <ManagerRow
              key={rosterKey(row)}
              row={row}
              showPool={showPool}
              figures={figures}
              highlighted={highlightLeaders && isLeader(row)}
              showAlsoIn={showAlsoIn}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface RowProps {
  row: LeaderboardRow;
  showPool: boolean;
  figures: Figure[];
  highlighted: boolean;
  showAlsoIn: boolean;
}

function ManagerRow({ row, showPool, figures, highlighted, showAlsoIn }: RowProps) {
  const alsoIn = showAlsoIn ? row.alsoIn : null;
  const [expanded, setExpanded] = useState(false);
  const rosterId = useId();

  return (
    <Fragment>
      {/* The whole row takes a tap; the button inside it is what a keyboard or screen reader uses. */}
      <tr className={highlighted ? "manager leader" : "manager"} onClick={() => setExpanded(!expanded)}>
        <td className="rank">{row.rank}</td>
        <td className="name">
          <button type="button" aria-expanded={expanded} aria-controls={rosterId}>
            {row.handle}
          </button>
        </td>
        {showPool && (
          <td>
            {/* Goes to the Pool rather than opening the Roster. */}
            <a
              className="pool-chip"
              href={poolPath(row.pool, "standings")}
              aria-label={poolName(row.pool)}
              onClick={(event) => event.stopPropagation()}
            >
              {row.pool.toUpperCase()}
            </a>
          </td>
        )}
        {figures.map(({ key }) => (
          <td key={key} className="number">
            {row[key]}
          </td>
        ))}
        <td className="number total">{row.total}</td>
      </tr>
      <tr id={rosterId} hidden={!expanded}>
        {/* Rank, Manager and Total, the figures, and Pool when shown. */}
        <td colSpan={3 + figures.length + (showPool ? 1 : 0)} className="drill-in">
          {/* Stays in view while the columns around it scroll sideways. */}
          <div className="drill-in-panel">
            <Roster picks={row.roster} />
            {alsoIn && (
              <p className="also-in">
                <a href={managerPath(alsoIn.slug)}>Also in {alsoIn.pools.map(poolName).join(" and ")} →</a>
              </p>
            )}
          </div>
        </td>
      </tr>
    </Fragment>
  );
}

function Roster({ picks }: { picks: RosterPick[] }) {
  if (picks.length === 0) return <p>No Picks yet.</p>;
  return (
    <table className="picks">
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
