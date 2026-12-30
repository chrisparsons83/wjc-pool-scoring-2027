import { type ReactNode, useState } from "react";
import { pickNumber } from "./draft-order.ts";
import type { PoolPick } from "./drafted-player.ts";
import { type Pool, POOLS } from "./pool.ts";

/*
 * Who drafted each Player of a table, whichever Pools they're in. A narrow screen has a line under the name,
 * which a checkbox hides, and a wide one a column for each Pool. The server's HTML is the same for every viewer,
 * so the stylesheet picks one.
 */

/** A checkbox that shows and hides the `DraftedBy` lines of everything in it. It starts ticked. */
export function ManagersToggle({ children }: { children: ReactNode }) {
  const [showManagers, setShowManagers] = useState(true);
  return (
    <>
      <label className="show-managers">
        {/* Without autocomplete off, Firefox brings back an unticked box on a reload. */}
        <input
          type="checkbox"
          autoComplete="off"
          checked={showManagers}
          onChange={(event) => setShowManagers(event.target.checked)}
        />
        Show managers
      </label>
      <div className={showManagers ? undefined : "hide-managers"}>{children}</div>
    </>
  );
}

/** "A tgmills 1.08, B zodiac 2.01", for a narrow screen. Nothing for a Player nobody drafted. */
export function DraftedBy({ picks }: { picks: PoolPick[] }) {
  if (picks.length === 0) return null;
  return (
    <span className="drafted-by">
      {picks.map(({ pool, handle, draftPick }, index) => (
        // The space is between the entries, so that a line breaks there first.
        <span key={`${pool} ${draftPick}`}>
          <span className="entry">
            <strong>{pool.toUpperCase()}</strong> {handle} {pickNumber(pool, draftPick)}
            {index < picks.length - 1 && ","}
          </span>{" "}
        </span>
      ))}
    </span>
  );
}

/** The headings over `PoolCells`. */
export function PoolColumns() {
  return POOLS.map((pool) => (
    <th key={pool} scope="col" className="in-pool">
      <span className="visually-hidden">Pool </span>
      {pool.toUpperCase()}
    </th>
  ));
}

/** Who has the Player in each Pool, for a wide screen. */
export function PoolCells({ picks }: { picks: PoolPick[] }) {
  return POOLS.map((pool) => <PoolCell key={pool} pool={pool} picks={picks} />);
}

function PoolCell({ pool, picks }: { pool: Pool; picks: PoolPick[] }) {
  const here = picks.filter((pick) => pick.pool === pool);
  return (
    <td className="in-pool">
      {here.length === 0
        ? "–"
        : here.map(({ handle, draftPick }) => (
            <span key={draftPick} className="pool-pick">
              {handle} <span className="number">{pickNumber(pool, draftPick)}</span>
            </span>
          ))}
    </td>
  );
}
