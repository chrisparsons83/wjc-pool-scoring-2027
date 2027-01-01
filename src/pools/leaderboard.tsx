import { Fragment, useId, useRef, useState } from "react";
import { rosterFigure } from "../changes/changes.ts";
import { useHighlight } from "../changes/live-changes.tsx";
import { plural } from "../ui/plural.ts";
import { SlidingRows } from "../ui/sliding-rows.tsx";
import { TipHeading } from "../ui/tip-heading.tsx";
import { isLeader } from "./leader.ts";
import { GAMES_PLAYED_TIPS, PickColumns, PickRow } from "./pick-table.tsx";
import type { LeaderboardRow, RosterPick } from "./pool-leaderboard.ts";
import { formatOf, managerPath, type PoolFormat, poolName, poolPath, rosterKey } from "./pool.ts";

type Figure = {
  key: "gamesPlayed" | "goals" | "assists" | "wins" | "shutouts" | "today" | "left";
  heading: string;
  /** What the heading's tooltip says, if it has one. */
  tip?: string;
};

/** Whether rows of a Pool format have a Left column: 8×8 ones do once any Country is Eliminated. */
export function showsLeft(format: PoolFormat, rows: Pick<LeaderboardRow, "left">[]): boolean {
  return format === "8x8" && rows.some((row) => row.left !== null);
}

const TODAY: Figure = { key: "today", heading: "Today" };
const LEFT: Figure = { key: "left", heading: "Left" };
const GAMES_PLAYED: Figure = {
  key: "gamesPlayed",
  heading: "GP",
  tip: GAMES_PLAYED_TIPS.standings,
};

/**
 * The figures that scroll sideways between Manager and Total. A 10×10 Roster has one Pick from each Country,
 * so nearly all have played the same number of Games, and its standings leave GP out.
 */
