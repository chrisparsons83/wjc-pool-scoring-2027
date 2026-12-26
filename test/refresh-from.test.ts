import { expect, test } from "vitest";
import { DUE_NOW } from "../src/games/stored-games.ts";
import { syncGame, syncSchedule } from "../src/iihf/sync-iihf.ts";
import { getManagerPage } from "../src/managers/manager-page.ts";
import { getFormatRanking, getOverview } from "../src/pools/all-pools.ts";
import { getDraftBoard } from "../src/pools/draft-board.ts";
import { getGameView } from "../src/pools/game-view.ts";
import { getPoolLeaderboard } from "../src/pools/pool-leaderboard.ts";
import { getSchedule } from "../src/pools/schedule.ts";
import { POOLS } from "../src/pools/pool.ts";
import { syncSheets } from "../src/sheets/sync-sheets.ts";
import { type Refreshable, refreshesItself } from "../src/ui/keep-current.ts";
import { createHarness, editSheetRow, fixture, type Harness, syncWithGame10InPlay } from "./harness.ts";

/** When each page that refreshes itself says to start. */
function refreshFroms(edge: Harness, game = 1) {
  return {
    standings: getPoolLeaderboard(edge, "a").refreshFrom,
    schedule: getSchedule(edge).refreshFrom,
    draft: getDraftBoard(edge, "a").refreshFrom,
    game: getGameView(edge, game)!.refreshFrom,
    overview: getOverview(edge).refreshFrom,
    ranking: getFormatRanking(edge, "8x8").refreshFrom,
    manager: getManagerPage(edge, "duck")!.refreshFrom,
  };
}

/** The same answer from every page, but for the Game's own when it's given another. */
function everyPage(refreshFrom: Date | null, game = refreshFrom) {
  const pages = ["standings", "schedule", "draft", "overview", "ranking", "manager"];
  return { ...Object.fromEntries(pages.map((page) => [page, refreshFrom])), game };
}

test("before the first Game, a page starts refreshing at its scheduled start, and the Game's own 2 hours earlier, for its lineups", async () => {
  const edge = createHarness();
  edge.serveSchedule("781-schedule");
  await syncSchedule(edge);
  await syncSheets(edge);

  // Pool A is recorded with every Pick made, so its draft board waits for the Game too.
  expect(refreshFroms(edge)).toEqual(everyPage(new Date("2026-12-26T18:00:00Z"), new Date("2026-12-26T16:00:00Z")));
});

/** The starts of the harness's four Games of the 2026 tournament. Its schedule has all four completed. */
const GAME_6 = new Date("2025-12-27T21:30:00Z");
const GAME_10 = new Date("2025-12-28T21:30:00Z");

test("a Game the schedule has completed is still to be refreshed for until its own payload is stored", async () => {
  const edge = createHarness();
  await syncSchedule(edge);
  await syncSheets(edge);

  expect(refreshFroms(edge, 6)).toEqual(everyPage(GAME_6, new Date("2025-12-27T19:30:00Z")));
});

test("between Games, a page starts refreshing at the next one's start", async () => {
  const edge = createHarness();
  await syncSchedule(edge);
  await syncSheets(edge);
  edge.setNow("2025-12-28T02:00:00Z");
  await syncGame(edge, 6);

  expect(refreshFroms(edge, 10)).toEqual(everyPage(GAME_10, new Date("2025-12-28T19:30:00Z")));
});

test("past a start that still reads scheduled, a page still names that start", async () => {
  const edge = createHarness();
  edge.serveSchedule("781-schedule");
  await syncSchedule(edge);
  await syncSheets(edge);
  edge.setNow("2026-12-26T18:04:00Z");

  expect(refreshFroms(edge)).toEqual(everyPage(new Date("2026-12-26T18:00:00Z"), new Date("2026-12-26T16:00:00Z")));
});

test("with a Game in play, a page is due already, whatever the viewer's clock says", async () => {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);
  await syncGame(edge, 6);

  expect(refreshFroms(edge, 10)).toEqual(everyPage(DUE_NOW));
});

