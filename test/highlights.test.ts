import { expect, test } from "vitest";
import {
  draftChanges,
  gameChanges,
  managerChanges,
  overviewChanges,
  scheduleChanges,
  standingsChanges,
} from "../src/changes/changes.ts";
import type { LiveGame } from "../src/games/stored-games.ts";
import { getOverview } from "../src/pools/all-pools.ts";
import { type DraftCell, getDraftBoard } from "../src/pools/draft-board.ts";
import { type GameView, getGameView } from "../src/pools/game-view.ts";
import type { LeaderboardRow } from "../src/pools/pool-leaderboard.ts";
import { getSchedule, type Schedule } from "../src/pools/schedule.ts";
import { syncSheets } from "../src/sheets/sync-sheets.ts";
import { drafted, goaltending, roster, skater } from "./changes.ts";
import { createHarness, syncWithGame10InPlay } from "./harness.ts";

const standings = (...rows: LeaderboardRow[]) => ({ rows, liveGames: [] as LiveGame[] });
const sorted = (found: { highlights: Set<string> }) => [...found.highlights].sort();

test("a goal and two assists highlight the Roster's figures and the Pick's, and nobody else's", () => {
  const other = roster("duck", [skater("Someone Else", { draftPick: 2 })]);

  const found = standingsChanges(
    standings(roster("chrisp", [skater("Gavin McKenna")]), other),
    standings(roster("chrisp", [skater("Gavin McKenna", { goals: 1, assists: 2 })]), other),
  );

  expect(sorted(found)).toEqual([
    "pick a 1 assists",
    "pick a 1 goals",
    "pick a 1 total",
    "roster a chrisp assists",
    "roster a chrisp goals",
    "roster a chrisp today",
    "roster a chrisp total",
  ]);
});

test("a downward correction is highlighted too", () => {
  const found = standingsChanges(
    standings(roster("chrisp", [skater("Gavin McKenna", { goals: 2 })], { today: 0 })),
    standings(roster("chrisp", [skater("Gavin McKenna", { goals: 1 })], { today: 0 })),
  );

  expect(sorted(found)).toEqual([
    "pick a 1 goals",
    "pick a 1 total",
    "roster a chrisp goals",
    "roster a chrisp total",
  ]);
});

test("Today resetting at midnight highlights nothing while Totals stand", () => {
  const picks = [skater("Gavin McKenna", { goals: 2 })];

  const found = standingsChanges(
    standings(roster("chrisp", picks, { today: 2 })),
    standings(roster("chrisp", picks, { today: 0 })),
  );

  expect(sorted(found)).toEqual([]);
});

test("Rank and Left are never highlighted, nor a Pick or Roster that has only just appeared", () => {
  const found = standingsChanges(
    standings(roster("chrisp", [skater("Gavin McKenna")], { rank: "1", left: null })),
    standings(
      roster("duck", [skater("New Roster", { draftPick: 3, goals: 4 })]),
      roster("chrisp", [skater("Gavin McKenna"), skater("New Pick", { draftPick: 2 })], { rank: "2", left: 1 }),
    ),
  );

  expect(sorted(found)).toEqual([]);
});

test("a Goaltending win and shutout highlight W, SO and points", () => {
  const found = managerChanges(
    { rosters: [roster("chrisp", [goaltending("Canada")])], liveGames: [] },
    { rosters: [roster("chrisp", [goaltending("Canada", { wins: 1, shutouts: 1 })])], liveGames: [] },
  );

  expect(sorted(found)).toEqual([
    "pick a 1 shutouts",
    "pick a 1 total",
    "pick a 1 wins",
    "roster a chrisp shutouts",
    "roster a chrisp today",
    "roster a chrisp total",
    "roster a chrisp wins",
  ]);
});

test("a goalie's assist highlights A and points", () => {
  const found = standingsChanges(
    standings(roster("chrisp", [goaltending("Canada")])),
    standings(roster("chrisp", [goaltending("Canada", { assists: 1 })])),
  );

  expect(sorted(found)).toEqual([
    "pick a 1 assists",
    "pick a 1 total",
    "roster a chrisp assists",
    "roster a chrisp today",
    "roster a chrisp total",
  ]);
});

