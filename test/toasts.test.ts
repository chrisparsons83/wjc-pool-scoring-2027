import { expect, test } from "vitest";
import {
  type Changes,
  draftChanges,
  gameChanges,
  managerChanges,
  overviewChanges,
  scheduleChanges,
  standingsChanges,
} from "../src/changes/changes.ts";
import { syncPlayers } from "../src/iihf/sync-iihf.ts";
import { getFormatRanking, getOverview } from "../src/pools/all-pools.ts";
import { type DraftBoard, getDraftBoard } from "../src/pools/draft-board.ts";
import type { DraftedPlayer } from "../src/pools/drafted-player.ts";
import { type GameView, getGameView } from "../src/pools/game-view.ts";
import type { LeaderboardRow, RosterPick } from "../src/pools/pool-leaderboard.ts";
import { getSchedule } from "../src/pools/schedule.ts";
import { syncSheets } from "../src/sheets/sync-sheets.ts";
import { drafted, goaltending, roster, skater } from "./changes.ts";
import { createHarness, editSheetRow, fixture, type Harness, syncWithGame10InPlay } from "./harness.ts";

type RowChanges = Parameters<typeof editSheetRow>[2];

const standings = (...rows: LeaderboardRow[]) => ({ rows, liveGames: [] });

/** Each toast as a viewer reads it, then the line that counts the rest. Null for no toasts. */
function lines({ toasts }: Changes): string[] | null {
  if (!toasts) return null;
  const { shown, more } = toasts;
  return [...shown.map(({ name, text }) => `${name} ${text}`), ...(more ? [`and ${more} more`] : [])];
}

/** What's announced when one Pick on chrisp's Roster changes. */
const whenPickBecomes = (before: RosterPick, after: RosterPick) =>
  lines(standingsChanges(standings(roster("chrisp", [before])), standings(roster("chrisp", [after]))));

test("a toast says what a skater did, and for whom", () => {
  const mckenna = (goals: number, assists: number) => skater("Gavin McKenna", { goals, assists });

  expect(whenPickBecomes(mckenna(0, 0), mckenna(1, 0))).toEqual(["Gavin McKenna goal, +1 for chrisp"]);
  expect(whenPickBecomes(mckenna(3, 1), mckenna(3, 2))).toEqual(["Gavin McKenna assist, +1 for chrisp"]);
  expect(whenPickBecomes(mckenna(0, 0), mckenna(1, 1))).toEqual(["Gavin McKenna goal and assist, +2 for chrisp"]);
  expect(whenPickBecomes(mckenna(0, 0), mckenna(1, 2))).toEqual(["Gavin McKenna 1 goal and 2 assists, +3 for chrisp"]);
  expect(whenPickBecomes(mckenna(1, 0), mckenna(3, 1))).toEqual(["Gavin McKenna 2 goals and 1 assist, +3 for chrisp"]);
  expect(whenPickBecomes(mckenna(1, 0), mckenna(3, 0))).toEqual(["Gavin McKenna 2 goals, +2 for chrisp"]);
});

test("a toast says how Goaltending did", () => {
  const canada = (wins: number, shutouts: number) => goaltending("Canada", { wins, shutouts });

  expect(whenPickBecomes(canada(0, 0), canada(1, 1))).toEqual(["Team G Canada win and shutout, +2 for chrisp"]);
  expect(whenPickBecomes(canada(1, 1), canada(2, 1))).toEqual(["Team G Canada win, +1 for chrisp"]);
  expect(whenPickBecomes(canada(0, 0), goaltending("Canada", { assists: 1 }))).toEqual([
    "Team G Canada assist, +1 for chrisp",
  ]);
});

