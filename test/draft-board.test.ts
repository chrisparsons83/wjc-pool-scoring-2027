import { expect, test } from "vitest";
import { getCheckPage } from "../src/checks/check-page.ts";
import { poolHandles } from "../src/db/schema.ts";
import { getManagerPage } from "../src/managers/manager-page.ts";
import { getFormatRanking, getOverview } from "../src/pools/all-pools.ts";
import { type DraftBoard, getDraftBoard } from "../src/pools/draft-board.ts";
import { getPoolGame } from "../src/pools/pool-game.ts";
import { getPoolLeaderboard } from "../src/pools/pool-leaderboard.ts";
import { getPoolSchedule } from "../src/pools/pool-schedule.ts";
import { type Pool, POOLS } from "../src/pools/pool.ts";
import { SHEET_URLS } from "../src/sheets/sheet-reader.ts";
import { syncSheets } from "../src/sheets/sync-sheets.ts";
import { createHarness, editSheetRow, fixture, type Harness, serveResults } from "./harness.ts";

type RowChanges = Parameters<typeof editSheetRow>[2];

/** Serves a Pool's recorded draft with some rows changed, and syncs every sheet. */
async function boardWith(edge: Harness, pool: Pool, rows: Record<string, RowChanges> = {}): Promise<DraftBoard> {
  let csv = fixture(`sheets/${pool}.csv`);
  for (const [player, changes] of Object.entries(rows)) csv = editSheetRow(csv, player, changes);
  edge.serveSheet(pool, csv);
  await syncSheets(edge);
  return getDraftBoard(edge, pool);
}

/** The Player in each cell of one Draft round, left to right. */
function names(board: DraftBoard, round: number): (string | null)[] {
  return board.rounds[round - 1]!.map((cell) => (cell.kind === "pick" ? cell.pick.name : null));
}

test("Managers are in the Draftboard's order, and even Draft rounds run right to left", async () => {
  const board = await boardWith(createHarness(), "a");

  expect(board.managers).toEqual([
    "christhrowsrocks",
    "duck",
    "nickfrompitt",
    "2slow",
    "barrill",
    "sprx",
    "bobrovsky",
    "tgmills",
  ]);
  expect(board.rounds.map((round) => round.length)).toEqual(Array(8).fill(8));
  expect(names(board, 1)).toEqual([
    "Ethan Wyttenbach",
    "Landon DuPont",
    "Chase Reid",
    "Cole Reschny",
    "Brady Martin",
    "Vladimír Dravecký",
    "Braeden Cootes",
    "Adam Benák",
  ]);
  expect(names(board, 2)).toEqual([
    "Sascha Boumedienne",
    "Wyatt Cullen",
    "Caleb Desnoyers",
    "Team G Canada",
    "Luka Radivojevič",
    "Daxon Rudolph",
    "Dima Zhilkin",
    "Vojtěch Čihař",
  ]);
  expect(board.rounds[1]!.map((cell) => cell.draftPick)).toEqual([16, 15, 14, 13, 12, 11, 10, 9]);
});

test("a 10×10 Pool's board is 10 by 10, and a Pick not made yet is an undrafted cell", async () => {
  const board = await boardWith(createHarness(), "d");

  expect(board.managers).toHaveLength(10);
  expect(board.rounds.map((round) => round.length)).toEqual(Array(10).fill(10));
  expect(names(board, 1).slice(6)).toEqual(["Vladimír Dravecký", "Lasse Boelius", null, null]);
  expect(board.rounds[0]![8]).toEqual({ kind: "undrafted", draftPick: 9 });
  expect(board.rounds[9]!.map((cell) => cell.draftPick)).toEqual([100, 99, 98, 97, 96, 95, 94, 93, 92, 91]);
});

test("a gap before a later Pick is an undrafted cell in its own place", async () => {
  // Recorded with Pick 64 made and Pick 63 not.
  const board = await boardWith(createHarness(), "c");

  expect(board.rounds[7]!.slice(0, 3)).toMatchObject([
    { kind: "pick", draftPick: 64, pick: { name: "Team G Switzerland" } },
    { kind: "undrafted", draftPick: 63 },
    { kind: "pick", draftPick: 62 },
  ]);
});

test("a Pick in conflict shows neither Player", async () => {
  const board = await boardWith(createHarness(), "a", {
    "Brek Liske": { handle: "sprx", draftPick: "34", drafted: "Yes" },
  });

  // Pick 34 is the second of the fifth Draft round.
  expect(board.rounds[4]![1]).toEqual({ kind: "conflict", draftPick: 34 });
});

test("an Eliminated Pick is marked and keeps the rest of its cell", async () => {
  const edge = createHarness();
  await syncSheets(edge);
  await serveResults(edge, 21);

  const cells = getDraftBoard(edge, "a").rounds.flat();

  // Overall pick 63 is duck's Germany Goaltending. Germany finished in the Relegation game.
  expect(cells.find((cell) => cell.draftPick === 63)).toMatchObject({
    kind: "pick",
    pick: { name: "Team G Germany", eliminated: true },
  });
  expect(cells.find((cell) => cell.draftPick === 2)).toMatchObject({ pick: { eliminated: false } });
});

test("a Pick made by someone other than its column's Manager stays in its place and names who has it", async () => {
  const board = await boardWith(createHarness(), "a", { "Landon DuPont": { handle: "sprx" } });

  expect(board.managers[1]).toBe("duck");
  expect(board.rounds[0]![1]).toMatchObject({ kind: "pick", pick: { name: "Landon DuPont" }, pickedBy: "sprx" });
  expect(board.rounds[0]![0]).toMatchObject({ pickedBy: null });
});