test("the Game page goes by its own Game only", async () => {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);
  await syncGame(edge, 15);

  expect(getGameView(edge, 15)!.refreshFrom).toBeNull();
  expect(getGameView(edge, 26)!.refreshFrom).toEqual(new Date("2026-01-04T19:30:00Z"));
});

test("after the last Game is completed, no page refreshes itself", async () => {
  const edge = createHarness();
  await syncSchedule(edge);
  await syncSheets(edge);
  for (const game of [6, 10, 15, 26]) await syncGame(edge, game);

  expect(refreshFroms(edge, 26)).toEqual(everyPage(null));
});

/**
 * Syncs the 2027 schedule, two days before its first Game, and the sheets, which have Pools A and B
 * drafted and Pools C, D and E still drafting.
 */
async function whileDrafting(): Promise<Harness> {
  const edge = createHarness();
  edge.serveSchedule("781-schedule");
  await syncSchedule(edge);
  await syncSheets(edge);
  return edge;
}

/** Whether a page showing this would be reading itself again now. */
const refreshes = (edge: Harness, page: Refreshable) => refreshesItself(page, edge.now());

/** Fills Pick 63, the only one Pool C is recorded without. */
async function finishPoolC(edge: Harness): Promise<void> {
  const sheet = fixture("sheets/c.csv");
  const undrafted = sheet.split("\r\n").find((line) => line.split(",")[3] === "No")!.split(",")[4]!;
  edge.serveSheet("c", editSheetRow(sheet, undrafted, { handle: "stereax", draftPick: "63", drafted: "Yes" }));
  await syncSheets(edge, ["c"]);
}

test("every page that refreshes itself says when the server read it", async () => {
  const edge = await whileDrafting();

  const pages = [
    getPoolLeaderboard(edge, "a"),
    getSchedule(edge),
    getDraftBoard(edge, "a"),
    getGameView(edge, 1)!,
    getOverview(edge),
    getFormatRanking(edge, "8x8"),
    getManagerPage(edge, "duck")!,
  ];

  for (const page of pages) expect(page.readAt).toEqual(edge.now());
});

test("a draft board and Pool standings refresh while that Pool's draft is live, and not for another's", async () => {
  const edge = await whileDrafting();

  for (const pool of POOLS) {
    const isDrafting = pool !== "a" && pool !== "b";
    expect(refreshes(edge, getDraftBoard(edge, pool))).toBe(isDrafting);
    expect(refreshes(edge, getPoolLeaderboard(edge, pool))).toBe(isDrafting);
  }
});

test("a combined ranking refreshes while the draft of any Pool in its format is live, and not for the other's", async () => {
  const edge = await whileDrafting();

  // Pool C alone is still drafting in its format.
  expect(refreshes(edge, getFormatRanking(edge, "8x8"))).toBe(true);
  await finishPoolC(edge);

  expect(refreshes(edge, getFormatRanking(edge, "8x8"))).toBe(false);
  expect(refreshes(edge, getFormatRanking(edge, "10x10"))).toBe(true);
});

test("a Manager page refreshes while the draft of a Pool they have a Roster in is live, and not otherwise", async () => {
  const edge = await whileDrafting();

  // In Pools A and D, of which only D is still drafting.
  expect(refreshes(edge, getManagerPage(edge, "duck")!)).toBe(true);
  // In Pool A alone.
  expect(refreshes(edge, getManagerPage(edge, "christhrowsrocks")!)).toBe(false);
});

test("All Pools, the schedule and the Game page don't refresh for a live draft", async () => {
  const edge = await whileDrafting();

  expect(refreshes(edge, getOverview(edge))).toBe(false);
  expect(refreshes(edge, getSchedule(edge))).toBe(false);
  expect(refreshes(edge, getGameView(edge, 1)!)).toBe(false);
});

test("a draft is no longer live once the first Game starts", async () => {
  const edge = await whileDrafting();
  edge.setNow("2026-12-26T18:00:00Z");

  expect(getDraftBoard(edge, "d").draftLive).toBe(false);
  expect(getPoolLeaderboard(edge, "d").draftLive).toBe(false);
  expect(getFormatRanking(edge, "10x10").draftLive).toBe(false);
  expect(getManagerPage(edge, "duck")!.draftLive).toBe(false);
});