test("nobody scoring gets no toast", () => {
  const mckenna = skater("Gavin McKenna", { goals: 1 });
  const nobody = skater("Gavin McKenna", { matchedTo: null });

  expect(whenPickBecomes(mckenna, mckenna)).toBeNull();
  // Points lost, or an assist corrected to a goal.
  expect(whenPickBecomes(mckenna, skater("Gavin McKenna"))).toBeNull();
  expect(whenPickBecomes(skater("Gavin McKenna", { assists: 1 }), mckenna)).toBeNull();
  // A Pick replaced, newly matched, or newly made.
  expect(whenPickBecomes(skater("Someone Else"), mckenna)).toBeNull();
  expect(whenPickBecomes({ ...nobody, unmatched: true }, mckenna)).toBeNull();
  expect(whenPickBecomes(nobody, mckenna)).toBeNull();
  expect(
    lines(standingsChanges(standings(roster("chrisp", [])), standings(roster("chrisp", [mckenna])))),
  ).toBeNull();
});

test("a Player on several Rosters gets one toast, naming at most two of them", () => {
  const on = (goals: number, ...handles: string[]) =>
    standings(
      ...handles.map((handle, draftPick) => roster(handle, [skater("Gavin McKenna", { goals, draftPick })])),
    );
  const scoredFor = (...handles: string[]) => lines(standingsChanges(on(0, ...handles), on(1, ...handles)));

  expect(scoredFor("chrisp", "tgmills")).toEqual(["Gavin McKenna goal, +1 for chrisp and tgmills"]);
  expect(scoredFor("chrisp", "tgmills", "duck")).toEqual(["Gavin McKenna goal, +1 for chrisp, tgmills and 1 more"]);
  expect(scoredFor("chrisp", "tgmills", "duck", "sprx")).toEqual([
    "Gavin McKenna goal, +1 for chrisp, tgmills and 2 more",
  ]);
});

test("a Player two sheets spell differently still gets one toast", async () => {
  const edge = createHarness();
  edge.serveSheet("b", editSheetRow(fixture("sheets/b.csv"), "Landon DuPont", { player: "L. Dupont" }));
  edge.playerOverrides.push({ country: "Canada", sheetName: "L. Dupont", iihfPlayerId: "1" });
  edge.servePlayers("CAN", [{ id: "1", givenName: "Landon", familyName: "DUPONT", position: "D" }]);
  await syncSheets(edge);
  await syncPlayers(edge);
  const before = getFormatRanking(edge, "8x8");
  const after = structuredClone(before);
  const his = after.rows.flatMap((row) => row.roster).filter(({ name }) => /dupont/i.test(name));
  expect(new Set(his.map(({ name }) => name)).size).toBe(2);
  for (const pick of his) Object.assign(pick, { goals: 1, total: 1 });

  expect(lines(standingsChanges(before, after))).toEqual([
    expect.stringMatching(/^(Landon DuPont|L\. Dupont) goal, \+1 for .+, .+ and 1 more$/),
  ]);
});

test("one Manager's Rosters under one Handle name it once", () => {
  const page = (goals: number) => ({
    rosters: (["a", "d"] as const).map((pool) =>
      roster("chrisp", [skater("Gavin McKenna", { pool, goals })], { pool }),
    ),
    liveGames: [],
  });

  expect(lines(managerChanges(page(0), page(1)))).toEqual(["Gavin McKenna goal, +1 for chrisp"]);
});

test("the three biggest gains per Roster show, and the rest are counted", () => {
  const scored = (...goals: number[]) =>
    standings(
      roster("chrisp", goals.map((count, index) => skater(`Player ${index + 1}`, { draftPick: index, goals: count }))),
      roster("duck", [skater("Player 1", { draftPick: 9, goals: goals[0]! })]),
    );

  expect(lines(standingsChanges(scored(0, 0, 0, 0, 0), scored(1, 1, 3, 2, 1)))).toEqual([
    "Player 3 3 goals, +3 for chrisp",
    "Player 4 2 goals, +2 for chrisp",
    "Player 1 goal, +1 for chrisp and duck",
    "and 2 more",
  ]);
  expect(lines(standingsChanges(scored(0, 0, 0), scored(1, 1, 1)))).toHaveLength(3);
});