function figuresShown({
  showGamesPlayed,
  showPool,
  showLeft,
}: {
  showGamesPlayed: boolean;
  showPool: boolean;
  showLeft: boolean;
}): Figure[] {
  const gamesPlayed: Figure[] = showGamesPlayed ? [GAMES_PLAYED] : [];
  const stats: Figure[] = [
    ...gamesPlayed,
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
 * Ranked Rosters. `showPool` adds each Roster's Pool, for a ranking across Pools.
 *
 * On a narrow screen each row expands to its Picks. On a wide one, selecting a row puts its Roster in
 * a panel beside the table. Both are rendered, as the server's HTML is the same for every viewer, and
 * the stylesheet picks one.
 */
export function Leaderboard({ rows, showPool = false }: { rows: LeaderboardRow[]; showPool?: boolean }) {
  // The rows are all of one Pool format, whether they're a Pool's standings or a combined ranking.
  const first = rows[0];
  const format = first ? formatOf(first.pool) : null;
  const showGamesPlayed = format === "8x8";
  const showLeft = format !== null && showsLeft(format, rows);
  const panelId = useId();
  // Settled on arrival, so a refresh that reorders the rows leaves the same Roster in the panel.
  const [selectedKey, setSelectedKey] = useState(() => rows[0] && rosterKey(rows[0]));
  // One that has gone from its sheet gives way to the first.
  const selected = rows.find((row) => rosterKey(row) === selectedKey) ?? rows[0];

  return (
    <div className="split">
      <div>
        <RankedTable
          rows={rows}
          showPool={showPool}
          figures={figuresShown({ showGamesPlayed, showPool, showLeft })}
          markLeaders
          showAlsoIn
          selection={selected && { panelId, selectedRow: selected, onSelect: (row) => setSelectedKey(rosterKey(row)) }}
        />
      </div>
      {selected && <RosterPanel key={rosterKey(selected)} id={panelId} row={selected} showPool={showPool} />}
    </div>
  );
}

/** One Roster beside the standings. */
function RosterPanel({ id, row, showPool }: { id: string; row: LeaderboardRow; showPool: boolean }) {
  const { pool, handle, total, left, roster, alsoIn } = row;
  const showLeft = showsLeft(formatOf(pool), [row]);
  const headingId = useId();
  const highlight = useHighlight();
  return (
    // Takes focus, so a keyboard can scroll a Roster that's taller than the window.
    <section id={id} className="roster-panel" aria-labelledby={headingId} tabIndex={0}>
      <header>
        <h2 id={headingId}>{handle}</h2>
        <p>
          {showPool && `${poolName(pool)}, `}
          <strong {...highlight(rosterFigure(row, "total"))}>{total}</strong> {plural(total, "point")}
          {showLeft && left !== null && `, ${left} of ${roster.length} ${plural(roster.length, "pick")} left`}
        </p>
      </header>
      <Roster picks={roster} />
      {alsoIn && <AlsoIn {...alsoIn} />}
    </section>
  );
}

/**
 * One Roster's standing in its Pool without the breakdown by stat, expanding to its Picks. It's for
 * the Manager's own page.
 */
export function RosterStanding({ row }: { row: LeaderboardRow }) {
  const figures: Figure[] = [...(showsLeft(formatOf(row.pool), [row]) ? [LEFT] : []), TODAY];
  return <RankedTable rows={[row]} figures={figures} />;
}

/** Which Roster is in the panel beside the table, and how a row puts its own there. */
interface PanelSelection {
  panelId: string;
  selectedRow: LeaderboardRow;
  onSelect: (row: LeaderboardRow) => void;
}

interface TableProps {
  rows: LeaderboardRow[];
  figures: Figure[];
  showPool?: boolean;
  /** Left out for a Roster shown away from the rest of its standings. */
  markLeaders?: boolean;
  /** Has each drill-in point to the Manager's page, if they're in another Pool too. */
  showAlsoIn?: boolean;
  /** Left out where no panel stands beside the table. */
  selection?: PanelSelection;
}

function RankedTable({
  rows,
  figures,
  showPool = false,
  markLeaders = false,
  showAlsoIn = false,
  selection,
}: TableProps) {
  // Goes by this table's Rosters: one can show its count in a combined ranking and not on its Pool's page.
  const showInProgress = rows.some((row) => row.gamesInProgress > 0);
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
            {figures.map(({ key, heading, tip }) =>
              tip ? (
                <TipHeading key={key} heading={heading} tip={tip} />
              ) : (
                <th key={key} scope="col" className="number">
                  {heading}
                </th>
              ),
            )}
            <th scope="col" className="number total">
              Total
            </th>
          </tr>
        </thead>
        <SlidingRows order={rows.map(rosterKey)}>
          {rows.map((row) => (
            <ManagerRow
              key={rosterKey(row)}
              row={row}
              showPool={showPool}
              figures={figures}
              showInProgress={showInProgress}
              leads={markLeaders && isLeader(row)}
              showAlsoIn={showAlsoIn}
              selection={selection}
            />
          ))}
        </SlidingRows>
      </table>
    </div>
  );
}

interface RowProps {
  row: LeaderboardRow;
  showPool: boolean;
  figures: Figure[];
  /** Has GP say how many Picks are in a Game in progress, "(0)" included. */
  showInProgress: boolean;
  leads: boolean;
  showAlsoIn: boolean;
  selection?: PanelSelection;
}

function ManagerRow({ row, showPool, figures, showInProgress, leads, showAlsoIn, selection }: RowProps) {
  const alsoIn = showAlsoIn ? row.alsoIn : null;
  const [expanded, setExpanded] = useState(false);
  const rosterId = useId();
  const highlight = useHighlight();
  const selectButton = useRef<HTMLButtonElement>(null);
  const selected = selection?.selectedRow === row;
  const className = ["manager", leads && "leader", selected && "selected"].filter(Boolean).join(" ");

  const onClick = () => {
    // The stylesheet shows the button that selects only where the panel is, so it decides which this is.
    if (selection && selectButton.current?.getClientRects().length) selection.onSelect(row);
    else setExpanded(!expanded);
  };

  return (
    <Fragment>
      {/* The whole row takes a tap; the button inside it is what a keyboard or screen reader uses. */}
      <tr className={className} onClick={onClick}>
        <td className="rank">{row.rank}</td>
        <td className="name">
          <button type="button" className="expands" aria-expanded={expanded} aria-controls={rosterId}>
            {row.handle}
          </button>
          {selection && (
            <button
              ref={selectButton}
              type="button"
              className="selects"
              aria-pressed={selected}
              aria-controls={selection.panelId}
            >
              {row.handle}
            </button>
          )}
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
        {figures.map(({ key }) =>
          // Never highlighted, as nearly every Roster's changes when a Game starts.
          key === "gamesPlayed" ? (
            <td key={key} className="number games-played">
              <GamesPlayed row={row} showInProgress={showInProgress} />
            </td>
          ) : (
            <td key={key} className="number" {...(key !== "left" && highlight(rosterFigure(row, key)))}>
              {row[key]}
            </td>
          ),
        )}
        <td className="number total" {...highlight(rosterFigure(row, "total"))}>
          {row.total}
        </td>
      </tr>
      <tr id={rosterId} className="expansion" hidden={!expanded}>
        {/* Rank, Manager and Total, the figures, and Pool when shown. */}
        <td colSpan={3 + figures.length + (showPool ? 1 : 0)} className="drill-in">
          {/* Stays in view while the columns around it scroll sideways. */}
          <div className="drill-in-panel">
            <Roster picks={row.roster} />
            {alsoIn && <AlsoIn {...alsoIn} />}
          </div>
        </td>
      </tr>
    </Fragment>
  );
}

/**
 * "3", or "3 (1)" or "3 (0)" where the table shows how many Picks are in a Game in progress, which a screen
 * reader gets as "3, 1 in progress". It goes in a `games-played` cell, which holds the hidden words in place
 * where the table scrolls.
 */
function GamesPlayed({ row, showInProgress }: { row: LeaderboardRow; showInProgress: boolean }) {
  const { gamesPlayed, gamesInProgress } = row;
  if (!showInProgress) return gamesPlayed;
  return (
    <>
      <span aria-hidden="true">
        {gamesPlayed} ({gamesInProgress})
      </span>
      <span className="visually-hidden">
        {gamesPlayed}, {gamesInProgress} in progress
      </span>
    </>
  );
}

function AlsoIn({ pools, slug }: NonNullable<LeaderboardRow["alsoIn"]>) {
  return (
    <p className="also-in">
      <a href={managerPath(slug)}>Also in {pools.map(poolName).join(" and ")}</a>
    </p>
  );
}

function Roster({ picks }: { picks: RosterPick[] }) {
  if (picks.length === 0) return <p>No picks yet.</p>;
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
