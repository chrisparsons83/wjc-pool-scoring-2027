import { expect, test } from "vitest";
import { DUE_NOW } from "../src/games/stored-games.ts";
import { syncGame, syncSchedule } from "../src/iihf/sync-iihf.ts";
import { getManagerPage } from "../src/managers/manager-page.ts";
import { getFormatRanking, getOverview } from "../src/pools/all-pools.ts";
import { getDraftBoard } from "../src/pools/draft-board.ts";
import { getPoolGame } from "../src/pools/pool-game.ts";
import { getPoolLeaderboard } from "../src/pools/pool-leaderboard.ts";
import { getPoolSchedule } from "../src/pools/pool-schedule.ts";
import { syncSheets } from "../src/sheets/sync-sheets.ts";
import { createHarness, type Harness, syncWithGame10InPlay } from "./harness.ts";

/** When each page that refreshes itself says to start. */
function refreshFroms(edge: Harness, game = 1) {
  return {
    standings: getPoolLeaderboard(edge, "a").refreshFrom,
    schedule: getPoolSchedule(edge, "a").refreshFrom,
    draft: getDraftBoard(edge, "a").refreshFrom,
    game: getPoolGame(edge, "a", game)!.refreshFrom,
    overview: getOverview(edge).refreshFrom,
    ranking: getFormatRanking(edge, "8x8").refreshFrom,
    manager: getManagerPage(edge, "duck")!.refreshFrom,
  };
}

/** The same answer from every page. */
function everyPage(refreshFrom: Date | null) {
  return Object.fromEntries(
    ["standings", "schedule", "draft", "game", "overview", "ranking", "manager"].map((page) => [page, refreshFrom]),
  );
}

test("before the first Game, a page starts refreshing at its scheduled start", async () => {
  const edge = createHarness();
  edge.serveSchedule("781-schedule");
  await syncSchedule(edge);
  await syncSheets(edge);

  // Pool A is recorded with every Pick made, so its draft board waits for the Game too.
  expect(refreshFroms(edge)).toEqual(everyPage(new Date("2026-12-26T18:00:00Z")));
});

/** The starts of the harness's four Games of the 2026 tournament. Its schedule has all four completed. */
const GAME_6 = new Date("2025-12-27T21:30:00Z");
const GAME_10 = new Date("2025-12-28T21:30:00Z");

test("a Game the schedule has completed is still to be refreshed for until its own payload is stored", async () => {
  const edge = createHarness();
  await syncSchedule(edge);
  await syncSheets(edge);

  expect(refreshFroms(edge, 6)).toEqual(everyPage(GAME_6));
});

test("between Games, a page starts refreshing at the next one's start", async () => {
  const edge = createHarness();
  await syncSchedule(edge);
  await syncSheets(edge);
  edge.setNow("2025-12-28T02:00:00Z");
  await syncGame(edge, 6);

  expect(refreshFroms(edge, 10)).toEqual(everyPage(GAME_10));
});

test("past a start that still reads scheduled, a page still names that start", async () => {
  const edge = createHarness();
  edge.serveSchedule("781-schedule");
  await syncSchedule(edge);
  await syncSheets(edge);
  edge.setNow("2026-12-26T18:04:00Z");

  expect(refreshFroms(edge)).toEqual(everyPage(new Date("2026-12-26T18:00:00Z")));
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

  expect(getPoolGame(edge, "a", 15)!.refreshFrom).toBeNull();
  expect(getPoolGame(edge, "a", 26)!.refreshFrom).toEqual(new Date("2026-01-04T21:30:00Z"));
});

test("after the last Game is completed, no page refreshes itself", async () => {
  const edge = createHarness();
  await syncSchedule(edge);
  await syncSheets(edge);
  for (const game of [6, 10, 15, 26]) await syncGame(edge, game);

  expect(refreshFroms(edge, 26)).toEqual(everyPage(null));
});

test("a draft board is due already while its own Pool's draft is live, and no other page is", async () => {
  const edge = createHarness();
  edge.serveSchedule("781-schedule");
  await syncSchedule(edge);
  await syncSheets(edge);

  // Pool D is recorded partway through its draft.
  expect(getDraftBoard(edge, "d").refreshFrom).toEqual(DUE_NOW);
  expect(getPoolLeaderboard(edge, "d").refreshFrom).toEqual(new Date("2026-12-26T18:00:00Z"));

  // The draft ends with the first puck drop, and the board then goes by the Games.
  edge.setNow("2026-12-26T18:00:00Z");
  expect(getDraftBoard(edge, "d").refreshFrom).toEqual(new Date("2026-12-26T18:00:00Z"));
});
