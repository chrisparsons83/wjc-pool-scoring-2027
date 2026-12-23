import { expect, test } from "vitest";
import { syncGame, syncSchedule } from "../src/iihf/sync-iihf.ts";
import { getPoolSchedule } from "../src/pools/pool-schedule.ts";
import type { Pool } from "../src/pools/pool.ts";
import { syncSheets } from "../src/sheets/sync-sheets.ts";
import { createHarness, type Harness, syncWithGame10InPlay } from "./harness.ts";

/** The 2027 schedule before the tournament, with Pool A's sheet synced. */
async function before2027(): Promise<Harness> {
  const edge = createHarness();
  edge.serveSchedule("781-schedule");
  await syncSheets(edge);
  await syncSchedule(edge);
  return edge;
}

test("Games are grouped by Mountain Time day, in start order, each with its Stage", async () => {
  const edge = await before2027();

  const { days } = getPoolSchedule(edge, "a");

  expect(days.map(({ day }) => day)).toEqual([
    "2026-12-26",
    "2026-12-27",
    "2026-12-28",
    "2026-12-29",
    "2026-12-30",
    "2026-12-31",
    "2027-01-02",
    "2027-01-04",
    "2027-01-05",
  ]);
  // Game 4 starts at 01:30 UTC on Dec 27, which is still the evening of Dec 26 in Alberta.
  expect(days[0]!.games.map(({ number, stage, start }) => [number, stage, start.toISOString()])).toEqual([
    [1, "Group B", "2026-12-26T18:00:00.000Z"],
    [2, "Group A", "2026-12-26T20:30:00.000Z"],
    [3, "Group B", "2026-12-26T23:00:00.000Z"],
    [4, "Group A", "2026-12-27T01:30:00.000Z"],
  ]);
});

test.each([
  ["before the tournament, at the first day", "2026-12-22T18:00:00Z", "2026-12-26"],
  // 05:30 UTC on Dec 29 is still Dec 28 in Alberta.
  ["during it, at today's Mountain Time day", "2026-12-29T05:30:00Z", "2026-12-28"],
  ["on a day without Games, at the next day that has them", "2027-01-01T18:00:00Z", "2027-01-02"],
  ["after the Gold medal game, at the last day", "2027-01-09T18:00:00Z", "2027-01-05"],
])("the schedule opens %s", async (_, time, day) => {
  const edge = await before2027();
  edge.setNow(time);

  expect(getPoolSchedule(edge, "a").openingDay).toBe(day);
});

test("before the schedule is known, there's no day to open at", async () => {
  const edge = createHarness();

  expect(getPoolSchedule(edge, "a")).toMatchObject({ days: [], openingDay: null });
});

function scheduled(edge: Harness, pool: Pool, number: number) {
  return getPoolSchedule(edge, pool)
    .days.flatMap(({ games }) => games)
    .find((game) => game.number === number)!;
}

test("each Game counts the Pool's Picks playing in it, with no points before it starts", async () => {
  const edge = await before2027();

  // Czechia v Norway. Pool A drafted 8 and 2 from them, Pool B 9 and 2, Goaltending included.
  expect(scheduled(edge, "a", 1)).toMatchObject({ pickCount: 10, points: null });
  expect(scheduled(edge, "b", 1)).toMatchObject({ pickCount: 11, points: null });
});

test("once a Game has started, it has what the Pool's Picks have scored in it", async () => {
  const edge = createHarness();
  edge.playerOverrides = [
    // Scored twice. Drafted in Pools A and B.
    { country: "Finland", sheetName: "Lasse Boelius", iihfPlayerId: "3135998" },
    // An assist by the 2nd period, and a goal and two assists in all. Drafted in Pool B only.
    { country: "Finland", sheetName: "Paavo Fugleberg", iihfPlayerId: "3137823" },
  ];
  await syncWithGame10InPlay(edge);

  // Finland v Latvia. Goaltending scores nothing until the Game is completed.
  expect(scheduled(edge, "a", 10)).toMatchObject({ pickCount: 8, points: 2 });
  expect(scheduled(edge, "b", 10)).toMatchObject({ pickCount: 9, points: 3 });

  edge.serveGame(10, "regulation");
  await syncGame(edge, 10);

  // Finland won 8–0, so its Goaltending adds a win and a shutout in both Pools.
  expect(scheduled(edge, "a", 10)).toMatchObject({ pickCount: 8, points: 4 });
  expect(scheduled(edge, "b", 10)).toMatchObject({ pickCount: 9, points: 7 });
});

test("a knockout Game still to be decided shows IIHF's placeholders, and no count of Picks", async () => {
  const edge = await before2027();

  expect(scheduled(edge, "a", 21)).toMatchObject({
    stage: "Relegation game",
    home: "A5",
    guest: "B5",
    pickCount: null,
    points: null,
  });
});

test("the schedule carries the last IIHF fetch and the Games in play", async () => {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);

  const { updatedAt, liveGames, days } = getPoolSchedule(edge, "a");

  expect(updatedAt).toEqual(new Date("2025-12-28T22:45:00Z"));
  expect(liveGames.map(({ number }) => number)).toEqual([10]);
  expect(days.flatMap(({ games }) => games).find(({ number }) => number === 10)).toMatchObject({
    status: "inPlay",
    home: "Finland",
    guest: "Latvia",
    homeScore: 5,
    guestScore: 0,
    period: "2",
  });
});