test("a skater replaced by Goaltending isn't a change to the figures that now apply", () => {
  const found = standingsChanges(
    standings(roster("chrisp", [skater("Gavin McKenna")])),
    standings(roster("chrisp", [goaltending("Canada")])),
  );

  expect(sorted(found)).toEqual([]);
});

test("All Pools highlights Total, and Today with it, in the right Pool", async () => {
  const edge = createHarness();
  await syncSheets(edge);
  const before = getOverview(edge);
  const after = structuredClone(before);
  const row = after.formats[1]!.pools[0]!.rows[0]!;
  Object.assign(row, { rank: "9", left: 3, today: 1, total: 1 });
  Object.assign(after.formats[0]!.pools[0]!.rows[0]!, { today: 5 });

  expect(sorted(overviewChanges(before, after))).toEqual([
    `roster d ${row.handle} today`,
    `roster d ${row.handle} total`,
  ]);
});

test("All Pools highlights a Pool's Total, and its Today only when that Total changed too, never its Left", async () => {
  const edge = createHarness();
  await syncSheets(edge);
  const before = getOverview(edge);
  const after = structuredClone(before);
  const [scored, reset] = after.formats[0]!.pools;
  Object.assign(scored!.totals, { left: 9, today: 2, total: 2 });
  // Today's reset at midnight.
  Object.assign(reset!.totals, { today: 5 });

  expect(sorted(overviewChanges(before, after))).toEqual(["pool a today", "pool a total"]);
});

test("a Pool's figures on All Pools aren't highlighted when it first has a table", async () => {
  const edge = createHarness();
  const before = getOverview(edge);
  await syncSheets(edge);
  const after = getOverview(edge);
  after.formats[0]!.pools[0]!.totals.total = 1;

  expect(sorted(overviewChanges(before, after))).toEqual([]);
});

test("a Game's score is highlighted, but not its period or the Game coming into play", () => {
  const game: LiveGame = { number: 10, home: "Finland", guest: "Latvia", homeScore: 0, guestScore: 0, period: "1" };
  const bar = (...liveGames: LiveGame[]) => ({ rows: [], liveGames });

  expect(sorted(standingsChanges(bar(), bar({ ...game, homeScore: 1 })))).toEqual([]);
  expect(sorted(standingsChanges(bar(game), bar({ ...game, period: "2" })))).toEqual([]);
  expect(sorted(standingsChanges(bar(game), bar({ ...game, homeScore: 1 })))).toEqual(["game 10 score"]);
  expect(sorted(standingsChanges(bar(game), bar({ ...game, guestScore: 1 })))).toEqual(["game 10 score"]);
});

test("the schedule and the Game page highlight a score, starting from 0–0 before the Game starts", async () => {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);
  const schedule = getSchedule(edge);
  const page = getGameView(edge, 10)!;
  const asIt = (homeScore: number, status: "scheduled" | "inPlay") => {
    const change = { homeScore, guestScore: 0, status };
    const days = schedule.days.map((day) => ({
      ...day,
      games: day.games.map((game) => (game.number === 10 ? { ...game, ...change } : game)),
    }));
    return [
      { ...schedule, liveGames: [], days } satisfies Schedule,
      { ...page, liveGames: [], game: { ...page.game, ...change } } satisfies GameView,
    ] as const;
  };
  const changes = (before: ReturnType<typeof asIt>, after: ReturnType<typeof asIt>) => [
    sorted(scheduleChanges(before[0], after[0])),
    sorted(gameChanges(before[1], after[1])),
  ];

  expect(changes(asIt(0, "scheduled"), asIt(0, "inPlay"))).toEqual([[], []]);
  expect(changes(asIt(0, "scheduled"), asIt(1, "inPlay"))).toEqual([["game 10 score"], ["game 10 score"]]);
});

