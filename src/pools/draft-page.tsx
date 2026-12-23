import { filledPick, pickFigure } from "../changes/changes.ts";
import { useHighlight } from "../changes/live-changes.tsx";
import { SideCode } from "../ui/country.tsx";
import { LiveGames } from "../ui/live-games.tsx";
import { plural } from "../ui/plural.ts";
import type { DraftBoard, DraftCell } from "./draft-board.ts";
import { pickNumber } from "./draft-order.ts";
import { PoolHeader } from "./pool-header.tsx";
import type { Pool } from "./pool.ts";

export function DraftPage({ board }: { board: DraftBoard }) {
  const { pool, rounds, updatedAt, liveGames } = board;
  return (
    <>
      <PoolHeader pool={pool} view="draft" updatedAt={updatedAt}>
        <LiveGames pool={pool} games={liveGames} />
      </PoolHeader>
      <main>{rounds.length === 0 ? <p>No draft order yet.</p> : <Board board={board} />}</main>
    </>
  );
}

function Board({ board: { pool, managers, rounds } }: { board: DraftBoard }) {
  return (
    // Takes focus, so a keyboard can scroll the board where it is wider than the screen.
    <div className="scroller" role="region" aria-label="Draft board" tabIndex={0}>
      <table className="draft-board">
        <thead>
          <tr>
            <th scope="col" className="round">
              <span className="visually-hidden">Draft round</span>
            </th>
            {managers.map((handle, column) => (
              <th key={column} scope="col">
                {handle ?? "–"}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rounds.map((cells, index) => (
            <tr key={index}>
              <th scope="row" className="round">
                <span className="visually-hidden">Draft round </span>
                {index + 1}
              </th>
              {cells.map((cell) => (
                <Cell key={cell.draftPick} pool={pool} cell={cell} />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Cell({ pool, cell }: { pool: Pool; cell: DraftCell }) {
  const highlight = useHighlight();
  const number = <span className="pick-number">{pickNumber(pool, cell.draftPick)}</span>;
  if (cell.kind !== "pick") {
    return (
      <td className="outlined">
        <span className="cell-head">{number}</span>
        {cell.kind === "conflict" && <span className="claimed">claimed twice</span>}
      </td>
    );
  }

  const { pick, pickedBy } = cell;
  return (
    <td className={pick.eliminated ? "outlined eliminated" : `pos-${pick.pos}`} {...highlight(filledPick(pick))}>
      <span className="cell-head">
        {number}
        {pick.eliminated && <span className="eliminated-tag">Out</span>}
      </span>
      <span className="player">{pick.name}</span>
      {pickedBy && <span className="picked-by">picked by {pickedBy}</span>}
      <span className="cell-foot">
        <span>
          <SideCode side={pick.country} /> {pick.pos}
        </span>
        {pick.unmatched ? (
          <span>
            <span aria-hidden="true">—</span>
            <span className="visually-hidden">not matched</span>
          </span>
        ) : (
          <span className="points" {...highlight(pickFigure(pick, "total"))}>
            {pick.total}
            <span className="visually-hidden"> {plural(pick.total, "point")}</span>
          </span>
        )}
      </span>
    </td>
  );
}