/** Game 10's page with only these Players on it, Finland's and then Latvia's. */
async function gamePage() {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);
  const page = getGameView(edge, 10)!;
  return (finns: DraftedPlayer[], latvians: DraftedPlayer[] = []): GameView => ({
    ...page,
    countries: [
      { country: "Finland", players: finns, awaitingLineup: false },
      { country: "Latvia", players: latvians, awaitingLineup: false },
    ],
  });
}

test("a Game page has one toast for a Player who scores, for everyone who drafted them in any Pool", async () => {
  const withPlayers = await gamePage();
  const benak = (goals: number) =>
    drafted(skater("Adam Benák", { goals }), [
      { pool: "a", handle: "tgmills", draftPick: 8 },
      { pool: "b", handle: "zodiac", draftPick: 9 },
      { pool: "c", handle: "allen", draftPick: 4 },
      { pool: "d", handle: "stereax", draftPick: 9 },
      { pool: "e", handle: "tomjane", draftPick: 2 },
    ]);

  // Of the second Country, whose list a phone starts with hidden.
  expect(lines(gameChanges(withPlayers([], [benak(0)]), withPlayers([], [benak(1)])))).toEqual([
    "Adam Benák goal, +1 for tgmills, zodiac and 3 more",
  ]);
  expect(lines(gameChanges({ ...withPlayers([]), countries: null }, withPlayers([], [benak(1)])))).toBeNull();
});

test("a Game page doesn't announce a Pick that has just been matched, or gone to another Player", async () => {
  const withPlayers = await gamePage();
  const [a, b] = [
    { pool: "a", handle: "tgmills", draftPick: 8 },
    { pool: "b", handle: "zodiac", draftPick: 9 },
  ] as const;
  const benak = (goals: number, ...picks: (typeof a | typeof b)[]) => drafted(skater("Adam Benák", { goals }), picks);
  const unmatched = (...picks: (typeof a | typeof b)[]) => drafted(skater("A. Benak", { matchedTo: null }), picks);

  expect(lines(gameChanges(withPlayers([unmatched(a)]), withPlayers([benak(1, a)])))).toBeNull();
  // Pool B's joins a row that was matched already.
  expect(lines(gameChanges(withPlayers([benak(0, a), unmatched(b)]), withPlayers([benak(1, a, b)])))).toEqual([
    "Adam Benák goal, +1 for tgmills",
  ]);
  const other = drafted(skater("Someone Else"), [b]);
  expect(lines(gameChanges(withPlayers([benak(0, a), other]), withPlayers([benak(1, a, b)])))).toEqual([
    "Adam Benák goal, +1 for tgmills",
  ]);
});

test("a Game page's toasts put whoever has most points in the Game first, whichever Country they play for", async () => {
  const withPlayers = await gamePage();
  const player = (name: string, draftPick: number, goals: number) =>
    drafted(skater(name, { goals }), [{ pool: "a", handle: "chrisp", draftPick }]);
  const withGoals = (finns: number, latvian: number) =>
    withPlayers(
      [1, 2, 3].map((number) => player(`Finn ${number}`, number, finns)),
      [player("Latvian", 4, latvian)],
    );

  expect(lines(gameChanges(withGoals(0, 2), withGoals(1, 3)))).toEqual([
    "Latvian goal, +1 for chrisp",
    "Finn 1 goal, +1 for chrisp",
    "Finn 2 goal, +1 for chrisp",
    "and 1 more",
  ]);
});

test("All Pools and the schedule have no toasts, and the draft board none for points scored", async () => {
  const edge = createHarness();
  await syncSheets(edge);
  const [overview, schedule, board] = [getOverview(edge), getSchedule(edge), getDraftBoard(edge, "a")];
  const scored = structuredClone(board);
  for (const cell of scored.rounds.flat()) if (cell.kind === "pick") Object.assign(cell.pick, { goals: 1, total: 1 });

  expect(overviewChanges(overview, overview).toasts).toBeNull();
  expect(scheduleChanges(schedule, schedule).toasts).toBeNull();
  expect(draftChanges(board, scored).toasts).toBeNull();
});

