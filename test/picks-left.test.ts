import { expect, test } from "vitest";
import { getFormatRanking, getOverview } from "../src/pools/all-pools.ts";
import { getPoolLeaderboard } from "../src/pools/pool-leaderboard.ts";
import { POOLS } from "../src/pools/pool.ts";
import { syncSheets } from "../src/sheets/sync-sheets.ts";
import { createHarness, type Harness, serveResults } from "./harness.ts";

/**
 * All five Pools on 2 January 2027: the group Games are over and IIHF has named the Relegation game,
 * Germany against Latvia. It and every Game after it are still to be played.
 */
async function afterGroupGames(): Promise<Harness> {
  const edge = createHarness();
  await syncSheets(edge);
  await serveResults(edge, 20);
  return edge;
}

/** Every standings view model's rows. */
function standings(edge: Harness) {
  const leaderboards = POOLS.flatMap((pool) => getPoolLeaderboard(edge, pool).rows);
  const rankings = (["8x8", "10x10"] as const).flatMap((format) => getFormatRanking(edge, format).rows);
  const overview = getOverview(edge).formats.flatMap(({ pools }) => pools.flatMap(({ rows }) => rows));
  return { drillIns: [...leaderboards, ...rankings], rows: [...leaderboards, ...rankings, ...overview] };
}

test("before the first Country is Eliminated, no standings have a Left count or an Eliminated Pick", async () => {
  const edge = await afterGroupGames();

  const { rows, drillIns } = standings(edge);

  expect(new Set(rows.map(({ left }) => left))).toEqual(new Set([null]));
  expect(drillIns.flatMap(({ roster }) => roster).some((pick) => pick.eliminated)).toBe(false);
});

test("once a Country is Eliminated, every standings row has a Left count and its Picks are marked", async () => {
  const edge = await afterGroupGames();

  await serveResults(edge, 21);
  const { rows, drillIns } = standings(edge);

  expect(rows.every(({ left }) => typeof left === "number")).toBe(true);
  for (const { roster, left } of drillIns) {
    const relegation = roster.filter(({ country }) => country === "Germany" || country === "Latvia");
    expect(roster.filter((pick) => pick.eliminated)).toEqual(relegation);
    expect(left).toBe(roster.length - relegation.length);
  }
  // Counted by hand from Pool A's sheet: barrill drafted one Player from Germany or Latvia, and sprx none.
  const poolA = getPoolLeaderboard(edge, "a").rows;
  expect(poolA.find((row) => row.handle === "barrill")).toMatchObject({ left: 7 });
  expect(poolA.find((row) => row.handle === "sprx")).toMatchObject({ left: 8 });
});

test("after the Gold medal game, every Roster has 0 left and every Pick is marked", async () => {
  const edge = await afterGroupGames();

  await serveResults(edge, 29);
  const { rows, drillIns } = standings(edge);

  expect(new Set(rows.map(({ left }) => left))).toEqual(new Set([0]));
  expect(drillIns.flatMap(({ roster }) => roster).every((pick) => pick.eliminated)).toBe(true);
});
