import type { ReactNode } from "react";
import { pickFigure, STAT_FIGURES, type StatFigure } from "../changes/changes.ts";
import { useHighlight } from "../changes/live-changes.tsx";
import type { GamesPlayedCount } from "../scoring/scoring.ts";
import { SideCode } from "../ui/country.tsx";
import { TipHeading } from "../ui/tip-heading.tsx";
import { pickNumber } from "./draft-order.ts";
import type { ListedPlayer } from "./listed-pick.ts";
import type { RosterPick } from "./pool-leaderboard.ts";

/** What GP's tooltip says, in standings and over a Roster's Picks. */
export const GAMES_PLAYED_TIPS = {
  standings: "Games played. The number in parentheses is how many picks are in a game right now.",
  picks: "Games played. (1) means a game is in progress right now.",
};

/** The column headings over a Roster's Picks. */
export function PickColumns() {
  return (
    <tr>
      <th scope="col" className="number pick-number">
        Pick
      </th>
      <PlayerColumns />
      <th scope="col">
        <span className="visually-hidden">Country</span>
      </th>
      <TipHeading heading="GP" tip={GAMES_PLAYED_TIPS.picks} />
      <StatColumns />
    </tr>
  );
}

/** One of a Roster's Picks. An Eliminated one is dimmed and tagged "Out". */
export function PickRow({ pick }: { pick: RosterPick }) {
  return (
    <tr className={pick.eliminated ? "eliminated" : undefined}>
      <td className="number pick-number">{pickNumber(pick.pool, pick.draftPick)}</td>
      <PlayerCells player={pick}>{pick.eliminated && <span className="eliminated-tag">Out</span>}</PlayerCells>
      <td className="country">
        <SideCode side={pick.country} />
      </td>
      <td className="number games-played">{pick.unmatched ? "—" : <GamesPlayed {...pick} />}</td>
      <StatCells player={pick} figureName={(figure) => pickFigure(pick, figure)} />
    </tr>
  );
}

/**
 * "3", or "3 (1)" with Games in progress, which a screen reader gets as "3, 1 in progress". It goes in a
 * `games-played` cell, which holds the hidden words in place where the table scrolls.
 */
export function GamesPlayed({ gamesPlayed, gamesInProgress }: GamesPlayedCount) {
  if (gamesInProgress === 0) return gamesPlayed;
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

/** The headings over `PlayerCells`, for any list of Picks or Players. */
export function PlayerColumns() {
  return (
    <>
      <th scope="col" className="pos">
        Pos
      </th>
      <th scope="col">Player</th>
    </>
  );
}

/** A Player's position, then their name, with anything else about them after it. */
export function PlayerCells({ player, children }: { player: ListedPlayer; children?: ReactNode }) {
  return (
    <>
      <td className="pos">{player.pos}</td>
      <td>
        {player.name}
        {children}
        {player.unmatched && <span className="not-matched">not matched</span>}
      </td>
    </>
  );
}

/** The headings over `StatCells`, for any list of Picks or Players. */
export function StatColumns() {
  return ["G", "A", "W", "SO", "Pts"].map((heading) => (
    <th key={heading} scope="col" className="number">
      {heading}
    </th>
  ));
}

/** What a Player has scored. `figureName` gives each figure's name, to highlight it by. */
export function StatCells({
  player,
  figureName,
}: {
  player: ListedPlayer;
  figureName: (figure: StatFigure) => string;
}) {
  const highlight = useHighlight();
  // "–" where the column doesn't apply, and "—" where an unmatched Pick's number isn't known.
  const formatStat = (value: number | null) => (value === null ? "–" : player.unmatched ? "—" : value);
  return STAT_FIGURES.map((figure) => (
    <td key={figure} className={figure === "total" ? "number total" : "number"} {...highlight(figureName(figure))}>
      {formatStat(player[figure])}
    </td>
  ));
}
