import type { LiveGame } from "../games/stored-games.ts";
import type { ManagerPage } from "../managers/manager-page.ts";
import type { Overview, OverviewRow } from "../pools/all-pools.ts";
import type { DraftBoard } from "../pools/draft-board.ts";
import { type DraftedPlayer, inGamePageOrder } from "../pools/drafted-player.ts";
import type { GameView } from "../pools/game-view.ts";
import type { ListedPick, ListedPlayer } from "../pools/listed-pick.ts";
import type { LeaderboardRow } from "../pools/pool-leaderboard.ts";
import { type Pool, pickKey, rosterKey } from "../pools/pool.ts";
import type { Schedule } from "../pools/schedule.ts";
import { pickToasts } from "./pick-toasts.ts";
import { scoringToasts, STATS } from "./scoring-toasts.ts";
import type { ToastBatch } from "./toast-batch.ts";

/** What a new read of a page's data changed, against what the page was showing. */
export interface Changes {
  /** The figures to highlight, by the names the functions below give them. */
  highlights: Set<string>;
  /** Null when there's nothing to announce, and always on a page that announces nothing. */
  toasts: ToastBatch | null;
}

/** The figures a list of Picks has a column for, in order. */
export const STAT_FIGURES = [...STATS, "total"] as const;
export type StatFigure = (typeof STAT_FIGURES)[number];

/** Names one figure in a Roster's row. */
export const rosterFigure = (roster: { pool: Pool; handle: string }, figure: string) =>
  `roster ${rosterKey(roster)} ${figure}`;

/** Names one figure in a Pool's total row on All Pools. */
export const poolFigure = (pool: Pool, figure: string) => `pool ${pool} ${figure}`;

/** Names one figure of a Pick, wherever it's listed. */
export const pickFigure = (pick: PickPlace, figure: StatFigure) => `pick ${pickKey(pick)} ${figure}`;

/** Names one figure in a Player's row on a Game page, which is every Pool's Pick of them. */
export const playerFigure = ({ id }: Pick<DraftedPlayer, "id">, figure: StatFigure) => `player ${id} ${figure}`;

/** Names a Pick's whole cell on the draft board. */
export const filledPick = (pick: PickPlace) => `pick ${pickKey(pick)} filled`;

/** Names a Game's score, wherever it's shown. */
export const gameScore = (number: number) => `game ${number} score`;

type PickPlace = Pick<ListedPick, "pool" | "draftPick">;

/** A figure that can be highlighted: its name, and what it shows. */
type Figure = readonly [name: string, value: number | string];

type Standings = { rows: LeaderboardRow[]; liveGames: LiveGame[] };

type ManagerRosters = Pick<ManagerPage, "rosters" | "liveGames">;

export function managerChanges(before: ManagerRosters, after: ManagerRosters): Changes {
  const standings = ({ rosters, liveGames }: ManagerRosters): Standings => ({ rows: rosters, liveGames });
  return standingsChanges(standings(before), standings(after));
}

/** For a Pool's standings and a combined ranking. */
export function standingsChanges(before: Standings, after: Standings): Changes {
  const figures = ({ rows, liveGames }: Standings): Figure[] => [
    ...rows.flatMap((row) => rowFigures(row)),
    ...rows.flatMap((row) => row.roster.flatMap(pickFigures)),
    ...liveGames.map(scoreFigure),
  ];
  const drafted = ({ rows }: Standings) =>
    rows.flatMap(({ handle, roster }) => roster.map((pick) => ({ ...pick, handle })));
  return {
    highlights: withoutTodayAlone(changed(figures(before), figures(after)), after.rows.map(rosterNamer)),
    toasts: scoringToasts(drafted(before), drafted(after)),
  };
}

export function overviewChanges(before: Overview, after: Overview): Changes {
  const pools = ({ formats }: Overview) => formats.flatMap(({ pools }) => pools);
  const rosters = (overview: Overview) =>
    pools(overview).flatMap(({ pool, rows }) => rows.map((row) => ({ ...row, pool })));
  // A Pool with no Managers has no table, so its totals aren't on the page.
  const poolsWithTables = (overview: Overview) => pools(overview).filter(({ rows }) => rows.length > 0);
  const figures = (overview: Overview): Figure[] => [
    ...rosters(overview).flatMap((row) => rowFigures(row)),
    ...poolsWithTables(overview).flatMap(({ pool, totals }): Figure[] => [
      [poolFigure(pool, "total"), totals.total],
      [poolFigure(pool, "today"), totals.today],
    ]),
    ...overview.liveGames.map(scoreFigure),
  ];
  const rowNamers = [
    ...rosters(after).map(rosterNamer),
    ...poolsWithTables(after).map(({ pool }): RowNamer => (figure) => poolFigure(pool, figure)),
  ];
  return { highlights: withoutTodayAlone(changed(figures(before), figures(after)), rowNamers), toasts: null };
}