const NOT_DRAFTED = { handle: "", draftPick: "", drafted: "No" };

/** Pool A's board as a sync of its recorded sheet, with some rows changed, leaves it. */
async function boardA(edge: Harness, rows: Record<string, RowChanges> = {}): Promise<DraftBoard> {
  let csv = fixture("sheets/a.csv");
  for (const [player, changes] of Object.entries(rows)) csv = editSheetRow(csv, player, changes);
  edge.serveSheet("a", csv);
  await syncSheets(edge, ["a"]);
  return getDraftBoard(edge, "a");
}

test("the draft board announces each Pick as it's made, with who has it and its Pick number", async () => {
  const edge = createHarness();
  const before = await boardA(edge, { "Landon DuPont": NOT_DRAFTED, "Team G Canada": NOT_DRAFTED });
  const after = await boardA(edge);

  expect(lines(draftChanges(before, after))).toEqual([
    "Team G Canada picked by 2slow, 2.05",
    "Landon DuPont picked by duck, 1.02",
  ]);
});

test("a Pick in conflict is announced once the sheet settles it", async () => {
  const edge = createHarness();
  const before = await boardA(edge, { "Brek Liske": { handle: "sprx", draftPick: "34", drafted: "Yes" } });
  const after = await boardA(edge);

  expect(lines(draftChanges(before, after))).toEqual(["Carson Carels picked by duck, 5.02"]);
});

test("a Pick in another Manager's column is announced as whoever has it", async () => {
  const edge = createHarness();
  const before = await boardA(edge, { "Landon DuPont": NOT_DRAFTED });
  const after = await boardA(edge, { "Landon DuPont": { handle: "sprx" } });

  expect(lines(draftChanges(before, after))).toEqual(["Landon DuPont picked by sprx, 1.02"]);
});

test("the latest three Picks made show, latest first, and the rest are counted", async () => {
  const edge = createHarness();
  const names = ["Ethan Wyttenbach", "Landon DuPont", "Chase Reid", "Team G Canada", "Sascha Boumedienne"];
  const before = await boardA(edge, Object.fromEntries(names.map((name) => [name, NOT_DRAFTED])));
  const after = await boardA(edge);

  expect(lines(draftChanges(before, after))).toEqual([
    "Sascha Boumedienne picked by christhrowsrocks, 2.08",
    "Team G Canada picked by 2slow, 2.05",
    "Chase Reid picked by nickfrompitt, 1.03",
    "and 2 more",
  ]);
});

test("a Pick changed, withdrawn or newly in conflict isn't announced, nor is a board nothing has been made on", async () => {
  const edge = createHarness();
  const made = await boardA(edge);
  const announced = (after: DraftBoard) => draftChanges(made, after).toasts;

  expect(announced(made)).toBeNull();
  expect(announced(await boardA(edge, { "Landon DuPont": { player: "Somebody Else" } }))).toBeNull();
  expect(announced(await boardA(edge, { "Landon DuPont": NOT_DRAFTED }))).toBeNull();
  const conflicted = await boardA(edge, { "Brek Liske": { handle: "sprx", draftPick: "34", drafted: "Yes" } });
  expect(announced(conflicted)).toBeNull();
});

test("nothing is announced when the board appears because the draft order has become known", async () => {
  const edge = createHarness();
  const before = getDraftBoard(edge, "a");

  expect(before.rounds).toEqual([]);
  expect(draftChanges(before, await boardA(edge)).toasts).toBeNull();
});

test("each list of toasts says what it lists", async () => {
  const edge = createHarness();
  const before = await boardA(edge, { "Landon DuPont": NOT_DRAFTED });
  const scored = (goals: number) => standings(roster("chrisp", [skater("Gavin McKenna", { goals })]));

  expect(draftChanges(before, await boardA(edge)).toasts!.label).toBe("Picks made");
  expect(standingsChanges(scored(0), scored(1)).toasts!.label).toBe("Points scored");
});
