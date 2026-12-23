import { pickFigure, STAT_FIGURES } from "../changes/changes.ts";
import { useHighlight } from "../changes/live-changes.tsx";
import { SideCode } from "../ui/country.tsx";
import { pickNumber } from "./draft-order.ts";
import type { ListedPick } from "./listed-pick.ts";
import type { RosterPick } from "./pool-leaderboard.ts";

/** The column headings over a list of Picks. `showCountry` is as `PickRow` has it. */
export function PickColumns({ showCountry = true }: { showCountry?: boolean }) {
  return (
    <tr>
      <th scope="col" className="number pick-number">
        Pick
      </th>
      <th scope="col">Player</th>
      {showCountry && (
        <th scope="col">
          <span className="visually-hidden">Country</span>
        </th>
      )}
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
  );
}

/**
 * `draftedBy` names the Manager under the Player, where the list isn't one Manager's Roster. A Pick
 * given as `eliminated` is dimmed and tagged "Out". `showCountry` is false where the whole list is one Country's.
 */
export function PickRow({
  pick,
  draftedBy,
  showCountry = true,
}: {
  pick: ListedPick & Partial<Pick<RosterPick, "eliminated">>;
  draftedBy?: string;
  showCountry?: boolean;
}) {
  const highlight = useHighlight();
  // "–" where the column doesn't apply, and "—" where an unmatched Pick's number isn't known.
  const formatStat = (value: number | null) => (value === null ? "–" : pick.unmatched ? "—" : value);
  return (
    <tr className={pick.eliminated ? "eliminated" : undefined}>
      <td className="number pick-number">{pickNumber(pick.pool, pick.draftPick)}</td>
      <td>
        <span className="pos">{pick.pos}</span> {pick.name}
        {pick.eliminated && <span className="eliminated-tag">Out</span>}
        {draftedBy && <span className="drafted-by">{draftedBy}</span>}
        {pick.unmatched && <span className="not-matched">not matched</span>}
      </td>
      {showCountry && (
        <td className="country">
          <SideCode side={pick.country} />
        </td>
      )}
      {STAT_FIGURES.map((figure) => (
        <td
          key={figure}
          className={figure === "total" ? "number total" : "number"}
          {...highlight(pickFigure(pick, figure))}
        >
          {formatStat(pick[figure])}
        </td>
      ))}
    </tr>
  );
}