export function scheduleChanges(before: Schedule, after: Schedule): Changes {
  const figures = ({ days, liveGames }: Schedule): Figure[] =>
    [...days.flatMap(({ games }) => games), ...liveGames].map(scoreFigure);
  return { highlights: changed(figures(before), figures(after)), toasts: null };
}

/**
 * Both Countries' Players, whichever of them a phone is showing. They're in one order, as toasts for
 * equal gains go by it and only the first few show.
 */
function playersIn({ countries }: GameView): DraftedPlayer[] {
  return (countries ?? []).flatMap(({ players }) => players).sort(inGamePageOrder);
}

export function gameChanges(before: GameView, after: GameView): Changes {
  // A sheet can respell a matched Player, so their row before goes by the name it has now.
  const idNow = new Map(playersIn(after).flatMap(({ matchedTo, id }) => (matchedTo ? [[matchedTo, id]] : [])));
  const rowId = ({ matchedTo, id }: DraftedPlayer) => (matchedTo && idNow.get(matchedTo)) || id;
  const figures = (page: GameView): Figure[] => [
    ...playersIn(page).flatMap((player) =>
      statFigures(player, (figure) => playerFigure({ id: rowId(player) }, figure)),
    ),
    ...[...page.liveGames, page.game].map(scoreFigure),
  ];
  // By Pick, as who a Pick is of can change while the rest of a Player's row stands.
  const drafted = (page: GameView) =>
    playersIn(page).flatMap(({ picks, ...player }) => picks.map((pick) => ({ ...player, ...pick })));
  return {
    highlights: changed(figures(before), figures(after)),
    toasts: scoringToasts(drafted(before), drafted(after)),
  };
}

export function draftChanges(before: DraftBoard, after: DraftBoard): Changes {
  const highlights = changed(before.liveGames.map(scoreFigure), after.liveGames.map(scoreFigure));
  const cellsBefore = new Map(before.rounds.flat().map((cell) => [cell.draftPick, cell]));
  for (const cell of after.rounds.flat()) {
    const was = cellsBefore.get(cell.draftPick);
    if (!was || cell.kind !== "pick") continue;
    if (was.kind !== "pick" || !isSamePlayer(was.pick, cell.pick)) highlights.add(filledPick(cell.pick));
    else if (was.pick.total !== cell.pick.total) highlights.add(pickFigure(cell.pick, "total"));
  }
  return { highlights, toasts: pickToasts(before, after) };
}

function rowFigures(row: OverviewRow & { pool: Pool } & Partial<Pick<LeaderboardRow, StatFigure>>): Figure[] {
  return [
    ...STAT_FIGURES.flatMap((figure) => ifApplies(rosterFigure(row, figure), row[figure])),
    [rosterFigure(row, "today"), row.today],
  ];
}

function pickFigures(pick: ListedPick): Figure[] {
  return statFigures(pick, (figure) => pickFigure(pick, figure));
}

function statFigures(listed: ListedPlayer, nameOf: (figure: StatFigure) => string): Figure[] {
  return STAT_FIGURES.flatMap((figure) => ifApplies(nameOf(figure), listed[figure]));
}

/** Nothing for a figure that doesn't apply, so one that starts to counts as new rather than changed. */
function ifApplies(name: string, value: number | null | undefined): Figure[] {
  return value == null ? [] : [[name, value]];
}

function scoreFigure({ number, homeScore, guestScore }: Pick<LiveGame, "number" | "homeScore" | "guestScore">): Figure {
  return [gameScore(number), `${homeScore}–${guestScore}`];
}

/** The names of the figures on the page both before and after, with a different value. */
function changed(before: Figure[], after: Figure[]): Set<string> {
  const was = new Map(before);
  return new Set(after.filter(([name, value]) => was.has(name) && was.get(name) !== value).map(([name]) => name));
}

/** Names the figures of one row that has a Today and a Total. */
type RowNamer = (figure: "today" | "total") => string;

const rosterNamer = (roster: { pool: Pool; handle: string }): RowNamer => (figure) => rosterFigure(roster, figure);

/** Today goes back to 0 for everyone at midnight, which isn't news. It counts only when the Total changed too. */
function withoutTodayAlone(highlights: Set<string>, rows: RowNamer[]): Set<string> {
  for (const nameOf of rows) {
    if (!highlights.has(nameOf("total"))) highlights.delete(nameOf("today"));
  }
  return highlights;
}

/** Whether a Pick is still the same Player, though a sheet may have corrected the spelling. */
function isSamePlayer(before: ListedPick, after: ListedPick): boolean {
  if (before.matchedTo && after.matchedTo) return before.matchedTo === after.matchedTo;
  return before.name === after.name && before.country === after.country;
}
