import { expect, test } from "vitest";
import { syncGame, syncSchedule } from "../src/iihf/sync-iihf.ts";
import { getPoolLeaderboard } from "../src/pools/pool-leaderboard.ts";
import { syncSheets } from "../src/sheets/sync-sheets.ts";
import { createHarness } from "./harness.ts";

test("before the first Game, everyone is T-1 on 0 and the leaderboard gives its start time", async () => {
  const edge = createHarness();
  edge.serveSchedule("781-schedule");
  await syncSheets(edge);
  await syncSchedule(edge);

  const { rows, liveGames, firstGameStart } = getPoolLeaderboard(edge, "a");

  expect(rows).toHaveLength(8);
  for (const { rank, goals, assists, wins, shutouts, today, total } of rows) {
    expect([rank, goals, assists, wins, shutouts, today, total]).toEqual(["T-1", 0, 0, 0, 0, 0, 0]);
  }
  expect(liveGames).toEqual([]);
  expect(firstGameStart).toEqual(new Date("2026-12-26T18:00:00Z"));
});

test("a Game in play is listed as live with its score and period, until it's completed", async () => {
  const edge = createHarness();
  edge.setNow("2025-12-28T22:45:00Z"); // Game 10 started at 21:30
  await syncSheets(edge);
  await syncSchedule(edge);
  edge.serveGame(10, "in-play");
  await syncGame(edge, 10);

  const live = getPoolLeaderboard(edge, "a");

  expect(live.liveGames).toEqual([
    { number: 10, home: "Finland", guest: "Latvia", homeScore: 5, guestScore: 0, period: "2" },
  ]);
  expect(live.updatedAt).toEqual(new Date("2025-12-28T22:45:00Z"));
  expect(live.firstGameStart).toBeNull();

  edge.serveGame(10, "regulation");
  await syncGame(edge, 10);

  expect(getPoolLeaderboard(edge, "a").liveGames).toEqual([]);
});
