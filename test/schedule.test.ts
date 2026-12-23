import { expect, test } from "vitest";
import { syncSchedule } from "../src/iihf/sync-iihf.ts";
import { getSchedule } from "../src/pools/schedule.ts";
import { createHarness, type Harness, syncWithGame10InPlay } from "./harness.ts";

/** The 2027 schedule before the tournament. */
async function before2027(): Promise<Harness> {
  const edge = createHarness();
  edge.serveSchedule("781-schedule");
  await syncSchedule(edge);
  return edge;
}

test("Games are grouped by Mountain Time day, in start order, each with its Stage", async () => {
  const edge = await before2027();

  const { days } = getSchedule(edge);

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

  expect(getSchedule(edge).openingDay).toBe(day);
});

test("before the schedule is known, there's no day to open at", async () => {
  const edge = createHarness();

  expect(getSchedule(edge)).toMatchObject({ days: [], openingDay: null });
});

test("a knockout Game still to be decided shows IIHF's placeholders", async () => {
  const edge = await before2027();

  const games = getSchedule(edge).days.flatMap(({ games }) => games);

  expect(games.find(({ number }) => number === 21)).toMatchObject({
    stage: "Relegation game",
    home: "A5",
    guest: "B5",
  });
});

test("the schedule carries the last IIHF fetch and the Games in play", async () => {
  const edge = createHarness();
  await syncWithGame10InPlay(edge);

  const { updatedAt, liveGames, days } = getSchedule(edge);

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