test("a Game page highlights a Player's row once, however many Pools drafted them and wherever it moves", async () => {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);
  const page = { ...getGameView(edge, 10)!, liveGames: [] };
  const other = drafted(skater("Someone Else"), [{ pool: "a", handle: "duck", draftPick: 1 }]);
  const mckenna = (goals: number) =>
    drafted(skater("Gavin McKenna", { goals }), [
      { pool: "b", handle: "chrisp", draftPick: 1 },
      { pool: "e", handle: "tgmills", draftPick: 7 },
    ]);
  // Of the second Country, whose list a phone starts with hidden.
  const withPlayers = (...players: ReturnType<typeof drafted>[]) => ({
    ...page,
    countries: [
      { country: "Finland", players: [], awaitingLineup: false },
      { country: "Canada", players, awaitingLineup: false },
    ],
  });

  expect(sorted(gameChanges(withPlayers(other, mckenna(0)), withPlayers(mckenna(1), other)))).toEqual([
    "player Canada|Gavin McKenna goals",
    "player Canada|Gavin McKenna total",
  ]);
  expect(sorted(gameChanges({ ...page, countries: null }, withPlayers(mckenna(1))))).toEqual([]);
});

test("a Player becoming Scratched, or stopping being, changes nothing worth a highlight or a toast", async () => {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);
  const page = { ...getGameView(edge, 10)!, liveGames: [] };
  const mckenna = drafted(skater("Gavin McKenna"), [{ pool: "b", handle: "chrisp", draftPick: 1 }]);
  const withMckenna = (scratched: boolean): GameView => ({
    ...page,
    countries: [{ country: "Canada", players: [{ ...mckenna, scratched }], awaitingLineup: false }],
  });

  for (const scratched of [true, false]) {
    const changes = gameChanges(withMckenna(!scratched), withMckenna(scratched));
    expect(changes).toEqual({ highlights: new Set(), toasts: null });
  }
});

test("the draft board highlights a Pick newly filled or replaced, and otherwise only changed points", async () => {
  const edge = createHarness();
  const empty = getDraftBoard(edge, "a");
  const board = (cell: DraftCell) => ({ ...empty, rounds: [[cell]] });
  const pick = (picked: ReturnType<typeof skater>) =>
    board({ kind: "pick", draftPick: 1, pick: picked, pickedBy: null });
  const undrafted = board({ kind: "undrafted", draftPick: 1 });
  const conflict = board({ kind: "conflict", draftPick: 1 });
  const changes = (before: typeof undrafted, after: typeof undrafted) => sorted(draftChanges(before, after));
  const mckenna = skater("Gavin McKenna", { goals: 1 });

  expect(changes(empty, pick(mckenna))).toEqual([]);
  expect(changes(undrafted, pick(mckenna))).toEqual(["pick a 1 filled"]);
  expect(changes(conflict, pick(mckenna))).toEqual(["pick a 1 filled"]);
  expect(changes(undrafted, conflict)).toEqual([]);
  expect(changes(pick(mckenna), undrafted)).toEqual([]);
  expect(changes(pick(mckenna), pick(skater("Someone Else")))).toEqual(["pick a 1 filled"]);
  expect(changes(pick(mckenna), pick({ ...mckenna, goals: 2, total: 2 }))).toEqual(["pick a 1 total"]);
  // The sheet corrected its spelling, or he has just been matched. He's the same Player.
  expect(changes(pick(mckenna), pick({ ...mckenna, name: "Gavin Mckenna" }))).toEqual([]);
  expect(changes(pick(skater("Gavin McKenna", { matchedTo: null })), pick(skater("Gavin McKenna")))).toEqual([]);
});

test("nothing is highlighted when nothing has changed", () => {
  const page = standings(roster("chrisp", [skater("Gavin McKenna", { goals: 1 })]));

  expect(sorted(standingsChanges(page, structuredClone(page)))).toEqual([]);
});

test("a matched Player's row highlights a goal that arrives as a sheet respells them", async () => {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);
  const before = getGameView(edge, 10)!;
  const player = before.countries![0]!.players.find(({ pos }) => pos !== "G")!;
  player.matchedTo = "player 900";
  const after = structuredClone(before);
  const respelt = after.countries![0]!.players.find(({ id }) => id === player.id)!;
  Object.assign(respelt, { id: "Finland|respelt", name: "Respelt", goals: 1, total: 1 });

  expect(sorted(gameChanges(before, after))).toEqual(["player Finland|respelt goals", "player Finland|respelt total"]);
});