test("a name missing from the Draftboard leaves its column blank and the others in their places", async () => {
  const edge = createHarness();
  edge.serveDraftboard("a", fixture("sheets/a-draftboard.csv").replace("nickfrompitt", ""));

  const board = await boardWith(edge, "a");

  expect(board.managers.slice(0, 5)).toEqual(["christhrowsrocks", "duck", null, "2slow", "barrill"]);
  expect(board.rounds[0]!.slice(1, 4)).toMatchObject([
    { pickedBy: null },
    { pick: { name: "Chase Reid" }, pickedBy: "nickfrompitt" },
    { pickedBy: null },
  ]);
});

test("a draft is live until every Pick is filled, and a Pick in conflict isn't", async () => {
  const edge = createHarness();
  edge.setNow("2026-12-23T18:00:00Z");
  await serveResults(edge, 0);
  await syncSheets(edge);
  const live = () => POOLS.filter((pool) => getDraftBoard(edge, pool).draftLive);

  // Pools A and B are recorded complete, and C one Pick short.
  expect(live()).toEqual(["c", "d", "e"]);
  const conflicted = await boardWith(edge, "a", { "Brek Liske": { handle: "duck", draftPick: "34", drafted: "Yes" } });
  expect(conflicted.draftLive).toBe(true);
  expect((await boardWith(edge, "a")).draftLive).toBe(false);
});

test("no draft is live once the first Game starts", async () => {
  const edge = createHarness();
  await serveResults(edge, 0);
  await syncSheets(edge);

  edge.setNow("2026-12-26T17:59:59Z");
  expect(getDraftBoard(edge, "d").draftLive).toBe(true);
  edge.setNow("2026-12-26T18:00:00Z");
  expect(getDraftBoard(edge, "d").draftLive).toBe(false);
});

test("a Pool whose stored Handles have no draft order yet has no board until the next sync", async () => {
  const edge = createHarness();
  expect(getDraftBoard(edge, "a")).toMatchObject({ managers: [], rounds: [], draftLive: true });
  await syncSheets(edge);

  // As the migration leaves a database synced before the order was kept.
  edge.db.update(poolHandles).set({ draftOrder: null }).run();
  expect(getDraftBoard(edge, "a")).toMatchObject({ managers: [], rounds: [] });

  await syncSheets(edge);
  expect(getDraftBoard(edge, "a").managers).toHaveLength(8);
});

test("before the first Game, the board is as old as its own Pool's last sheet read", async () => {
  const edge = createHarness();
  edge.setNow("2026-12-23T18:00:00Z");
  await serveResults(edge, 0);
  await syncSheets(edge);
  edge.setNow("2026-12-23T18:01:00Z");
  await syncSheets(edge, ["c"]);

  expect(getDraftBoard(edge, "a").updatedAt).toEqual(new Date("2026-12-23T18:00:00Z"));
  expect(getDraftBoard(edge, "c").updatedAt).toEqual(new Date("2026-12-23T18:01:00Z"));
});

test("from the first Game's scheduled start, the board is as old as the IIHF data", async () => {
  const edge = createHarness();
  edge.setNow("2026-12-26T17:00:00Z");
  await serveResults(edge, 0);
  edge.setNow("2026-12-26T17:30:00Z");
  await syncSheets(edge);

  edge.setNow("2026-12-26T17:59:59Z");
  expect(getDraftBoard(edge, "a").updatedAt).toEqual(new Date("2026-12-26T17:30:00Z"));
  edge.setNow("2026-12-26T18:00:00Z");
  expect(getDraftBoard(edge, "a").updatedAt).toEqual(new Date("2026-12-26T17:00:00Z"));
});

test("a Pool whose sheets haven't been read has no age, though IIHF has been", async () => {
  const edge = createHarness();
  await serveResults(edge, 0);

  expect(getPoolLeaderboard(edge, "a").updatedAt).not.toBeNull();
  expect(getDraftBoard(edge, "a").updatedAt).toBeNull();
});

test("a sheet read that finds nothing new still counts, and a failed one doesn't", async () => {
  const edge = createHarness();
  edge.setNow("2026-12-23T18:00:00Z");
  await syncSheets(edge);
  edge.setNow("2026-12-23T18:01:00Z");
  expect(await syncSheets(edge, ["a"])).toMatchObject({ changes: [] });
  expect(getDraftBoard(edge, "a").updatedAt).toEqual(new Date("2026-12-23T18:01:00Z"));

  edge.serve(SHEET_URLS.a.playerList, "Nope", { status: 500 });
  edge.setNow("2026-12-23T18:02:00Z");
  await expect(syncSheets(edge, ["a"])).rejects.toThrow();
  expect(getDraftBoard(edge, "a").updatedAt).toEqual(new Date("2026-12-23T18:01:00Z"));
});

test("every other page is still as old as the IIHF data", async () => {
  const edge = createHarness();
  edge.setNow("2026-12-23T17:00:00Z");
  await serveResults(edge, 0);
  edge.setNow("2026-12-23T18:00:00Z");
  await syncSheets(edge);

  const others = [
    getPoolLeaderboard(edge, "a"),
    getPoolSchedule(edge, "a"),
    getPoolGame(edge, "a", 1)!,
    getOverview(edge),
    getFormatRanking(edge, "8x8"),
    getManagerPage(edge, "christhrowsrocks")!,
    getCheckPage(edge),
  ];

  for (const page of others) expect(page.updatedAt).toEqual(new Date("2026-12-23T17:00:00Z"));
});
